# Implementation Plan: Factories that know of each other

**Branch**: `052-factories-that-know-each-other` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Summary

Seven design points:

1. **Each factory writes on one board what its features change.** The board is in the workshop's store, which every factory on this machine opens already. No factory reads another one's store (R1).
2. **Meeting is a comparison of names**: files from the plan and files from the branch. It is made anew at each reading and never stored as a fact of its own (R3).
3. **Waiting is a note beside the gate.** The gate stays open and undecided. Only its place under "Needs you" changes (R4).
4. **Two features are put together in a repository of its own**, which borrows the commits of both and writes only into itself. So no branch, copy or list of either changes, also when the factories have separate clones (R5).
5. **Only a command that fails with both, twice, and passes for the other one with main alone, counts** (R6).
6. **What was changed here and is newly used there** is read from the code by the readers that KILN has for six languages (R7).
7. **A turn in a knowledge base is a lock that the system frees by itself** when its holder ends. What was half written is known from a list beside it (R8, R9).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser. **New dependencies**: none. **Storage**: three tables in the workshop's store, two documents in the factory's store, seven events, one small lock file in the Git folder of each knowledge base. **Testing**: `node:test`, scratch repositories and knowledge bases, played models, the installed Chrome without a window. No real model and no cost. **Scale**: up to ten features under way on one machine, 5,000 files in a project.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I, II. Author and judge | PASS | No model is asked. |
| III. One lane | PASS | Trials use no lane. They run one at a time on this machine, with low priority. |
| V, VI. People decide | PASS | Nothing holds a decision back, and KILN does not say who goes first. Only a person lets a gate wait. |
| VII. Everything is recorded | PASS | Meetings, waits and trials, without code or output. |
| VIII. Local by default | PASS | The board never leaves this machine. |
| IX. One committed state | PASS, to be read closely | The board is a copy of what each factory's own store says. Its owner writes it anew at every start, so it can be deleted at any time (R1). |
| X. Knowledge is context | PASS | Not touched. |
| XI, XII. Portable, sovereign | PASS | Without a board a factory works as before, and says that it does not know of others. |

Looked at again after the design: no change.

## Structure

```text
kiln/packages/
├── durable/src/turns.ts                               # NEW: a turn across processes
├── knowledge/src/{vault,index-lines,operations,...}.ts # turns, the list of what is half written, missing lines
├── contracts/src/meetings.ts                          # NEW, pure: which features meet, and where
├── contracts/src/events/catalog/*.ts                  # seven events
├── workshop/src/board.ts                              # NEW: the board; overlap.ts and its channel operation go
├── workshop/src/pair.ts                               # NEW: the repository for two features together
├── scan/src/touches.ts                                # NEW: changed here, newly used there
├── durable/src/walk/{meet,wait,pair-task}.ts          # NEW: telling the board, the brief's part, waiting, the trials
├── durable/src/{factory,types,store}.ts, needs/waiting.ts, walk/{told,full-brief}.ts, channel/*
├── server/src/{board-port.ts,door/*}                  # the board for the front door
├── cli/src/{meet-view,feature-start,gate-commands,gate-service,factory-service,...}.ts
└── web/public/{meet.js,gate.html,factory-pages.js,roadmap-pages.js,s8-knowledge.js,screen-kit.css}
```

## Order of work

One branch, a commit after each part. A is first because it helps alone.

- **A. Turns in a knowledge base.** It begins with the trial of the specification as a test: four processes, 60 pages.
- **B. The board and the meetings**: telling, comparing, files that need no warning
- **C. The gates**: Roadmap, Architecture, Work plan, waiting and coming back
- **D. Two features together**: the repository, the trial, the places, telling the other feature and its worker
- **E. Browser and terminal**, from the approved designs
- **F. The whole suite, the proofs, a review, and the notes**

## Risks

- **Packages.** Both together may need another list of packages than a person allowed. Then KILN does not fetch, and the gate says that the two were not tried and why. With features that both add packages this will be common.
- **Time.** Fetching packages and running all tests again takes minutes for each pair. The gate does not wait, and the folder with its packages is kept for the next trial.
- **Projects made from one template** have the same first commit. R2 says how they are told apart.
- **A model writes its pages before its turn**, straight into the base, as today. R9 says what happens when two do so on one page.
- **A lock nobody holds on to in the program** is dropped by the garbage collector. Seen in a trial on 2026-12-28. A test holds a turn while memory is cleaned up.
