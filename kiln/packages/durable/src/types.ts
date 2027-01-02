// The contract's types, in KILN's own terms (specs/011-durable-core-gate-contract/contracts/{gate-contract,seam-api}.md, data-model.md §2–§5).
// NOTHING in this file imports the library or names it: the contract outlives the library's API (CORE-1, SC-010). Types and pure functions only.
import type { CourseLine, NoteCourse } from "#contracts/course.ts";
import type { OnBoard } from "#contracts/meetings.ts";
import type { FlowVersion, GateKey, MoveKind } from "#contracts/moves.ts";
import type { FlowDefinition, Target } from "#contracts/flow/types.ts";
import type { FindingBasis } from "#contracts/tools.ts";
import type { CandidateState } from "#contracts/candidate.ts";
import type { DraftCheckResult } from "#contracts/director/draft.ts";

/** An idempotency key: the identity of ONE submission of a command or a move (≤ 200 chars). */
export type Key = string;
/** A gate id, supplied by the caller and deterministic: `gate:<feature>:<gateKey>:<round>`. */
export type GateId = string;
/** A task's id: opaque to KILN (today the library mints numbers). Never parsed, never built — only stored and passed back. */
export type TaskId = number;
/** JSON only: what documents and checkpoints hold. */
export type JSON = null | boolean | number | string | JSON[] | { [k: string]: JSON };

export const KEY_MAX = 200;
export const GATE_ID_PATTERN = /^[a-z0-9][a-z0-9:._-]{0,159}$/;

