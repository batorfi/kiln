// The owner's private local channel — the client side (FR-045, FR-046). It connects by socket PATH only and never opens the store. A request whose connection is lost, or that gets no answer within the
// timeout (5 s by default), resolves to an explicit OUTCOME UNKNOWN — `refused(store-error)` with `detail: "connection-lost" | "timeout"` — never a hang: the caller retries the same key.
import type { CommandsView } from "../walk/commands.ts";
import type { StopView, Way } from "../walk/stop.ts";
import type { MeetAct } from "../walk/wait.ts";
import type { MergeAct, MergeView } from "../walk/merge.ts";
import type { CommandSet, LinkHow, RelatedCommand } from "../types.ts";
import type { Draft, DraftsApi } from "../gate/answers.ts";
import type { ClarifyApi, ClarifyView } from "../gate/clarify.ts";
import type { FeedCommand } from "../feed.ts";
import type { ApplyRefusal, ApplyResult } from "../record/config-apply.ts";
import type { ModelChecked } from "../record/model-check.ts";
import type { CandidateCommand } from "#contracts/candidate.ts";
import type { RowActCommand, RowActResult } from "../types.ts";
import type { CorrectionCommand } from "../roadmap/corrections.ts";
import type { ConceptCommand, ConceptResult } from "../concept/commands.ts";
import type { BenchAbout, CompareReply, BenchPort, BenchRefusal, BenchReply, FiledAnswer, PromotionInfo } from "../types.ts";
import net from "node:net";
import { ChannelError, refused, type CandidateResult, type CommandOutcome, type SpendState, type FeatureMove, type FeatureOutcome, type GateSpec, type GateState, type JSON, type Key, type Move, type NeedsOrder, type NeedsYouItem, type OpenOutcome, type Outcome, type Refusal, type RoadmapRowDocData, type RoadmapVersionDocData, type TaskCreateOutcome } from "../types.ts";
import type { WalkInput } from "../walk/input.ts";
import type { WalkView } from "../walk/view.ts";
import type { ProposalDecisionResult } from "../record/proposal.ts";
import type { GateBriefResult } from "../walk/full-brief.ts";
import type { EvidenceCost, EvidenceRequestResult } from "../gate/evidence.ts";
import type { PlannerOpinion } from "../gate/opinion.ts";
import type { ArmOutcome, DisarmOutcome } from "../gate/delegation.ts";
import type { HandOverOutcome } from "../gate/hand-over.ts";
import type { DecideRiskyOutcome } from "../tasks/risky-slots.ts";
import type { SteerOutcome } from "../tasks/steer.ts";
import type { StopUnitOutcome } from "../tasks/stop-unit.ts";
import { encode, type ChannelReply, type ChannelRequest, type WebDoor } from "./protocol.ts";

export const CONNECTION_LOST = "connection-lost";
export const TIMEOUT = "timeout";
export const DEFAULT_TIMEOUT_MS = 5000;

