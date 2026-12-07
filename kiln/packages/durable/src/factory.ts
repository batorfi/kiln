// The factory: one store, one owner, the gate contract and the task kinds on top of the seam (seam-api.md). `openFactory` takes the ONE owner lock, opens the store through the
// library façade (which guards the version before anything resumes, FR-047), registers every task kind, resumes, and reports ready.
import { answers } from "./channel/client.ts";
import { channelSocketPath } from "./channel/path.ts";
import { startChannel } from "./channel/server.ts";
import { makeCommandApi } from "./commands.ts";
import { openGate } from "./gate/open.ts";
import { submitMove } from "./gate/move.ts";
import { gateState } from "./gate/state.ts";
import { Slots } from "./gate/slots.ts";
import { RiskySlots } from "./tasks/risky-slots.ts";
import { gateKinds } from "./gate/tasks.ts";
import { makeTaskApi, shellKinds } from "./tasks/index.ts";
import { NO_HOOKS, type Hooks } from "./hooks.ts";
import { inspectStore } from "./inspect.ts";
import { openStore } from "./library/open.ts";
import { acquireLock } from "./owner-lock.ts";
import type { Services } from "./services.ts";
import type { Report, Store, TaskKind } from "./store.ts";
import { Watch } from "./walk/watch.ts";
import { Backbone } from "./record/backbone.ts";
import type { Consumer } from "./record/consumer.ts";
import { factoryLogConsumer } from "./record/consumers/factory-log.ts";
import { archiveKind, ensureArchives } from "./record/archive-task.ts";
import { makeWalkApi, type WalkApi } from "./walk/api.ts";
import { decideProposal } from "./record/proposal.ts";
import { assembleBrief } from "./walk/full-brief.ts";
import { assembleNeeds } from "./needs/assemble.ts";
import { evidenceCostOfGateId, requestEvidence, type EvidenceCost, type EvidenceRequestResult } from "./gate/evidence.ts";
import { askOpinion, type PlannerOpinion } from "./gate/opinion.ts";
import { armDelegation, disarmDelegation, type ArmOutcome, type DisarmOutcome } from "./gate/delegation.ts";
import { decideRisky, type DecideRiskyOutcome } from "./tasks/risky-slots.ts";
import { steer, type SteerOutcome } from "./tasks/steer.ts";
import { setNotifyPrefs } from "./notify.ts";
import type { Channel, CommandApi, CommandOutcome, GateApi, Inspection, JSON, Key, LaneApi, NeedsApi, NeedsOrder, NeedsYouItem, PolicyApi, Refusal, TaskApi, WorkersApi } from "./types.ts";

export interface FactoryOptions {
  /** The store directory — one per factory. */
  store: string;
  /** The clock handed to records. A fact, never a trigger. */
  now?: () => number;
  /** TEST-ONLY injection of kill and fault points; a no-op by default. */
  hooks?: Hooks;
  /** Extra task kinds (the lane registers itself here) — or a function that builds them from the factory's services. A kind with the name of a built-in replaces it (tests use this for a deliberately broken gate). */
  tasks?: TaskKind<any, any, any>[] | ((services: Services) => TaskKind<any, any, any>[]);
  /** The lane port: implemented in packages/lane, injected here (durable cannot import lane). */
  lane?: LaneApi;
  /** r16 T019: the workers port, implemented in packages/workers, injected here (durable cannot import workers). */
  workers?: WorkersApi;
  /** r20: the needs-you port, implemented in packages/server, injected here (durable cannot import server). */
  needs?: NeedsApi;
  /** r20 US6: the policy port (BRIEF-6), implemented in packages/cli from the SAME kiln.config/ `createRealWorkers` already validated, injected here (durable cannot import workers/config-roster.ts). */
  policy?: PolicyApi;
  /** How long start-up may take before the owner says it is not ready instead of claiming to be (FR-043). Default 5000 ms. */
  readyTimeoutMs?: number;
  /** TESTS ONLY: overrides the installed library version used by the store-version guard (FR-047). There is no environment variable. */
  installedLibraryVersion?: string;
  /** r15: consumers of the record, registered before the backbone starts (or built from the services). Tests register their own; the factory-log projection joins in US3. */
  consumers?: Consumer[] | ((s: Services) => Consumer[]);
}

