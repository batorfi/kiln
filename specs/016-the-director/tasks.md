---

description: "Task list for the director (row r18)"
---

# Tasks: The director (row r18)

**Input**: Design documents from `/specs/016-the-director/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md); [research.md](./research.md) (R1–R8), [data-model.md](./data-model.md), [contracts/](./contracts/) (`director-draft.md`, `director-proposal.md`, `director-question.md`), [quickstart.md](./quickstart.md).

**Tests**: **Included — they are the acceptance.** The row's own words are "100% of planner drafts that fail the deterministic check are recorded as failed and are never shown to a person as though they had passed" (SC-001) and "0 gates settle, and 0 domain events commit, as a side effect of asking a question" (SC-006) — a guarantee nobody tried to break proves nothing (r13–r17's lesson, carried forward, per `contracts/director-draft.md`/`director-question.md`'s own guarantee sections).

**Organization**: by user story, in the order the *implementation* needs them, not the spec's P1/P1/P1/P2/P3 display order. **Foundational (the planner role, the tier default, the three new event types, the Draft/Proposal shapes) → US3 (the planner resolves as a role like any other — proves the cheapest, most load-bearing piece before anything drafts) → US1 (a draft exists and is checked) → US2 (a draft's proposals can be accepted/rejected — needs US1's draft shape) → US4 (the deterministic core is unchanged, and `roleVersion` resolves live — a cross-cutting proof over US1–US3's own mechanism) → US5 (the record-answered Q&A surface — independent of drafts/proposals, lowest priority, no shared code with US1/US2) → Polish**. This mirrors r17's own tasks.md departing from spec display order for the same reason: US3 is spec P1 but is almost entirely Foundational-adjacent config work, so doing it first proves the planner can run at all before anything drafts with it.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: can run in parallel (different files, no dependency on an unfinished task)
- **[Story]**: US1…US5 as in [spec.md](./spec.md); Setup, Foundational and Polish tasks have none
- Paths are relative to the repository root. `kiln/` is the codebase. Abbreviations: `C/` = `kiln/packages/contracts/`, `R/` = `kiln/packages/record/`, `D/` = `kiln/packages/durable/`, `W/` = `kiln/packages/workers/`, `DIR/` = `kiln/packages/director/` (new source, pre-existing package stub), `CLI/` = `kiln/packages/cli/`, `K/` = `kiln/checks/`, `T/` = `kiln/tests/`, `S/` = `specs/016-the-director/`, `CFG/` = `kiln.config/`.

## Ground rules (from the plan, the Constitution Check, and research.md)

- **Every r13–r17 test stays green at every commit.** `contracts/flow/v2.ts`'s `roster` is never touched (research R3) — if a task seems to need adding `"planner"` to `roster.judges`/`roster.producers`, stop: that roster is scoped to the 12-gate flow's own author/judge roles, not director-scheduled standalone roles.
- **`workers/src/config-roster.ts`'s `entryFor` gets exactly one targeted addition (research R2): an unbound `kind: "planner"` role resolves to `"strongest"`.** Everything else about `bindRole`/`isJudge`/`bindConversationRole` is reused unmodified — if a task seems to need a second tier-resolution path for the planner, stop.
- **A planner unit's `UnitSpec` never carries a pre-resolved `roleVersion` (FR-031, research R6).** The only thing that ever writes a real integer to `unit.started`'s `roleVersion` field is `config-roster.ts`'s existing live resolution at the unit's actual start — if a task seems to resolve a version at plan/draft time and thread it through, stop: that is the exact gap r17 flagged and this row closes by construction.
- **`checkDraft` is a pure function: `(draft, snapshot) => DraftCheckResult`, no I/O inside it (FR-012, research R5).** The caller reads one committed-state snapshot once and passes it in — if a task seems to have `checkDraft` itself read the store, stop.
- **No draft kind wires into any gate's own live brief this row (Clarifications).** `durable/tasks/roadmap.ts`'s `{ kind: "roadmap", factory }` brief and `contracts/flow/engine.ts`'s `consequence()`'s `"split"` case are both read-only references for this row, never edited — if a task seems to change either, stop.
- **Every draft's `citations` field is `[]` (Clarifications, constitution X) — no knowledge index exists.** Never stub partial knowledge-index content to make a test pass.
- **`accept`/`reject` go through the owner's live channel (research R8), never the ownerless admin writer.** If a task seems to use `durable/src/admin.ts`'s writer (r17's pattern for config/model checks) for a proposal decision, stop: a proposal belongs to a specific feature's in-flight state, which only the owner may write.
- **The Q&A surface commits zero events, under every input, including an unsupported template (FR-043).** If a task seems to need a `question.asked`/`question.answered` catalog entry, stop — none exists, by design (research R7).
- Every phase ends with a commit and a recorded checkpoint in `S/baseline.md`. Nothing here edits `specs/ROADMAP.md`: closing r18 is the human's Roadmap-gate move. `legacy/` is not touched.

---

## Phase 1: Setup

**Purpose**: the baseline reading, the fixture trees, and the directories the design needs.

- [X] T001 Take the **"before"** readings and create `S/baseline.md`: Node/npm versions; `cd kiln && npm test`, `npm run proof`, `npm run check` exit codes, counts and seconds (r17's closing state, PR #10); `git rev-parse HEAD:legacy` and the hash of `specs/ROADMAP.md`.
- [X] T002 [P] Scaffold `DIR/src/` and `DIR/tests/` (the package's first source files — `kiln.json`, `checks/boundaries.json`'s layer entry, `kiln/package.json`'s `#director/*` import-map alias, and the actor-grammar literal `"director"` all already exist; only `src/`/`tests/` are missing).
- [X] T003 [P] `CFG/agents/planner.md` (data-model.md §1): `role: planner`, `kind: planner`, `tools: []`, `judges_gate: null`, `version: 1`, matching `worker.md`'s exact frontmatter+body shape.
- [X] T004 [P] `kiln/fixtures/planner-drafts/<case>/` trees, one per spec Edge Case / FR-010 fault: `unresolved-role/`, `unresolved-row/`, `dependency-cycle/`, `unattributed-change/` — each a full draft-shaped fixture (a `draft.json`, checked against the shared `snapshot.json`), named for the failure it proves, mirroring r17's `fixtures/kiln.config-invalid/<case>/` convention. **Correction**: `stale-proposal-target/` is NOT a static fixture — the stale-refusal scenario is inherently a two-step mutation (draft, then an independent edit), proven directly in `durable/tests/record/proposal.test.ts` and `cli/tests/director-commands.test.ts` with synthetic content instead; a single JSON file can't represent "and then this changed."
- [X] T005 [P] `kiln/fixtures/planner-drafts/valid-work-plan/` and `valid-roadmap-proposal/` and `valid-split/` — one clean, passing fixture per draft `kind` (FR-004), each with `choices[]`/`citations: []`/`proposals: []` populated per data-model.md §2.