// ── a gate ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface GateSpec {
  gateId: GateId;
  gateKey: GateKey;
  /** `"v1"`/`"v2"` for a built-in flow, or (r26) a `kiln.config/flows/<name>.yaml` file's own stem for a
   * custom one — resolved against `Services.configDir` by `gate/flow.ts`'s `vocabularyOf`/`noteRequiredOf`. */
  flow: FlowVersion | string;
  /** The brief AS IT WILL BE SHOWN — opaque JSON to this row. */
  brief: JSON;
  /** Who opens it: a task id, or "factory". Becomes the actor of `gate.opened`. */
  openedBy: string;
  /** r14: the places a `reject` made at this gate may name besides its own gate (the engine's `targetsOf`, supplied by the walk). Stored once, like the vocabulary. */
  returnsTo?: Target[];
  /** r14: opens the gate AS A GATE OF A WALK — in the same commit the feature's `kiln.walk` document records it as the open gate, and the opening is refused while a feature-level move is pending. */
  walk?: { feature: string };
  /** r26 (FLOW-6, done-right follow-up pass): when given, `openGate` derives this gate's vocabulary/note-
   * required directly from THIS already-resolved flow (`gate/flow.ts`'s `vocabularyFromFlow`/
   * `noteRequiredFromFlow`) instead of re-resolving `flow` by name against the live `kiln.config/` tree —
   * `walk.ts`'s `admit`/`open` pass their own pinned flow (post-admission), so an admitted feature's gates
   * keep opening correctly even after the underlying gate/flow file is later edited or deleted. Absent for
   * every caller that only has a flow NAME (gate0's own non-walk open in `tasks/roadmap.ts`, a direct
   * `GateApi.open` call) — the existing live, name-based lookup is unchanged for those. */
  knownFlow?: FlowDefinition;
}
/** The one document written when a gate opens (`kiln.gate`) — never changed afterwards. */
export interface GateDocument {
  gateId: GateId;
  gateKey: GateKey;
  flow: FlowVersion | string;
  /** The move kinds the flow allows at this gate AS OF OPENING. */
  vocabulary: MoveKind[];
  /** r14: the kinds of that vocabulary that need a note (GATE-5), as of opening. Absent in a gate opened by r13: read as none. */
  noteRequired: MoveKind[];
  /** r14: the targets a reject may name (see GateSpec.returnsTo). Absent in a gate opened by r13: read as none. */
  returnsTo: Target[];
  briefRef: string;
  openedBy: string;
  openedAt: number;
  /** The command key that opened it: a second key for the same gate id is a `key-conflict` naming this one. */
  openKey: Key;
}
/** The Roadmap gate's admission decisions (r14, research R5): carried by an `approve` at gate0 and nowhere else. */
export interface Admit {
  /** Interface gates the person requires even where their rule is false (EXP-3). */
  require?: GateKey[];
  /** True = ignore the triage proposal (Concept and Architecture are crossed). */
  overrideTriage?: boolean;
  /** Verification's automatic fix rounds, 0–3 (GATE-6). Absent = the flow's default. */
  fixRounds?: 0 | 1 | 2 | 3;
  /** r33 (data-model.md §3, research.md R2): the factory's own profile/egress/budget/tierOverrides, fixed at
   * admission — written into `kiln.config/factories/<name>.yaml` and checked before the move itself commits
   * (move.ts's own `applyFactorySettings`), never after. Each field's own shape is `record`'s to validate
   * (`durable` only carries it through); `unknown` here, same discipline `require`'s own `GateKey[]` aside. */
  factorySettings?: { profile?: unknown; egress?: unknown; budget?: unknown; tierOverrides?: unknown };
  /** r63 (FR-001): only at the factory's own Roadmap gate, and needed there: the row that begins now, as the person read it. */
  row?: string;
  /** r63 (FR-050): the most that this feature may spend on models elsewhere, in dollars. */
  limitUsd?: number;
}
/** r63 (FR-001 to FR-005): what beginning a feature and working on it needs from outside this layer. Absent: approving the factory's own Roadmap gate ends that gate and nothing else, as before. */
export interface FeatureWorkApi {
  /** Which model each role has now, and what is missing before a feature could begin, in words. It changes nothing. */
  start(): Promise<FeatureStart>;
  /** The copy of the project with its branch. Asked again after a crash, it gives the same one. */
  begin(feature: string, title: string): Promise<FeatureCopy>;
  /** Which of these documents are in the copy, and the command of Spec Kit with its scripts already run. */
  prepare(copy: FeatureCopy, o: { documents: string[]; command?: "specify" | "plan" | "tasks" | "clarify"; words: string }): Promise<FeatureMaterial>;
  /** These files of the copy, never through a link; one that is not there is left out. Of a very long one only the beginning. Absent (tests of the walk alone): documents are not looked at. */
  read?(copy: FeatureCopy, paths: string[]): Promise<{ path: string; digest: string; text: string }[]>;
  /** The Markdown documents that the project has already and that a writer may bring up to date. `was`: only of one that is changed and in no commit yet, what the last commit has. */
  papers?(copy: FeatureCopy): Promise<{ path: string; was?: string }[]>;
  /** The pages of the knowledge base that have most to do with these words, the likeliest first. What is restricted is left out when `model` runs elsewhere. None, when they cannot be read: a feature never waits for them. */
  known?(feature: string, words: string, model: string): Promise<KnownPage[]>;
  /** Where the rules of the project stand: files, and folders with a slash at the end. Only those that are there. */
  rules?(copy: FeatureCopy): Promise<string[]>;
  /** The names of the files in a folder of the copy, sorted. None where there is no such folder. */
  list?(copy: FeatureCopy, folder: string): Promise<string[]>;
  /** Puts these documents into the copy as they are given here, never through a link. Done again it changes nothing. */
  /** One commit on the feature's branch with what was approved: the folder of its documents. Asked again with the same step, it gives the same commit. */
  commit?(copy: FeatureCopy, o: { feature: string; title: string; gate: string; step: string; /** Documents of the project that go in too, by path. */ besides?: string[]; /** Files and folders in the feature's folder that belong to a later gate, and stay out of it. */ without?: string[] }): Promise<{ commit: string; made: boolean; /** All that it holds, also what no gate showed. */ files?: string[] }>;
  /** r63 T030: what may be run for this project. */
  commands?(copy: FeatureCopy): Promise<CommandsNow>;
  /** Keeps what a person allowed, on this machine. It throws in words when it may not be. */
  allow?(copy: FeatureCopy, set: CommandSet, by: string): Promise<void>;
  /** Runs one command, contained. Only a text that is allowed at this moment; any other throws. */
  run?(copy: FeatureCopy, o: { kind: CommandRun["kind"]; text: string; signal?: AbortSignal; /** r69: what it says, as it says it. */ said?: (piece: string) => void }): Promise<CommandRun>;
  write?(copy: FeatureCopy, files: { path: string; text: string }[]): Promise<void>;
  /** r63 T032: one commit with what this step changed, once for each step. Of the changed files only those that `files` names go in (null: all but the feature's documents); every other is put back and named. */
  commitTask?(copy: FeatureCopy, o: { feature: string; subject: string; body: string; step: string; /** Steps whose work waited for this one. */ also: string[]; files: string[] | null; /** Tasks that are finished with it. Their boxes in `tasks.md` get a tick in the same commit; that file is not named in the answer. */ ticks?: string[] }): Promise<{ commit: string; made: boolean; files: string[]; putBack: string[] }>;
  /** Which of these steps the branch has a commit of. */
  taskCommits?(copy: FeatureCopy, steps: string[]): Promise<Record<string, string>>;
  /** Where the branch stands, and which files the feature changed since a commit (null: none are asked for). Once the main branch was brought in, they are counted from there, so that its files are not the feature's; with `exactly` always from that commit. */
  since?(copy: FeatureCopy, from: string | null, exactly?: true): Promise<{ head: string; files: string[] }>;
  /** Files of tests that the project had before the feature, and that the feature changed or removed, with their old and new lines. KILN knows them by their names. Of a long one, or of many, only the beginning is given, and that is said. */
  oldTests?(copy: FeatureCopy): Promise<OldTest[]>;
  /** The files of the copy that are changed and in no commit. And these as they are in the commit: a new one is taken away. */
  loose?(copy: FeatureCopy): Promise<string[]>;
  putBack?(copy: FeatureCopy, paths: string[]): Promise<void>;
  /** Puts back what is changed and is not among these files, before the commands say whether the task is right. They would else judge what is not committed. */
  keepOnly?(copy: FeatureCopy, files: string[]): Promise<string[]>;
  /** The branch goes back to this commit. All that was there, also what was not committed, stays readable under a name of its own. */
  setAside?(copy: FeatureCopy, o: { to: string; name: string; /** It is on the code host: a new commit takes the work back, and nothing is pushed by force. */ published?: boolean }): Promise<void>;
  /** r63 T038 to T041: the way of the finished branch to the code host and into main. Absent (tests of the walk alone): approving at Merge ends the feature, as before. */
  host?: FeatureHostApi;
  /** r65 (R8): which model would ask what is unclear in this copy's specification: another than `wrote`, if the settings allow one. Looked up each time. */
  clarifier?(copy: FeatureCopy, wrote: string | null): Promise<ClarifierLook>;
  /** r66: the other features of this project on this machine. */
  others?: OthersApi;
  /** r66 (FR-009, FR-010, research R5, R6): this feature and others in one place of their own. Absent: nothing is tried. */
  together?: TogetherApi;
  /** r63 T033: the models that a step could work with instead, under the rules of this factory. */
  modelsFor?(role: string): Promise<{ id: string; tier: string; where: string }[]>;
}
/** r66: what other features of this machine do in the same project. Absent, or while the board cannot be read: the gates say that nothing is known. */
export type TellRow = Omit<OnBoard, "store" | "factory" | "project" | "projectName" | "repo" | "waitsFor">;
export interface OthersApi {
  /** This factory's rows on the board. `all`: these are all that it has. */
  tell(rows: TellRow[], all?: boolean): Promise<void>;
  /** All features of this project, this factory's own too, and the files and folders of it that need no warning. */
  see(): Promise<{ store: string; factory: string; project: string; projectName: string; all: OnBoard[]; quiet: string[] }>;
  wait(feature: string, other: { store: string; feature: string }): Promise<"done" | "unknown" | "over" | { circle: OnBoard[] }>;
  unwait(feature: string): Promise<void>;
  /** Ends when another process has changed the board, or with the signal. */
  changed(signal: AbortSignal): Promise<void>;
  quiet(path: string, on: boolean, by: string): Promise<void>;
  /** What came of a trial, for the other feature too. */
  found(feature: string, trial: PairTrial): Promise<void>;
  /** What other features found together with this one, the newest first. */
  foundBy(feature: string): Promise<{ by: { store: string; feature: string }; trial: PairTrial }[]>;
}
/** What came of one trial. `why`: a part of a sentence, for "not tried". */
export type TrialEnd = Pick<PairTrial, "files" | "command" | "says" | "why"> & { state: Exclude<PairState, "waits" | "runs">; ms: number; places?: { name: string; by: "this" | "other"; at: { file: string; line: number }; gone: boolean; used: { file: string; line: number } }[] };
export interface TogetherSide { repo: string; head: string; title: string | null }
export interface TogetherApi {
  /** Main, as this machine knows it. */
  main(copy: FeatureCopy): Promise<string>;
  /** One after another on this machine: `began` is called when it is this one's turn. `red`: commands that fail for this feature alone. With the signal it throws, and leaves nothing behind. */
  try(copy: FeatureCopy, x: { head: string; main: string; others: TogetherSide[]; red: string[]; signal: AbortSignal; began(): void }): Promise<TrialEnd>;
}
/** `lines`: as in a diff. Null: it is no text, or there was no room for it. */
export interface OldTest { path: string; gone?: true; lines: string | null; cut?: true }
/** Where something stands that must not leave this machine. Never what it is. */
export interface PrivatePlace { id: string; kind: "key" | "path"; where: "text" | "message" | "file"; commit?: string; subject?: string; file?: string; line: number }
export type MergeWay = "merge" | "squash" | "rebase";
export interface HostCheck { name: string; state: "passed" | "failed" | "running" | "skipped"; url: string | null; ms: number | null }
export interface HostRemark { id: string; by: string; text: string; at: number | null; file?: string; line?: number }
/** What the code host says of the pull request. */
export interface HostState { number: number; url: string; state: "open" | "merged" | "closed"; draft: boolean; head: string; checks: HostCheck[]; reviews: { by: string; state: "approved" | "asks-for-changes" | "commented"; at: number | null }[]; remarks: HostRemark[]; conflicts: boolean | null; /** What keeps it from being merged, in words. What cannot be read counts too. */ missing: string[]; ways: MergeWay[]; merged?: { by: string; at: number | null; commit: string | null } }
export interface MainNow { commit: string; name: string; /** Commits that the branch does not have. */ ahead: number; conflicts: string[]; asked: boolean | null }
/** With `git` and `gh`, in the person's own name (workshop/src/publish.ts). An error has a `kind`, so that a page can say what helps. */
export interface FeatureHostApi {
  /** Null: the project is kept nowhere else. */
  place(copy: FeatureCopy): Promise<{ name: string; repo: string | null } | null>;
  sends(copy: FeatureCopy): Promise<{ commit: string; subject: string; ofFeature: boolean }[]>;
  search(copy: FeatureCopy, o: { title: string; text: string }): Promise<{ found: PrivatePlace[]; more: boolean; commits: number }>;
  push(copy: FeatureCopy, commit: string): Promise<void>;
  open(copy: FeatureCopy, o: { title: string; text: string; number?: number }): Promise<{ number: number; url: string; made: boolean }>;
  state(copy: FeatureCopy, number: number): Promise<HostState>;
  theirs(copy: FeatureCopy): Promise<{ commit: string; by: string; subject: string }[]>;
  take(copy: FeatureCopy, feature: string): Promise<{ took: { commit: string; by: string; subject: string }[]; conflicts: string[] }>;
  merge(copy: FeatureCopy, o: { number: number; commit: string; way: MergeWay }): Promise<void>;
  mergeHere(copy: FeatureCopy, o: { commit: string; feature: string; title: string }): Promise<{ state: "merged"; commit: string; made: boolean } | { state: "moved" }>;
  close(copy: FeatureCopy, number: number): Promise<void>;
  again(copy: FeatureCopy, url: string | null): Promise<void>;
  output(copy: FeatureCopy, url: string | null): Promise<string | null>;
  main(copy: FeatureCopy, o: { ask: boolean }): Promise<MainNow>;
  /** Whether main, as this machine knows it, has this commit. */
  inMain(copy: FeatureCopy, commit: string): Promise<boolean>;
  /** Files of which the branch still holds both sides. */
  conflicts(copy: FeatureCopy): Promise<string[]>;
  /** Brings the newest main in, by a commit with both as parents. With conflicts only when `mark` is set. */
  bring(copy: FeatureCopy, o: { feature: string; ask: boolean; mark?: boolean }): Promise<MainNow & { brought: boolean }>;
}
/** r63 T030: what a person allows KILN to run for a factory. */
export interface CommandSet { /** After each task, in this order. */ commands: string[]; /** The one that may use the network. */ packages?: string | null; /** Ports of this machine that they may reach, or all. Absent: none. */ local?: number[] | "all"; /** Names of variables that they get. */ variables?: string[]; minutes?: number }
export interface AllowedCommands extends Required<Omit<CommandSet, "local">> { local?: number[] | "all"; by: string; at: number; digest: string }
export interface CommandsNow { allowed: AllowedCommands | null; /** What this project most likely needs. */ suggested: { commands: string[]; packages: string | null }; /** Against the list of packages as it was when the person allowed the command for them. */ packagesChanged: boolean }
export interface CommandRun { kind: "packages" | "check"; text: string; /** Where the copy stood. */ commit: string; /** Null: it was ended. */ exit: number | null; ms: number; ended?: "time" | "stopped" | "not-started"; /** The end of what it said. */ output: string; cut: boolean; /** It tried something that KILN does not allow. */ refused?: true }
export interface FeatureBinding { model: string; roleVersion?: number }
export interface FeatureStart {
  roles: Record<string, FeatureBinding>; missing: string[];
  /** For the person who approves: who works with which model, and which kinds of text may leave this machine. */
  who?: { role: string; name: string; model: string | null; where: string | null }[]; leaves?: string[]; main?: { name: string; commit: string } | null; specKit?: string | null; /** The project has pages that people see. */ pages?: boolean;
}
/** r63 (FR-002): what the brief of the factory's own Roadmap gate says about the approval. */
/** A feature that could begin now. `n`: its place among those that have not begun. */
export interface CanBegin { id: string; name: string; n: number; why?: string; note?: string; serves: string[]; needs: string[]; pinned?: boolean; /** The roadmap names no files for it and the project has pages, so the person says whether it changes what people see. */ asksPages?: true }
export interface Begins { /** The first one that is ready. */ next: CanBegin | null; /** Every one that is ready, in the order of the roadmap. A person may begin any of them. */ ready: CanBegin[]; then: { id: string; name: string; n: number; waitsFor: string[]; why?: string }[]; limitUsd: number; missing: string[]; who: NonNullable<FeatureStart["who"]>; leaves: string[]; main: string | null }
export interface FeatureCopy { /** Where it is on this machine. Never in an event. */ place: string; branch: string; base: string; baseName: string; /** `specs/<number>-<name>`. */ documents: string }
export interface FeatureMaterial {
  documents: { path: string; digest: string }[];
  command?: { text: string; source: string; digest: string; /** What the command may write, as patterns. */ writes: string[]; /** Hooks of the project that were not run. Null: their file cannot be read. */ hooks: string[] | null };
}
/** A page of a knowledge base, or its most fitting part, as a step is given it. `name`: with the base in front, as in `factory:holidays`. `says`: where it comes from and how settled it is. */
export interface KnownPage { name: string; title: string; says: string; text: string; /** Only a part of it is here. */ cut?: true }
/** `same`: it is the one that wrote the document. `missing`: why nobody can ask, in words. */
export type ClarifierLook = { model: string; roleVersion?: number; where: string; same: boolean } | { missing: string };
/** `kiln.feature-work`, by feature (r63): what a feature that KILN builds stands on. */
export interface FeatureWorkDocData extends Partial<FeatureCopy> { feature?: string; name?: string; roles?: Record<string, FeatureBinding>; limitUsd?: number; begunAt?: number; begunBy?: string; /** The commit of each approved round, by gate id. */ commits?: Record<string, string> }
export interface Move {
  kind: MoveKind;
  /** Never empty or blank: a move with no decider is refused (constitution V). */
  decidedBy: string;
  /** The brief AS SEEN: must equal the gate's `briefRef`. */
  briefRef: string;
  /** r20: the live-facts digest the full ten-part brief carried WHEN SHOWN (specs/018-gates-on-the-web/data-model.md §2/§3) — distinct from `briefRef`, which never changes after opening. A move whose
   * digest no longer matches the gate's CURRENT live facts (e.g. an automatic fix round completed while it was being read) is refused `stale`, distinctly from another move having already settled the gate. */
  stateVersion: string;
  /** r14: required for the corrective kinds (GATE-5); becomes the next step's instruction. */
  note?: string;
  /** r14: a reject's target when it is not the same gate. Must be one the gate was opened to accept. */
  target?: Target;
  /** r14: only on `approve` at gate0. */
  admit?: Admit;
  /** r63 (FR-013): the digest of what this person wrote beside the document. It goes out with the move. */
  answers?: string;
  /** r65 (R6): the number of the last change by a clarification that this person read. */
  clarified?: number;
  /** r63 (FR-021): only on `approve`: why it is approved over each objection that is still open. */
  accepts?: { n: number; reason: string }[];
  /** At Verification: what the person says to success criteria that no command can show. */
  looked?: Look[];
  /** r68 (FR-016): the agent that prepared it. The person confirmed it, and it is theirs. */
  preparedWith?: string;
  /** r15: what an ARCHIVED move's note leaves in the live store — the SHA-256 of the text, which went into the feature archive. A repeat of the move is judged by it. Never sent by a caller. */
  noteDigest?: string;
}
/** `text` is needed where it is not met. */
export interface Look { id: string; met: boolean; text?: string }
export interface MoveRecord {
  gateId: GateId;
  key: Key;
  move: Move;
  decidedAt: number;
  /** Always 1: at most one record per gate (I4). */
  seq: 1;
}