export interface ChannelClient {
  open(key: Key, spec: GateSpec): Promise<OpenOutcome>;
  submit(gateId: string, key: Key, move: Move): Promise<Outcome>;
  /** A read: it throws `ChannelError` (never answers wrongly) when the owner cannot be heard. */
  state(gateId: string): Promise<GateState>;
  /** r14: admit a feature (keyed exactly once; an unknown outcome is retried with the same key). */
  admit(key: Key, feature: string, walk: WalkInput): Promise<TaskCreateOutcome>;
  /** r14: where a feature is. A read: throws `ChannelError` when the owner cannot be heard. */
  featureState(feature: string): Promise<WalkView>;
  /** r14: the open gate once it differs from `after` (or the walk ended). WAITS — with no timeout, on an event the owner raises — and throws `ChannelError("outcome-unknown")` if the owner goes away; the caller asks again. */
  featureNext(feature: string, after?: string): Promise<WalkView>;
  /** r14: a reject made on the feature at any time. An unknown outcome (connection lost) is `refused(store-error)`: retry the SAME key. */
  featureMove(feature: string, key: Key, move: FeatureMove): Promise<FeatureOutcome>;
  /** r18 (research R8): a person's accept/reject of a specific, named proposal. An unknown outcome (connection
   * lost) is `refused(store-error)`: retry the SAME key. */
  decideProposal(key: Key, draftId: string, proposalId: string, decision: "accepted" | "rejected", decidedBy: string): Promise<CommandOutcome<ProposalDecisionResult>>;
  /** r20 (WEB-6): the ten-part brief. A read: throws `ChannelError` when the owner cannot be heard. */
  brief(gateId: string): Promise<GateBriefResult | null>;
  /** r20 (DIR-6): Needs you. A read: throws `ChannelError` when the owner cannot be heard. */
  needs(order?: NeedsOrder): Promise<NeedsYouItem[]>;
  /** r20 (WEB-6): `kiln status`'s own data. A read: throws `ChannelError` when the owner cannot be heard. */
  workshopStatus(): Promise<JSON | null>;
  /** r20 (US6, T043): what a grant would cost. A read: throws `ChannelError` when the owner cannot be heard. */
  evidenceCost(gateId: string): Promise<EvidenceCost>;
  /** r20 (US6, T013): the real request/grant. Can take a while (the real unit it schedules) — WAITS with no timeout, same as `featureNext`; throws `ChannelError("outcome-unknown")` if the owner goes away mid-request (retry the SAME key). */
  requestEvidence(gateId: string, key: Key, requestedBy: string, model: string, workspace: string): Promise<CommandOutcome<EvidenceRequestResult>>;
  /** r20 (US6, T042): KILN's own opinion, only on explicit request — throws `ChannelError` when the owner cannot be heard. */
  askOpinion(gateId: string, key: Key, model: string, workspace: string): Promise<{ status: "asked"; opinion: PlannerOpinion } | Refusal>;
  /** r21 GATE-4: arm/disarm the unattended tail. An unknown outcome (connection lost) is `refused(store-error)`: retry the SAME key. */
  armDelegation(feature: string, specGateId: string, key: Key, by: string, mergeIncluded: boolean): Promise<ArmOutcome>;
  disarmDelegation(feature: string, key: Key, by: string): Promise<DisarmOutcome>;
  handOver(gateId: string, key: Key, from: string, to: string): Promise<HandOverOutcome>;
  /** r21 HITL-1: a short message to a running work step. */
  /** r63 (FR-013). `read` throws where the owner is not there; `save` can be sent again. */
  drafts: DraftsApi;
  lookAgain(gateId: string, key: Key, by: string): Promise<CommandOutcome<{ role: string }>>;
  clarify: ClarifyApi;
  /** r63 T030: what may be run for this factory, and what came of it at the safe point. */
  commandsOf(feature: string): Promise<CommandsView | null>;
  /** r63 T033: how a feature that stands still goes on, as a person says it. `n` is the number of the stop. */
  goOn(feature: string, key: Key, by: string, n: number, way: Way): Promise<CommandOutcome<{ kind: string }>>;
  stopOf(feature: string): Promise<StopView | null>;
  meetAct(gateId: string | null, key: Key, by: string, act: MeetAct): Promise<CommandOutcome<{ done: string }>>;
  mergeOf(feature: string): Promise<MergeView | null>;
  mergeAct(feature: string, key: Key, by: string, act: MergeAct): Promise<CommandOutcome<{ kind: string }>>;
  allowCommands(feature: string, key: Key, by: string, set: CommandSet): Promise<CommandOutcome<{ digest: string; tried: boolean }>>;
  raiseLimit(key: string, feature: string, toUsd: number, by: string): Promise<CommandOutcome<SpendState>>;
  steer(unit: number, text: string, by: string): Promise<SteerOutcome>;
  stopUnit(unit: number, by: string): Promise<StopUnitOutcome>;
  /** r21 HITL-2: a person's allow/refuse of one waiting risky call. */
  decideRisky(unit: number, callId: string, tool: string, decision: "allow" | "refuse", decidedBy: string): Promise<DecideRiskyOutcome>;
  /** r21 WEB-5: a person's own per-gate-kind notification preference. A read-shaped write: throws `ChannelError` when the owner cannot be heard. */
  setNotifyPrefs(person: string, notifyOn: string[]): Promise<{ status: "applied" }>;
  /** r22 (US3): a direct row edit/pin, taking effect immediately. An unknown outcome (connection lost) is `refused(store-error)`: retry the SAME key. */
  rowAct(command: RowActCommand, by: string): Promise<CommandOutcome<RowActResult> | Refusal>;
  editRoadmapRow(rowId: string, patch: { short?: string; deps?: string[]; pinned?: boolean; serves?: string[]; territory?: string[] }, by: string): Promise<CommandOutcome<{ rowId: string; versionId: string; result: "pass" | "fail" }> | Refusal>;
  /** r22 (US3/US4): every current row/version. A read: throws `ChannelError` when the owner cannot be heard. */
  roadmapRows(): Promise<RoadmapRowDocData[]>;
  roadmapVersions(): Promise<RoadmapVersionDocData[]>;
  roadmapDiff(a: RoadmapVersionDocData, b: RoadmapVersionDocData): Promise<JSON>;
  /** r22 (US4): the version-producing follow-up after a roadmap-row proposal is accepted (research.md R3 — `decideProposal` itself never produces one). */
  produceRoadmapVersionAfterProposal(proposalId: string): Promise<CommandOutcome<{ versionId: string; result: "pass" | "fail" }> | Refusal>;
  /** r22 (US2): schedules a roadmap-proposal planner step and WAITS for it to settle — no timeout, same as `requestEvidence`. */
  decideRowProposal(proposalId: string, decision: "accept" | "decline", by: string): Promise<CommandOutcome<{ proposalId: string; decision: "accept" | "decline"; rowId?: string; versionId?: string; result?: "pass" | "fail" }> | Refusal>;
  /** r35 (FR-040 to FR-046): one act on a candidate of this factory. */
  candidate(command: CandidateCommand, by: string): Promise<CommandOutcome<CandidateResult> | Refusal>;
  correction(command: CorrectionCommand, by: string): Promise<CommandOutcome<{ id: string }>>;
  shapeRoadmap(key: string, model: string, workspace: string, tier: string, sessionId: string): Promise<JSON | Refusal>;
  askRoadmap(sessionId: string, question: string, args: Record<string, string>, askedBy: string, model?: string, workspace?: string): Promise<JSON | Refusal>;
  alternativeRoadmap(sessionId: string, request: string, requestedBy: string, model: string, workspace: string, tier: string): Promise<JSON | Refusal>;
  /** r23: the factory wiki. r24 (research.md R13): `vault` selects the workshop wiki instead of the factory
   * vault (default) — the SAME op, never a second, parallel client method. */
  wikiIngest(sourceSlug: string, sourceContent: string, focus: string | undefined, by: string, vault?: "factory" | "workshop", promotion?: PromotionInfo): Promise<JSON | Refusal>;
  wikiFile(answer: FiledAnswer, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiLint(by: string, vault?: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiFindings(): Promise<JSON | Refusal>;
  wikiResolveFinding(findingId: string, resolvedBy: string): Promise<JSON | Refusal>;
  wikiLink(findingId: string, how: LinkHow, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiRelated(key: string, command: RelatedCommand, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiRevert(ingestUnit: string, by: string, vault?: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiProposeLearning(learningId: string, by: string): Promise<JSON | Refusal>;
  wikiMaturity(page: string, to: string, checkedAgainst: string | undefined, by: string, vault?: "factory" | "workshop"): Promise<JSON | Refusal>;
  feedAct(key: Key, command: FeedCommand, by: string): Promise<JSON>;
  /** r34: private sessions, by identifier only. */
  bench: Required<BenchPort>;
  /** r43: a command of an explore space. Throws with the space's own reason when it refuses. */
  space(command: JSON, by: string): Promise<JSON>;
  /** r59: an unknown outcome (connection lost) is `refused(store-error)`: retry the SAME key. */
  conceptRecord(key: Key, command: ConceptCommand, by: string): Promise<CommandOutcome<ConceptResult>>;
  /** r59: records what changed in the configuration the factory runs with. */
  configApply(by: string, dir?: string): Promise<ApplyResult | ApplyRefusal>;
  /** r61: what a check of a model found, recorded by the factory itself. */
  modelChecked(key: Key, checked: ModelChecked, by: string): Promise<CommandOutcome<any>>;
  webDoor(): Promise<WebDoor | null>;
  /** r61: resolves when the connection ends, by either side. The owner has ended then, or this client was closed. */
  ended: Promise<void>;
  ping(): Promise<{ pong: true; ready: boolean; pid: number }>;
  ready(): Promise<boolean>;
  close(): void;
}

/** Connect to the owner's socket. Rejects with `ChannelError("unreachable")` when nothing is listening there. */
export async function connect(socketPath: string, opts: { timeoutMs?: number } = {}): Promise<ChannelClient> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const socket = await new Promise<net.Socket>((resolve, reject) => {
    const s = net.connect(socketPath);
    s.once("connect", () => resolve(s));
    s.once("error", (e) => reject(new ChannelError("unreachable", `nothing answers at ${socketPath}: ${(e as NodeJS.ErrnoException).code ?? e.message}`)));
  });
  socket.setEncoding("utf8");
  let nextId = 1;
  let closed = false;
  const pending = new Map<number, (r: ChannelReply | { lost: string }) => void>();
  const failAll = (why: string): void => {
    closed = true;
    for (const done of pending.values()) done({ lost: why });
    pending.clear();
  };
  let buffer = "";
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    let at: number;
    while ((at = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line) as ChannelReply;
        const done = typeof r.id === "number" ? pending.get(r.id) : undefined;
        if (done) {
          pending.delete(r.id as number);
          done(r);
        }
      } catch {
        /* a garbled line is dropped; its request will time out */
      }
    }
  });
  const ended = new Promise<void>((resolve) => socket.once("close", () => resolve()));
  socket.on("close", () => failAll(CONNECTION_LOST));
  socket.on("error", () => failAll(CONNECTION_LOST));

  // `waitMs` 0 = wait for the owner as long as it takes (only `feature next`, which waits on an event); the connection closing still ends it
  const request = (body: Omit<ChannelRequest, "id">, waitMs = timeoutMs): Promise<ChannelReply | { lost: string }> =>
    new Promise((resolve) => {
      if (closed) return resolve({ lost: CONNECTION_LOST });
      const id = nextId++;
      const timer = waitMs > 0 ? setTimeout(() => { pending.delete(id); resolve({ lost: TIMEOUT }); }, waitMs) : undefined;
      pending.set(id, (r) => { if (timer) clearTimeout(timer); resolve(r); });
      socket.write(encode({ id, ...body }), (err) => {
        if (err) { const d = pending.get(id); pending.delete(id); d?.({ lost: CONNECTION_LOST }); }
      });
    });
  const answered = <T>(r: ChannelReply | { lost: string }, onLost: (why: string) => T): T | unknown => ("lost" in r ? onLost(r.lost) : r.ok ? r.result : refused("store-error", { detail: r.error }));

  const bench = async (op: "bench.start" | "bench.cancel" | "bench.status", sessionId: string): Promise<BenchReply | BenchRefusal> => {
    const r = await request({ op, sessionId });
    if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
    if (!r.ok) throw new ChannelError("bad-request", r.error);
    return r.result as BenchReply | BenchRefusal;
  };
  const benchCompare = async (feature: string): Promise<CompareReply | BenchRefusal> => {
    const r = await request({ op: "bench.compare", feature });
    if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
    if (!r.ok) throw new ChannelError("bad-request", r.error);
    return r.result as CompareReply | BenchRefusal;
  };
  const benchMoveOn = async (): Promise<{ step?: string } | BenchRefusal> => {
    const r = await request({ op: "bench.move-on" });
    if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
    if (!r.ok) throw new ChannelError("bad-request", r.error);
    return r.result as { step?: string } | BenchRefusal;
  };
  const benchAbout = async (): Promise<BenchAbout | BenchRefusal> => {
    const r = await request({ op: "bench.about" });
    if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
    if (!r.ok) throw new ChannelError("bad-request", r.error);
    return r.result as BenchAbout | BenchRefusal;
  };
  return {
    open: async (key, spec) => answered(await request({ op: "gate.open", key, spec }), (why) => refused("store-error", { detail: why })) as OpenOutcome,
    submit: async (gateId, key, move) => answered(await request({ op: "gate.move", gateId, key, move }), (why) => refused("store-error", { detail: why })) as Outcome,
    state: async (gateId) => {
      const r = await request({ op: "gate.state", gateId });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as GateState;
    },
    admit: async (key, feature, walk) => answered(await request({ op: "feature.admit", key, feature, walk }), (why) => refused("store-error", { detail: why })) as TaskCreateOutcome,
    featureMove: async (feature, key, move) => answered(await request({ op: "feature.move", feature, key, move }), (why) => refused("store-error", { detail: why })) as FeatureOutcome,
    decideProposal: async (key, draftId, proposalId, decision, decidedBy) => answered(await request({ op: "proposal.decide", key, draftId, proposalId, decision, decidedBy }), (why) => refused("store-error", { detail: why })) as CommandOutcome<ProposalDecisionResult>,
    brief: async (gateId) => {
      const r = await request({ op: "gate.brief", gateId });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as GateBriefResult | null;
    },
    needs: async (order) => {
      const r = await request({ op: "person.needs", ...(order !== undefined ? { order } : {}) });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as NeedsYouItem[];
    },
    workshopStatus: async () => {
      const r = await request({ op: "workshop.status" });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | null;
    },
    evidenceCost: async (gateId) => {
      const r = await request({ op: "evidence.cost", gateId });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as EvidenceCost;
    },
    requestEvidence: async (gateId, key, requestedBy, model, workspace) => {
      const r = await request({ op: "evidence.request", gateId, key, requestedBy, model, workspace }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as CommandOutcome<EvidenceRequestResult>;
    },
    askOpinion: async (gateId, key, model, workspace) => {
      const r = await request({ op: "gate.opinion", gateId, key, model, workspace }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as { status: "asked"; opinion: PlannerOpinion } | Refusal;
    },
    armDelegation: async (feature, specGateId, key, by, mergeIncluded) => answered(await request({ op: "delegation.arm", feature, specGateId, key, by, mergeIncluded }), (why) => refused("store-error", { detail: why })) as ArmOutcome,
    disarmDelegation: async (feature, key, by) => answered(await request({ op: "delegation.disarm", feature, key, by }), (why) => refused("store-error", { detail: why })) as DisarmOutcome,
    handOver: async (gateId, key, from, to) => answered(await request({ op: "gate.hand-over", gateId, key, from, to }), (why) => refused("store-error", { detail: why })) as HandOverOutcome,
    drafts: {
      read: async (gateId, by) => { const r = await request({ op: "gate.draft", gateId, by }); if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`); if (!r.ok) throw new ChannelError("bad-request", r.error); return r.result as Draft | null; },
      save: async (gateId, by, item) => answered(await request({ op: "gate.draft", gateId, by, item }), (why) => refused("store-error", { detail: why })) as { status: "saved"; draft: Draft } | Refusal,
    },
    clarify: {
      of: async (gateId) => { const r = await request({ op: "gate.clarify", gateId }); if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`); if (!r.ok) throw new ChannelError("bad-request", r.error); return r.result as ClarifyView | null; },
      act: async (gateId, key, by, act) => answered(await request({ op: "gate.clarify", gateId, key, by, act }), (why) => refused("store-error", { detail: why })) as Awaited<ReturnType<ClarifyApi["act"]>>,
    },
    goOn: async (feature, key, by, n, way) => answered(await request({ op: "feature.go-on", feature, key, by, n, way }), (why) => refused("store-error", { detail: why })) as CommandOutcome<{ kind: string }>,
    meetAct: async (gateId, key, by, act) => answered(await request({ op: "gate.meet", gateId, key, by, act }), (why) => refused("store-error", { detail: why })) as CommandOutcome<{ done: string }>,
    stopOf: async (feature) => { const r = await request({ op: "stop.of", feature }); if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`); if (!r.ok) throw new ChannelError("bad-request", r.error); return r.result as StopView | null; },
    mergeOf: async (feature) => { const r = await request({ op: "merge.of", feature }); if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`); if (!r.ok) throw new ChannelError("bad-request", r.error); return r.result as MergeView | null; },
    mergeAct: async (feature, key, by, act) => answered(await request({ op: "merge.act", feature, key, by, act }), (why) => refused("store-error", { detail: why })) as CommandOutcome<{ kind: string }>,
    commandsOf: async (feature) => { const r = await request({ op: "commands.of", feature }); if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`); if (!r.ok) throw new ChannelError("bad-request", r.error); return r.result as CommandsView | null; },
    allowCommands: async (feature, key, by, set) => answered(await request({ op: "commands.allow", feature, key, by, set }), (why) => refused("store-error", { detail: why })) as CommandOutcome<{ digest: string; tried: boolean }>,
    lookAgain: async (gateId, key, by) => answered(await request({ op: "gate.look-again", gateId, key, by }), (why) => refused("store-error", { detail: why })) as CommandOutcome<{ role: string }>,
    raiseLimit: async (key, feature, toUsd, by) => answered(await request({ op: "feature.limit", key, feature, toUsd, by }), (why) => refused("store-error", { detail: why })) as CommandOutcome<SpendState>,
    stopUnit: async (unit, by) => answered(await request({ op: "unit.stop", unit, by }), (why) => refused("store-error", { detail: why })) as StopUnitOutcome,
    steer: async (unit, text, by) => answered(await request({ op: "unit.steer", unit, text, by }), (why) => refused("store-error", { detail: why })) as SteerOutcome,
    decideRisky: async (unit, callId, tool, decision, decidedBy) => answered(await request({ op: "unit.decide-risky", unit, callId, tool, decision, decidedBy }), (why) => refused("store-error", { detail: why })) as DecideRiskyOutcome,
    setNotifyPrefs: async (person, notifyOn) => {
      const r = await request({ op: "notify.set-prefs", person, notifyOn });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as { status: "applied" };
    },
    rowAct: async (command, by) => answered(await request({ op: "roadmap.row-act", command, by }), (why) => refused("store-error", { detail: why })) as CommandOutcome<RowActResult> | Refusal,
    editRoadmapRow: async (rowId, patch, by) => answered(await request({ op: "roadmap.row.edit", rowId, patch, by }), (why) => refused("store-error", { detail: why })) as CommandOutcome<{ rowId: string; versionId: string; result: "pass" | "fail" }> | Refusal,
    roadmapRows: async () => {
      const r = await request({ op: "roadmap.rows.list" });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as RoadmapRowDocData[];
    },
    roadmapVersions: async () => {
      const r = await request({ op: "roadmap.versions.list" });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as RoadmapVersionDocData[];
    },
    roadmapDiff: async (a, b) => {
      const r = await request({ op: "roadmap.versions.diff", a, b });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON;
    },
    produceRoadmapVersionAfterProposal: async (proposalId) => answered(await request({ op: "roadmap.version.produce-after-proposal", proposalId }), (why) => refused("store-error", { detail: why })) as CommandOutcome<{ versionId: string; result: "pass" | "fail" }> | Refusal,
    decideRowProposal: async (proposalId, decision, by) => answered(await request({ op: "roadmap.row-proposal", proposalId, decision, by }), (why) => refused("store-error", { detail: why })) as Awaited<ReturnType<ChannelClient["decideRowProposal"]>>,
    correction: async (command, by) => answered(await request({ op: "roadmap.correction", command, by }), (why) => refused("store-error", { detail: why })) as Awaited<ReturnType<ChannelClient["correction"]>>,
    candidate: async (command, by) => answered(await request({ op: "roadmap.candidate", command, by }), (why) => refused("store-error", { detail: why })) as Awaited<ReturnType<ChannelClient["candidate"]>>,
    shapeRoadmap: async (key, model, workspace, tier, sessionId) => {
      const r = await request({ op: "roadmap.shape", key, model, workspace, tier, sessionId }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    askRoadmap: async (sessionId, question, args, askedBy, model, workspace) => {
      const r = await request({ op: "roadmap.ask", sessionId, question, args, askedBy, ...(model ? { model } : {}), ...(workspace ? { workspace } : {}) }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    alternativeRoadmap: async (sessionId, request_, requestedBy, model, workspace, tier) => {
      const r = await request({ op: "roadmap.alternative", sessionId, request: request_, requestedBy, model, workspace, tier }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiIngest: async (sourceSlug, sourceContent, focus, by, vault, promotion) => {
      const r = await request({ op: "wiki.ingest", source: sourceSlug, sourceContent, ...(focus ? { focus } : {}), by, ...(vault ? { vault } : {}), ...(promotion ? { promotion } : {}) }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiFile: async (answer, by, vault) => {
      const r = await request({ op: "wiki.file", ...answer, by, vault }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiLint: async (by, vault) => {
      const r = await request({ op: "wiki.lint", by, ...(vault ? { vault } : {}) }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiFindings: async () => {
      const r = await request({ op: "wiki.findings.list" });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiResolveFinding: async (findingId, resolvedBy) => {
      const r = await request({ op: "wiki.finding.resolve", findingId, resolvedBy });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiLink: async (findingId, how, by, vault) => {
      const r = await request({ op: "wiki.link", findingId, how, by, vault });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiRelated: async (key, command, by, vault) => {
      const r = await request({ op: "wiki.related", key, command, by, vault });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiRevert: async (ingestUnit, by, vault) => {
      const r = await request({ op: "wiki.revert", ingestUnit, by, ...(vault ? { vault } : {}) });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiMaturity: async (page, to, checkedAgainst, by, vault) => {
      const r = await request({ op: "wiki.maturity", page, to, ...(checkedAgainst ? { checkedAgainst } : {}), by, ...(vault ? { vault } : {}) });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    wikiProposeLearning: async (learningId, by) => {
      const r = await request({ op: "wiki.propose-learning", learningId, by });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON | Refusal;
    },
    feedAct: async (key, command, by) => {
      const r = await request({ op: "feed.act", key, command, by });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON;
    },
    conceptRecord: async (key, command, by) => answered(await request({ op: "concept.record", key, command, by }), (why) => refused("store-error", { detail: why })) as CommandOutcome<ConceptResult>,
    modelChecked: async (key, checked, by) => answered(await request({ op: "model.checked", key, checked, by }), (why) => refused("store-error", { detail: why })) as CommandOutcome<any>,
    configApply: async (by, dir) => {
      const r = await request({ op: "config.apply", by, ...(dir === undefined ? {} : { dir }) });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as ApplyResult | ApplyRefusal;
    },
    space: async (command, by) => {
      const r = await request({ op: "space.run", command, by }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the space's own process went away (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as JSON;
    },
    bench: { start: (id) => bench("bench.start", id), cancel: (id) => bench("bench.cancel", id), status: (id) => bench("bench.status", id), about: benchAbout, compare: benchCompare, moveOn: benchMoveOn },
    featureState: async (feature) => {
      const r = await request({ op: "feature.state", feature });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as WalkView;
    },
    featureNext: async (feature, after) => {
      const r = await request({ op: "feature.next", feature, ...(after !== undefined ? { after } : {}) }, 0);
      if ("lost" in r) throw new ChannelError("outcome-unknown", `the owner went away while waiting (${r.lost})`);
      if (!r.ok) throw new ChannelError(/closing/.test(r.error) ? "outcome-unknown" : "bad-request", r.error);
      return r.result as WalkView;
    },
    ended,
    webDoor: async () => {
      const r = await request({ op: "web.door" });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the owner (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as WebDoor | null;
    },
    ping: async () => {
      const r = await request({ op: "ping" });
      if ("lost" in r || !r.ok) throw new ChannelError("outcome-unknown", "the owner did not answer a ping");
      return r.result as { pong: true; ready: boolean; pid: number };
    },
    ready: async () => {
      const r = await request({ op: "ready" });
      if ("lost" in r || !r.ok) throw new ChannelError("outcome-unknown", "the owner did not answer");
      return (r.result as { ready: boolean }).ready;
    },
    close: () => socket.destroy(),
  };
}

/** Does something answer a ping at this socket? (Used to enrich a refusal; never to take a lock.) */
export async function answers(socketPath: string, timeoutMs = 500): Promise<boolean> {
  try {
    const c = await connect(socketPath, { timeoutMs });
    try {
      await c.ping();
      return true;
    } finally {
      c.close();
    }
  } catch {
    return false;
  }
}