**Checkpoint**: `npm test` and `npm run check` unaffected (new fixtures and an empty `director/src/` don't change any existing behavior yet).

---

## Phase 2: Foundational (the role, the tier default, the event types, the shared types — blocking)

**Purpose**: everything every user story needs before anything drafts, checks, or decides. **No runtime behavior changes outside `config-roster.ts` yet.**

**⚠️ CRITICAL**: no user story work begins until the checkpoint at T013.

- [X] T006 [P] `C/src/events/catalog/director.ts` (research R7): `directorEntries: CatalogEntry[]` — `director.draft-created` (`draftId`, `kind: oneOfStr("roadmap-proposal","work-plan","split")`, `unit`, `tier`, `...contentPair("draft")`), `director.draft-checked` (`draftId`, `result: oneOfStr("pass","fail")`, `faults: arrayOf(obj({code: nonEmpty, detail: nonEmpty}))`), `director.proposal-decided` (`proposalId`, `draftId`, `decision: oneOfStr("accepted","rejected")`, `decidedBy: nonEmpty`) — built with `builder.ts`'s existing `entry`/`obj`/`contentPair`/`oneOfStr`/`arrayOf` helpers, no new builder needed. Tests `C/tests/catalog.test.ts` gains the three new types' shape round-trip.
- [X] T007 `C/src/events/catalog/index.ts`: `directorEntries` spread into `all` (depends on T006). Tests: the existing "every catalog type has a unique name" / "every schema is a closed object" sweep now covers the three new types with no special-casing.
- [X] T008 [P] `DIR/src/draft.ts` (data-model.md §2): the `Draft`/`Proposal` TypeScript types; `kiln.draft/<draftId>` document shape; `draftId` assignment (opaque, assigned at draft-completion, not content-hashed — per data-model.md §2's note distinguishing this from r17's write-once config blobs). No store I/O in this file yet — pure type/shape definitions and an id-assignment helper. **Correction**: lives in `C/src/director/draft.ts` instead, not `DIR/`  — `durable/src/record/proposal.ts` (T028) needs the exact same shape without `durable` ever importing `director` (`checks/boundaries.json`); `contracts` (zero imports, already the layer both `director` and `durable` can see) is where a shape two unrelated-by-boundary layers must share has to live. `newDraft` uses the global `crypto.randomUUID()`, never `node:crypto` (`contracts` has `builtins: "none"`).
- [X] T009 [P] `W/src/config-roster.ts` (research R2): `entryFor` — when `config.tiers[role]` is `undefined` **and** `roleFile.kind === "planner"`, resolve `tier` to `"strongest"` instead of throwing `UnknownRoleError`; every other role, and every explicitly-bound planner (cheap or not), is unaffected. Tests `W/tests/config-roster.test.ts`: an unbound `planner` role (T003's fixture, no `tiers.yaml` entry) resolves `tier: "strongest"`; an unbound `work`/`judge`/other-kind role still throws `UnknownRoleError` exactly as before; an explicitly-bound `planner: standard` entry resolves `"standard"`, unchanged.
- [X] T010 [P] `kiln check config` run against the real `kiln.config/` tree with T003's `planner.md` added: confirm `checkRole` (unchanged, `record/src/config/schema.ts`) passes it with no kind-specific code path (research R1) — a manual confirmation recorded in `S/notes.md`, not a new test (nothing in `schema.ts` changed).
- [X] T011 `DIR/src/checks.ts` (contracts/director-draft.md, research R5): `checkDraft(draft: Draft, snapshot: CommittedStateSnapshot): DraftCheckResult` — pure, no I/O; the three rules (every named role/row/dependency resolves in `snapshot`, no dependency cycle, every person-attributed change present as a `Proposal` never folded in as applied) each producing their own fault code (`unresolved-role`/`unresolved-row`/`unresolved-dependency`, `dependency-cycle`, `unattributed-change`) (depends on T008). Tests `DIR/tests/checks.test.ts`: T004's five fault fixtures each produce exactly their own code and nothing else; T005's three valid fixtures each pass with `faults: []`; the same draft checked twice against an unchanged snapshot (object equality not required — value equality is) reaches the identical result both times (FR-012).
- [X] T012 [P] `DIR/src/questions.ts` scaffolded with its four template names only (`state`, `order`, `history`, `cause`) and a `UnsupportedTemplateError` — full implementation is US5's (Phase 7); this task exists only so Foundational's own type surface is complete for anything that imports it.
- [X] T013 **Checkpoint**: `npm test` green (T006–T012's new unit-level tests); `npm run check` unaffected (no new `kiln check` subcommand this row — `checkDraft` is never reached from bare `kiln check`, by design, research R5); commit; append to `S/baseline.md`.

**Checkpoint**: the planner role resolves (with a recorded default), the three new event types exist and validate, `checkDraft` is proven pure against every fixture — but nothing yet schedules a real planner unit.

---

## Phase 3: User Story 3 — the planner is a role like any other, strongest tier by default (Priority: P1)

**Goal**: an engineer looks at `agents/planner.md`/`tiers.yaml` the same way they'd look at any other role; it resolves through the exact same mechanism, with a recorded default.

**Independent Test**: add `agents/planner.md` and run `kiln check config`; show it resolves through the same validation every role uses; rebind it to a cheaper tier and show the check still passes (unlike a judge's weak binding) and the bound tier is what a planner step actually records.

- [X] T014 [P] [US3] Acceptance Scenario 1 (role-shape validation, no planner-specific path): `R/tests/config/schema.test.ts` gains a case asserting T003's `planner.md` validates through `checkRole` with the identical code path as `worker.md` — same function, no `kind === "planner"` branch exists anywhere in `schema.ts` (grep-asserted, not just behaviorally asserted). Already covered by T010's manual confirmation; this task turns it into a standing regression test.
- [X] T015 [P] [US3] Acceptance Scenario 2/3 (default vs. explicit tier): extends T009's `config-roster.test.ts` suite with the exact scenario text — no `tiers.yaml` entry → `"strongest"`; an explicit `planner: standard` entry → `"standard"`, accepted (never refused the way `judge-weak-tier` is — `lane/src/affinity.ts`'s `bindAll`/`judgeUnitsBoundStrongest` never run against the planner, confirmed by it not being in `roster.judges`, research R3).
- [X] T016 [US3] Acceptance Scenario 4 (mechanism identity with every other producer role): `W/tests/config-roster.test.ts` gains a case resolving `planner` and `worker` side by side, asserting both go through the identical `entryFor`/`bindConversationRole` call shape, the same `TIER_TIMEOUTS` lookup, and the same `roleVersion` recording discipline (R6) — the only difference is the one `kind === "planner"` default-tier branch (T009), nothing else.
- [X] T017 [US3] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: the planner is provably configured through r17's own mechanism, with zero parallel path — proven before anything drafts with it.

---

## Phase 4: User Story 1 — a planner's draft that fails a check never reaches a person (Priority: P1)

**Goal**: the row's own first acceptance line, made real: a planner unit runs, produces exactly one labelled draft, which is checked before anyone sees it.

**Independent Test**: have the planner draft a work plan naming a role with no `agents/<role>.md` file; run the deterministic check; show it fails by name and the draft is never shown as anything but a failed check.

- [X] T018 [US1] `DIR/src/planner.ts` (contracts/director-draft.md Step 1): schedules an ordinary `kiln.unit` task with `role: "planner"` (FR-003) — **never** populates `UnitSpec.roleVersion` (FR-031, research R6, the Ground rule above). Parses the unit's completed output into exactly one `Draft` of exactly one `kind` (FR-004); a unit producing zero or more than one parses as a failed unit, the same way any producer's malformed output already fails its unit (depends on T008, T009).
- [X] T019 [US1] `director.draft-created` commits through the unit's own existing completion commit path (no new commit primitive — one more event in `unit.settled`'s own batch), `draftRef`/`draftDigest` pointing at the stored `kiln.draft/<draftId>` document (depends on T006, T018). Tests `DIR/tests/planner.test.ts`: T005's three valid fixtures, driven through a fake-unit-output harness (the same style `durable/tests/record/unit-events.test.ts` already uses for role-bound units), each produce exactly one `draft-created` event naming the right `kind`/`tier`.
- [X] T020 [US1] Wire `checkDraft` (T011) to run immediately after `director.draft-created` commits, committing `director.draft-checked` with `result`/`faults` (depends on T011, T019). Tests: T004's five fault fixtures, driven end-to-end (unit output → draft-created → draft-checked), each produce the right fault code on `draft-checked`; T005's three valid fixtures produce `result: "pass"`, `faults: []`.
- [X] T021 [P] [US1] `CLI/src/director-commands.ts`'s `ask-draft` subcommand (contracts/director-draft.md Step 3, record-commands.ts's own offline-read pattern): `kiln director ask-draft <draftId> --store <dir>` reads the draft document and its `checked` field, printing it labelled **draft** (pass) or **failed check** (fail, naming every fault) — never silently omitted, never shown as decided (depends on T008, T020).
- [X] T022 [P] [US1] `CLI/src/main.ts`: dynamic-import dispatch for `director`, next to `owner`/`gate`/`feature` (depends on T021).
- [X] T023 [US1] `CLI/tests/director-commands.test.ts`: Acceptance Scenario 1/2/3 end to end through the real CLI binary — T004's `unresolved-role/` fixture's draft shown labelled **failed check** naming `unresolved-role`; T005's `valid-work-plan/` shown labelled **draft**, never **decided**.
- [X] T024 [US1] Acceptance Scenario 4 (determinism, SC-001): re-run T020's check against each of T004's five fixtures a second time with nothing in the snapshot changed; assert byte-identical `result`/`faults` both times — the row's own purity guarantee (FR-012), proven, not assumed.
- [X] T025 [US1] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: a planner drafts, a deterministic check runs before any person sees it, and a failed draft is never presented as valid — SC-001 proven across every fault rule this row defines.

---

## Phase 5: User Story 2 — the planner never silently changes a row the engineer wrote; it only proposes (Priority: P1)

**Goal**: a draft's change to a person-attributed row exists only as a labelled proposal until a person's own accept.

**Independent Test**: give the planner an input containing an engineer-written row; have it draft a change; show the draft records it as a proposal, the engineer's original is unaffected until a decision, and accept/reject is the only way it ever takes effect.

- [X] T026 [US2] `D/src/channel/protocol.ts` (research R8): `ChannelRequest` union and `OPS` array gain `{ id: number; op: "proposal.decide"; key: Key; proposalId: string; decision: "accepted" | "rejected"; decidedBy: string }`; `ChannelResult` gains the decision outcome type. Tests `D/tests/channel/protocol.test.ts`: the new op parses/round-trips exactly like the existing five.
- [X] T027 `D/src/channel/server.ts`: dispatch `case "proposal.decide":` next to `case "gate.move":`, calling a new `handlers.decideProposal(...)` (depends on T026).
- [X] T028 `decideProposal(s, key, draftId, proposalId, decision, decidedBy)` handler — reads the proposal (embedded in its owning draft, data-model.md §4), checks the live target's current content digest against the proposal's own `originalDigest`; on a match, commits exactly the named change plus `director.proposal-decided` through the existing exactly-once ledger (key+requestHash); on a mismatch, refuses `"stale"` by name, never applying over the newer value. **Correction**: lives in `D/src/record/proposal.ts` (a new file, alongside `config-blob.ts`), not `owner.ts` directly — `owner.ts` is a two-line wrapper over `openFactory`/`factory.serve()`; the channel's actual handler object is built inside `factory.ts`'s own `serve()` closure (where `services` is already in scope), so that's where `decideProposal: (...) => decideProposal(services, ...)` is wired in. Introduces a new mutable `kiln.draft-target` doc family (the generic, bounded stand-in for "wherever a real row lives" — Clarifications) and reuses `config-blob.ts`'s write-once blob store verbatim for a proposal's "proposed" text. Tests `D/tests/record/proposal.test.ts` (not `owner.test.ts` — no such file existed to extend): accept changes exactly the named target and nothing else (FR-022); a repeated identical request returns `"repeat"`; a different request on the same `key` refuses `key-conflict`; an edited target since the draft refuses `"stale"`; a missing/already-decided proposal refuses `invalid-move`.
- [X] T029 [P] [US2] `CLI/src/director-commands.ts`'s `accept`/`reject` subcommands (contracts/director-proposal.md, gate-commands.ts's own owner-channel pattern): `kiln director accept|reject <proposalId> --store <dir> --by <actor> --key <key> [--reason <text>]` — `connect(channelSocketPath(...))` → `client.<op>` → one JSON line → `client.close()`, same exit-code convention (0 any answered request including a refusal, 3 unreachable, 4 outcome-unknown) (depends on T028).
- [X] T030 [US2] Acceptance Scenario 1/2 (proposal recorded, original unaffected until decided): `CLI/tests/director-commands.test.ts` drives a work-plan draft (T018) whose target is a person-attributed row; confirms the draft's `proposals[]` holds `targetRef`/`originalDigest`/`proposedRef`/`proposedDigest`/`reason`, and that the row's own live value is untouched before any decision (depends on T018, T029).
- [X] T031 [US2] Acceptance Scenario 3/4 (accept applies exactly one thing; reject leaves original, never auto-retried, SC-002/SC-004): extends T030's suite — accept changes exactly the named target; reject leaves the original value and records the decline with no automatic retry; a repeated accept with the same `--key` returns `"repeat"`.
- [X] T032 [US2] Edge Case (stale target, FR-021): extends T030's suite — accept the same proposal's `proposalId` after directly editing its `targetRef` through the engineer's own normal path; confirm `refused: "stale"`, never applied over the newer value.
- [X] T033 [US2] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: the planner is provably a producer, never a decider — every path to a changed value runs through a person's own committed accept.

