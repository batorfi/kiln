# Implementation Plan: The bench, part 2

**Branch**: `043-the-bench-part-2` | **Date**: 2026-12-24 | **Spec**: [spec.md](./spec.md)

## Summary

A person can try an idea in real code, end with measured numbers, and see them at the Roadmap gate. Eight design points carry the row:

1. **Agent work in a spike is a private session**, like research. Privacy, stopping, caps, the lane and restarts come with it (R1).
2. **An agent asks for a command; KILN runs it, and only after a yes.** The question and the yes are in the private store, and the lane is given back while it waits (R3).
3. **KILN commits the worktree before every run**, so each measurement belongs to exact code. Its commits carry a mark (R5).
4. **Three checks keep spike commits out of pull requests**: ancestry, the mark, and the content of the change (R6).
5. **A number is *spike-measured* only if KILN measured it or finds it in a recorded output** (R7).
6. **Candidates live in the factory's record**, not on the private bench. Only confirmed words cross over (R9).
7. **Readiness is one small function**, used by the terminal, the screen and the brief (R10).
8. **Terminal and browser call the same code**, as on the Knowledge screen.

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM. Plain JavaScript in the browser, without a build step.

**Primary Dependencies**: None new. `git` as before.

**Storage**: Private: tables for spikes, commands and measurements in `bench.db`; worktrees under KILN's home. Factory record: candidates and corrections. Team repository: claims, shared results, handed-on spikes.

**Testing**: `node:test` with a played model and scratch repositories; kill points; a browser test with an installed Chrome; a live run with a real model.

**Target Platform**: The command line and the front door, on macOS and Linux.

**Project Type**: Additions to existing packages. No new package.

**Performance Goals**: The bench opens in under one second with 1,000 notes. Checking a branch for spike commits takes under two seconds with 100 kept spike branches.

**Constraints**: No sandbox. No private text in events, errors or logs. No request to another machine from the screen.

**Scale/Scope**: 47 requirements, 7 stories, 1 screen, changes to the Roadmap page, gate brief and Needs you, 1 new role.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author/judge separation | PASS | A spike approves nothing and has no judge. |
| II. Judges on the strongest model | PASS | Not touched. |
| III. One lane per factory | PASS, to be read closely | The agent's replies take the lane as background work. Commands do not use a model and run beside it, as KILN's own test runs do. |
| IV. Model affinity | PASS, with a cost | A spike can cause an extra load of a local model. |
| V. A missing person never approves | PASS | A waiting command, an ended time box and a report wait without limit. |
| VI. Roadmap gate is human-only | PASS | Candidates and readiness inform. A proposed row waits for a person, and the gate after it too. |
| VII. Everything is recorded | PASS, to be read closely | That a spike was started, extended and ended, by whom and at what cost is recorded; its content is not. The same rule holds for the rest of the bench. |
| VIII. Local by default | PASS, with a stated limit | A model elsewhere needs the policy, as before. A command can use the network, and KILN cannot prevent it. The person is told before allowing it. |
| IX. One committed state | PASS | The screen reads the stores and holds nothing. |
| X. Knowledge is context | PASS | Evidence is shown and never settles. |
| XI. Portable factory | PASS | Candidates move with the factory. Private spikes stay on the machine. |
| XII. Sovereign workshops | PASS | A shared result or a claim binds nobody. |

**Experience charter**: S17 is described there as "experiments on models and prompts". That changes to the bench, with a journey of its own (R15). A person approves the change with the designs, before the screen is built.

**After design**: unchanged. No amendment of the constitution is needed.

## Project Structure

```text
specs/043-the-bench-part-2/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contracts/bench.md
├── design/                                 # approved before the screen's code
└── tasks.md                                # next step

kiln/packages/
├── bench/src/spike/worktree.ts             # NEW: worktree, commits with the mark, archive
├── bench/src/spike/command.ts              # NEW: one command: environment, limits, stopping
├── bench/src/spike/session.ts              # NEW: the agent's session and its three tools
├── bench/src/spike/clock.ts                # NEW: the time box
├── bench/src/spike/report.ts               # NEW: draft, check of every number
├── bench/src/{store,session-task,events}.ts    # tables; a session that waits for a yes
├── contracts/src/tools.ts                  # change-file, run-command
├── contracts/src/candidate.ts              # NEW: readiness, without any reading or writing
├── workshop/src/spike-guard.ts             # NEW: does a branch hold spike commits?
├── workshop/src/pull-request.ts            # asks it first
├── director/src/roadmap/candidates.ts      # NEW: candidates, evidence, corrections
├── director/src/roadmap/reshape.ts         # the planner reads candidates; a row names one
├── team/src/bench.ts                       # NEW: claims, shared results, handed-on spikes
├── cli/src/{spike,candidate}-commands.ts   # NEW
├── cli/src/bench-service.ts, bench-routes.ts   # NEW: shared by terminal and browser
└── web/public/s17-bench.{html,js,css}      # live; data/s17-bench.js goes

kiln.config/agents/spike-engineer.md        # NEW role
```

**Structure Decision**: a spike is private work, so it belongs in `bench`. A candidate is the factory's, so it belongs beside the roadmap in `director`. `cli` may reach both and connects them. Running one command moves from `explore` to `bench`, which `explore` may import.

## Order of work

1. **Can it work at all?** One live trial with a scratch repository: does the configured local model use `change-file` and `run-command` sensibly, and does it cope with a refusal? The result goes into `notes.md`. If it does not, spikes start with the person's own work and agents follow later.
2. Spikes from the terminal, with the guard. The guard comes before the first spike can be started.
3. Reports.
4. Candidates and the Roadmap gate. **Here the row's proof stands (SC-001).**
5. The Bench screen, after a person has approved the designs.
6. Links to gates, focus, then the team.
7. Security review, live walk, documents, pull request.

Each of 2 and 3, 4, 5, and 6 can be a pull request of its own. That keeps each small enough to review.

## Risks

- **A command can do whatever the person can.** The yes is the only protection against harm. A person who allows without reading has none. The question therefore stands in full, never shortened, and one yes never covers a different command.
- **An allowed command can run code that the agent changed since.** `npm test` stays the same words while the tests change. The question says when files have changed since the last yes.
- **Local models may be too weak for agent work in a spike.** Step 1 finds out before anything is built on it.
- **The guard is not complete.** Code that is copied and edited by hand cannot be recognised.
- **The live Roadmap page is plain** compared with the approved S7. This row adds evidence to it and does not rebuild it.
- **The row is large.** If the rest should wait, it can be closed after step 4, and r54 can start.