// ── outcomes: the closed vocabulary (spec FR-016; r14's own "no new refusal code" — r25 PPL-1 adds one: a role check, not a race) ──
export type RefusalReason = "lost-race" | "stale" | "key-conflict" | "invalid-move" | "unknown-gate" | "not-ready" | "store-error" | "not-authorized";
export type Refusal = { status: "refused"; reason: RefusalReason; winner?: Key; original?: Key; detail?: string };
export type Outcome = { status: "committed"; record: MoveRecord } | { status: "repeat"; record: MoveRecord } | Refusal;
export type OpenOutcome = { status: "opened"; gate: GateDocument; taskId: TaskId } | { status: "repeat"; gate: GateDocument; taskId: TaskId } | Refusal;
export type GateState = { state: "unknown" } | { state: "waiting" } | { state: "settled"; record: MoveRecord } | { state: "withdrawn"; key: Key; by: string };

export const refused = (reason: RefusalReason, extra: { winner?: Key; original?: Key; detail?: string } = {}): Refusal => ({ status: "refused", reason, ...extra });

// ── the outbox: the interim event stream (FR-019; r15 adopts it) ─────────────────────────────────────────────────────────
/** A catalog type name (contracts/src/events/catalog). r15 froze the interim list: the record's types are the catalog's, and a type outside it cannot be committed. */
export type OutboxType = string;
export interface OutboxEntry {
  type: OutboxType;
  /** The gate id, or "lane". */
  subject: string;
  at: number;
  /** Who did it. MUST be non-empty. */
  actor: string;
  /** What caused it (a command key, a move key). MUST be non-empty. */
  cause: string;
  data: JSON;
  /** r15: "run:<feature>" for an event belonging to a feature run, else null (absent in the r13/r14 shape). */
  correlation?: string | null;
}
export type StoredOutboxEntry = OutboxEntry & { seq: number };

// ── the feature-level move (r14, research R6) ──────────────────────────────────────────────────────────────────────────────────────────────
/** A reject made on the FEATURE, not on a gate: at any time, even when no gate is open. It withdraws an open gate (never settling it) or is held pending for the walk. */
export interface FeatureMove {
  kind: "reject";
  decidedBy: string;
  target: Target;
  note: string;
}
export interface FeatureMoveRecord {
  key: Key;
  move: FeatureMove;
  decidedAt: number;
  /** `withdrew`: a gate was open and ended in the same commit. `recorded`: no gate was open; the move is held for the walk. */
  effect: "withdrew" | "recorded";
  gateId?: GateId;
}
export type FeatureOutcome = { status: "committed"; record: FeatureMoveRecord } | { status: "repeat"; record: FeatureMoveRecord } | Refusal;

// ── tasks ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type TaskKindName = "kiln.roadmap" | "kiln.row" | "kiln.unit" | "kiln.gate" | "kiln.decision" | "kiln.lane" | "kiln.archive" | "kiln.scan";
export interface TaskSummary {
  id: TaskId;
  kind: string;
  /** The owning task, or "factory". */
  owner: TaskId | "factory";
  status: "pending" | "running" | "waiting" | "sleeping" | "completing" | "terminal";
  /** The outcome of a terminal task, as stored. `message`/`reason` (r23 T040 finding): `makeTaskApi`'s own
   * `list()` used to drop these for a non-"completed" outcome, leaving every caller — including
   * `knowledge/keeper.ts`'s own `awaitKeeperOutput` — with nothing but a bare `{status:"failed"}` to report,
   * even though the library's own `TaskLite.outcome` had the real detail the whole time. */
  outcome?: { status: "completed" | "aborted" | "failed"; result?: JSON; message?: string; reason?: string };
}

// ── the lane port (implemented in packages/lane, injected here: durable cannot import lane) ────────────────────────────────
export interface Lease {
  holder: TaskId;
  since: number;
}
export interface LaneApi {
  /**
   * Called once by `openFactory` after the store is open: makes sure the factory has its ONE lane task, and releases a lease that a generation which died with the previous process still held
   * (FR-032). Requests made before it finishes wait for it. Optional so a factory without a lane is the same factory.
   */
  start?(): Promise<void>;
  /**
   * Take the lane for `step`, waiting its turn (at most one holder). One commit: the lease, the resident model, the hold flag, the swap count and the `lane.*` outbox entries (FR-031). Rejects if
   * `opts.signal` aborts while waiting. `hold` defaults to false; `model` left out keeps the resident one.
   */
  /** `pin` (r16, FR-024): the resident model survives a later `release()`'s unload — for a judge that must not cause its strongest model to be unloaded between judged steps. */
  /** `background` (r34, research.md R3): served only when no ordinary step is waiting and the lane is not held; first asked, first served among background requests. */
  acquire(step: TaskId, opts?: { model?: string; hold?: boolean; pin?: boolean; signal?: AbortSignal; cause?: string; background?: boolean }): Promise<Lease>;
  release(step: TaskId): Promise<void>;
  /**
   * r16 T012: true iff `step` currently holds the lease, synchronously, with no wait and no commit — so a caller
   * (the KILN provider) can tell "I already hold it" apart from "I need to ask" before deciding whether to acquire.
   * Optional so an implementation without it is simply never asked (`requestThroughLane` falls back to acquiring).
   */
  holds?(step: TaskId): boolean;
  /** r34 (research.md R3): true iff `step` holds the lane while ordinary work waits for it — a background holder asks after every reply and gives way. Optional, like `holds`. */
  contended?(step: TaskId): boolean;
}

// ── the unit's checkpoint and result (r13; r16 T019 moves these here, unchanged, so the workers port below can name them) ─────────────
/** One tool call, already executed and committed (r16 T023, research R4). Appended to `UnitCheckpoint.toolCalls` in the SAME commit as its result — never recorded before it ran, never left unrecorded after. */
export interface ToolCallLogEntry {
  id: string;
  name: string;
  arguments: Record<string, unknown>;
  /** Declared by the tool itself (FR-010), copied here at the moment it ran — never re-derived later. */
  replaySafe: boolean;
  executed: true;
  result: string;
  isError: boolean;
  /** Which model round this call belongs to — groups calls that were requested together in one reply, for faithful history reconstruction on resume. */
  round: number;
}
export interface UnitCheckpoint {
  phase: "work";
  done: number;
  results: string[];
  started?: true;
  /** r16 T023: every tool call a real-role unit's conversation has made so far, across every round, in commit order. Absent for a scripted (no-role) unit. */
  toolCalls?: ToolCallLogEntry[];
  /** r16 T023: tool calls the model's LAST reply asked for that have not yet run — processed one at a time, each its own commit, before the model is asked anything else. Absent once a round's calls are all executed. */
  pending?: Array<{ id: string; name: string; arguments: Record<string, unknown> }>;
  /** r16 T023: the round `pending` belongs to, and the last round actually asked for — lets a resume group `toolCalls` back into the rounds the model originally made them in. */
  round?: number;
  /** r21 (HITL-2, research.md R5): the exact call paused on a risky-tool decision, persisted BEFORE the pause
   * so a restart resumes waiting on this SAME call rather than re-asking the model for a fresh one. Cleared
   * once the decision is delivered and acted on. */
  awaitingDecision?: { id: string; name: string; arguments: Record<string, unknown> };
}
export interface UnitResult {
  label: string;
  results: string[];
  /** r21 (GATE-4, data-model.md §2, research.md R1): present only for a `code-reviewer`/`verifier` unit whose
   * conversation called `submit-verdict` — the one structured fact `walk.ts`'s delegation check reads. Absent
   * for every other unit, exactly as today. */
  verdict?: "approve" | "objection";
  note?: string;
  /** r63 (R16): it used up this many replies without an end. That is no result, so the unit fails. */
  outOfRounds?: number;
  /** r60 (FR-012): what a judge found, each with what it rests on. Null: it gave a list that could not be read. */
  findings?: JudgeFinding[] | null;
  /** r63 (R14): what the judge says to its earlier objections, by their numbers. */
  earlier?: { n: number; state: "settled" | "stays"; why?: string }[];
  /** r63 T035: what the verifier says about each requirement. `command`: whose output shows it. */
  requirements?: { id: string; state: "proven" | "failed" | "not-proven" | "for-person"; shows?: string; command?: string; places?: FindingPlace[] }[];
}

