# Quickstart: validating "Shaping the roadmap together"

Prerequisites: a built `kiln` CLI, an empty store directory, the owner process (`kiln owner --store <dir>`) running, a real planner-role unit available (`kiln.config/agents/planner.md`, r18) — same setup r19-r21's own quickstarts establish, extended with this row's commands. This row does NOT touch `specs/ROADMAP.md` (research.md R1) — every scenario below reads and writes only the running factory's own store.

## Scenario 1 — the brief is read first (User Story 1, SC-001)

1. Write `kiln.config/roadmap-brief.md` (`kiln roadmap brief edit`) with a goal and a must-not that are in tension (e.g. a date constraint and a "no feature over two weeks" appetite).
2. Run a planner roadmap-shaping step (`kiln roadmap shape ask-planner`); confirm its question (`roadmap.planner-asked`) names the specific tension, citing the brief entries by name.
3. Clear the brief file entirely; confirm a further shaping step still runs (no refusal for an empty brief).

## Scenario 2 — direct edits, pins, and the planner's proposals (User Story 3, SC-002)

1. Add a row directly (`kiln roadmap row add --short "..."`); confirm it is created `origin: person`.
2. Request a planner alternative (`kiln roadmap shape alternative "..."`) that would change this row; confirm the draft records a `DraftProposal` (never an applied change) naming the row's original and proposed text.
3. Pin a DIFFERENT row that the planner itself drafted earlier (`kiln roadmap row pin --id <id>`); request another alternative that would change it; confirm it is ALSO only a proposal, despite the planner having authored that row first.
4. Accept the first proposal (`kiln roadmap proposal accept --draft <id> --proposal <id>`); confirm exactly that row's content changes and nothing else.
5. Reject the pinned row's proposal; confirm its content is unchanged and the proposal reads `rejected`.

## Scenario 3 — every version checked, kept, and compared (User Story 4, SC-003)

1. Make three edits in sequence (an add, a pin, an accepted proposal); confirm three distinct `kiln.roadmap-version` documents exist, each individually readable.
2. Introduce a dependency cycle between two rows via a direct edit; confirm that version is labelled `failed`, naming the cycle, while the version before it is still intact and addressable.
3. Compare the first and third versions (`kiln roadmap version diff <a> <b>`); confirm the rows that actually changed are named, not a full-content dump.

## Scenario 4 — the Roadmap gate reads exactly the version it showed (User Story 5, SC-004/007)

1. Open the Roadmap gate (`kiln gate open --gate gate0 ...` as today); confirm its brief names a specific `roadmapVersionId` and shows every row's origin.
2. Make a further edit (a new version) WITHOUT re-reading the brief; attempt to approve against the OLD version's id; confirm it is refused `"stale"`.
3. Re-read the brief (now naming the new version); approve against it; confirm the next feature admits exactly that version's rows, and that this works even with one proposal still pending against that same version (FR-045) — the pending proposal is untouched by the approval.

## Scenario 5 — journey coverage (User Story 6, SC-005)

1. Confirm, via a fresh roadmap with no rows citing `J3`'s step ids, that the latest version's coverage map flags journey `J3` as uncovered.
2. Add a row whose text cites `J3.2`; confirm the SAME version (after this edit, a new one) no longer flags `J3` as uncovered, and that computing this committed no event and settled no gate.
3. Add a row citing a step id that does not exist in the charter (e.g. `J99.1`); confirm it is flagged as a separate, named defect from "uncovered."
