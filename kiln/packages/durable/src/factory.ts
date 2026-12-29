// The factory: one store, one owner, the gate contract and the task kinds on top of the seam (seam-api.md). `openFactory` takes the ONE owner lock, opens the store through the
// library façade (which guards the version before anything resumes, FR-047), registers every task kind, resumes, and reports ready.
import { buildKind } from "./tasks/build-task.ts";
import { goOn, stopOf, type StopView, type Way } from "./walk/stop.ts";
import { mergeAct, mergeOf, type MergeAct, type MergeView } from "./walk/merge.ts";
import { readDraft, saveDraft, type DraftsApi } from "./gate/answers.ts";
import { runConceptCommand } from "./concept/commands.ts";
import { answers } from "./channel/client.ts";
import { channelSocketPath } from "./channel/path.ts";
import { startChannel } from "./channel/server.ts";
import { applyThrough, treeAt, type ApplyRefusal, type ApplyResult } from "./record/config-apply.ts";
import { recordModelCheck } from "./record/model-check.ts";
import { makeCommandApi, runCommand } from "./commands.ts";
import { openGate } from "./gate/open.ts";
import { submitMove } from "./gate/move.ts";
import { gateState } from "./gate/state.ts";
import { Slots } from "./gate/slots.ts";
import { RiskySlots } from "./tasks/risky-slots.ts";
import { gateKinds } from "./gate/tasks.ts";
import { makeTaskApi, shellKinds } from "./tasks/index.ts";
import { unitKind } from "./tasks/unit.ts";
import { NO_HOOKS, type Hooks } from "./hooks.ts";
import { inspectStore } from "./inspect.ts";
import { openStore } from "./library/open.ts";
import { INSTALLED_LIBRARY_VERSION } from "./library/version.ts";
import { STORE_CONTRACT } from "./store-version.ts";
import { appendEvent } from "./record/append.ts";
import { acquireLock } from "./owner-lock.ts";
import type { Services } from "./services.ts";
import type { Report, Store, TaskKind } from "./store.ts";
import { Watch } from "./walk/watch.ts";
import { Teller } from "./walk/meet.ts";
import { Pairs } from "./walk/pairs.ts";
import { meetAct, Waits, type MeetAct } from "./walk/wait.ts";
import { Backbone } from "./record/backbone.ts";
import type { Consumer } from "./record/consumer.ts";
import { factoryLogConsumer } from "./record/consumers/factory-log.ts";
import { archiveKind, ensureArchives } from "./record/archive-task.ts";
import { baselineRefreshKind } from "./tasks/baseline-task.ts";
import { pullRequestOpenKind } from "./tasks/pull-request-task.ts";
import { pullRequestReviewKind } from "./tasks/pull-request-review-task.ts";
import { rebaseKind } from "./tasks/rebase-task.ts";
import { askAgain, lookAgainKind } from "./walk/look-again.ts";
import { clarify, clarifyOf, type ClarifyApi } from "./gate/clarify.ts";
import { clarifyKind } from "./gate/clarify-task.ts";
import { proofKind } from "./walk/proof.ts";
import { allowCommands, commandsView, safePointKind, type CommandsView } from "./walk/commands.ts";
import type { CommandSet, LinkHow, RelatedCommand } from "./types.ts";
import { cleanCloneVerifyKind } from "./tasks/clean-clone-task.ts";
import { makeWalkApi, type WalkApi } from "./walk/api.ts";
import { decideProposal } from "./record/proposal.ts";
import { runCorrection, type CorrectionCommand } from "./roadmap/corrections.ts";
import { assembleBrief } from "./walk/full-brief.ts";
import { assembleNeeds } from "./needs/assemble.ts";
import { evidenceCostOfGateId, requestEvidence, type EvidenceCost, type EvidenceRequestResult } from "./gate/evidence.ts";
import { feedAct, type FeedCommand } from "./feed.ts";
import { askOpinion, type PlannerOpinion } from "./gate/opinion.ts";
import { armDelegation, disarmDelegation, type ArmOutcome, type DisarmOutcome } from "./gate/delegation.ts";
import { handOver, type HandOverOutcome } from "./gate/hand-over.ts";
import { decideRisky, type DecideRiskyOutcome } from "./tasks/risky-slots.ts";
import { raiseLimit, spendOf } from "./spend.ts";
import { steer, type SteerOutcome } from "./tasks/steer.ts";
import { stopUnit, type StopUnitOutcome } from "./tasks/stop-unit.ts";
import { setNotifyPrefs } from "./notify.ts";
import { currentRoadmapBrief } from "./roadmap/brief.ts";
import { mayWriteKnowledge, sayRight } from "#record/config/knowledge-rights.ts";
import type { CandidateCommand } from "#contracts/candidate.ts";
import type { RowActCommand, RowActResult } from "./types.ts";
import type { CourseApi, CandidateResult, ReviewApi, SpacePort, BenchPort, BenchRefusal, FiledAnswer, PromotionInfo, BaselineApi, Channel, CharterApi, ConceptsApi, EvidenceApi, FeatureWorkApi, LabelsApi, CleanCloneApi, CodeOwnersApi, CommandApi, CommandOutcome, SpendState, GateApi, HealthApi, Inspection, JSON, Key, LaneApi, NeedsApi, NeedsOrder, NeedsYouItem, PolicyApi, PullRequestApi, RebaseApi, Refusal, RoadmapRowDocData, RoadmapVersionDocData, TaskApi, TeamApi, WorkersApi } from "./types.ts";