export interface Factory {
  /** Resolves when waiting gates can accept moves again (FR-043). */
  readonly ready: Promise<void>;
  /** Every task parked or faulted that the library reported — must stay empty. */
  readonly reports: readonly Report[];
  readonly gates: GateApi;
  readonly tasks: TaskApi;
  readonly commands: CommandApi;
  /** r14: admit a feature, read where it is, wait for its next gate. */
  readonly walks: WalkApi;
  /** r15: delivers committed events to consumers with durable cursors. */
  readonly backbone: Backbone;
  /** r20 (WEB-6): the real ten-part brief, read directly in-process (never a second, channel-routed copy for the web server, which shares this SAME process — research.md R9's own reasoning). */
  brief(gateId: string): Promise<import("./walk/full-brief.ts").GateBriefResult | null>;
  /** r20 (DIR-6, WEB-6): Needs you — the three sections, assembled fresh, read directly in-process by the browser and over the channel by `kiln needs`/`kiln status` (same reasoning as `brief`). */
  needs(order?: NeedsOrder): Promise<NeedsYouItem[]>;
  /** r20 (WEB-6): the same workshop/factory projection the browser's SSE snapshot carries — `kiln status`'s own data. `null` when no needs port was injected (a factory without a web server). */
  workshopStatus(): Promise<JSON | null>;
  /** r20 (US6, T043): what a grant would cost, read directly in-process (never a second, independently-derived copy of the real request's own check). */
  evidenceCost(gateId: string): Promise<EvidenceCost>;
  /** r20 (US6, T013): the real request/grant, read directly in-process by the web route; `kiln gate evidence` reaches the SAME thing over the channel. */
  requestEvidence(gateId: string, key: Key, requestedBy: string, model: string, workspace: string): Promise<CommandOutcome<EvidenceRequestResult>>;
  /** r20 (US6, T042, BRIEF-6): KILN's own opinion, ONLY when explicitly asked — never part of `brief()`'s own output, never merged into its `evidence`. */
  askOpinion(gateId: string, key: Key, model: string, workspace: string): Promise<{ status: "asked"; opinion: PlannerOpinion } | Refusal>;
  /** r21 GATE-4 (contracts/delegation.md): arm/disarm the unattended tail, read/written directly in-process. */
  armDelegation(feature: string, specGateId: string, key: Key, by: string, mergeIncluded: boolean): Promise<ArmOutcome>;
  disarmDelegation(feature: string, key: Key, by: string): Promise<DisarmOutcome>;
  /** r21 HITL-1 (contracts/steering.md): a short message to a running work step. */
  steer(unit: number, text: string, by: string): Promise<SteerOutcome>;
  /** r21 HITL-2 (contracts/risky-action-approval.md): a person's allow/refuse of one waiting risky call. */
  decideRisky(unit: number, callId: string, tool: string, decision: "allow" | "refuse", decidedBy: string): Promise<DecideRiskyOutcome>;
  /** r21 WEB-5 (contracts/notifications.md): a person's own per-gate-kind notification preference. */
  setNotifyPrefs(person: string, notifyOn: string[]): Promise<{ status: "applied" }>;
  serve(): Promise<Channel>;
  /** The store as a fresh reader sees it (read through the same file). */
  inspect(gateId?: string): Promise<Inspection>;
  close(): Promise<void>;
}

