# Implementation Plan: Knowledge on the web

**Branch**: `042-knowledge-on-the-web` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Summary

The Knowledge screen gets real data, and asking gets honest. On 2026-12-24 the row was widened: all knowledge features are on the web (stories 5 to 7). Nine design points carry the row:

1. **Restricted pages are kept from cloud models where a request is made**, not by each caller. This is a fault today, proven by trying (research R1). It is repaired first, on its own.
2. **A question becomes a private session**, like a question in an explore space (R2). That gives privacy, stopping, waiting and surviving a restart without new machinery.
3. **KILN hands the keeper the pages; the keeper no longer opens files to answer.** So KILN knows what was read, what was held back, and which citations can be true (R3).
4. **KILN files an answer, not the model** (R4).
5. **One function judges a page's flags**, for the screen, the terminal and the brief (R5).
6. **Search reads the files each time.** 5,000 pages took 0.21 to 0.23 seconds in a trial, so no index is kept (R6).
7. **Terminal and browser call the same code**, as on the Concepts screen (R7).
8. **The browser starts the ingest, lint, revert and learning that exist**, and does not get its own. What is new is that they run on their own and can be looked at again: today the terminal waits for them.
9. **A page is saved only over the text it was opened with.** Its digest goes with it, as with a filed answer.

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM. Plain JavaScript in the browser, without a build step.

**Primary Dependencies**: None new.

**Storage**: Private: one new session kind and one table in `bench.db`. Factory record: `wiki.query-answered` loses its content (R8). Knowledge bases: filed answers, and what ingest, revert, maturity and a person's own edits write.

**Testing**: `node:test` with a played model and prepared knowledge bases; kill points; a browser test with an installed Chrome; a live run with the configured keeper.

**Target Platform**: The command line and the front door.

**Project Type**: Additions to existing packages. No new package.

**Performance Goals**: Hits in under one second with 5,000 pages (SC-003). Flags that need git are worked out for the pages shown, not for all.

**Constraints**: No text of a question, an answer or a restricted page in events, errors or logs. No request to another machine from the screen.

**Scale/Scope**: 55 requirements, 7 stories, 1 screen and one act on the Feed screen, no new role.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author/judge separation | PASS | An answer approves nothing. |
| II. Judges on the strongest model | PASS | The keeper judges nothing. |
| III. One lane per factory | PASS | A question takes the lane like other work; a waiting gate or feature goes first. |
| IV. Model affinity | PASS, with a cost | A question can cause an extra load of a local model. |
| V. A missing person never approves | PASS | Answers and findings wait without limit. |
| VI. Roadmap gate is human-only | PASS | Not touched. |
| VII. Everything is recorded | PASS, to be read closely | That a question was asked, by whom, with which model and cost is recorded; its text is not. A filed answer is recorded in full, as a page. The same rule holds for the bench and explore spaces. |
| VIII. Local by default | PASS, repaired | R1 closes a way by which a restricted page could leave. |
| IX. One committed state | PASS | The screen reads files and record and holds nothing. |
| X. Knowledge is context | PASS | No route of this row reaches a gate. More people can now write what a model reads later; a page says who wrote it, and is material, not an instruction. |
| XI. Portable factory | PASS | Private questions stay on the machine, as other sessions do. |
| XII. Sovereign workshops | PASS | Team knowledge is read only. |

**Experience charter**: the regions R1 to R5 of S8 stay. States that the approved sample does not show are drawn first. If a region changes, the charter is amended. Either way a person approves before the screen is built.

**After design**: unchanged. No amendment of the constitution is needed.

## Project Structure

```text
specs/042-knowledge-on-the-web/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contracts/knowledge.md
├── design/                                # before the screen's code
└── tasks.md                               # next step

kiln/packages/
├── record/src/config/restricted.ts        # DONE: which pages, sources and index lines are restricted
├── workers/src/conversation.ts            # DONE: asks it before a request leaves
├── knowledge/src/flags.ts                 # NEW: one judgement about a page
├── knowledge/src/find.ts                  # NEW: list and search
├── bench/src/knowledge/{reader,question}.ts   # NEW: pages for the keeper; the session, its checks
├── bench/src/store.ts                     # session kind "knowledge", its table
├── cli/src/knowledge-service.ts           # NEW: shared by terminal and browser
├── knowledge/src/edit-page.ts             # NEW: a person's own page: digest, labels, commit
├── cli/src/knowledge-routes.ts            # NEW
├── cli/src/{wiki-commands,wiki-usage}.ts  # search; ask, questions, file, forget
├── cli/src/labels-port.ts                 # the brief uses flags.ts
└── web/public/s8-knowledge.{html,js,css}  # live data; data/s8-knowledge.js goes
```

**Structure Decision**: judging and finding pages belongs in `knowledge`; private sessions belong in `bench`, which may import `knowledge`. Whether a page's code has changed is known to `scan`, which `knowledge` may not import, so `cli` hands that in, as it does today.

## Order of work

1. **The repair of R1**, on its own branch from `main` and with its own pull request, before anything else. It matters as soon as somebody marks a page restricted.
2. Foundations: flags, listing, search, `kiln wiki search`; the brief uses the same flags.
3. Asking as a private session: reader, checks, second attempt, stopping; `kiln wiki query` moves over.
4. Filing and settling through the shared service.
5. Designs for the missing states. **Stop until a person has approved them.**
6. The screen: story 1, then 2, 3 and 4.
7. Accessibility, a security review, the live run (SC-011), documents, pull request.

Stories 5 to 7 follow the same order: the shared service and the terminal after step 4 (rights, secrets, Feed text), their designs with step 5, the screen after story 4.

Steps 2 to 4 are useful in the terminal without the screen.

## Risks

- **The row is about half as large again.** Stories 1 and 2 stay first. If it grows too long, stories 6 and 7 can be a pull request of their own.
- **Rights are not checked in the terminal for every act today.** FR-077 adds the check, so somebody without the role can lose an act they had.
- **The keeper's instructions change** (version 7): it answers from texts it is handed. Quality may change with it. Step 3 therefore ends with the live comparison of the old and the new way on the same questions.
- **Scripts that read the outcome of `kiln wiki query`**: the fields stay, some are added. What goes is the wrong refusal "no page in the wiki supports an answer" for a reply that could not be read.
- **A gate brief lists what was asked for its feature.** It will list filed answers only (R8). This is the one visible loss.
