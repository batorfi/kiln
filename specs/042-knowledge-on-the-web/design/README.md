# r56 designs: Knowledge

**Status**: draft, waits for a person (T036). No screen code before that. `./render.sh` draws the pictures again.

| File | Shows | Story |
|---|---|---|
| `1-pages` | the pages by kind, flags, what needs a look | 1 |
| `2-search` | hits with the words around them; nothing found | 1 |
| `3-page` | a drifted page, its table, code, links, findings | 1 |
| `4-flags` | every flag in words; a broken, a missing and a concept page | 1 |
| `5-ask` | the question before it is sent, while it works, while it waits | 2 |
| `6-answer` | an answer, a citation that KILN removed, pages held back | 2 |
| `7-answer-states` | no answer, no page named, unchecked, stopped, no model, no budget | 2 |
| `7b-file` | filing; the name is taken; no right to write | 3 |
| `8-add`, `8b-add-refused` | adding a document; six reasons why it is not taken as it is | 5 |
| `9-work`, `9b-take-back` | done, working, waiting, failed; taking an ingest back | 5, 7 |
| `10-edit`, `10b-new-page` | writing with a preview; a page that changed meanwhile | 6 |
| `11-standing` | maturity, and what a page was checked against | 7 |
| `12-upkeep` | findings, the check, learnings | 4, 7 |
| `13-feed` | sending a Feed item with its whole text | 5 |
| `14-empty` | the first visit | all |
| `15-narrow` | four of them at 390 px | all |

Dark: `3-page-dark`, `6-answer-dark`, `8-add-dark`. Small headings such as "When the name is taken" name a state for the reader of the drawing. They are not on the screen.

## Decisions to approve

1. **Four tabs**: Pages, Questions, Added, Upkeep. The approved sample had pages, page, answer and findings side by side on one screen; that has no room for the new features.
2. **An answer that names no existing page cannot be filed.** The spec says only that it is shown as resting on nothing (FR-023).
3. **A changed page that was validated becomes exploratory again**, until somebody checks it.
4. **A restricted document that no model may read can be kept as a page**, word for word.
5. **Taking back removes the source too**, as `kiln wiki revert` does. The history keeps it.

## The charter

S8 and J10 would change, as version 0.6.0. S8.R1 to R5 stay, spread over the tabs. New: S8.R6 Added, S8.R7 Write, S8.R8 Upkeep (with R5 in it); J10.5 add a document, J10.6 write or correct a page, J10.7 look after the knowledge. The text is written only after approval.

## Found while drawing

`git revert` stops half-way when later changes touch the same lines, and `kiln wiki revert` does not undo that. "Nothing was changed" in `9b` is true only once T058's code does. By reading, not tried.