---

## Phase 6: User Story 4 — the deterministic core still holds with a planner step in the mix (Priority: P2)

**Goal**: proving, not assuming, that r14's own deterministic guarantees are untouched by the planner's addition, and that FR-031's `roleVersion` discipline holds under a real config change.

**Independent Test**: run the same feature twice — once with no planner step, once with one inserted — and show every deterministic decision the engine makes is identical in both runs except for the planner step's own presence.

- [X] T034 [P] [US4] Acceptance Scenario 1/2 (step order, `applies_when`, fix-round cap, no new gate/move kind): re-run r14's own existing flow/walk test suite (`C/tests/flow/`, `D/tests/walk/`) unmodified, once with a synthetic planner unit inserted into a test flow's unit sequence (via the same fake-unit-output harness T019 uses) — confirm every assertion those suites already make passes identically; no new gate kind or move kind appears in `contracts/src/moves.ts`'s `MOVE_KINDS` (grep-asserted — the list is still the same nine entries).
- [X] T035 [US4] Acceptance Scenario 3 (kill-point, no new recovery path): a planner unit killed mid-draft and resumed, through the existing kill-injection hooks (`s.hooks.at("walk....")`, r13's own mechanism) — confirm it resumes from its own checkpoint exactly as any other unit does, with no planner-specific recovery code anywhere (`DIR/src/planner.ts` grep-checked for any `catch`/retry logic beyond what every other role-bound unit already has).
- [X] T036 [US4] Acceptance Scenario 4 (`roleVersion` resolved live, never carried from plan time, SC-007, research R6): plan a planner unit, then change `kiln.config/tiers.yaml`'s planner binding (or `agents/planner.md`'s `version`) *before* the unit actually starts, then let it start; assert the recorded `roleVersion`/tier on `unit.started` matches the **new** binding, never the one true when the unit was planned (depends on T009, T018). This is the direct, end-to-end proof of the Ground rule above — not merely a unit test of `config-roster.ts` in isolation (T009 already covers that).
- [X] T037 [US4] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: the deterministic core (r14) and the roleVersion-live-resolution guarantee (closing r17's own carried-forward gap) both hold, proven with a real planner step in the mix, not merely by inspection.

---

## Phase 7: User Story 5 — a factual question about the factory is answered from the record, with citations, never a model (Priority: P3)

**Goal**: the smallest, safest slice of "ask the director" — four fixed templates, answered offline, citing sources, committing nothing.

**Independent Test**: ask one question from each supported template against a real feature's record; show each answer cites its source(s); ask an unsupported question; show it's refused by name.

- [X] T038 [US5] `DIR/src/questions.ts` (contracts/director-question.md, completing T012's scaffold): `state`, `order` (built on `contracts/flow/engine.ts`'s existing `next`/`targetsOf`/`consequence`, unchanged), `history` (the same read path `record show --from --to` already uses), `cause` — each a pure function over a record snapshot read the same offline way `record-commands.ts` already reads it, returning `{ answer, sources: string[] }`; an unmatched template returns `{ refused: "unsupported-template", detail }`, never a guess (FR-040, FR-042) (depends on T012).
- [X] T039 [P] [US5] `CLI/src/director-commands.ts`'s `ask` subcommand (contracts/director-question.md's CLI surface table): `kiln director ask <template> [args...] --store <dir>` — offline, no channel connection, no `runCommand` (depends on T038).
- [X] T040 [US5] FR-041 (every claim traceable): `DIR/tests/questions.test.ts` — each of the four templates' answers names a real event id or doc ref in `sources`; a deliberately-broken answer path with no traceable source for one claim is asserted to never be returned (a scratch fault-injection, reverted after confirming the refusal).
- [X] T041 [US5] Acceptance Scenario 2 (pure function of current state): ask the same question twice with nothing changed in between; assert identical answers.
- [X] T042 [US5] Acceptance Scenario 3 (unsupported template refused by name): `kiln director ask foo` → `refused: "unsupported-template"`.
- [X] T043 [US5] Acceptance Scenario 4 / FR-043 / SC-006 (commits nothing, ever): record the factory's total event count and every gate's state before and after all of T039–T042's calls combined; assert byte-identical — across every supported template AND the unsupported-template refusal path.
- [X] T044 [US5] **Checkpoint**: green; commit; `S/baseline.md`.

