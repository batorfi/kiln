# Research: Shaping the roadmap together

Phase 0 of `/speckit-plan` for r22. Every finding below was confirmed by reading the actual source cited, never assumed from the concept doc's narrative alone.

## R1 — "Roadmap rows" live in Pi Durable's own store this row, never `specs/ROADMAP.md` the file

**Decision**: this row's brief, shaping session, rows, pins, versions and gate0 binding are built entirely as documents and events inside Pi Durable's existing store (`durable/src/store.ts`'s `DocName`/event catalog). `specs/ROADMAP.md` — the git-tracked markdown file this program's own gate log has been hand-edited into after every Roadmap gate decision since r12 — is **not** read, written, or templated by this row. Reconciling an approved version into that file stays exactly the manual, human/build transcription step it already is today.

**Evidence**:
- `contracts/src/types.ts`'s `RoadmapRow`/`RoadmapHead` (lines 62–89) already mirror `roadmap.schema.json`'s shape as TypeScript types, but the file's own header comment is explicit: `FactoryState` (which embeds `roadmap: RoadmapRow[]`) is "for the log; NOT implemented as a runtime." Nothing reads `specs/ROADMAP.md` into the store anywhere in the codebase (confirmed: `grep -rn roadmap kiln/packages/*/src` turns up only this type and `kiln.roadmap`'s own task, never a file reader).
- `durable/src/record/proposal.ts`'s `kiln.draft-target` doc comment, read verbatim: *"a MUTABLE stand-in for 'wherever an engineer's row actually lives' ... This row never wires a proposal's target into a real gate's brief or `specs/ROADMAP.md` (Clarifications: 'unwired, like the roadmap proposal') — this is the generic, bounded mechanism that lets accept/reject be proven end to end ... without inventing or touching any specific row store."* r18 built the generic mechanism and explicitly deferred giving it a real referent; this row gives it one — a real row store, not the markdown file.
- `durable/src/walk/full-brief.ts:175-185`'s existing `gateKey === "gate0"` branch sets `evidence.proposal = "not yet available"`, with its own comment: *"a `kiln.draft` is keyed only by `draftId`, never correlated to a feature or a gate — nothing anywhere creates a 'roadmap-proposal' draft tied to an admission."* This is the exact placeholder this row replaces with a real value.

**Alternatives considered**: treating `specs/ROADMAP.md` itself as the live, edited artifact (versions = git commits or working-tree diffs of the file). Rejected — every other piece of durably-decided state in this system (gate moves, delegations, proposals) lives in Pi Durable's own event-sourced store, never in a git-tracked file read live by a running task; `kiln.config/*` files are the one precedent for "a file is the live source of truth," but those are read-only *inputs* to a step (r17), never something a step's own output edits back. Building roadmap rows as documents keeps this row consistent with r18's own clearly-intended design (the `kiln.draft-target` stand-in, waiting for exactly this) and with "no new storage layer" staying true in spirit (reusing the one document-store mechanism this whole system already has, not inventing file-diffing).

## R2 — gate0's own `stateVersion` is constant today; the stale-move refusal already exists and needs no new code, only new facts

**Decision**: extend `walk/full-brief.ts`'s `liveFactsOf` with a `gateId`'s `gateKey === "gate0"` branch that folds the current roadmap version's content-digest into the facts it returns. `gate/move.ts`'s existing staleness check (lines 100-101: `if (move.stateVersion !== current) return refused("stale", ...)`) already runs for every gate, including gate0, unmodified — it has simply never had anything that changes to detect.

**Evidence**: `liveFactsOf` (full-brief.ts:37-59) builds its returned facts purely from `kiln.roadmap`'s own opening brief (`applicability`/`recross`/`triage`/`fix`), none of which `kiln.roadmap`'s `openGate` call (`durable/src/tasks/roadmap.ts:22`, `brief: { kind: "roadmap", factory }`) ever populates — so `stateVersion`'s sha256 hash is the same constant value every time gate0 is open, today. `gate/move.ts:100-101`'s comparison already fires for gate0 exactly as for any other gate; it has just been comparing a constant to itself.

