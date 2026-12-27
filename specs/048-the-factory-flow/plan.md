# Implementation Plan: KILN builds a real feature

**Branch**: `048-the-factory-flow` | **Date**: 2026-12-26 | **Spec**: [spec.md](./spec.md)

**Status**: approved on 2026-12-26 by human@batorfi, with R9: a separate command for packages, allowed by a person.

## Summary

The gates, the record and starting again after a crash stay as they are. What is new stands between the gates. Eight design points:

1. **Approving a row creates the feature in the same commit** of KILN's record. The Roadmap gate's own decision is its admission, so there is no second gate to begin it (R1).
2. **Each feature has a copy of the project and a branch of its own** (R2).
3. **One place puts together what a step is told**, and the record keeps a list of it (R3).
4. **A document is read as numbered parts.** The same small library shows them, checks them, ties comments to them and compares two rounds (R5, R6).
5. **Building is a loop in KILN, not in a model**: one task, one step, the commands, one commit (R7).
6. **What models wrote runs contained**, and a test proves that before the first run on each machine (R8).
7. **Git itself says what was done.** Each commit carries the number of its step, so nothing is committed twice after a crash (R10).
8. **Merge has two steps**: approving pushes and opens the pull request; merging is a person's own act and only of the version that was approved (R12).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser. **New dependencies**: none. `git` is needed as before, `gh` only for projects on GitHub. **Storage**: new documents in the factory's store, new events, one folder of copies in the workshop's folder. **Testing**: `node:test`; played models, a played code host, scratch projects with a local "remote"; an installed Chrome; one paid walk with real models, after a yes. **Platform**: macOS on Apple silicon; Linux where `bwrap` is installed. Elsewhere KILN asks before each run. **Sizes to expect**: documents up to 60 KB and 150 parts, features up to 40 tasks. **Speed**: a gate with 150 parts is readable within one second; a saved comment is confirmed within 300 ms.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author and judge | PASS | The answer to a critic is the author's. The verdict stays the judge's. |
| II. Strongest judges | PASS | The second look uses the same judge and model. |
| III. One lane | PASS | One feature, one task, one step at a time. |
| IV. Local models | PASS | Any role may be local. A model that fails the check is named, not trusted. |
| V, VI. People decide | PASS, to be read closely | One yes at the Roadmap gate now begins real work and may cost money. The page says both before, and the limit holds. Nothing merges without a second yes. |
| VII. Everything is recorded | PASS | What a step was told, each check, run, commit, comment and stop. |
| VIII. Local by default | PASS | Nothing is pushed before the Merge gate. Contained code reaches no other machine. |
| IX. One committed state | PASS, to be read closely | Git and the record both know of a commit. The record says what should be, Git what is; after a crash KILN compares them (R10). |
| X. Knowledge is context | PASS | Untouched. |
| XI. Portable factory | PASS | Copies and allowed commands stay on the machine. |
| XII. Sovereign workshops | PASS | Comments from the code host start nothing. |

## Structure

```text
kiln/packages/
├── contracts/src/documents/{parts,check,compare}.ts   # NEW: pure; parts, faults, differences
├── contracts/src/flow/work.ts                         # NEW: who works at which gate, with which command and document
├── contracts/src/tools.ts                             # list-files, find-in-files, edit-file
├── contracts/src/events/catalog/{walk,gate,unit,feature}.ts   # new events
├── durable/src/walk/{walk,state,input}.ts             # begin, the talk with a judge, real verdicts
├── durable/src/walk/told.ts                           # NEW: what a step is told
├── durable/src/tasks/{copy,document-check,build,publish,merge}-task.ts   # NEW
├── durable/src/gate/answers.ts                        # NEW: comments, own words, questions
├── durable/src/spend.ts                               # NEW: the limit of a feature
├── workers/src/{conversation,tools}.ts                # interruption, rounds used up, reservation of cost, tools
├── workshop/src/{copies,commit,publish}.ts            # NEW: copy and branch, commits, push and pull request
├── bench/src/spike/contained.ts                       # NEW: beside command.ts; explore uses it too
├── server/src/work-port.ts                            # NEW: brings workshop to durable
├── server/src/setup/roles.ts                          # the agent files a new project gets; the files stay in kiln.config/agents (R21)
├── cli/src/{spec-kit,contained-port,feature-start}.ts # NEW: installed commands, containment, what is missing
├── cli/src/gate-service.ts, gate-commands.ts, feature-commands.ts   # documents, answers, merge
└── web/public/{document,track}.js, gate.html, now.html, factories.html, policy.html
```

## Order of work

Six parts on the one branch, each committed when its tests pass. One pull request at the end, when you say so.

- **A. A feature begins**: the two faults in the steps, copy and branch, what a step is told, the limit of cost (stories 1, and FR-050)
- **B. Documents and answers**: parts, checks, comments, questions, commits at approval (story 2)
- **C. Judges**: the talk, real verdicts, reasons that follow the feature (stories 3 and 5, without code)
- **D. Building**: containment first, then tasks, commits, repairs, the reviews (stories 4 and 5)
- **E. Merging**: push, pull request, states, merge (story 7)
- **F. Seeing, and new projects**: track, tab Agents, setup, terminal, the walk with real models (stories 6 and 8)

The pages of each part are built with it, from the approved designs. The first complete walk with played models stands at the end of D, so that late surprises are few.

## Risks

- **Containment is only as good as its rules.** The obvious ones let a program out (R8), and local servers of tests need a further yes. So a test tries to break out on every machine, and KILN does not promise what it did not prove there. `sandbox-exec` is marked as outdated by Apple, though the system still uses it. If it goes, KILN asks before each run.
- **Contained is not harmless.** The code can still fill the disk of its copy or use the processor. Time and output are limited.
- **A document that passes the check can still be wrong.** The check finds what is missing, not what is false. That stays with judges and the person.
- **Agents may be weaker on real projects** than in the trial. The first real walk shows it, and the files can be changed without code.
- **The size of this row.** It is the largest since r61. Each part is useful alone, and work can stop after any of them.
- **A code host other than GitHub** is not covered. KILN then pushes the branch and says that the pull request is to be opened by hand.
