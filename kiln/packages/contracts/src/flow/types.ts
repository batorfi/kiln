// Shapes of a flow definition (data-model §2–3). Types only.
import type { FlowVersion, GateKey, MoveKind } from "../moves.ts";

/** Deterministic predicates only — never an LLM. Shape from docs/concepts/ui-flow.md §4.1, §5.1. */
export interface AppliesWhen {
  paths?: readonly string[];
  labels?: readonly string[];
  /** Experience design: the row cites a charter journey step. */
  journeys?: "any";
  /** UI review: ui_files_changed, tokens_changed, routes_changed. An added gate may also name `dependencyChanged`/`lockfileChanged` here — both booleans on `DiffFacts`, read the same generic way. */
  diff?: readonly string[];
  /** r26, added gates only: matched against `DiffFacts.fileTypesChanged` — unlike `diff`, this can't be a bare boolean-name lookup, since the fact itself is a list, not a flag. */
  fileTypes?: readonly string[];
  /** r26, added gates only: matched against `DiffFacts.changedLines` (strictly greater than). */
  sizeOverLines?: number;
}

// ── r14: the rules the walk executes (specs/012-…/data-model.md §1–§2). All additions are OPTIONAL: flow v1 and every r12 record stay valid. ──────────────────────────────────────
/** Where a reject may send work: an earlier gate, `@build` (after Implementation, before Code review — the code itself) or the roadmap. */
export type Target = GateKey | "@build" | "roadmap";
/** What a move does next. `not-admitted` is the admission crossing's reject: nothing is admitted and the walk ends. */
export type Leads = "next" | "same-gate" | "workers-then-same-gate" | "rebuild-then-recross" | "split" | "roadmap-edit" | "not-admitted";
export interface MoveRule {
  /** Corrective kinds (revise, reject, restart, split+revise) carry a note, which becomes the next step's instruction. */
  note: "required" | "optional";
  leads: Leads;
  /** `reject` only: what the move may name besides its own gate. `default` is where a reject with no target goes. */
  targets?: { earlier: true; roadmap?: boolean; default: "same-gate" | "@build" };
}
export type Delegable = "never" | "default" | "explicit";

export interface GateDefinition {
  /** A built-in gate's own `GateKey`, or (r26, `origin: "added"`) an arbitrary id a gate file declares — `validate.ts` already treats this as plain `string` internally (`g.key as string`), so the field is typed that way here rather than the closed built-in union. */
  key: GateKey | string;
  /** The plain name people read. v1 = the first program's names; v2 = GATE-1's. */
  name: string;
  /** One question per gate (v2 only; v1 carries none). */
  question?: string;
  /** Declared, never evaluated here: when the gate applies (flow v2's two interface gates). Evaluation is r14's. */
  appliesWhen?: AppliesWhen;
  /** A deterministic evidence role that is not a model (UI review: "ui-checker"). */
  check?: string;
  phase: "program" | "contract" | "build-and-prove" | "release";
  /** The moves a PERSON may make here. */
  moves: readonly MoveKind[];
  /** Automatic kinds the factory may apply before a person decides (Verification: ["mitigate"]). */
  automatic?: readonly MoveKind[];
  /** The judge role for this gate, if any. */
  judge?: string;
  /** r33 (T024, data-model.md §6/§7, research.md R3): the producer role this gate's `judge` reviews — the fact
   * cross-family judging needs ("a judge's own model family must differ from its gate's author's"). Present
   * only alongside `judge`. For 6-review/6a-ui-review/7-verification this is a grounded, already-observable
   * fact (their own REVISE rule is literally named `REVISE_TO_WORKERS`, and `walk/input.ts`'s `script.real`
   * test wiring always binds "author" to role "worker" at every gate it reaches) — "worker" for all three.
   * For 2-architecture/2a-experience this names `producers`' own listed candidate (architecture-designer,
   * ux-designer) by the same contract-phase reasoning, though neither role is wired into any real fixture yet
   * (roster.producers' own comment: "informational until roles become files") — a judge at one of these two
   * gates is checked only once some future config actually binds that role; until then there is nothing to
   * compare against, so the check has nothing to refuse (never silently treated as a pass either). */
  author?: string;
  /** Verification only: automatic fix rounds before the gate opens for a person. */
  mitigationCap?: { default: number; min: number; max: number };
  /** Absent = built-in. `added` is r26's: the check refuses arming on it and follows `after` for cycles. */
  origin?: "built-in" | "added";
  /** Reserved for added gates (r26): where the gate sits — a built-in `GateKey` or another added gate's own `key`. */
  after?: GateKey | string;
  /** r26: a flow may not drop this gate for a feature whose paths/labels match — checked by `validateFlow` (FLOW-5/FLOW-7). Distinct from `appliesWhen`: this is a per-FLOW constraint on which gates a chosen flow may omit, never a per-feature applicability rule. */
  teamRequired?: { paths?: readonly string[]; labels?: readonly string[] };
  /** One rule per move kind in `moves` (and per `automatic` kind). */
  rules?: Partial<Record<MoveKind, MoveRule>>;
  /** Triage may skip this gate. Concept and Architecture only — never Documentation, never a judged gate after Architecture. */
  triage?: "skippable";
  /** The unattended tail may be armed here (Specification only). Data and check in r14; r21 acts on it. */
  armsTail?: true;
  delegable?: Delegable;
  /** The commit a `restart` rebuilds from (Implementation). */
  restorePoint?: true;
}