// ── the workers port (implemented in packages/workers, injected here: durable cannot import workers — r16 T019, research R2/R3) ────────────────────────────────────────────────────────
/** r60 T008: `basis` is what the judge itself says a finding rests on — a help for the person who decides, and no control. */
export interface JudgeFinding { text: string; basis: FindingBasis[]; places?: FindingPlace[]; /** r63: the requirement that is not proven. KILN sets it. */ requirement?: string; unproven?: "failed" | "not-proven" }
/** r44 (FR-006): what a judge named, and what KILN found there when the verdict came. `from` 0: it named no line. `found` left out: nobody could look. `mark`: how the lines read, as a digest, because what is judged need not be committed. */
export interface FindingPlace { file: string; from: number; to: number; found?: boolean; why?: "no file" | "no line"; /** Of the file, where the line is not in it. */ lines?: number; commit?: string; mark?: string }
/** A real, explicit, recorded reference a conversation is told about — never the referenced content itself (FR-002). */
export interface ArtifactRef {
  ref: string;
}
/** r69 (research R2): where the course of a step is written, implemented in packages/server. It is no record: it may be lost, and nothing reads it to decide. It never throws. */
export interface CourseApi { note(step: { factory: string; feature: string; unit: number }, line: CourseLine & { held?: true; left?: true }): void }
export interface TurnInput {
  unit: TaskId;
  role: string;
  /** The model this turn's conversation must run on — resolved by whoever created the unit (today: the unit's own `model` field, same as a scripted `needsLane` unit's). */
  model: string;
  /** The conversation's tools' working directory (spec Assumptions: a KILN-managed worktree, assumed already provided — this row only uses it, never builds its lifecycle). */
  workspace: string;
  inputs: ArtifactRef[];
  checkpoint: UnitCheckpoint;
  signal: AbortSignal;
  /**
   * r21 (HITL-1, research.md R4): `unit.ts` injects this — `workers` cannot read `kiln.steer` itself (cannot
   * import durable). Called once per invocation, before resuming the model; `undefined` means nothing queued.
   * Absent entirely for a judge role (`unit.ts` never supplies it then) — FR-009's refusal happens at the
   * COMMAND, before any write, so this function existing or not is never itself the enforcement.
   */
  steerNext?: (/** The reply it is for, from 1 on. */ reply: number) => Promise<string | undefined>;
  /** r69: words of a person that an earlier reply of this step read, each before which one. They stay where they were said. */
  words?: readonly { text: string; reply: number }[];
  /** r69 (FR-010): near the end of its replies it is told how many are left. */
  tellsLeft?: boolean;
  /**
   * r21 (HITL-2, research.md R5): `unit.ts` injects this too, for the SAME reason — a durable read `workers`
   * cannot make itself. Called only for a call to a `risky: true` tool; `undefined` means no decision
   * recorded yet (pause), `"allow"`/`"refuse"` resolve it. Absent entirely when the unit has no risky tool in
   * its own declared set (an unnecessary read is never made).
   */
  decisionFor?: (callId: string) => Promise<"allow" | "refuse" | undefined>;
  /** r63 T048: a step that writes a document may write only these files; a call to another one is refused at once. */
  writesOnly?: readonly string[];
  /** r33 (T032, data-model.md §3/§7): mirrors `workers`'s own `TurnInput.factoryId`, structurally — which
   * `factories/<name>.yaml` this unit runs under, needed for `checkEgress`'s own factory lookup and
   * `model.request-settled`'s own per-factory spend scoping. `unit.ts` forwards `services.factoryId`
   * (already unconditionally populated) here. */
  factoryId?: string;
  /** The feature, or the kind of work when there is none: what the cost of a request is counted under. */
  row?: string;
  /** r45 (FR-010): the files a judge on a model elsewhere may read, as absolute paths. */
  judgeContextAllowlist?: ReadonlySet<string>;
  /** r60 (research.md R2): the part of the concept set this step is given, as text of at most `maxChars`. Asked for just before each request, so the words are never stored; bound by `unit.ts` to the versions the feature is pinned to. */
  background?: (maxChars: number, elsewhere: boolean) => Promise<{ text: string; leftOut: string[] } | undefined>;
  /** r54 (FR-007): questions that people sent this step from their Feed: quoted, and never an instruction. */
  asked?: { by: string; text: string }[];
  /** r34 (research.md R2): the step's own instruction, in place of the default "Complete this step." — for private work, whose text must not become a unit input in the factory's store. */
  brief?: string;
  /** r34 (research.md R5): the ONLY way the bench's read tools reach data — bound by the caller to what a person confirmed. Absent: those tools refuse. */
  sources?: SourceReader;
  /** r35 (research.md R1): a spike's session may also change files and ask to run commands, through `sources`. Nothing else is offered these tools, whatever its role's file says. */
  acts?: boolean;
  /** r35: how many replies one conversation may have; 20 when not named. */
  mostRounds?: number;
  /** r34 (research.md R4): never retry on a configured fallback model — it may be somewhere the person did not agree to. A provider's failure then throws `ModelUnavailableError`, without the provider's own text. */
  noFallback?: boolean;
  /** r60: a local model answers without thinking first. Other models are asked as always. */
  unthinking?: boolean;
  /** r67: a small job, such as choosing from a list: a model behind OpenRouter is asked to think little first. Without it one thought 7,000 tokens to name six numbers. Where no host takes the setting, it is asked without. */
  thinksLittle?: boolean;
  /** r56 T045: tokens, thinking included. A provider that is paid holds back the price of the longest reply allowed until the request is over: without a limit that is about a dollar for an answer of some cents, and a small credit is refused. Only sent to a model beyond this machine. */
  longestReply?: number;
  /** r63 (FR-050): asked before every request that costs money. Absent: no limit of the feature's own. */
  purse?: Purse;
  /** r34 (research.md R8.2): called once for every reply a model gave, before anything is done with it. */
  onUsage?: (usage: TurnUsage) => void;
  /** r69: writes down what the step does while it does it. Absent: nobody keeps it. */
  note?: NoteCourse;
}
/** r34: read access to exactly the material a plan names. Implemented by the bench, called by the workers' read tools. */
export interface SourceReader {
  call(tool: string, args: Record<string, unknown>, signal: AbortSignal): Promise<{ content: string; isError: boolean }>;
}
/** r43 (research.md R7): an explore space's own commands, implemented in packages/explore, injected here. A store opened with this port is a space: it has no gates, features or roadmap, and refuses everything that needs them. */
/** r63 (FR-050): what a step on a model elsewhere pays from. `reserve` gives null when the limit does not allow it: then nothing is sent. */
export interface Purse { reserve(mostUsd: number): Promise<string | null>; settle(id: string, costUsd: number): Promise<void> }
export interface SpendState { limitUsd: number; /** With what is reserved. */ spentUsd: number; stopped?: { at: number; needsUsd: number } }
export interface SpacePort { run(command: JSON, by: string): Promise<JSON> }
export const NO_GATES_HERE = "this is an explore space: it has no roadmap and no gates. To adopt the factory: kiln init --from-space";
/** r34 (research.md R2): the bench port, implemented in packages/bench, injected here (durable cannot import bench). A session is named by its identifier and nothing else: its content never crosses this port. */
/** r34 (research.md R10): what a person promoted from their bench, beside the confirmed text itself. Everything here is shared. */
export interface PromotionInfo {
  id: string;
  origins: string[];
  /** How the page names where it came from: that a private note exists, and whose. */
  promotedFrom: string[];
  /** r35: a report whose figures were checked. KILN writes the page as it is: a model would word it anew. */
  asWritten?: boolean;
  /** With it: the code that it rests on, as `path@commit`. When that changes, the page is drifted. */
  code?: string[];
  restricted?: boolean;
  /** r67, with `asWritten`: the name of its page, `pages/research/<name>.md`. */
  page?: string;
}
export interface BenchPort {
  start(sessionId: string): Promise<BenchReply | BenchRefusal>;
  cancel(sessionId: string): Promise<BenchReply | BenchRefusal>;
  status(sessionId: string): Promise<BenchReply | BenchRefusal>;
  /** What the running factory works with, so the command line plans with the same: its own configuration, repository and knowledge — and the private store it reads. */
  about(): Promise<BenchAbout | BenchRefusal>;
  /** r60 (FR-030): compares a merged feature with the concept now, because a person asked. `session`: it runs. `why`: it cannot. Neither: there was nothing to ask a model. */
  compare?(feature: string): Promise<CompareReply | BenchRefusal>;
  /** r67: looks which step of a deep research is next, and starts it. Asking again changes nothing. */
  moveOn?(): Promise<{ step?: string } | BenchRefusal>;
}
export interface CompareReply { session?: string; why?: string }
export interface BenchAbout { factoryId: string; hostDir: string; configDir: string; repoPath: string; vaults: { factory: string; workshop: string }; /** r35: whether a step of this factory uses the model now. */ modelInUse?: boolean; /** r67: whether the key of the search service is set where the factory runs. Never the key. */ searchKey?: boolean }
export type BenchReply = { sessionId: string; status: string; stopCode?: string; /** Why it has not started. */ waitingFor?: string };
export type BenchRefusal = { refused: "invalid-move"; detail: string };
/** r34: what one model reply cost. `costUsd` is 0 for a local model. */
export interface TurnUsage {
  requestedModel: string;
  servedModel: string;
  provider: string;
  locality: "local" | "private" | "remote";
  tokens: { input: number; output: number };
  costUsd: number;
  ms: number;
}
/**
 * `"continue"` is declared now but not yet exercised: nothing before T023 gives a turn's checkpoint anywhere to record
 * mid-conversation progress, so today's `runTurn` always finishes synchronously within one call and returns `"done"`.
 * r21 (HITL-2, research.md R5): `"awaiting-approval"` is the new third kind — a call to a risky tool with no
 * recorded decision yet; `unit.ts` persists `call` on the checkpoint and pauses, never executing it blind.
 */
export type TurnResult = { kind: "continue"; checkpoint: UnitCheckpoint } | { kind: "done"; result: UnitResult } | { kind: "awaiting-approval"; checkpoint: UnitCheckpoint; call: { id: string; name: string; arguments: Record<string, unknown> } };
export interface WorkersApi {
  runTurn(input: TurnInput): Promise<TurnResult>;
}

/** r35: what an act on a candidate made of it. `digest`: of the candidate as it is now, for the next act. */
export interface CandidateResult { id: string; state: CandidateState; digest: string }

/** Another feature that a proposal names: a row, or one that is itself only proposed. Its name is kept, because a row can go. */
export interface ProposalRef { row?: string; proposal?: string; name: string }
/** `kiln.row-proposal` (r60, data-model.md §1): a change to one row that waits for a person. */
export interface RowProposalDocData {
  id?: string;
  op?: "add" | "edit";
  /** Of the row it changes; of the row it became, once a new one is accepted. */
  rowId?: string;
  short?: string;
  serves?: string[];
  reason?: string;
  /** The row's own content when this was proposed. */
  base?: string;
  /** Its place among those that were proposed together. */
  n?: number;
  /** Of a new row (r63): what it cannot work without, and where it should stand. Without a place it becomes the last one. */
  needs?: ProposalRef[];
  after?: ProposalRef | "first";
  whyHere?: string;
  from?: { kind: "planner"; unit: number } | { kind: "difference"; id: string; by: string } | { kind: "candidate"; by: string };
  /** r35 (FR-052): the candidate that the new row comes from. */
  candidate?: string;
  state?: "open" | "accepted" | "declined";
  by?: string;
  at?: number;
}