/** The repository's own `kiln.config/` — identical resolution to `cli/src/real-workers.ts`'s own `DEFAULT_CONFIG_DIR` (same `packages/<x>/src/` depth). */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
/** r33: every caller before this row ran exactly one, unnamed factory — this name is never written anywhere
 * unless a factory-settings write actually happens (gate0 admission or a later recorded command), so an
 * unchanged caller sees no behavior difference at all. */
const DEFAULT_FACTORY_ID = "default";
/** r23 (research.md R6): the SAME conventional path `knowledge/src/paths.ts`'s own `DEFAULT_FACTORY_VAULT_PATH`
 * resolves — duplicated here rather than imported, the identical precedent `DEFAULT_CONFIG_DIR` above already
 * sets against `cli/src/real-workers.ts` (`durable` cannot import `knowledge`, checks/boundaries.json). */
const DEFAULT_VAULT_PATH = new URL("../../../../knowledge/factory/", import.meta.url).pathname;
/** r24 (research.md R2): the SAME duplication precedent as `DEFAULT_VAULT_PATH` above, for
 * `knowledge/src/paths.ts`'s own `DEFAULT_WORKSHOP_VAULT_PATH`. */
const DEFAULT_WORKSHOP_VAULT_PATH = new URL("../../../../knowledge/workshop/", import.meta.url).pathname;

/** r22 (US2-US6): the roadmap port's own shape — see `FactoryOptions.roadmap`'s comment for why this is a
 * port at all. `shape`/`ask`/`alternative` take the FULL `Factory` because scheduling and waiting on a real
 * planner unit needs `tasks.create`/`tasks.list` (r18's own `schedulePlannerUnit`/`draftFromUnitOutput`
 * mechanism, unmodified) — everything else needs only `commands`/`storeDir`, already in this file's scope. */
export interface RoadmapApi {
  editRow(commands: CommandApi, storeDir: string, rowId: string, patch: { short?: string; deps?: string[]; pinned?: boolean; serves?: string[]; teamSourceId?: string; territory?: string[] }, by: string): Promise<CommandOutcome<{ rowId: string; versionId: string; result: "pass" | "fail" }>>;
  /** Moving, dropping and putting back. Optional, as a port written before it has none. */
  rowAct?(commands: CommandApi, storeDir: string, command: RowActCommand, by: string): Promise<CommandOutcome<RowActResult>>;
  /** r60: optional, as a port written before it has none; the command is then refused. */
  decideRowProposal?(commands: CommandApi, storeDir: string, proposalId: string, decision: "accept" | "decline", by: string): Promise<CommandOutcome<{ proposalId: string; decision: "accept" | "decline"; rowId?: string; versionId?: string; result?: "pass" | "fail" }> | Refusal>;
  /** r35: `configDir`: its roster says who may change a candidate that is not theirs. */
  candidate?(commands: CommandApi, storeDir: string, configDir: string, command: CandidateCommand, by: string): Promise<CommandOutcome<CandidateResult> | Refusal>;
  rows(storeDir: string): Promise<RoadmapRowDocData[]>;
  versions(storeDir: string): Promise<RoadmapVersionDocData[]>;
  diff(a: RoadmapVersionDocData, b: RoadmapVersionDocData): JSON;
  produceVersionAfterProposal(commands: CommandApi, storeDir: string, proposalId: string): Promise<CommandOutcome<{ versionId: string; result: "pass" | "fail" }>>;
  shape(f: Factory, storeDir: string, configDir: string, key: string, model: string, workspace: string, tier: string, sessionId: string): Promise<JSON>;
  ask(f: Factory, storeDir: string, sessionId: string, question: string, args: Record<string, string>, askedBy: string, model?: string, workspace?: string, configDir?: string): Promise<JSON>;
  alternative(f: Factory, storeDir: string, sessionId: string, request: string, requestedBy: string, model: string, workspace: string, tier: string, configDir?: string): Promise<JSON>;
}

/** r23 (research.md R1/R2): the factory wiki port — built from `packages/knowledge` in `cli` (`durable`
 * cannot import `knowledge` directly, checks/boundaries.json). `model` is resolved from `services.policy`
 * BEFORE the call (`entryFor`'s own silent-default to "strongest" for `kind: "keeper"`, research.md R8) — the
 * port itself never re-resolves it, so there is exactly one place a model name for these roles comes from. */
