// What the task kinds and the APIs share inside one open factory. The store is attached after it opens; task handlers read it at run time (after open), never at definition time.
import type { Slots } from "./gate/slots.ts";
import type { RiskySlots } from "./tasks/risky-slots.ts";
import type { Watch } from "./walk/watch.ts";
import type { Hooks } from "./hooks.ts";
import type { Store } from "./store.ts";
import type { CourseApi, BaselineApi, CharterApi, ConceptsApi, EvidenceApi, LabelsApi, CleanCloneApi, CodeOwnersApi, HealthApi, LaneApi, NeedsApi, PolicyApi, PullRequestApi, FeatureWorkApi, RebaseApi, ReviewApi, TeamApi, WorkersApi } from "./types.ts";

export interface Services {
  store: Store;
  hooks: Hooks;
  now: () => number;
  /** True once waiting gates can accept moves again (FR-043). Until then a mutating call answers `not-ready`. */
  ready: boolean;
  /** The owner-level wait slots of the gates' decision steps (memory by design, research R2). */
  slots: Slots;
  /** r21 (HITL-2, research.md R5): the SAME register-wait-deliver idiom as `slots`, keyed by (unit, callId), for a risky tool call paused on a person's decision. */
  riskySlots: RiskySlots;
  /** The lane port, injected by whoever composes the factory (durable cannot import lane). */
  lane?: LaneApi;
  /** r16 T019: the workers port, injected by whoever composes the factory (durable cannot import workers). A unit with no `role` never reads this — the scripted stand-in is unaffected. */
  workers?: WorkersApi;
  /** r20: the needs-you port, injected by whoever composes the factory (durable cannot import server). Absent means "worth knowing" degrades to empty, same discipline as `lane`/`workers`. */
  needs?: NeedsApi;
  /** r20 US6: the policy port (BRIEF-6), injected by whoever composes the factory (durable cannot import workers/config-roster.ts). Absent means "request more evidence" degrades to "the model policy is not configured" (honest, not fabricated). */
  policy?: PolicyApi;
  /** r27 (research.md R4): the health port, injected by whoever composes the factory (durable cannot import workshop). Absent means the walk's step driver never holds — the same "absent degrades to never acting" discipline `lane`/`workers`/`needs`/`policy` already document for themselves. */
  health?: HealthApi;
  /** r69: where the course of each step is written. Absent: nobody can watch one, and nothing else changes. */
  courses?: CourseApi;
  /** r63: how a feature begins and is worked on. Absent: only a command begins one, and a feature begun this way waits until an owner that has it runs. */
  work?: FeatureWorkApi;
  /** r45 (FR-010): what a judge may read. Absent: it is told nothing, and one on a model elsewhere is refused every file. */
  review?: ReviewApi;
  /** r38 (data-model.md §9): the team port, injected by whoever composes the factory (durable cannot import
   * team). Lives here, not only on `FactoryOptions` (unlike `roadmap`/`wiki`), because `full-brief.ts`'s own
   * `assembleBrief` reads it directly from `Services` with no `Factory` object in scope (`types.ts`'s own
   * `TeamApi` comment). Absent means gate0's own `teamRoadmap` evidence field reads "not yet available" —
   * the SAME "absent degrades to never acting" discipline `lane`/`workers`/`needs`/`policy`/`health` already
   * document for themselves. */
  team?: TeamApi;
  /** r31 (BROWN-2, research.md R2): the baseline-inventory port, injected by whoever composes the factory
   * (durable cannot import scan). Absent means gate0's own approve never schedules a baseline refresh, the
   * SAME "absent degrades to never acting" discipline `lane`/`workers`/`needs`/`policy`/`health`/`team`
   * already document for themselves. */
  baseline?: BaselineApi;
  /** r31 (BROWN-5, research.md R3): the pull-request port, injected by whoever composes the factory (durable
   * cannot import workshop). Absent means the Merge gate's own approve never attempts to open one, the SAME
   * "absent degrades to never acting" discipline every other optional port above documents for itself. */
  pullRequest?: PullRequestApi;
  /** r31 (BROWN-8, research.md R4): the rebase port, injected by whoever composes the factory (durable
   * cannot import workshop). Absent means neither rebase point ever acts, the SAME "absent degrades to never
   * acting" discipline every other optional port above documents for itself. */
  rebase?: RebaseApi;
  /** r31 (BROWN-5, FR-021, research.md R4): the raw CODEOWNERS text, injected by whoever composes the factory
   * (durable cannot import scan). Absent means the Work plan brief's own `codeOwners` evidence stays "not yet
   * available," the SAME discipline every other optional port above documents for itself. */
  codeOwners?: CodeOwnersApi;
  /** r29 (research.md R4): the factory's own charter/design-system reader, injected by whoever composes the factory (durable cannot import scan/server). Absent means the yardstick reads "not yet available". */
  charter?: CharterApi;
  /** r34: where a cited knowledge page came from and how settled it is (durable cannot import knowledge). Absent means a brief says "labels not available" beside each page. */
  labels?: LabelsApi;
  /** r35: what is known about the features of the roadmap (durable cannot read knowledge pages). Absent: a brief says nothing about it. */
  evidence?: EvidenceApi;
  /** r60: the words behind the versions a feature is pinned to (durable cannot import knowledge). Absent: a step gets no background and a brief names versions only. */
  concepts?: ConceptsApi;
  /** r29 (research.md R9): the clean-clone runner, injected by whoever composes the factory (durable cannot import workshop). Absent means a clean-clone check records `fail` ("no clean-clone port wired"), never a silent pass. */
  cleanClone?: CleanCloneApi;
  /** r14: tells a waiting `feature next` that something changed for a feature (never a source of truth; the answer is re-read from the store). */
  watch: Watch;
  /** r66: ends the waits for other features, and tells the board of one feature now. Set by the factory. */
  /** r66: tries features together while Merge is open. */
  pairs?: import("./walk/pairs.ts").Pairs;
  waits?: import("./walk/wait.ts").Waits;
  tellBoard?: (feature: string) => Promise<void>;
  /** r22 (US1, research.md R8): `kiln.config/`'s own directory — `durable` CAN import `record` directly
   * (boundaries.json), unlike `lane`/`workers`/`server`, so this is a plain path, not a port. Defaults to the
   * SAME repo-relative resolution `cli/src/real-workers.ts`'s own `DEFAULT_CONFIG_DIR` already uses. */
  configDir: string;
  /** r33 (data-model.md §3): this running process's own factory name — `kiln.config/factories/<name>.yaml`'s
   * `<name>`. Defaults to `"default"` when the caller names none (`factory.ts`'s own `DEFAULT_FACTORY_ID`). */
  factoryId: string;
  /** r33 (research.md R2): the raw store directory `opts.store` opened against — `move.ts`'s own gate0
   * admission handler needs this (not just the already-open `store: Store`) to open a SEPARATE admin-writer
   * connection via `record/config-apply.ts`'s `applyConfigChange`, the SAME way `config-commands.ts`'s
   * `--apply` already does, tolerating a race against this SAME live owner (research R19). */
  storeDir: string;
  /** r15: delivers committed events to consumers (research R8). Set by the factory. */
  backbone?: import("./record/backbone.ts").Backbone;
  /** Settles when waiting gates can take moves again (the factory's `ready`). A walk's row asks it before it uses the gate API: a step that resumes during start-up must WAIT for readiness, not fail on `not-ready`. */
  whenReady?: Promise<void>;
}