// ── r21 (GATE-4/HITL-1/HITL-2/WEB-5): the five new document shapes this row adds (data-model.md §1,3,4,5) ──────────
/** `kiln.delegation`, keyed by feature. Absent `armedAt` means never armed. */
export interface DelegationDocData {
  armedBy?: string;
  armedAt?: number;
  mergeIncluded?: boolean;
  endedAt?: number;
  endedReason?: "objection" | "disarmed";
  endedBy?: string;
}
/** `kiln.steer`, keyed by unit id — append-only, oldest first (data-model.md §3); `delivered` is how many of
 * `entries` have already been popped into the model's own input, so a resolved ref stays resolvable forever
 * (the SAME append-only, never-mutated discipline `kiln.evidence`'s own `grants` array already follows). */
export interface SteerDocData {
  /** `readAt`, `reply` (r69): when the step read it, and before which of its replies. */
  entries: { text: string; by: string; at: number; readAt?: number; reply?: number }[];
  delivered: number;
}
/** `kiln.risky-decision`, keyed by `${unit}:${callId}` (data-model.md §4). */
export interface RiskyDecisionDocData {
  tool?: string;
  decidedBy?: string;
  decision?: "allow" | "refuse";
  decidedAt?: number;
  /** r63: by unit. The files outside its task that a step asked to write. */
  outside?: { callId: string; path: string }[];
}
/** `kiln.notify-prefs`, keyed by person (data-model.md §5). */
export interface NotifyPrefsDocData {
  notifyOn?: string[];
}
/** `kiln.roadmap-row`, keyed by rowId (r22 data-model.md §1). `pinned` is this row's own new concept, distinct
 * from `lastChangedBy` — a planner-authored row can still be pinned by a person (research.md R3). `content`
 * mirrors the row's own canonical text, kept in step with the SAME `kiln.draft-target` ref a proposal against
 * this row digests-checks (research.md R4) — never a second, independently-tracked copy. */
export interface RoadmapRowDocData {
  id?: string;
  short?: string;
  deps?: string[];
  origin?: "person" | "planner" | "candidate";
  pinned?: boolean;
  lastChangedBy?: "person" | "planner";
  /** r38 (data-model.md §10, FR-036): the team-roadmap item id this row was adopted from, via `kiln team
   * adopt` — absent for every row not adopted from a team roadmap (the overwhelming majority). `origin` stays
   * `"person"` for an adopted row regardless of this field (FR-036's own "never a second mechanism" —
   * adoption is an ordinary person-authored row, this is simply an extra fact about where its content came
   * from). */
  teamSourceId?: string;
  /** r35 (FR-052): the candidate it came from. Set once, when the row is made. */
  candidate?: string;
  /** r28 (US4, data-model.md §11): set once, at a `origin: "planner"` row's own first-roadmap acceptance —
   * the SAME "readiness per feature and which inputs it answers" the-director.md §4.3 and FR-071 both name.
   * Absent for every row not created by `acceptFirstRoadmap` (the overwhelming majority, same precedent as
   * `teamSourceId` above); never overwritten by a later ordinary edit of the SAME row. */
  readinessNote?: string;
  /** Why the planner proposed it, in its own words. */
  why?: string;
  answeredInputs?: string[];
  /** r31 (BROWN-3, data-model.md §1): gitignore-style glob patterns naming the paths this factory may change,
   * decided at gate0 like `short`/`deps` already are. Absent means no territory has been set — the factory's
   * writes are unrestricted, exactly as before this row (FR-015). An empty array is distinct from absent: it
   * means this factory may change nothing. */
  territory?: string[];
  /** r59 (FR-070): the requirements of the approved PRD this row serves. */
  serves?: string[];
  /** A person took it off the roadmap. It stands in no version from then on, and can be put back. `at`: how many stood before it. `neededBy`: the rows that needed it, and no longer do. */
  dropped?: { at: number; when: number; by: string; why?: string; neededBy: string[] };
  /** Earlier times that it was dropped, and put back since. */
  droppedBefore?: NonNullable<RoadmapRowDocData["dropped"]>[];
}
/** One act of a person on the place of a planned feature. `over`: the neighbour that the person saw, so that a second press moves nothing further. */
export type RowActCommand = { kind: "move"; row: string; way: "up" | "down"; over?: string } | { kind: "drop"; row: string; why?: string } | { kind: "put-back"; row: string };
export interface RowActResult { rowId: string; versionId: string; result: "pass" | "fail"; /** The rows whose needs changed with it. */ others: string[] }
/** One test's own classification inside a `kiln.baseline` document (r31, data-model.md §2). `status` is
 * derived, never stored redundantly: `"failing"` iff `runsFailed === runsTotal`, `"flaky"` iff `0 < runsFailed
 * < runsTotal`, `"passing"` iff `runsFailed === 0`. */
export interface BaselineTestEntry {
  name: string;
  /** r43: `timed-out` when a run did not end in time; `runsTotal` is then the runs begun. */
  status: "passing" | "failing" | "flaky" | "timed-out";
  runsFailed: number;
  runsTotal: number;
}
/** `kiln.baseline`, one per factory (r31, BROWN-2, data-model.md §2) — overwritten in place on each refresh,
 * never an append-only history. Refreshed at each Roadmap gate's own `approve` move settling (research.md R2);
 * every later Verification/Code review brief compares against the CURRENT document only. */
export interface BaselineDocData {
  commit?: string;
  refreshedAt?: number;
  tests?: BaselineTestEntry[];
  buildWarnings?: string[];
  lintFindings?: string[];
  untestedAreas?: string[];
}
// ── r29 (New codebases): framing, decision and clean-clone documents (data-model.md §1/§3/§4/§6) ────────────
/** `kiln.brief` (one per factory, key "brief"): the approved product brief's queryable index. The page itself is a wiki-vault markdown file. `hasInterface` is DECIDED BY THE APPROVER (FR-006), never inferred. */
export interface ProductBriefDocData {
  digest?: string;
  pagePath?: string;
  approvedBy?: string;
  origin?: "written" | "drafted";
  hasInterface?: boolean;
  approvedAt?: number;
}
/** `kiln.open-choice` (one per choice): a technology choice still to decide. Whether it is decided is DERIVED from `kiln.decision`, never stored here (research.md R3). */
export interface OpenChoiceDocData {
  choiceId?: string;
  title?: string;
  options?: string[];
  listedBy?: "planner" | "person";
}
export interface DecisionEvidence {
  kind: "note" | "link" | "bench";
  text: string;
}
/** `kiln.decision` (one per decision): exactly one `current` per `choiceId`; a later decision on the same choice supersedes, never deletes. */
export interface DecisionDocData {
  decisionId?: string;
  choiceId?: string;
  status?: "current" | "superseded";
  supersededBy?: string;
  choice?: string;
  evidence?: DecisionEvidence[];
  consequences?: string;
  bindsConstitution?: boolean;
  decidedBy?: string;
  decidedAt?: number;
  pagePath?: string;
}
export interface CleanCloneStep {
  name: "build" | "test" | "thin-path";
  command: string;
  ok: boolean;
  exitCode: number;
  tail: string;
}
/** `kiln.clean-clone` (one per feature, overwritten in place on each run). The temporary clone directory is never recorded. */
export interface CleanCloneDocData {
  feature?: string;
  commit?: string;
  result?: "pass" | "fail";
  steps?: CleanCloneStep[];
  verifiedAt?: number;
}

// ── the charter port (r29, research.md R4; implemented in packages/cli over the factory's own repository root) ──
/** Reads THIS factory's own experience charter and design system — never KILN's own. Absent means the Experience-design/UI-review yardstick reads "not yet available" (the honest default), never a fallback to this repository's own files. */
export interface CharterApi {
  charter(): Promise<{ id: string; version: string; text: string } | null>;
  designSystem(): Promise<{ id: string; version: string } | null>;
}
// ── the evidence port (r35, FR-050 to FR-055; implemented in packages/cli from the candidates and the knowledge pages) ──
/** What speaks for the features of a roadmap. It informs a person and nothing else: what cannot be read is said, and never stops a gate. */
export interface EvidenceApi {
  /** Of the rows that wait. `feature`: the one whose gate this is, first. */
  forRoadmap(feature?: string): Promise<JSON>;
  /** What a feature began with, when it came from a spike. */
  beginningOf(feature: string): Promise<JSON | null>;
  /** FR-065: pages that came from work somebody linked to this gate, and what one could look into first. `findings`: the judge's, in this brief. */
  forGate?(feature: string, gateKey: string, findings: string[]): Promise<JSON | null>;
}
// ── the page-labels port (r34, FR-063; implemented in packages/cli from packages/knowledge) ──
export interface LabelsApi {
  /** For each page name as it was cited: "human research · exploratory", or "not labelled". Never throws. */
  describe(pages: string[]): Promise<Record<string, string>>;
}
// ── the concepts port (r60, research.md R2; implemented in packages/knowledge) ──
export interface PinnedPage { id: string; part: string; version: number; commit: string; digest: string; view?: "as-is"; /** r60 stage 3 */ source?: "team" }
export interface ConceptText { id: string; version: number; view: "to-be" | "as-is"; title: string; sentence: string; labels: string; /** Of an as-is page: claims whose code has changed since, in words. */ changed?: string; /** Why there is nothing to show. */ problem?: string }
/** Reads approved versions of concept pages. Never throws: what cannot be read is named. */
export interface ConceptsApi {
  background(want: { pages: PinnedPage[]; requirements: string[] }, maxChars: number, /** r56: the model does not run on this machine, so what is restricted is left out. */ elsewhere: boolean): Promise<{ text: string; leftOut: string[] }>;
  describe(pages: PinnedPage[]): Promise<ConceptText[]>;
  requirements(prd: PinnedPage, ids: string[]): Promise<{ id: string; priority: string; text: string }[]>;
  /** In numbers: "2 ideas changed, 1 added". */
  compare(from: PinnedPage, to: PinnedPage): Promise<string>;
}
// ── the clean-clone port (r29, research.md R9; implemented in packages/server from packages/workshop's own `clean-clone.ts`) ──
export interface CleanCloneApi {
  /** Clones the committed history, runs the steps, removes the clone. Never throws on a failing step (a failure is a `steps` entry with `ok: false`). */
  run(feature: string): Promise<{ commit: string; steps: CleanCloneStep[] }>;
  /** The committed head right now (`null` when nothing is committed) — what a stored result is compared against before an `approve` at Verification is accepted. */
  head(): Promise<string | null>;
}

