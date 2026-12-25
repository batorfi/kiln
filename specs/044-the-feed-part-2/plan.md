# Implementation Plan: The Feed, part 2

**Branch**: `044-the-feed-part-2` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Summary

What a person feeds is sorted by itself, can be sent on from the screen, and can become a note, a candidate or something the team sees. Seven design points carry the row:

1. **Sorting becomes a private session of the bench** (R1). The step that r53 wrote would copy the whole item into the factory's record.
2. **The owner starts it**, one item at a time, as background work (R2).
3. **One service carries out every choice**, for the terminal and the browser. Today the terminal command does it itself (R4).
4. **A choice is saved before it is carried out, under a key that can be used again.** Ending KILN in between delivers nothing twice (R5).
5. **Notes, candidates and sharing use what r35 built** (R6, R7, R8).
6. **The watched folder is looked at every few seconds**, not followed through notices of the system (R9).
7. **No event carries words of an item** (R10).

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM. Plain JavaScript in the browser, without a build step.

**Primary Dependencies**: None new.

**Storage**: The workshop's database gains columns and three tables. Originals stay as files in KILN's home. Factory record: evidence at a gate, questions for a step, candidates. Team repository: shared items.

**Testing**: `node:test` with a played model, scratch repositories and folders; kill points; a browser test with an installed Chrome; a live run with a local model.

**Target Platform**: The command line and the front door, on macOS and Linux.

**Project Type**: Additions to existing packages. No new package.

**Performance Goals**: The Feed opens in under one second with 1,000 items. A look at a watched folder with 1,000 files takes under 100 ms.

**Constraints**: No item's text in events, errors, logs or addresses. No request to another machine from the screen. Nothing is written in the watched folder.

**Scale/Scope**: 31 requirements, 5 stories, 1 screen with 3 pages, a dialog on other screens, additions to the gate page, *Changes* and the team space. No new role.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author/judge separation | PASS | Sorting judges nothing. Evidence from the Feed starts no judge and changes no verdict. |
| II. Judges on the strongest model | PASS | Not touched. |
| III. One lane per factory | PASS | Sorting takes the lane as background work. |
| IV. Model affinity | PASS, with a cost | An item can load a local model. Items that wait are sorted one after another while it is loaded. |
| V. A missing person never approves | PASS | An item waits without limit, and nothing is chosen for the person. |
| VI. Roadmap gate is human-only | PASS | Inputs and candidates inform. |
| VII. Everything is recorded | PASS, to be read closely | Every act is recorded with its person. The item's words are not. |
| VIII. Local by default | PASS | A model elsewhere sorts only after the person has turned it on. |
| IX. One committed state | PASS | The screen reads the stores and holds nothing. |
| X. Knowledge is context | PASS | An item is shown as fed and never makes a candidate ready. |
| XI. Portable factory | PASS | What was sent to a gate or a step is in the factory's record, with its text, and moves with it. The Feed stays on the machine. |
| XII. Sovereign workshops | PASS | A shared item binds nobody. |

**Experience charter**: S19 and J13 grow, S6, S9 and S10 gain a region (version 0.8.0, `design/README.md`). A person approves this with the designs.

**After design**: unchanged. No amendment of the constitution is needed.

## Project Structure

```text
specs/044-the-feed-part-2/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contracts/feed.md
├── design/                                 # approved before the screen's code
└── tasks.md                                # next step

kiln/packages/
├── bench/src/feed-session.ts               # NEW: sorting as a private session
├── workshop/src/feed-sort.ts               # keeps the rules for a draft; the step in the factory goes
├── workshop/src/{store,feed-events}.ts     # tables, states of a choice, events without words
├── workshop/src/feed-folder.ts             # NEW: what is new in the watched folder
├── durable/src/gate/feed-evidence.ts       # with its text, and taking it back
├── durable/src/walk/feed-question.ts       # NEW: a question that waits for a step
├── durable/src/walk/walk.ts                # the step takes it when it is made
├── team/src/bench.ts                       # a shared result may be an item
├── cli/src/feed-service.ts                 # NEW: every act, for terminal and browser
├── cli/src/feed-{commands,routes}.ts       # the terminal; NEW: the browser
├── cli/src/bench-port.ts                   # starts sorting and looks at the folder
└── web/public/s19-feed.{html,js,css}       # live; feed-dialog.js for the other screens

kiln.config/agents/feed-sorter.md           # knows the two new destinations
kiln.config/tiers.yaml                      # feed-sorter: local
docs/editor-zed.md                          # NEW
```

**Structure Decision**: the Feed is the workshop's, so its data stays in `workshop`. Carrying out a choice reaches notebook, candidates, factory and team. Only `cli` may reach all of them.

## Order of work

1. **Can a local model sort?** One live trial with 12 invented items of all kinds, among them two that give instructions to the model. The result goes into `notes.md`. If drafts are poor, sorting still says what an item is, and proposes less.
2. Sorting, from the terminal.
3. The service, with every existing destination working and taken back as it says.
4. Note and candidate. The editor's command. **Here the first part of the row's proof stands (SC-001).**
5. The Feed screen, after a person has approved the designs.
6. The watched folder.
7. Sharing.
8. Security review, live walk, documents, pull request.

Steps 1 to 3, 4 and 5, 6, and 7 can be pull requests of their own.

## Risks

- **An item can give orders to a model.** Sorting has no tools and its draft is checked by rules. A question for a step does reach a model that can act. It is handed over as quoted material with its source, and the gates after it stay. The person is told before choosing.
- **A local model may draft badly.** Every place can be chosen by hand, so a bad draft costs a look.
- **The search for secrets knows patterns only.** It misses a password in a sentence and cannot see into pictures. The page before sharing says what was looked for.
- **The watched folder acts without an act each time.** It is off at first, refuses risky folders, and shows on the Feed that it is on.
- **Several factories can run in one workshop.** Two of them must not sort the same item (R3).
- **The row is larger than the roadmap says.** If the rest should wait, it can be closed after step 5. Folder and sharing are both "Could" in the PRD, but the row's proof names them, so the roadmap would have to say so.