export interface WikiApi {
  /** `storeDir` (r23 T040, a real `kill -9` mid-ingest, manually verified): lets `ingest` open a fresh,
   * offline reader (the SAME pattern `findings` below already uses) to find a PRIOR owner's own
   * `wiki.ingest-started` for this exact source that never got a matching `wiki.ingest-completed` — e.g. the
   * owner crashed mid-conversation. Without this, a retried ingest for the same source refused outright on
   * `addRawSource`'s own already-exists check, permanently stranding the original unit: never finalized,
   * never retriable, the model's real work silently lost. */
  /** r24 (research.md R2/R13): `vault` is an explicit discriminator, never inferred by comparing `vaultPath`
   * against a known constant — the SAME call signature serves a test's own tmp-dir vault just as well as the
   * real `knowledge/factory/`/`knowledge/workshop/` paths. Only `ingest`/`revert` use it today (to also commit
   * `wiki.workshop-updated`, data-model.md §7) — `query`/`lint` carry it for symmetry and future use. */
  ingest(f: Factory, vaultPath: string, storeDir: string, model: string | null, sourceSlug: string, sourceContent: string, focus: string | undefined, by: string, vault: "factory" | "workshop", promotion?: PromotionInfo): Promise<JSON>;
  /** r56 (R4): an answer that a person files as a page. The question was asked in a private session, and only the page comes here. */
  file(f: Factory, vaultPath: string, answer: FiledAnswer, by: string, vault: "factory" | "workshop"): Promise<JSON>;
  lint(f: Factory, vaultPath: string, model: string | null, by: string, vault: "factory" | "workshop", storeDir?: string): Promise<JSON>;
  findings(storeDir: string): Promise<JSON>;
  resolveFinding(f: Factory, findingId: string, resolvedBy: string): Promise<JSON>;
  /** Sets the link of a finding right, or takes that back. Optional, as `maturity` is. */
  link?(f: Factory, vaultPath: string, storeDir: string, findingId: string, how: LinkHow, by: string, vault: "factory" | "workshop"): Promise<JSON>;
  /** r64: relations between pages, and a look through a whole base for new ones. Both bases are given: a page of the factory may belong with one of the workshop. */
  related?(f: Factory, vaults: { factory: string; workshop: string }, storeDir: string, /** As the settings have it at the moment it is asked: a look runs for long. */ model: () => string | null, key: string, command: RelatedCommand, by: string, vault: "factory" | "workshop"): Promise<JSON>;
  /** `links`: where the relations of these pages are kept, which go with them. */
  revert(f: Factory, vaultPath: string, ingestUnit: string, by: string, vault: "factory" | "workshop", digest?: string, links?: { vaults: { factory: string; workshop: string }; storeDir: string }): Promise<JSON>;
  /** r34 (FR-062): a person says how settled a page is. Optional: a port written before it has none, and the command is then refused. */
  maturity?(f: Factory, vaultPath: string, page: string, to: string, checkedAgainst: string | undefined, by: string, vault: "factory" | "workshop"): Promise<JSON>;
  /** r24 T044-T046 (contracts/drift-and-learnings.md §Learnings.4): the ONE place a page ever crosses from a
   * factory vault to the workshop vault — always `factoryVaultPath` → `workshopVaultPath`, never the other
   * direction, so (unlike `ingest`/`query`/`lint`/`revert` above) there is no `vault` discriminator to pass. */
  proposeLearning(f: Factory, factoryVaultPath: string, workshopVaultPath: string, storeDir: string, model: string | null, learningId: string, by: string): Promise<JSON>;
}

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
  /** r27 (research.md R4): the health port, implemented in packages/server, injected here (durable cannot import server) — absent means a broken-guarantee report from inside `lane`/`workers` is simply never recorded. */
  health?: HealthApi;
  /** r69: where the course of each step is written. */
  courses?: CourseApi;
  /** r45 (FR-010): the review port, implemented in packages/cli. */
  review?: ReviewApi;
  /** r20 US6: the policy port (BRIEF-6), implemented in packages/cli from the SAME kiln.config/ `createRealWorkers` already validated, injected here (durable cannot import workers/config-roster.ts). */
  policy?: PolicyApi;
  /** r38 (data-model.md §9): the team port — unlike `roadmap`/`wiki` below, this one is threaded straight
   * onto `services.team` (see `services.ts`'s own comment), since `full-brief.ts`'s gate0 branch needs it
   * with only `Services` in scope. */
  team?: TeamApi;
  /** r31 (BROWN-2, research.md R2): the baseline-inventory port, implemented in packages/cli from packages/scan's
   * own `buildBuildAndTest`, injected here (durable cannot import scan) — threaded onto `services.baseline`
   * the same way `team` above is, since `walk/walk.ts`'s own gate0 admission branch needs it with only
   * `Services` in scope. */
  baseline?: BaselineApi;
  /** r31 (BROWN-5, research.md R3): the pull-request port, implemented in packages/cli from packages/workshop's
   * own `pull-request.ts`, injected here (durable cannot import workshop) — threaded onto `services.pullRequest`
   * the same way `baseline`/`team` above are. */
  pullRequest?: PullRequestApi;
  /** r31 (BROWN-8, research.md R4): the rebase port, implemented in packages/server from packages/workshop's
   * own `rebase.ts`, injected here (durable cannot import workshop) — threaded onto `services.rebase` the
   * same way `pullRequest` above is. */
  rebase?: RebaseApi;
  /** r31 (BROWN-5, FR-021, research.md R4): the raw CODEOWNERS text, injected here (durable cannot import
   * scan) — threaded onto `services.codeOwners` the same way `rebase` above is. */
  codeOwners?: CodeOwnersApi;
  /** r29: the charter reader, threaded onto `services.charter` the same way `codeOwners` above is. */
  charter?: CharterApi;
  /** r34: see `Services.labels`. */
  labels?: LabelsApi;
  /** r60: see `Services.concepts`. */
  concepts?: ConceptsApi;
  /** r35: see `Services.evidence`. */
  evidence?: EvidenceApi;
  /** r63: see `Services.work`. */
  work?: FeatureWorkApi;
  /** r29: the clean-clone runner, threaded onto `services.cleanClone` the same way. */
  cleanClone?: CleanCloneApi;
  /** r22 US1: `kiln.config/`'s own directory — defaults to the repo-relative resolution below when omitted (tests pass a tmp dir). */
  configDir?: string;
  /** r33 (data-model.md §3, research.md R2): the name this running `kiln owner` process's own factory is
   * registered under — `kiln.config/factories/<name>.yaml`'s own `<name>`, and the `factory` field on every
   * `model.request-settled` event. One owner process is one factory (never multi-factory, unchanged); the
   * workshop-level registry (`packages/workshop/src/registry.ts`) is a DIFFERENT, host-level concept this
   * field does not reach into — a caller passes the SAME name it registered there, by convention, not by
   * import (durable cannot import workshop). Defaults to `"default"` for every existing single-factory caller
   * that passes nothing (every test and fixture before this row). */
  factoryId?: string;
  /** r22 (US2-US6, research.md R3): the roadmap port, implemented in `packages/cli` from `director`'s own
   * roadmap functions, injected here — `durable` cannot import `director` (checks/boundaries.json; it needs
   * `checkDraft`). Each method is handed exactly what `factory.ts` already has (`commands`, `opts.store`,
   * `services.configDir`, or the fully-built `factory` object itself for the three that must schedule and
   * wait on a real `kiln.unit`) — never a captured reference the port builds for itself. */
  roadmap?: RoadmapApi;
  /** r23 (research.md R1/R6): the factory wiki port, implemented in `packages/cli` from `packages/knowledge`'s
   * own functions, injected here — `durable` cannot import `knowledge` (checks/boundaries.json). `vaultPath`
   * defaults to `knowledge/src/paths.ts`'s own fixed, conventional path when omitted (tests pass a tmp dir). */
  wiki?: WikiApi;
  /** r34: private sessions (see `BenchPort`), implemented in `packages/bench`. Absent means `bench` is refused. */
  bench?: BenchPort;
  /** r43: makes this an explore space (see `SpacePort`). */
  space?: SpacePort;
  vaultPath?: string;
  /** r24 (research.md R2): the workshop wiki's own vault path — defaults to `knowledge/src/paths.ts`'s own
   * `DEFAULT_WORKSHOP_VAULT_PATH` when omitted (tests pass a second tmp dir). */
  workshopVaultPath?: string;
  /** How long start-up may take before the owner says it is not ready instead of claiming to be (FR-043). Default 5000 ms. */
  readyTimeoutMs?: number;
  /** TESTS ONLY: overrides the installed library version used by the store-version guard (FR-047). There is no environment variable. */
  installedLibraryVersion?: string;
  /** r36: this is the owner that runs the factory, and not something that opens its record for a moment. Set by `startOwner` alone. */
  owner?: true;
  /** r15: consumers of the record, registered before the backbone starts (or built from the services). Tests register their own; the factory-log projection joins in US3. */
  consumers?: Consumer[] | ((s: Services) => Consumer[]);
}