**Alternatives considered**: a second, roadmap-specific staleness check bolted onto `kiln.roadmap`'s own task. Rejected — it would duplicate the exact mechanism r20 (WEB-6) already built and already proved correct; folding roadmap facts into the existing `liveFactsOf`/`stateVersion` pipeline costs one new branch and reuses everything else.

## R3 — the planner/draft/check/proposal machinery (r18) is reused verbatim; "pin" is a new input folded in before calling it

**Decision**: `director/src/planner.ts`'s `schedulePlannerUnit`/`draftFromUnitOutput` and `director/src/checks.ts`'s `checkDraft` are called exactly as r18 built them, for `kind: "roadmap-proposal"` drafts. `checkDraft`'s existing `CommittedStateSnapshot.rowOwner: ReadonlyMap<string, "person" | "planner">` (checks.ts:15) already produces an `unattributed-change` fault for any applied change to a person-owned row with no matching `DraftProposal`. A **pin** (this row's own new concept) is folded into the snapshot the same way: a pinned row — regardless of who authored it — is passed to `checkDraft` with its `rowOwner` entry forced to `"person"` for the purposes of that one check call, never by modifying `checkDraft` itself.

**Evidence**: `director/src/checks.ts:85-91` (the exact `unattributed-change` loop) needs zero changes; it already keys only on the `rowOwner` map the caller supplies. The caller (new, this row) is the one place "pin" needs to exist.

**Alternatives considered**: extending `checkDraft`'s own signature with a new `pinned: ReadonlySet<string>` parameter. Rejected as unnecessary — folding a pin into the existing `rowOwner` map the caller already builds is strictly simpler and leaves r18's own, already-tested function body completely untouched.

## R4 — accept/reject reuses `durable/src/record/proposal.ts` unmodified; a roadmap row's `targetRef` is `roadmap-row:<rowId>`