export async function openFactory(opts: FactoryOptions): Promise<Factory> {
  const hooks = opts.hooks ?? NO_HOOKS;
  await hooks.at("recover.start"); // the first step of every start: a kill HERE is a kill during recovery
  const socketPath = channelSocketPath(opts.store);
  const lock = await acquireLock(opts.store, socketPath, { probe: (info) => answers(info.socket) });
  const services: Services = { store: undefined as unknown as Store, hooks, now: opts.now ?? Date.now, slots: new Slots(), riskySlots: new RiskySlots(), ready: false, lane: opts.lane, workers: opts.workers, needs: opts.needs, policy: opts.policy, watch: new Watch() };
  const backbone = new Backbone(services);
  services.backbone = backbone;
  let store: Store;
  try {
    store = await openStore({ dir: opts.store, now: services.now, kinds: [...builtinKinds(services, opts.store), ...(typeof opts.tasks === "function" ? opts.tasks(services) : (opts.tasks ?? []))], installedLibraryVersion: opts.installedLibraryVersion, hooks, onAppended: () => backbone.notify() });
  } catch (e) {
    lock.release();
    throw e;
  }
  services.store = store;
  try {
    // the factory-log is a projection of the record (EVT-5): always followed, beside whatever else a caller registers. Registered before anything runs, and a refusal (a name taken, a consumer without
    // its handler, a factory function that throws) releases the store and the lock like any other failure to open.
    backbone.register(factoryLogConsumer(services, opts.store));
    for (const c of typeof opts.consumers === "function" ? opts.consumers(services) : (opts.consumers ?? [])) backbone.register(c);
  } catch (e) {
    await store.close().catch(() => {});
    lock.release();
    throw e;
  }
  store.resume();
  try {
    await opts.lane?.start?.(); // the lane task exists and no dead generation still holds the lane — before any step can ask for it
  } catch (e) {
    await store.close().catch(() => {});
    lock.release();
    throw e;
  }
  const readyPromise = converge(services, opts.readyTimeoutMs ?? 5000);
  readyPromise.catch(() => {}); // a caller that never awaits `ready` must not cause an unhandled rejection
  services.whenReady = readyPromise;
  void readyPromise.then(() => { backbone.start(); return ensureArchives(services); }, () => {}).catch(() => {}); // consumers follow the record once the factory has converged; a walk that ended without an archive gets one
  let closed = false;
  let channel: Channel | undefined;
  const gates: GateApi = { open: (key, spec) => openGate(services, key, spec), submit: (gateId, key, move) => submitMove(services, gateId, key, move), state: (gateId) => gateState(services, gateId) };
  const tasks = makeTaskApi(services);
  const walks = makeWalkApi(services, tasks);
  return {
    ready: readyPromise,
    backbone,
    reports: store.reports,
    gates,
    tasks,
    walks,
    brief: (gateId) => assembleBrief(services, gateId),
    needs: (order) => assembleNeeds(services, order),
    workshopStatus: async () => (services.needs ? services.needs.workshopStatus() : null),
    evidenceCost: (gateId) => evidenceCostOfGateId(services, gateId),
    requestEvidence: (gateId, key, requestedBy, model, workspace) => requestEvidence(services, gateId, key, requestedBy, model, workspace),
    askOpinion: (gateId, key, model, workspace) => askOpinion(services, gateId, key, model, workspace),
    armDelegation: (feature, specGateId, key, by, mergeIncluded) => armDelegation(services, feature, specGateId, key, by, mergeIncluded),
    disarmDelegation: (feature, key, by) => disarmDelegation(services, feature, key, by),
    steer: (unit, text, by) => steer(services, unit, text, by),
    decideRisky: (unit, callId, tool, decision, decidedBy) => decideRisky(services, unit, callId, tool, decision, decidedBy),
    setNotifyPrefs: (person, notifyOn) => setNotifyPrefs(services, person, notifyOn),
    commands: makeCommandApi(services),
    serve: async () => {
      if (channel) return channel;
      channel = await startChannel(socketPath, {
        ready: () => services.ready, open: gates.open, submit: gates.submit, state: gates.state, walks,
        decideProposal: (key, draftId, proposalId, decision, decidedBy) => decideProposal(services, key, draftId, proposalId, decision, decidedBy),
        brief: (gateId) => assembleBrief(services, gateId),
        needs: (order) => assembleNeeds(services, order),
        workshopStatus: async () => (services.needs ? services.needs.workshopStatus() : null),
        evidenceCost: async (gateId) => evidenceCostOfGateId(services, gateId),
        requestEvidence: (gateId, key, requestedBy, model, workspace) => requestEvidence(services, gateId, key, requestedBy, model, workspace),
        askOpinion: (gateId, key, model, workspace) => askOpinion(services, gateId, key, model, workspace),
        armDelegation: (feature, specGateId, key, by, mergeIncluded) => armDelegation(services, feature, specGateId, key, by, mergeIncluded),
        disarmDelegation: (feature, key, by) => disarmDelegation(services, feature, key, by),
        steer: (unit, text, by) => steer(services, unit, text, by),
        decideRisky: (unit, callId, tool, decision, decidedBy) => decideRisky(services, unit, callId, tool, decision, decidedBy),
        setNotifyPrefs: (person, notifyOn) => setNotifyPrefs(services, person, notifyOn),
      });
      return channel;
    },
    inspect: (gateId?: string) => inspectStore(opts.store, gateId),
    close: async () => {
      if (closed) return;
      closed = true;
      await backbone.stop(); // consumers stop first; one stuck in its own code is not waited for
      services.watch.close(); // a waiting `feature next` is released with an error: the client sees a lost connection and retries
      try {
        await channel?.close();
        await store.close();
      } finally {
        lock.release();
      }
    },
  };
}

/** The task kinds the durable core itself provides (filled in as they are built). */
function builtinKinds(services: Services, dir: string): TaskKind<any, any, any>[] {
  return [...gateKinds(services), ...shellKinds(services), archiveKind(services, dir)];
}

/**
 * `ready` (FR-043, research R13): every live decision step has RE-REGISTERED its slot and no gate task is ready or running, so a waiting gate can accept a move. This is the one internal
 * wait of the core — bounded, not a surface, and it settles nothing. If it does not hold within `timeoutMs` the owner does NOT claim to be ready: `ready` rejects and mutating calls keep
 * answering `not-ready`.
 */
async function converge(s: Services, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const decisions = (await s.store.tasks({ kind: "kiln.decision" })).filter((t) => t.status !== "terminal");
    const allRegistered = decisions.every((t) => s.slots.get((t.input as { gateId: string }).gateId)?.registered);
    const busy = (await s.store.live()).some((t) => t.state === "ready" || (t.state === "running" && t.kind === "kiln.gate"));
    if (allRegistered && !busy) {
      s.ready = true;
      return;
    }
    if (Date.now() > deadline) throw new Error(`the owner is not ready after ${timeoutMs} ms: ${decisions.filter((t) => !s.slots.get((t.input as { gateId: string }).gateId)?.registered).length} decision step(s) have not re-registered`);
    await new Promise((r) => setTimeout(r, 20));
  }
}
