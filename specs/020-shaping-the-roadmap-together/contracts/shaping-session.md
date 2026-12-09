# Contract: a shaping session with the planner

Covers FR-010-013, DIR-7. See research.md R5, R6; data-model.md §6. No session-lifecycle state exists (Clarifications) — a session is the running log of the turns below, read back in event order.

Every turn's own text (a planner's question, a synthesis answer, an alternative's request) is appended to `kiln.roadmap-session`'s `turns` array FIRST, in the same commit as its event; the event names only the resulting `turnRef`/`turnDigest` (data-model.md §6) — never the text itself (FR-006 forbids it; caught by `validate.test.ts` during implementation).

## The planner asks

A scheduled planner step (`schedulePlannerUnit`, r18, reused verbatim — research.md R5) whose output is a `PlannerQuestion` (`{ text, citesBriefEntries }`, NOT a `Draft`) is committed by a new `askFromUnitOutput(f, unit, output)`:

1. Append `output.text` to `kiln.roadmap-session`, then `roadmap.planner-asked` (data-model.md §6) naming `turnRef`/`turnDigest` and `citesBriefEntries` (which roadmap-brief entries, by their own position/label, the question responds to).
2. No `checkDraft` runs — there is no draft content to check; a question that names a brief entry that does not exist is a defect caught at commit time by validating `citesBriefEntries` against the CURRENT brief (refused by name, never silently committed with a dangling reference).

## The engineer asks back

`kiln roadmap ask <question>` (and the browser's own S7 "The planner asks" region, R3, which also shows the answer):

1. If `<question>` matches one of `director/src/questions.ts`'s four templates (`state`/`order`/`history`/`cause`), call `answerQuestion` UNMODIFIED (research.md R6) — instant, cited, no event committed (r18 FR-043, still true here).
2. Otherwise, schedule a new planner step whose output is a short, cited answer; append it to `kiln.roadmap-session` and commit `roadmap.synthesis-answered` (data-model.md §6) naming `turnRef`/`turnDigest` — this is the ONLY "engineer asks back" path that commits anything.

## Alternatives

`kiln roadmap shape alternative <request>`:

1. Compute and show the estimated machine time for the alternative BEFORE scheduling anything (FR-012) — the same estimate mechanism `the-director.md` §4.3 point 1's own table describes for any planner step's cost (reusing `gate/evidence.ts`'s `EvidenceCost` shape, keyed to the planner role instead of a gate's judge role).
2. Append `<request>` to `kiln.roadmap-session`, then `roadmap.alternative-requested` (data-model.md §6) naming `turnRef`/`turnDigest` and the estimate shown.
3. Schedule a planner step producing a `"roadmap-proposal"` draft (r18's existing `draftFromUnitOutput`, unmodified) — a fully separate, independently checked `Draft`/version from whatever the engineer already has in front of them; never merged into or replacing it (FR-012).

## What never happens

- No new interactive/conversational task kind exists (Clarifications) — every turn above is an ordinary, one-shot `kiln.unit` step (r18's own scheduling mechanism, unchanged), never a bespoke multi-turn loop alongside `workers/src/conversation.ts`'s own `runTurn`.
- Asking a question through the record-answered path commits no event and settles no gate, in 100% of cases (SC-005) — confirmed by `answerQuestion`'s own existing purity (research.md R6), not re-verified here beyond calling it unmodified.