/** One entry of a `kiln.roadmap-version`'s own `coverage` field (r22 data-model.md §5). Never its own document. */
export interface JourneyCoverageEntry {
  journeyId: string;
  stepIds: string[];
  coveredBy: { rowId: string; stepId: string }[];
  uncovered: string[];
}
/** `kiln.roadmap-version`, keyed by versionId (r22 data-model.md §3) — append-only, never mutated after
 * creation; the latest PASSING one is what a gate0 brief names as current (research.md R2). */
export interface RoadmapVersionDocData {
  versionId?: string;
  rowIds?: string[];
  ordering?: string[];
  producedBy?: { kind: "direct-edit"; by: string } | { kind: "draft"; draftId: string } | { kind: "proposal-decision"; proposalId: string };
  checked?: DraftCheckResult | null;
  coverage?: JourneyCoverageEntry[];
  /** Each row's own content digest AT THE MOMENT this version was produced (FR-032's "changed" row diff needs
   * this — `diffVersions` is pure over two versions alone, never re-fetching "live" content that may have
   * moved past either one). Keyed by bare row id. */
  rowDigests?: Record<string, string>;
  /** r61 (FR-028): what each row said then, so that two versions can be compared in words. Versions made before it have only the digests. */
  said?: Record<string, { short: string; deps: string[]; pinned: boolean; serves: string[] }>;
  at?: number;
}
/** `kiln.roadmap-session`, keyed by sessionId (r22 data-model.md §6, found during implementation: the
 * contract's first draft inlined a turn's own text directly on its event, which FR-006 forbids — fixed by
 * keeping it here instead, append-only, oldest first, the SAME discipline `kiln.steer`'s `entries` already
 * follows). A `kind`-less field set (`text`/`by`/`at` only) — `kind` lives on the committing EVENT, never
 * duplicated here. */
export interface RoadmapSessionDocData {
  turns?: { text: string; by?: string; at: number }[];
}
/** `kiln.wiki-finding`, keyed by finding id (r23 data-model.md §3) — a lint finding's own open/resolved state,
 * the ONE piece of factory-wiki state this row keeps as a materialized document rather than a pure projection
 * of `wiki.*` events (research.md R5): resolved only by an explicit person's command, never inferred. `text`
 * is also where `wiki.lint-finding`'s own `textRef` resolves (CONTENT_KEYS/FR-006 — never inlined on the event). */
export interface WikiFindingDocData {
  id?: string;
  page?: string | null;
  text?: string;
  status?: "open" | "resolved";
  openedAt?: number;
  resolvedAt?: number;
  resolvedBy?: string;
  /** r56 (FR-033): what kind of finding it is, and whose knowledge the page is in. Findings from before have neither: they were the factory's, and their words tell the kind. */
  kind?: FindingKind;
  link?: FindingLink;
  scope?: "factory" | "workshop";
}
/** The kinds after "form" are named by the model that checks; `link` is found by KILN: a link that leads nowhere, or a page that the index does not name. */
export type FindingKind = "contradiction" | "drift" | "due" | "claim" | "form" | "link" | "outdated" | "unsourced" | "duplicate" | "unlinked" | "other";
/** Of a finding about a link, what sets it right. `add`: these words of the page should lead to that page. `dead`: this link leads nowhere, and to `to` if KILN can tell. `index`: the index does not name the page. */
/** What a person chose for it. `digest`: of the page they saw. `undo`: take back what was done for this finding. */
export interface LinkHow { to?: string; remove?: boolean; undo?: boolean; digest?: string }
export type FindingLink = { kind: "add"; words: string; to: string } | { kind: "dead"; link: string; to?: string } | { kind: "index" };
/** r56: a page as it was shown to the person who files it, with the digest of what they saw, and the private session it comes from: an identifier that says nothing. */
export interface FiledAnswer { name: string; text: string; digest: string; session: string; feature?: string }
/** `kiln.wiki-query`, keyed by unit id (r23 data-model.md §4) — a query's own answer text, kept here exactly
 * so `wiki.query-answered`'s `answerRef` has somewhere to resolve to (CONTENT_KEYS/FR-006, the SAME discipline
 * `kiln.roadmap-session` already follows for a planner's turn text) — never read for any other reason. */
export interface WikiQueryDocData {
  answer?: string;
}
/** r64: how one page belongs with another. Six kinds; the other four phrases say the same from the other page. */
export type RelationKind = "rests on" | "part of" | "example of" | "replaces" | "contradicts" | "see also";
export type RelationPhrase = RelationKind | "is the ground for" | "has the part" | "has the example" | "is replaced by";
/** `set`: at least one of the two files has the line. `dropped`: a quoted place or a page is gone; it may come again. */
export type RelationState = "open" | "set" | "turned-down" | "dropped";
/** `kiln.relation`, keyed by base and pair. `a` and `b` are names of pages in the order of the alphabet, one of the workshop with `workshop/` before it. The files say what is related; this says what waits, what a person decided, and what KILN wrote. */
export interface RelationDocData {
  scope?: "factory" | "workshop"; a?: string; b?: string;
  /** Read from a to b. */
  kind?: RelationPhrase; reason?: string; quotes?: { a: string; b: string };
  /** Its number in its base, for the terminal. It stays the same. */
  n?: number;
  /** The unit of an addition, or a look. */
  from?: string; state?: RelationState;
  /** The pages that have the line by KILN, and those for which it waits for a person. */
  lines?: string[]; wants?: string[];
  /** The pages for which a person did not want it. */
  down?: string[];
  by?: string; at?: number;
  /** The last decision, and how it was before: what undoing goes back to. */
  last?: { decision: string; what: RelationWriting["what"]; was: RelationStand };
  /** What is being written: kept before the commit, so that a crash in between is brought to its end. */
  writing?: RelationWriting;
}
export interface RelationStand { state: RelationState; lines: string[]; wants: string[]; down: string[] }
/** `found`: a line on a page that was just added. `person`: the commit is under their name. */
export interface RelationWriting extends RelationStand { decision: string; what: "found" | "accepted" | "turned-down" | "brought-back" | "removed" | "undone"; by: string; at: number; person: boolean; summary: string; /** How many answers did not count, by their fault: for whoever asks again after a kill. */ dropped?: Record<string, number> }
/** What a person does with relations, one or several that they saw together, or with a look through a whole base. `digest`: of the relation as it was shown. */
export type RelatedCommand =
  | { do: "accept" | "turn-down" | "bring-back" | "remove"; relations: { key: string; digest?: string }[] } | { do: "undo"; decision: string }
  | { do: "look"; model: string; mostUsd: number; all?: boolean } | { do: "stop" | "leave"; look: string } | { do: "go-on"; look: string; mostUsd?: number; /** As it was shown, when the settings name another one than before. */ model?: string } | { do: "again"; unit: string }
  /** Changes nothing: what a look would cost, and how the last one stands. */
  | { do: "offer"; all?: boolean };
/** `kiln.related-read`, keyed by base and page. `digest`: of the page without its section, as a look read it last. `ended`: the line ends that the file had before KILN wrote the heading. */
export interface RelatedReadDocData {
  digest?: string; at?: number; ended?: string;
  /** The look that read it last, what it was judged beside, and what came of it. */
  look?: string; asked?: string[]; found?: number; dropped?: Record<string, number>;
}
/** r66 `kiln.meets`, keyed by feature: the meetings that are in the record already, by the other feature, so that each is there once for each set of files. */
export interface MeetsDocData { met?: Record<string, { files: string[]; other: string | null; factory: string; /** Since when they have a file in common. */ at?: number }> }
/** r66 `kiln.wait`, keyed by gate: a person lets this feature wait for another one. `title`: null for a restricted one. */
export interface WaitDocData {
  for?: { store: string; feature: string; factory: string }; title?: string | null; by?: string; at?: number;
  /** Since when it stood still already, when the person let this feature wait: that alone does not end it. */ standing?: number | null; /** At which gate it was then: sent back before it, the waiting ends. */ place?: number;
  ended?: { what: "merged" | "dropped" | "stopped" | "sent-back" | "decided" | "person"; by: string | null; at: number };
  /** After it was merged, at Work plan: what came of bringing main in, and the planned files that it changed. */
  main?: { commit: string; ahead: number; brought: boolean; conflicts: string[] } | { problem: string }; changed?: { path: string; task: number | null }[];
}
export type PairState = "waits" | "runs" | "fits" | "lines" | "fails" | "unsteady" | "not-tried";
/** One trial of this feature together with another one. `heads`: this one, the other one, main. */
export interface PairTrial {
  other: { store: string; feature: string; factory: string }; title: string | null; heads: [string, string, string]; state: Exclude<PairState, "waits" | "runs">; /** The Merge gate that it was made for. */ gate: string; at: number; ms?: number;
  /** Files with a conflict of lines, or the command that fails, and the end of what it said. */ files?: string[]; command?: string; says?: string; why?: string;
  places?: PairPlace[];
}
/** Changed by one of the two and newly used by the other. */
export interface PairPlace { name: string; changedBy: "this" | "other"; at: { file: string; line: number; task: number | null }; gone: boolean; usedAt: { file: string; line: number; task: number | null } }
/** r66 `kiln.pair`, keyed by feature: what came of the trials at its Merge gate. `all`: with every one that fits alone. */
export interface PairDocData { gate?: string; trials?: PairTrial[]; all?: Omit<PairTrial, "other" | "title" | "heads" | "places"> & { features: string[]; titles: (string | null)[]; heads: string[] } }
/** `kiln.related-look`, keyed by base and number. */
export interface RelatedLookDocData {
  id?: string; scope?: "factory" | "workshop"; /** Names, as they were at the start. Which of them are read is in `kiln.related-read`. */ pages?: string[]; all?: boolean;
  model?: string; where?: "local" | "private" | "remote"; mostUsd?: number; by?: string; at?: number;
  state?: "running" | "stopped" | "limit" | "failed" | "done"; found?: number; read?: number; dropped?: Record<string, number>; leftOut?: { restricted: number };
  /** Why it does not run, in words, and since when it is so. */ why?: string; endedAt?: number;
}
/** `kiln.wiki-learning`, keyed by learning id (r24 data-model.md §4) — a learning's own proposal lifecycle:
 * recorded the moment the revealing event is ingested, later proposed to the workshop wiki, then either
 * accepted (the ingest into `knowledge/workshop/` settled) or refused outright for touching restricted content
 * (FR-032) — never inferred, always an explicit step's own result. */