**Decision**: a planner's proposed change to a roadmap row is recorded as an ordinary `DraftProposal` (`targetRef: "roadmap-row:<rowId>"`, `originalDigest`/`proposedRef` exactly as r18's shape requires). `decideProposal` (`proposal.ts:56-99`) runs completely unmodified — its `kiln.draft-target` reads/writes now resolve against a `targetRef` that genuinely corresponds to a real roadmap row, because this row's own direct-edit path (R1) writes a roadmap row's live content into `kiln.draft-target` at that same ref, not a separate, parallel `kiln.roadmap-row` document. (A `kiln.roadmap-row` document per R1 is still needed for everything a plain digest can't carry — row id, order position, pin flag, origin label — `kiln.draft-target` continues to hold only the content digest-checked by `proposal.ts`, exactly its existing, narrow job.)

**Evidence**: `proposal.ts:41-44`'s `liveTargetDigest` reads `tx.doc<DraftTarget>("kiln.draft-target", targetRef, ...)` with no assumption about what `targetRef` names — it is a bare string key. Nothing about `proposal.ts` needs to know rows exist; it only ever compares digests.

## R5 — "the planner asks" is a new, small planner-output shape, not a fourth `DraftKind`

**Decision**: a planner step that asks the engineer a question (the-director.md §4.3 point 2, first bullet) is a new, separate output shape — a `PlannerQuestion` (text, which brief entries it responds to) — never shoehorned into `PlannerOutput`'s existing `kind: DraftKind` (`director/src/planner.ts:10-16`), which is specifically "exactly one of three draft kinds" (r18 FR-004) and has no room for an open question with no proposed content. Committing one is its own small function alongside `draftFromUnitOutput`, reusing `schedulePlannerUnit`'s scheduling verbatim (same unit, same tier resolution, same kill/resume guarantee) and appending its own new event (`roadmap.planner-asked`) rather than a `director.draft-created`.

**Evidence**: `director/src/planner.ts:10-16`'s `PlannerOutput` interface requires `kind: DraftKind` and `choices: DraftChoice[]` unconditionally — a question has no "choice" in that sense and no draft kind that fits it; `newDraft` (`contracts/src/director/draft.ts:85-99`) always produces a `Draft`, which `checkDraft` then checks for resolvable references — running that check against a bare question would be meaningless (nothing to resolve).

**Alternatives considered**: representing a planner question as a `Draft` with empty `references`/`proposals` and the question text in a `DraftChoice.reason`. Rejected — it would pass `checkDraft` vacuously every time (nothing to fail on) and would misuse "draft" for something that proposes no content at all, muddying what a draft kind means for every later reader of the record.

## R6 — the engineer's own questions reuse DIR-4's four record-answered templates verbatim; synthesis needs a new planner step

**Decision**: `director/src/questions.ts`'s `answerQuestion` (templates `state`/`order`/`history`/`cause`) is called unmodified for any engineer question matching one of its templates during a shaping session — same guarantee r18 already proved (instant, record-only, no event, FR-043). A question needing synthesis (not matching a template) runs a new planner step producing a short, cited answer, committed as its own event (`roadmap.synthesis-answered`) — the ONLY kind of "engineer asks back" turn that commits anything, since the template path by design commits nothing.

**Evidence**: `director/src/questions.ts:34-37`'s `answerQuestion` already refuses anything outside `QUESTION_TEMPLATES` by name ("unsupported-template"), exactly the boundary this row's own FR-011 relies on without touching the function.

## R7 — CLI/browser parity reuses the exact channel-op pattern r19-r21 established

**Decision**: every new state-changing action (write/edit the brief, start a shaping turn, ask a question, request an alternative, add/edit/pin a row, accept/reject a proposal, approve at gate0 with the version it read) is a new op on `durable/src/channel/{protocol,server,client}.ts`, wired into `Factory.serve()` exactly as r19/r20/r21's own ops are (`gate.delegate.arm`, `unit.steer`, etc.) — reached by both the `kiln` CLI (new subcommands under `cli/src/gate-commands.ts` or a new `roadmap-commands.ts` alongside it) and the browser (new fetch calls from `web/public/index.html`, behind the same `X-Kiln-Secret` session check every existing route already enforces).

**Evidence**: `packages/web/public/index.html` and `packages/server/src/read-model.ts` currently have **zero** references to "roadmap" (confirmed by direct grep) — S7 "Roadmap" (`.specify/memory/experience-charter.md`'s screen map, regions R1-R8) is a wholly unbuilt screen; this row is a blank slate for both surfaces, with no legacy pattern to preserve beyond the channel-op convention itself.

## R8 — the roadmap brief is validated exactly like any other `kiln.config/` file

**Decision**: `kiln.config/roadmap-brief.md` is validated through the same `record/src/config/` shape-checking discipline every existing configuration file (`agents/*.md`, `tiers.yaml`) already uses — a new, small schema entry in that same validation module, never a second validation code path.

**Evidence**: `record/src/config/schema.ts`'s existing `checkRole` (cited by r18's own spec, FR-001) is the established, generic pattern for validating a new `kiln.config/` file's shape; this row adds one more file kind to the same module.

## R9 — journey coverage reads the experience charter's own existing journey/step-id text directly

**Decision**: `.specify/memory/experience-charter.md`'s "Top journeys" section (`- J3 **Shape and decide the roadmap** — build: J3.1 ... → J3.5 ...`) is parsed as plain text for journey ids and their step ids; a roadmap row "citing" a journey step id means the row's own text contains that id (e.g. `J3.2`) literally. No new charter file format, no schema change to the charter itself.

**Evidence**: `.specify/memory/experience-charter.md:36-50` already lists every journey (J1-J13) with dot-separated step ids in exactly this form. The charter's own screen-map section *mentions* `kiln check charter` as comparing this text against the wireframes — confirmed, by a direct search of `packages/checks/src` and `packages/cli/src`, to be aspirational text with **no such command built anywhere today** (consistent with this program's own honest-gap discipline elsewhere: the knowledge index, "time ahead estimated against host"). This row is the first to actually parse the charter's journey/step-id text programmatically; it establishes the parsing convention rather than reusing one.