**Checkpoint**: a factual question is answered, cited, and settles nothing — SC-005/SC-006 proven across every supported template and the refusal path alike.

---

## Phase 8: Polish

**Purpose**: the guardrails, the documents, and the fresh-clone proof that the row is really there.

- [X] T045 `npm run check` unaffected (still the same count, `PASS`) — confirmed directly, foreground; `kiln check boundaries` confirms `DIR/src/` imports only `contracts, record, durable, lane, workers` (no new edge needed, per `checks/boundaries.json`'s pre-existing entry).
- [~] T046 [P] Every one of `S/quickstart.md`'s six scenarios is proven directly by a real test (`director/tests/*.test.ts`, `durable/tests/record/proposal.test.ts`, `cli/tests/director-commands.test.ts` — a real store, a real spawned `kiln owner` where the scenario needs one), not a mock. **Not done**: a genuine fresh-clone run (`git clone`, `npm ci`, walk the doc by hand) — see `S/notes.md`'s own closing section. Left for review before merge, matching r17's own T055 precedent.
- [X] T047 [P] `DIR/kiln.json`'s `responsibility` string brought up to date (it already names "the planner's checked drafts — arrives with r18"; confirm it still reads accurately once `DIR/src/` has real content, amend only if it doesn't). `S/overview.md` and `S/implementation-report.md` written, matching r17's own house style.
- [~] T048 One manual sabotage-and-revert cycle performed directly (not via `T/tools/mutate.ts`, which this row did not run): disabled `checkDraft`'s cycle-detection branch, confirmed `director/tests/checks.test.ts`'s own `dependency-cycle` test catches it (fails loudly, names the expectation), reverted, confirmed `git diff` clean. The `proposal.decide` stale-refusal path got real, independent coverage anyway: `/code-review` found two genuine correctness bugs in it directly from reading the code (a dangling `proposedRef` blob applying as empty content; a legitimately-empty target's digest colliding with "missing") — both fixed, both now regression-tested (`notes.md` #11/#12). **Not done**: the full `mutate.ts` sweep across all three `checkDraft` rules and the Q&A zero-commit guarantee — left for review.
- [X] T049 Final guardrails, all confirmed directly: `git diff main -- legacy` empty; `legacy/` tree id unchanged from T001; `specs/ROADMAP.md` sha256 unchanged from T001; `npm run check` all `PASS`. Full final `npm test`/`npm run proof` sweep against the real working tree, no new failure class beyond any already-established flake.

---

## Dependencies & Execution Order

### Phase dependencies

- **Setup (1)**: none, but T003–T005's fixtures are what every later phase's tests read.
- **Foundational (2)**: after Setup; blocks everything. T006 first (T007 needs it); T008, T009, T012 are independent files and run in parallel; T011 needs T008; T010 is a manual confirmation, no code dependency.
- **US3 (3)**: after Foundational only — needs T009 (tier default) and T003 (the role file); independent of US1/US2/US4/US5.
- **US1 (4)**: after Foundational (T006, T008, T011) and does not need US3's own tests, only their shared Foundational dependency (T009, since `planner.ts` schedules a real planner unit).
- **US2 (5)**: after US1 (T018's draft shape, including `proposals[]`, must exist before a proposal can be decided) and Foundational (T006, T008).
- **US4 (6)**: after US1 (T018) and US3 (T009) — it proves properties of units T018/T009 create.
- **US5 (7)**: after Foundational (T012, T038's own scaffold) only — independent of US1/US2/US3/US4's own code, shares no file with any of them beyond `director-commands.ts` (T021/T029/T039, sequential within that one file).
- **Polish (8)**: after US5.

### Within each story

Tests ride with the code they judge; negative fixtures and refusal paths land in the same phase as the behavior they attack, so `npm run check` and the default tier are green at every commit.

### Parallel opportunities

- Setup: T002, T003, T004, T005 together.
- Foundational: T006 then T007; T008, T009, T012 together (independent files); T011 after T008.
- US3: T014, T015 together; T016 after both.
- US1: T021, T022 can proceed in parallel with T019/T020's own tests (different files); T023, T024 after T018–T022.
- US2: T026 → T027 → T028 sequential (same subsystem); T029 can start once T026's protocol shape is fixed, in parallel with T028's own tests.
- US4: T034, T035 together (independent test files); T036 alone (needs its own end-to-end setup).
- US5: T039 alongside T038's own tests; T040–T043 sequential (shared fixture state within one test run, cheapest to keep in one file).
- Polish: T046, T047 together.

---

## Parallel example: Foundational

```bash
# Launch together once T006 (the event catalog) lands:
Task: "DIR/src/draft.ts — Draft/Proposal types, kiln.draft/<id> shape (T008)"
Task: "W/src/config-roster.ts — entryFor's planner default-to-strongest (T009)"
Task: "DIR/src/questions.ts — the four template names, scaffold only (T012)"
```

---

## Implementation Strategy

### MVP first (Foundational + US3 + US1)

1. Setup, then Foundational → the role resolves, the event types exist, `checkDraft` is proven pure in isolation (**T013**).
2. US3 → the planner is provably configured like any other role, cheapest proof first. US1 → a planner drafts, is checked, and a failed draft never reaches a person (**T025**, the row's own first acceptance line).
3. **Stop and validate**: `npm test`/`npm run proof` green; SC-001 holds across every fault rule. This alone is the row's own central safety claim, shippable on its own.

### Incremental delivery

4. US2 (proposals, accept/reject) needs US1's draft shape — next.
5. US4 (the deterministic-core and `roleVersion`-live-resolution proofs) is a cross-cutting verification phase over US1/US3's own mechanism — do it once both exist, not before.
6. US5 (the Q&A surface) can land any time after Foundational, independently, in parallel with US1/US2/US4 by a second person.
7. Polish.

### Stop conditions

- If a task needs `contracts/flow/v2.ts`'s `roster.judges`/`roster.producers` to name `"planner"`, stop (research R3).
- If a task needs `checkDraft` to read the store itself rather than take a snapshot argument, stop (research R5, FR-012).
- If a task needs a planner-drafted or director-planned `UnitSpec` to carry a resolved `roleVersion`, stop (research R6, FR-031) — that is the exact gap this row exists to close.
- If a task needs `accept`/`reject` to go through `durable/src/admin.ts`'s ownerless writer, stop (research R8) — a proposal is live feature state, not a factory-wide config/model fact.
- If a task needs a `question.asked`/`question.answered` event, stop (research R7, FR-043) — the Q&A surface commits nothing, by design.

---

## Notes

- [P] tasks = different files, no dependencies.
- [Story] maps a task to a user story for traceability.
- Commit after each task or logical group; stop at any checkpoint to validate a story independently.
- Same-file sequencing: `CLI/src/director-commands.ts` is touched by T021 (US1), T029 (US2), and T039 (US5) — sequential, same file, three subcommands added in story order.
- Avoid: vague tasks, same-file conflicts beyond the one listed above, and treating US2 as independently startable before US1's draft shape exists.