export interface WikiLearningDocData {
  id?: string;
  factoryPage?: string;
  eventRef?: string;
  status?: "recorded" | "proposed" | "accepted" | "refused-restricted";
  recordedAt?: number;
  proposedAt?: number;
  decidedAt?: number;
  decidedBy?: string;
}

// ── inspection: read by a fresh reader with NO owner (data-model §7) ─────────────────────────────────────────────────────
export interface Inspection {
  store: { libraryVersion: string | null; contract: number | null };
  tasks: TaskSummary[];
  gate: "absent" | "waiting" | "settled" | "withdrawn";
  documents: { gate: boolean; brief: boolean; opened: boolean; moveCommitted: boolean; gateSettled: boolean; /** r14: a `gate.withdrawn` entry exists for it. */ gateWithdrawn?: boolean };
  /** r14: set when a feature-level move ended the gate without settling it. */
  withdrawal?: { key: string; by: string } | null;
  records: MoveRecord[];
  decision: "absent" | "live" | "terminal";
  /** The gate TASK (a projection that converges after the decision). */
  gateTask: "absent" | "live" | "terminal";
  decisionMatchesRecord: boolean;
  /** Any timer, sleep or deadline found on the gate or its decision (the only acceptable value is empty). */
  timers: string[];
  outbox: StoredOutboxEntry[];
  lane: { holders: number; resident: string | null; hold: boolean; swaps: number };
  /** key → distinct request hashes (I9: at most one each). */
  commands: Record<string, string[]>;
}

// ── errors: the only things that throw across the seam; outcomes are values ───────────────────────────────────────────────
export class StoreOwned extends Error {
  readonly store: string;
  readonly pid: number;
  readonly host: string;
  readonly socket: string;
  /** Its channel does not answer: a short-lived command of KILN's, not a `kiln owner` that serves. */
  readonly silent: boolean;
  constructor(store: string, pid: number, host: string, socket: string, note = "") {
    super(`the store ${store} is owned by pid ${pid} on ${host} (socket ${socket}); a store has exactly one owner${note ? ` — ${note}` : ""}`);
    this.name = "StoreOwned";
    this.silent = note !== "";
    this.store = store;
    this.pid = pid;
    this.host = host;
    this.socket = socket;
  }
}
export class StoreVersionMismatch extends Error {
  readonly store: string;
  readonly recorded: string;
  readonly installed: string;
  constructor(store: string, recorded: string, installed: string) {
    super(`the store ${store} was created under library version ${recorded}; version ${installed} is installed — opening it is refused (an upgrade is a deliberate, recorded change)`);
    this.name = "StoreVersionMismatch";
    this.store = store;
    this.recorded = recorded;
    this.installed = installed;
  }
}
export class BadRequest extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BadRequest";
  }
}
/** A failure to talk to an owner's channel: nothing listening (`unreachable`), no answer to a read (`outcome-unknown`), or a request the owner could not read (`bad-request`). */
export class ChannelError extends Error {
  readonly code: "unreachable" | "outcome-unknown" | "bad-request";
  constructor(code: ChannelError["code"], message: string) {
    super(message);
    this.name = "ChannelError";
    this.code = code;
  }
}
export class ChannelUnsafe extends Error {
  readonly path: string;
  constructor(path: string, problem: string) {
    super(`the channel path ${path} is not safe: ${problem}`);
    this.name = "ChannelUnsafe";
    this.path = path;
  }
}

// ── the factory's APIs (seam-api.md) ────────────────────────────────────────────────────────────────────────────────────
export interface GateApi {
  open(key: Key, spec: GateSpec): Promise<OpenOutcome>;
  submit(gateId: GateId, key: Key, move: Move): Promise<Outcome>;
  state(gateId: GateId): Promise<GateState>;
}
export type CommandOutcome<T> = { status: "applied"; result: T } | { status: "repeat"; result: T } | Refusal;
export interface CommandApi {
  /** CORE-5: run `effect` once for `key`; the effect and the ledger entry are ONE commit. */
  run<T extends JSON>(key: Key, kind: string, request: JSON, effect: (tx: import("./store.ts").Tx) => Promise<T>): Promise<CommandOutcome<T>>;
}
export type TaskCreateOutcome = { status: "created" | "repeat"; id: TaskId } | Refusal;
export interface TaskApi {
  /** Create a task of `kind` through the command ledger (`task.create`). */
  create(key: Key, kind: TaskKindName, input: JSON, owner: import("./store.ts").Owner): Promise<TaskCreateOutcome>;
  list(): Promise<TaskSummary[]>;
}
export interface Channel {
  readonly socketPath: string;
  close(): Promise<void>;
}

// ── needs you (r20, data-model.md §6; the "worth knowing" projection is implemented in packages/server, injected here — durable cannot import server, checks/boundaries.json) ──
export type NeedsSection = "waiting-on-you" | "suggestions" | "worth-knowing";
export interface NeedsYouItem {
  section: NeedsSection;
  /** Same headline shape a gate brief's own headline carries (full-brief.ts). */
  headline: string;
  /** "What it blocks" — a feature name, a row, null if nothing. */
  blocks: string | null;
  /** The default sort's primary key — derived, not stored. */
  stakes: number;
  /** The default sort's secondary key. */
  blockingOthers: boolean;
  /** The default sort's tertiary key (ms epoch). */
  waitingSince: number;
  /** Present for "waiting-on-you" items — links to the gate's own brief. */
  gateId?: GateId;
  /** r60 (FR-055): a concept whose draft somebody shared, to be read and approved. */
  conceptId?: string;
  /** r60 stage 3 (FR-055): a change of the team's set that this person's signature is asked for. */
  proposalId?: string;
  /** r35 (FR-061): private work of the person who asks, added for them alone where their own bench can be read. A factory never sets it, and nothing keeps it. */
  bench?: { spike: string; about: string; /** A command that waits, whole. */ command?: string };
  /** r35 (FR-066): it reaches a person who has focus on. "judged": a gate a judge has looked at. "policy": a rule stopped something. */
  through?: "judged" | "policy";
  /** r35: of a gate that is decided, by whom. */
  decidedBy?: string;
  /** r35 (FR-066): the person who asks has focus on, and this came since. It is in the list all the same. A factory never sets it. */
  held?: true;
  /** r61 (FR-020): what it is about, so that a page can lead there. */
  about?: { kind: "risky"; unit: number; tool: string } | { kind: "stopped" } | /** r63: it stands still, and a person says how it goes on. */ { kind: "halted"; what: string } | /** r63: its pull request is open, or it can go into main. */ { kind: "merge"; what: string } | { kind: "limit" } | { kind: "feed"; itemId: string } | { kind: "policy" } | { kind: "correction" } | { kind: "differences" };
  /** r25 (HOST-1/DIR-6's cross-factory half): which factory this item came from — absent for a single-factory
   * assembly (`assembleNeeds`'s own caller never sets it); the supervisor's own cross-factory aggregation
   * (`workshop/src/cross-needs.ts`) is what first gives this a real value, making `"by-factory"` (left inert
   * in `needs/order.ts` since r20/r21) an actual grouping rather than a no-op. */
  factoryId?: string;
}
export type NeedsOrder = "default" | "oldest-first" | "teammates-first" | "by-factory";
/** The closed vocabulary `NeedsOrder` names — the ONE list a caller validates an `order` value against (the CLI's `kiln needs --order` and the web's `GET /needs?order=` alike, never two
 * independently-typed-out copies that could drift). */
export const NEEDS_ORDERS: readonly NeedsOrder[] = ["default", "oldest-first", "teammates-first", "by-factory"];
/** The port `server` injects so "worth knowing" (drawn from r19's read model, which `durable` cannot import) is the SAME object the browser and `kiln needs`/`kiln status` both read — never two independently-folded copies. */
export interface NeedsApi {
  worthKnowing(): Promise<NeedsYouItem[]>;
  /** r60 stage 3: what waits on this person outside of the factory's own record: the team's space, which `durable` cannot read. */
  waitingOnYou?(): Promise<NeedsYouItem[]>;
  workshopStatus(): Promise<JSON>;
}

// ── the policy port (r20 US6, BRIEF-6, research.md R6: implemented in packages/cli from the SAME kiln.config/ `kiln owner` already validated at startup, injected here — durable cannot import workers/config-roster.ts) ──
/** "A model the policy allows" (BRIEF-6) is `kiln.config/tiers.yaml`'s/`models.yaml`'s own allowlist — never a new policy engine (research.md R6's own scope line). Every evidence-gathering unit is always a
 * re-run of the gate's own JUDGE role, and a judge binds only to the "strongest" tier (constitution II), so one lookup serves both the cost estimate and the allow-check: the model the config resolves a
 * role to RIGHT NOW. Read fresh on every call — no process-lifetime cache in `durable` itself, same discipline as `charter-version.ts`. */
export interface PolicyApi {
  /** `null` when the config names no model for `role`'s own tier — the honest gap (never fabricated). */
  resolveModelFor(role: string): string | null;
}

// ── the health port (r27, research.md R4; implemented in packages/server from the workshop's own signal
// table and `kiln.config/health.yaml`, injected here — durable cannot import workshop) ────────────────────
export interface HealthApi {
  /**
   * Consulted by `tasks/row.ts` before dispatching the walk's NEXT phase, never mid-phase (contracts/
   * broken-guarantee-events.md): a configured pause-only rule (data-model.md §6) whose `when` conditionKey
   * currently has an open signal for this feature's own host. `null` means nothing holds it. Synchronous and
   * stateless — it answers from whatever is live right now, so a condition that clears is never "resumed" by
   * Health (FR-008); the next call simply answers `null` again on its own.
   */
  shouldHold(feature: string): "pause" | "hold" | null;

  /**
   * Reports an already-detected broken guarantee from inside `lane`/`workers` — packages that cannot import
   * `workshop`/`server` any more than `durable` itself can (`checks/boundaries.json`). Fire-and-forget,
   * synchronous: the caller's own refusal (a throw) still happens immediately after this call — Health only
   * RECORDS what already happened, it never suppresses or delays it (H1, observe-never-act). Absent means the
   * report is simply never recorded, the SAME "absent degrades to never acting" discipline every other
   * optional port here documents for itself.
   */
  reportBrokenGuarantee(details: { condition: string; subject: string; headline: string; whyItMatters: string; evidence: unknown; directorAction: string | null }): void;
}