export interface Factory {
  /** r33 (data-model.md §3): this running process's own factory name (`services.factoryId`, unchanged once open). */
  readonly factoryId: string;
  /** r22 US1: `kiln.config/`'s own directory this factory was opened against (`services.configDir`). */
  readonly configDir: string;
  /** Records what changed in `configDir` with this factory's own writer. While a factory runs this is the only safe way: a second writer beside it makes its next write fail, and it has to be started again. */
  configApply(by: string, dir?: string): Promise<ApplyResult | ApplyRefusal>;
  /** r61: where the process around this factory serves its data. Told to nobody but whoever may open the factory's own socket. */
  serveAt(door: { port: number; secret: string }): void;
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
  /** r39 (PPL-1/HITL-4, research.md R5): the in-workshop hand-over — `kiln team hand-over` reaches this over
   * the channel; the cross-workshop case is `#team/requests.ts`'s own `kind: "hand-over"` instead. */
  handOver(gateId: string, key: Key, from: string, to: string): Promise<HandOverOutcome>;
  /** r21 HITL-1 (contracts/steering.md): a short message to a running work step. */
  steer(unit: number, text: string, by: string): Promise<SteerOutcome>;
  /** r69 (FR-013): a person stops a step, or the command that KILN runs for it. */
  stopUnit(unit: number, by: string): Promise<StopUnitOutcome>;
  /** r63 (FR-050): what a feature has cost, and a person's higher limit for it. */
  spend(feature: string): Promise<SpendState | null>;
  raiseLimit(key: string, feature: string, toUsd: number, by: string): Promise<CommandOutcome<SpendState>>;
  /** r63 (FR-013): what a person writes beside a document, until their move. `read` gives null where a gate has no document. */
  drafts: DraftsApi;
  /** r63 (FR-024): the judge of an open gate looks again, also at what this person has written there and not sent yet. */
  lookAgain(gateId: string, key: Key, by: string): Promise<CommandOutcome<{ role: string }>>;
  /** r65: what a person lets KILN clarify at the Specification gate. */
  clarify: ClarifyApi;
  /** r63 T030: what may be run for this factory, and what came of it at the safe point. */
  commandsOf(feature: string): Promise<CommandsView | null>;
  /** r63 T033: how a feature that stands still goes on, as a person says it. `n` is the number of the stop. */
  goOn(feature: string, key: Key, by: string, n: number, way: Way): Promise<CommandOutcome<{ kind: string }>>;
  /** r66: a person lets a feature wait for another one or ends that, or says of a file that it needs no warning. */
  meetAct(gateId: string | null, key: Key, by: string, act: MeetAct): Promise<CommandOutcome<{ done: string }>>;
  /** Why a feature stands still, and what can be done. */
  stopOf(feature: string): Promise<StopView | null>;
  /** r63 T040: how the way into main stands, and what a person does there. */
  mergeOf(feature: string): Promise<MergeView | null>;
  mergeAct(feature: string, key: Key, by: string, act: MergeAct): Promise<CommandOutcome<{ kind: string }>>;
  /** r63 T030: what KILN may run for this factory, by a person. */
  allowCommands(feature: string, key: Key, by: string, set: CommandSet): Promise<CommandOutcome<{ digest: string; tried: boolean }>>;
  /** r21 HITL-2 (contracts/risky-action-approval.md): a person's allow/refuse of one waiting risky call. */
  decideRisky(unit: number, callId: string, tool: string, decision: "allow" | "refuse", decidedBy: string): Promise<DecideRiskyOutcome>;
  /** r21 WEB-5 (contracts/notifications.md): a person's own per-gate-kind notification preference. */
  setNotifyPrefs(person: string, notifyOn: string[]): Promise<{ status: "applied" }>;
  /** r18 (research R8), exposed in-process for the first time by r22's own `/roadmap/proposal` web route
   * (no prior web route ever needed it) — the SAME `decideProposal` the owner's channel already calls,
   * never a second, independently-derived mechanism. */
  decideProposal(key: Key, draftId: string, proposalId: string, decision: "accepted" | "rejected", decidedBy: string): Promise<CommandOutcome<import("./record/proposal.ts").ProposalDecisionResult>>;
  /** r22 (US1): the current roadmap brief, read directly in-process (never a second, channel-routed copy for the web server — same reasoning as `brief`). `null` when no roadmap port was injected. */
  roadmapBrief(): Promise<import("#record/config/roadmap-brief.ts").RoadmapBrief>;
  /** r22 (US2-US6): read/write the roadmap, read directly in-process by the browser; `kiln roadmap *` reaches the SAME thing over the channel. `null`/empty when no roadmap port was injected (a factory without one). */
  roadmapRows(): Promise<RoadmapRowDocData[]>;
  roadmapVersions(): Promise<RoadmapVersionDocData[]>;
  roadmapDiff(a: RoadmapVersionDocData, b: RoadmapVersionDocData): JSON;
  /** A person moves a planned feature by one place, drops it, or puts it back. */
  rowAct(command: RowActCommand, by: string): Promise<CommandOutcome<RowActResult> | Refusal>;
  editRoadmapRow(rowId: string, patch: { short?: string; deps?: string[]; pinned?: boolean; serves?: string[]; teamSourceId?: string; territory?: string[] }, by: string): Promise<CommandOutcome<{ rowId: string; versionId: string; result: "pass" | "fail" }> | Refusal>;
  produceRoadmapVersionAfterProposal(proposalId: string): Promise<CommandOutcome<{ versionId: string; result: "pass" | "fail" }> | Refusal>;
  decideRowProposal(proposalId: string, decision: "accept" | "decline", by: string): Promise<CommandOutcome<{ proposalId: string; decision: "accept" | "decline"; rowId?: string; versionId?: string; result?: "pass" | "fail" }> | Refusal>;
  candidate(command: CandidateCommand, by: string): Promise<CommandOutcome<CandidateResult> | Refusal>;
  /** r35 (FR-054). */
  correction(command: CorrectionCommand, by: string): Promise<CommandOutcome<{ id: string }>>;
  shapeRoadmap(key: string, model: string, workspace: string, tier: string, sessionId: string): Promise<JSON | Refusal>;
  askRoadmap(sessionId: string, question: string, args: Record<string, string>, askedBy: string, model?: string, workspace?: string): Promise<JSON | Refusal>;
  alternativeRoadmap(sessionId: string, request: string, requestedBy: string, model: string, workspace: string, tier: string): Promise<JSON | Refusal>;
  /** r23 (research.md R1-R10): the factory wiki, read/written directly in-process; `kiln wiki *` reaches the
   * SAME thing over the channel. `null`/a refusal when no wiki port was injected (a factory without one). */
  wikiIngest(sourceSlug: string, sourceContent: string, focus: string | undefined, by: string, promotion?: PromotionInfo): Promise<JSON | Refusal>;
  wikiFile(answer: FiledAnswer, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiLint(by: string): Promise<JSON | Refusal>;
  wikiFindings(): Promise<JSON | Refusal>;
  wikiResolveFinding(findingId: string, resolvedBy: string): Promise<JSON | Refusal>;
  wikiLink(findingId: string, how: LinkHow, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiRelated(key: string, command: RelatedCommand, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  /** r56: `digest` is what the person was shown of it. */
  wikiRevert(ingestUnit: string, by: string, digest?: string): Promise<JSON | Refusal>;
  wikiProposeLearning(learningId: string, by: string): Promise<JSON | Refusal>;
  /** r34: needs the Curator role, like every other edit. */
  wikiMaturity(page: string, to: string, checkedAgainst: string | undefined, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  /** r24 (research.md R2/R13): the SAME `WikiApi` port, called against `knowledge/workshop/` instead of the
   * factory vault — `WikiApi.ingest`/`query`/`lint`/`revert` already take `vaultPath` as their own parameter
   * (r23's own port shape, never changed), so no new port method is needed — only these four new, separately-
   * bound `Factory` methods, mirroring `wikiIngest`/`wikiLint`/`wikiRevert` exactly. */
  wikiWorkshopIngest(sourceSlug: string, sourceContent: string, focus: string | undefined, by: string, promotion?: PromotionInfo): Promise<JSON | Refusal>;
  wikiWorkshopLint(by: string): Promise<JSON | Refusal>;
  wikiWorkshopRevert(ingestUnit: string, by: string, digest?: string): Promise<JSON | Refusal>;
  /** r54: what the Feed asks of a factory, under the key of the choice (`feed.ts`). */
  feedAct(key: Key, command: FeedCommand, by: string): Promise<JSON>;
  /** r34: starts, cancels or reports one private session, by identifier only. Refused when no bench port was injected. */
  readonly bench: BenchPort;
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
  const services: Services = { store: undefined as unknown as Store, hooks, now: opts.now ?? Date.now, slots: new Slots(), riskySlots: new RiskySlots(), ready: false, lane: opts.lane, workers: opts.workers, ...(opts.courses ? { courses: opts.courses } : {}), needs: opts.needs, policy: opts.policy, health: opts.health, review: opts.review, team: opts.team, baseline: opts.baseline, pullRequest: opts.pullRequest, rebase: opts.rebase, codeOwners: opts.codeOwners, charter: opts.charter, labels: opts.labels, concepts: opts.concepts, evidence: opts.evidence, work: opts.work, cleanClone: opts.cleanClone, watch: new Watch(), configDir: opts.configDir ?? DEFAULT_CONFIG_DIR, factoryId: opts.factoryId ?? DEFAULT_FACTORY_ID, storeDir: opts.store };
  const backbone = new Backbone(services);
  services.backbone = backbone;
  let store: Store;
  try {
    store = await openStore({ dir: opts.store, now: services.now, kinds: [...(opts.space ? [unitKind(services)] : builtinKinds(services, opts.store)), ...(typeof opts.tasks === "function" ? opts.tasks(services) : (opts.tasks ?? []))], installedLibraryVersion: opts.installedLibraryVersion, hooks, onAppended: () => backbone.notify() });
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
  // r36 (research R5): before anything goes on that a stop had interrupted, so that the entries before this one are the last signs of life of the time before.
  if (opts.owner) try { await store.commit((tx) => appendEvent(tx, { type: "server.started", subject: "factory", at: services.now(), actor: "system", cause: "start", correlation: null, data: { contract: STORE_CONTRACT, libraryVersion: opts.installedLibraryVersion ?? INSTALLED_LIBRARY_VERSION } })); } catch (e) { await store.close().catch(() => {}); lock.release(); throw e; }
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
  const teller = new Teller(services); services.waits = new Waits(services); services.pairs = new Pairs(services); services.tellBoard = (feature) => teller.now(feature); void readyPromise.then(() => { if (!closed) { teller.begin(); services.waits!.look(); services.pairs!.look(); } }, () => {}); // r66: the board of this machine hears where the features are
  let closed = false;
  let channel: Channel | undefined;
  let door: { factoryId: string; port: number; secret: string } | null = null;
  const gates: GateApi = { open: (key, spec) => openGate(services, key, spec), submit: (gateId, key, move) => submitMove(services, gateId, key, move), state: (gateId) => gateState(services, gateId) };
  const tasks = makeTaskApi(services);
  const walks = makeWalkApi(services, tasks);
  const commands = makeCommandApi(services);
  const roadmapPort = opts.roadmap;
  const noRoadmapPort = { refused: "invalid-move", detail: "no roadmap port is configured for this factory" } as const;
  const wikiPort = opts.wiki;
  const vaultPath = opts.vaultPath ?? DEFAULT_VAULT_PATH;
  const workshopVaultPath = opts.workshopVaultPath ?? DEFAULT_WORKSHOP_VAULT_PATH;
  const noWikiPort = { refused: "invalid-move", detail: "no wiki port is configured for this factory" } as const;
  // r39 (PPL-1, FR-010-015, research.md R4): the SAME `move.ts`/`delegation.ts`-own check, against the
  // Curator role, for the wiki's own real EDIT acts (`ingest` adds content, `revert` undoes it; r56: settling a
  // finding and starting a check too — reading the findings stays unchecked). A no-op when `workshop.yaml` does not
  // exist yet, the SAME "absent degrades to never acting" discipline every other check here documents.
  // r56 (FR-077, KNOW-4): one rule, also for the browser. It says who may, and everybody writes in the workshop's.
  const wikiEditRefusal = (by: string, vault: "factory" | "workshop" = "factory"): { refused: "not-authorized"; detail: string } | null => {
    const right = mayWriteKnowledge(services.configDir, vault, by);
    return right.may ? null : { refused: "not-authorized", detail: sayRight(right) };
  };
  const noBenchPort = async (): Promise<BenchRefusal> => ({ refused: "invalid-move", detail: "no bench port is configured for this factory" });
  const bench: BenchPort = opts.bench ?? { start: noBenchPort, cancel: noBenchPort, status: noBenchPort, about: noBenchPort };
  // r22: named so `serve()`'s channel handlers (built below, but only ever CALLED after this whole object
  // exists) and the in-process methods above can both pass the SAME, fully-constructed `Factory` into the
  // three roadmap-port methods that need to schedule and wait on a real `kiln.unit` (research.md R3) —
  // never a second, partially-built stand-in.
  const factory: Factory = {
    factoryId: services.factoryId,
    configDir: services.configDir,
    serveAt: (at) => { door = { factoryId: services.factoryId, ...at }; },
    configApply: async (by, dir) => (dir !== undefined && treeAt(dir) !== treeAt(services.configDir) ? { refused: [{ code: "config-dir-differs", detail: `this factory runs with ${services.configDir}, not with ${dir}` }] } : applyThrough(services, by)),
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
    handOver: (gateId, key, from, to) => handOver(services, gateId, key, from, to),
    spend: (feature) => spendOf(services, feature),
    raiseLimit: (key, feature, toUsd, by) => raiseLimit(services, key, feature, toUsd, by),
    drafts: { read: (g, by) => readDraft(services, g, by), save: (g, by, item) => saveDraft(services, g, by, item) },
    lookAgain: (g, key, by) => askAgain(services, g, key, by),
    clarify: { of: (g) => clarifyOf(services, g), act: (g, key, by, act) => clarify(services, g, key, by, act) },
    commandsOf: (feature) => commandsView(services, feature),
    meetAct: (gateId, key, by, act) => meetAct(services, gateId, key, by, act), stopOf: (feature) => stopOf(services, feature), mergeOf: (feature) => mergeOf(services, feature), mergeAct: (feature, key, by, act) => mergeAct(services, feature, key, by, act),
    goOn: (feature, key, by, n, way) => goOn(services, feature, key, by, n, way),
    allowCommands: (feature, key, by, set) => allowCommands(services, feature, key, by, set),
    steer: (unit, text, by) => steer(services, unit, text, by),
    stopUnit: (unit, by) => stopUnit(services, unit as never, by),
    decideRisky: (unit, callId, tool, decision, decidedBy) => decideRisky(services, unit, callId, tool, decision, decidedBy),
    setNotifyPrefs: (person, notifyOn) => setNotifyPrefs(services, person, notifyOn),
    decideProposal: (key, draftId, proposalId, decision, decidedBy) => decideProposal(services, key, draftId, proposalId, decision, decidedBy),
    roadmapBrief: () => Promise.resolve(currentRoadmapBrief(services)),
    roadmapRows: () => (roadmapPort ? roadmapPort.rows(opts.store) : Promise.resolve([])),
    roadmapVersions: () => (roadmapPort ? roadmapPort.versions(opts.store) : Promise.resolve([])),
    roadmapDiff: (a, b) => (roadmapPort ? roadmapPort.diff(a, b) : ([] as unknown as JSON)),
    rowAct: (command, by) => (roadmapPort?.rowAct ? roadmapPort.rowAct(commands, opts.store, command, by) : Promise.resolve(noRoadmapPort)),
    editRoadmapRow: (rowId, patch, by) => (roadmapPort ? roadmapPort.editRow(commands, opts.store, rowId, patch, by) : Promise.resolve(noRoadmapPort)),
    produceRoadmapVersionAfterProposal: (proposalId) => (roadmapPort ? roadmapPort.produceVersionAfterProposal(commands, opts.store, proposalId) : Promise.resolve(noRoadmapPort)),
    decideRowProposal: (id, decision, by) => (roadmapPort?.decideRowProposal ? roadmapPort.decideRowProposal(commands, opts.store, id, decision, by) : Promise.resolve(noRoadmapPort)),
    correction: (command, by) => runCorrection(commands, services.store, command, by),
    candidate: (command, by) => (roadmapPort?.candidate ? roadmapPort.candidate(commands, opts.store, services.configDir, command, by) : Promise.resolve(noRoadmapPort)),
    shapeRoadmap: (key, model, workspace, tier, sessionId) => (roadmapPort ? roadmapPort.shape(factory, opts.store, services.configDir, key, model, workspace, tier, sessionId) : Promise.resolve(noRoadmapPort)),
    askRoadmap: (sessionId, question, args, askedBy, model, workspace) => (roadmapPort ? roadmapPort.ask(factory, opts.store, sessionId, question, args, askedBy, model, workspace, services.configDir) : Promise.resolve(noRoadmapPort)),
    alternativeRoadmap: (sessionId, request, requestedBy, model, workspace, tier) => (roadmapPort ? roadmapPort.alternative(factory, opts.store, sessionId, request, requestedBy, model, workspace, tier, services.configDir) : Promise.resolve(noRoadmapPort)),
    wikiIngest: (sourceSlug, sourceContent, focus, by, promotion) => {
      const refusal = wikiEditRefusal(by);
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.ingest(factory, vaultPath, opts.store, services.policy?.resolveModelFor("keeper") ?? null, sourceSlug, sourceContent, focus, by, "factory", promotion) : Promise.resolve(noWikiPort);
    },
    wikiFile: (answer, by, vault) => {
      const refusal = wikiEditRefusal(by, vault);
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.file(factory, vault === "workshop" ? workshopVaultPath : vaultPath, answer, by, vault) : Promise.resolve(noWikiPort);
    },
    wikiLint: (by) => {
      const refusal = wikiEditRefusal(by, "factory");
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.lint(factory, vaultPath, services.policy?.resolveModelFor("wiki-lint") ?? null, by, "factory", opts.store) : Promise.resolve(noWikiPort);
    },
    wikiFindings: () => (wikiPort ? wikiPort.findings(opts.store) : Promise.resolve(noWikiPort)),
    wikiResolveFinding: (findingId, resolvedBy) => {
      const refusal = wikiEditRefusal(resolvedBy);
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.resolveFinding(factory, findingId, resolvedBy) : Promise.resolve(noWikiPort);
    },
    wikiLink: (findingId, how, by, vault) => {
      const refusal = wikiEditRefusal(by, vault);
      if (refusal) return Promise.resolve(refusal);
      return wikiPort?.link ? wikiPort.link(factory, vault === "workshop" ? workshopVaultPath : vaultPath, opts.store, findingId, how, by, vault) : Promise.resolve(noWikiPort);
    },
    wikiRelated: (key, command, by, vault) => {
      const refusal = wikiEditRefusal(by, vault);
      if (refusal) return Promise.resolve(refusal);
      return wikiPort?.related ? wikiPort.related(factory, { factory: vaultPath, workshop: workshopVaultPath }, opts.store, () => services.policy?.resolveModelFor("page-linker") ?? null, key, command, by, vault) : Promise.resolve(noWikiPort);
    },
    wikiRevert: (ingestUnit, by, digest) => {
      const refusal = wikiEditRefusal(by);
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.revert(factory, vaultPath, ingestUnit, by, "factory", digest, { vaults: { factory: vaultPath, workshop: workshopVaultPath }, storeDir: opts.store }) : Promise.resolve(noWikiPort);
    },
    wikiMaturity: (page, to, checkedAgainst, by, vault) => {
      const refusal = wikiEditRefusal(by, vault);
      if (refusal) return Promise.resolve(refusal);
      return wikiPort?.maturity ? wikiPort.maturity(factory, vault === "workshop" ? workshopVaultPath : vaultPath, page, to, checkedAgainst, by, vault) : Promise.resolve(noWikiPort);
    },
    wikiProposeLearning: (learningId, by) => {
      const refusal = wikiEditRefusal(by, "workshop"); // it is the workshop's knowledge that gets a page
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.proposeLearning(factory, vaultPath, workshopVaultPath, opts.store, services.policy?.resolveModelFor("keeper") ?? null, learningId, by) : Promise.resolve(noWikiPort);
    },
    wikiWorkshopIngest: (sourceSlug, sourceContent, focus, by, promotion) => {
      const refusal = wikiEditRefusal(by, "workshop");
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.ingest(factory, workshopVaultPath, opts.store, services.policy?.resolveModelFor("keeper") ?? null, sourceSlug, sourceContent, focus, by, "workshop", promotion) : Promise.resolve(noWikiPort);
    },
    wikiWorkshopLint: (by) => {
      const refusal = wikiEditRefusal(by, "workshop");
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.lint(factory, workshopVaultPath, services.policy?.resolveModelFor("wiki-lint") ?? null, by, "workshop", opts.store) : Promise.resolve(noWikiPort);
    },
    wikiWorkshopRevert: (ingestUnit, by, digest) => {
      const refusal = wikiEditRefusal(by, "workshop");
      if (refusal) return Promise.resolve(refusal);
      return wikiPort ? wikiPort.revert(factory, workshopVaultPath, ingestUnit, by, "workshop", digest, { vaults: { factory: vaultPath, workshop: workshopVaultPath }, storeDir: opts.store }) : Promise.resolve(noWikiPort);
    },
    feedAct: async (key, command, by) => (await feedAct(services, key, command, by)) as JSON,
    bench,
    commands,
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
        handOver: (gateId, key, from, to) => handOver(services, gateId, key, from, to),
        raiseLimit: (key, feature, toUsd, by) => raiseLimit(services, key, feature, toUsd, by),
        drafts: { read: (g, by) => readDraft(services, g, by), save: (g, by, item) => saveDraft(services, g, by, item) },
        lookAgain: (g, key, by) => askAgain(services, g, key, by), clarify: factory.clarify,
        commandsOf: (feature) => commandsView(services, feature),
        goOn: (feature, key, by, n, way) => goOn(services, feature, key, by, n, way),
        meetAct: (gateId, key, by, act) => meetAct(services, gateId, key, by, act), stopOf: (feature) => stopOf(services, feature), mergeOf: (feature) => mergeOf(services, feature), mergeAct: (feature, key, by, act) => mergeAct(services, feature, key, by, act),
        allowCommands: (feature, key, by, set) => allowCommands(services, feature, key, by, set),
        steer: (unit, text, by) => steer(services, unit, text, by),
        stopUnit: (unit, by) => stopUnit(services, unit as never, by),
        decideRisky: (unit, callId, tool, decision, decidedBy) => decideRisky(services, unit, callId, tool, decision, decidedBy),
        setNotifyPrefs: (person, notifyOn) => setNotifyPrefs(services, person, notifyOn),
        rowAct: factory.rowAct, editRoadmapRow: factory.editRoadmapRow,
        roadmapRows: factory.roadmapRows,
        roadmapVersions: factory.roadmapVersions,
        roadmapDiff: factory.roadmapDiff,
        produceRoadmapVersionAfterProposal: factory.produceRoadmapVersionAfterProposal,
        decideRowProposal: factory.decideRowProposal,
        candidate: factory.candidate,
        correction: factory.correction,
        shapeRoadmap: factory.shapeRoadmap,
        askRoadmap: factory.askRoadmap,
        alternativeRoadmap: factory.alternativeRoadmap,
        wikiIngest: factory.wikiIngest,
        wikiFile: factory.wikiFile,
        wikiLint: factory.wikiLint,
        wikiFindings: factory.wikiFindings,
        wikiResolveFinding: factory.wikiResolveFinding,
        wikiLink: factory.wikiLink,
        wikiRelated: factory.wikiRelated,
        wikiRevert: factory.wikiRevert,
        wikiProposeLearning: factory.wikiProposeLearning,
        wikiMaturity: factory.wikiMaturity,
        wikiWorkshopIngest: factory.wikiWorkshopIngest,
        wikiWorkshopLint: factory.wikiWorkshopLint,
        wikiWorkshopRevert: factory.wikiWorkshopRevert,
        feedAct: factory.feedAct,
        bench,
        ...(opts.space ? { space: opts.space } : {}),
        conceptRecord: (key, command, by) => runConceptCommand(commands, key, command, by),
        configApply: (by, dir) => factory.configApply(by, dir),
        modelChecked: (key, checked, by) => recordModelCheck((k, kind, request, effect, actor) => runCommand(services, k, kind, request, effect, actor), key, checked, by),
        webDoor: () => door,
      });
      return channel;
    },
    inspect: (gateId?: string) => inspectStore(opts.store, gateId),
    close: async () => {
      if (closed) return;
      closed = true;
      await backbone.stop(); // consumers stop first; one stuck in its own code is not waited for
      await services.waits!.end();
      await services.pairs!.end();
      await teller.end();
      services.watch.close(); // a waiting `feature next` is released with an error: the client sees a lost connection and retries
      try {
        await channel?.close();
        await store.close();
      } finally {
        lock.release();
      }
    },
  };
  return factory;
}

/** The task kinds the durable core itself provides (filled in as they are built). */
function builtinKinds(services: Services, dir: string): TaskKind<any, any, any>[] {
  return [...gateKinds(services), ...shellKinds(services), archiveKind(services, dir), baselineRefreshKind(services), cleanCloneVerifyKind(services), lookAgainKind(services), clarifyKind(services), safePointKind(services), buildKind(services), proofKind(services), pullRequestOpenKind(services), pullRequestReviewKind(services), rebaseKind(services)];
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