export interface RoleRoster {
  version: FlowVersion;
  /** Judge roles — strongest model only (P-II). */
  judges: readonly string[];
  /** Known producer roles (informational until roles become files). */
  producers: readonly string[];
  /** r33 (T024): judge role name → that judge's own gate's `author` role name, for every gate that declares
   * both — derived from `gates` by whoever builds this `RoleRoster` (v2.ts's own `flowOf`), never hand-kept
   * separately twice. Absent (or missing an entry) on a flow with no such gates (v1) or no author named yet. */
  judgeAuthors?: Readonly<Record<string, string>>;
}

export interface FlowDefinition {
  version: FlowVersion;
  /** v1: exactly ten entries (gate0, then 1…9). v2: twelve, in order: gate0, 1, 2, 2a, 3, 4, 5, 6, 6a, 7, 8, 9. */
  gates: readonly GateDefinition[];
  roster: RoleRoster;
  /** A flow may forbid triage skipping altogether (`no_triage_skip`). */
  noTriageSkip?: boolean;
  /** r29 (GREEN-5): Verification must pass a clean-clone check before an `approve` is accepted — the foundation flow's second stricter-than-default key, read from a flow file's `verify_from_clean_clone`. */
  verifyFromCleanClone?: boolean;
  /** r26: every gate ANY configured gate file marks `teamRequired`, across the whole workshop — not only
   * this flow's own `gates`. `validateFlow` refuses this flow if it omits one of these UNCONDITIONALLY
   * (no `paths`/`labels` at all). A caller populates this once per workshop, the same value on every flow it
   * checks; it is data carried alongside the flow being checked, never itself validated as part of it. */
  knownRequiredGates?: readonly GateDefinition[];
}

// ── r26: naming a feature's pinned flow, and an added gate's own deterministic diff predicates ────────────────────────────────────────────────────────────────────────────────
/** How a feature's own pinned flow is named and replayed: a built-in version, unchanged, or a loaded custom flow by name and version (research.md R5). */
export type FlowRef = { kind: "builtin"; version: FlowVersion } | { kind: "custom"; name: string; version: number };
/**
 * Deterministic, added-gate-only diff predicates (FLOW-4) — a sibling to `BuiltFacts`, never a replacement: `BuiltFacts` is read once, at UI review's own fixed slot, for the two
 * BUILT-IN interface gates; an added gate's `applies_when` may need re-evaluating at any later gate (FLOW-6 step 4), so the two are computed and consulted separately (research.md R4).
 */
export interface DiffFacts {
  dependencyChanged?: boolean;
  lockfileChanged?: boolean;
  /** Distinct extensions actually touched (e.g. [".sql", ".ts"]), matched against a gate's own `fileTypes`. */
  fileTypesChanged?: readonly string[];
  /** Total added+removed lines in the diff, compared against a gate's own `sizeOverLines`. */
  changedLines?: number;
}

// ── facts, applicability and reasons (contracts/flow-data.md §3) ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** What the feature is, known at admission. Supplied (r18 will compute it from the roadmap); a missing fact is FALSE, and the reason says `absent`. */
export interface AdmissionFacts {
  paths?: readonly string[];
  labels?: readonly string[];
  journeys?: readonly string[];
}
/** What was actually changed, read once at UI review's slot. */
export interface BuiltFacts {
  ui_files_changed?: boolean;
  tokens_changed?: boolean;
  routes_changed?: boolean;
}
export type PredicateState = "match" | "no-match" | "absent";
/** WHY a gate applies or not: canonical JSON, so the same facts give the same bytes. */
export interface Reason {
  rule: { paths?: readonly string[]; labels?: readonly string[]; journeys?: "any"; diff?: readonly string[]; fileTypes?: readonly string[]; sizeOverLines?: number };
  evaluated: { paths?: PredicateState; labels?: PredicateState; journeys?: PredicateState; diff?: PredicateState };
  verdict: boolean;
  text: string;
}
export interface Applicability {
  gate: GateKey;
  applies: boolean;
  why: "rule" | "required" | "unconditional" | "became-applicable";
  /** Absent for a gate with no rule (it always applies). */
  reason?: Reason;
}
/** One thing `validateFlow` found wrong. Stable codes are listed in contracts/check-flow.md §2. */
export interface Fault {
  code: string;
  gate?: GateKey;
  detail: string;
}