// ── the review port (r45 FR-010; implemented in packages/cli, which may read the code) ────────────────────────
export interface ReviewMaterial { /** Relative to the workspace. */ files: string[]; /** What the judge is told: the feature, and those files. */ text: string }
export interface ReviewApi {
  /** The commit where a feature begins, or null when the workspace has none. */
  start(workspace: string): Promise<string | null>;
  /** What a judge of this feature may read. Never throws. */
  materialFor(feature: string, workspace: string, from: string | null): Promise<ReviewMaterial>;
  /** r44 (FR-006): each place that a judge named, looked up in the code it judged. Never throws. */
  placed?(workspace: string, findings: JudgeFinding[]): Promise<JudgeFinding[]>;
}

// ── the baseline port (r31, BROWN-2, research.md R2; implemented in packages/cli from packages/scan's own
// build-ci.ts inventory, injected here — durable cannot import scan, checks/boundaries.json) ────────────────
export interface BaselineApi {
  /** The repository's own test commands and already-present build warnings/lint findings/untested areas
   * (`scan/src/build-ci.ts`'s own inventory, `profile.ts`'s own risk areas) — read fresh, never cached, so a
   * baseline refresh always reflects the CURRENT inventory. Absent means a gate0 approve never schedules a
   * baseline refresh, the SAME "absent degrades to never acting" discipline every other optional port above
   * documents for itself. */
  inventory(): Promise<{ repoPath: string; testCommands: string[]; buildWarnings: string[]; lintFindings: string[]; untestedAreas: string[] }>;
}

// r31 (BROWN-5): the PR itself — overwritten in place on each open, never append-only, the SAME shape
// `BaselineDocData` already uses. The real URL lives HERE, never in `pull-request.opened`'s own event data
// (R5: the record never holds a forbidden remote/endpoint key).
export interface PullRequestDocData {
  url: string;
  openedAt: number;
}

// ── the pull-request port (r31, BROWN-5, research.md R3; implemented in packages/cli from packages/workshop's
// own `pull-request.ts` and worktree registry, injected here — durable cannot import workshop) ──────────────
export interface PullRequestApi {
  /** Opens a real pull request for `feature`'s own worktree, via `gh pr create` — or answers `"no-remote"`
   * when the factory's own worktree has no real git remote configured (the ordinary, non-error case per the
   * 2026-12-22 clarification; the caller keeps today's direct-commit behavior then, no event, no second
   * mechanism). Absent means the Merge gate's own approve never attempts this at all — the SAME "absent
   * degrades to never acting" discipline every other optional port documents for itself. */
  open(feature: string): Promise<{ status: "opened"; url: string } | { status: "no-remote" } | { status: "failed"; failureReason: string }>;
  /** r35 (FR-020): why `feature` may not be merged because its branch holds code from a spike, or null. A check that cannot run is a reason too. Absent: nothing looks. */
  spikeCode?(feature: string): Promise<string | null>;
  /** A teammate's own direct edit to `feature`'s open pull request (identified by `prUrl`, read from the
   * `kiln.pull-request` doc) — recorded with its real author (FR-025). An empty array when there is none, or
   * when the port is absent. */
  teammateEdits(feature: string, prUrl: string): Promise<{ author: string; commitSha: string }[]>;
  /** r39 (TEAM-6, research.md R7): mirrors a KILN-signed `required-review` approval onto the real pull
   * request via `gh pr review --approve`. Absent degrades to never attempting the mirror — the brief still
   * shows the KILN-side signature, just not mirrored onto the host. */
  postReview(feature: string, prUrl: string, approval: { by: string; decision: "approve" }): Promise<{ status: "posted" } | { status: "failed"; failureReason: string }>;
  /** r39 (TEAM-6, research.md R7/R8): fills `full-brief.ts`'s own former `evidence.ciResult`/
   * `evidence.requiredReviewers` placeholders for real, via `gh pr checks`. Absent degrades to "not yet
   * available," unchanged from before this row. */
  requiredChecks(feature: string, prUrl: string): Promise<{ name: string; status: "pending" | "passed" | "failed" }[]>;
  /** r39 (TEAM-6, research.md R7): the code host's own real merge-queue position, mirrored for display only
   * — `"no-queue"` when the host has none. Absent degrades to "not yet available." */
  queuePosition(feature: string, prUrl: string): Promise<{ position: number; total: number } | "no-queue">;
}

// r31 (BROWN-5, FR-021, research.md R4): the raw CODEOWNERS text, injected here (durable cannot import scan,
// where `profile.ts` captures it) — parsing itself (`contracts/src/codeowners.ts`) is pure and needs no port,
// only the raw text crossing the package boundary does.
export interface CodeOwnersApi {
  /** `CODEOWNERS`' own raw, non-comment, non-blank lines (`scan/src/profile.ts`'s `conventions.codeOwners`) —
   * an empty array when the repository has no CODEOWNERS file at all. Absent means the Work plan brief's own
   * `codeOwners` evidence stays "not yet available," the SAME "absent degrades to never acting" discipline
   * every other optional port documents for itself. */
  rawLines(): Promise<string[]>;
}

// ── the rebase port (r31, BROWN-8, research.md R4; implemented in packages/server from packages/workshop's
// own `rebase.ts` and worktree registry, injected here — durable cannot import workshop) ─────────────────
export interface RebaseApi {
  /** Rebases `feature`'s own worktree onto the repository's current base tip, at one of the two defined
   * points (`"pre-implementation"`, before the Implementation gate; `"pre-pull-request"`, before the Merge
   * gate opens its own pull request). Absent means neither point ever rebases at all — the SAME "absent
   * degrades to never acting" discipline every other optional port documents for itself. */
  rebase(feature: string, point: "pre-implementation" | "pre-pull-request"): Promise<{ outcome: "clean" } | { outcome: "drifted"; drifted: string[] } | { outcome: "conflict"; conflicted: string[] }>;
  /** r60 (research.md R11): the head of the factory's worktree now, and the tip of the base it is built on. Null: there is no worktree, or it cannot be read. */
  head?(): Promise<WorktreeHead | null>;
}
export interface WorktreeHead { head: string; base: string | null }

// ── the team port (r38, data-model.md §9, FR-035; implemented in packages/cli from packages/team's own
// repository.ts, injected here — durable cannot import team, checks/boundaries.json). Unlike RoadmapApi/
// WikiApi (factory.ts), this one lives on Services itself, not merely a FactoryOptions/Factory closure:
// full-brief.ts's own assembleBrief(s: Services, …) is called with only `services` in scope, never the
// full Factory object those two ports' own methods are reached through — the SAME reason health/policy/
// needs/lane/workers already live here instead of only in FactoryOptions. ──────────────────────────────
export interface TeamRoadmapItem {
  id: string;
  short: string;
  deps: string[];
  owner?: string;
}

// r39 (TEAM-4, data-model.md §1, research.md R1): a claim, read the SAME way `TeamRoadmapItem` already is —
// plain data mirrored from the team space's own `claims/*.json` working copy, never a second durable copy.
export interface TeamClaim {
  claimId: string;
  itemId: string;
  workshop: string;
  paths: string[];
  kind: "advisory" | "exclusive";
  createdAt: string;
  renewedAt: string;
  releasedAt?: string;
}
export interface TeamApi {
  /** The subscribed team roadmap's own current items, read directly from the already-pulled team-space
   * working copy — `null` when this workshop has joined no team space at all (absent degrades to "not yet
   * available" in the gate0 brief, the same discipline every other optional port here documents). */
  roadmapItems(): Promise<TeamRoadmapItem[] | null>;
  /** Every claim in the subscribed team space — `null` when no team space is joined (research.md R1b). */
  claims(): Promise<TeamClaim[] | null>;
  /** Pure over `claims()`'s own current data: which claims intersect `paths`, and whether each one actually
   * BLOCKS (an unexpired exclusive claim not owned by the caller's own workshop) — research.md R1b. */
  overlapFor(paths: string[]): Promise<{ claim: TeamClaim; blocking: boolean }[]>;
  /** r39 (TEAM-5, research.md R4): an active cross-workshop `delegated-decider`/`hand-over` grant TO `person`
   * covering `feature` (by `scope: "feature"`) or `gateId` (by `scope: "gate"`) — `null` when no team space is
   * joined or none applies; `move.ts`'s own roster check treats this as equivalent to a roster entry. */
  activeGrantFor(person: string, feature: string, gateId: string): Promise<{ from: string } | null>;
  /** r39 (TEAM-5, T033, research.md R5): THIS feature's own `opinion`/`required-review` requests — shown as
   * attributed evidence (settling nothing; a required-review gate CONDITION on the same data is US4's own,
   * separate, `"9-pr"` concern) — `null` when no team space is joined. */
  /** `late` (FR-020): true only for an `opinion` request answered after its own 7-day expiry — "shown,
   * attributed, but marked as late rather than timely," never a reason to hide or discount the answer. A
   * `required-review` entry has no expiry of its own (research.md R5) and is never late. */
  requestsFor(feature: string): Promise<{ requestId: string; kind: "opinion" | "required-review"; from: string; to: string; decision?: string; revoked: boolean; late: boolean }[] | null>;
  /** r39 (TEAM-6, research.md R8): every `required-review` `TeamRule` whose own `paths` overlap `paths`
   * (typically the feature's own territory), each shown outstanding or satisfied — satisfied once ANY
   * `required-review` request for `feature` has been answered `"approve"` and not revoked (R6's own "satisfied"
   * concept: one place that knows what a signed approval looks like). `null` when no team space is joined. */
  requiredReviewsFor(feature: string, paths: string[]): Promise<{ paths: string[]; reviewer?: string; satisfied: boolean }[] | null>;
  /** r39 (TEAM-7, FR-043, research.md R9): whether the team space's own `knowledge/` directory has a commit
   * strictly after `sinceMs` — mirrors `workshopNewerVersionExists`'s own "the live version moved on since
   * this feature's own pin" signal, read from the team-space repo's own git history (never a factory-local
   * event — publishing to team knowledge is a WORKSHOP-wide fact, not any one factory's). `null` when no team
   * space is joined. */
  knowledgeUpdatedAfter(sinceMs: number): Promise<boolean | null>;
}
