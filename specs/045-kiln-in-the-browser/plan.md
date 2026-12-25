# Implementation Plan: The whole of KILN in the browser

**Branch**: `045-kiln-in-the-browser` | **Date**: 2026-12-25 | **Spec**: [spec.md](./spec.md)

## Summary

One address for the whole workshop, on which nothing is invented and everything that the terminal can do has a place. Seven design points carry the row:

1. **The workshop's process is the front door** and passes on to each factory what belongs to it (R1, R3).
2. **The address stays** after a restart (R2).
3. **The page's model is built from the record**, so that a restart loses nothing and every gate can be opened (R5).
4. **Work moves out of thirteen terminal commands into services** that both sides use (R9).
5. **What changes rights, money, policy or other people is confirmed by the digest of what was shown** (R8).
6. **One list names the place of every command**, and a test holds it to what exists (R10).
7. **Pages with sample data are no longer served** (R15).

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM. Plain JavaScript in the browser, without a build step.

**Primary Dependencies**: None new.

**Storage**: One file and one table in the workshop's folder. No change in a factory's store. No new event types.

**Testing**: `node:test` with played models, scratch homes and repositories; the same act done from terminal and browser, with files and events compared; kill points; browser tests with an installed Chrome.

**Target Platform**: The command line and the front door, on macOS and Linux.

**Project Type**: Additions to existing packages. No new package.

**Performance Goals**: With 1,000 features and 100,000 events every list opens in under two seconds. The frame shows a change within one second.

**Constraints**: Only this machine. No secret or key in a page. No request to another machine that the terminal's command would not make.

**Scale/Scope**: 41 requirements, 6 stories, six pull requests. Of 22 screens 4 stay as they are but for the frame, 3 are not built, and 15 are.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author/judge separation | PASS | Not touched. |
| II. Judges on the strongest model | PASS | A weaker model for a judge is refused in the browser by the same check. |
| III. One lane per factory | PASS | The door starts no work beside the lane. *Explore* asks for a model as it does today. |
| IV. Model affinity | PASS | Not touched. |
| V. A missing person never approves | PASS | No gate runs out of time, and nothing is selected beforehand. |
| VI. Roadmap gate is human-only | PASS | The page offers the person's moves, and no other. |
| VII. Everything is recorded | PASS, and better | Decisions stand under the person's name, no longer under `human@web`. |
| VIII. Local by default | PASS | The door listens on this machine only. What goes elsewhere is named first. |
| IX. One committed state | PASS, to be read closely | The model in memory is built from the record and holds nothing of its own. |
| X. Knowledge is context | PASS | Not touched. |
| XI. Portable factory | PASS | Nothing new in the factory. |
| XII. Sovereign workshops | PASS | A signature binds as the team's rules say, and decides no gate. |

**Experience charter**: 0.9.0, approved with the designs on 2026-12-25.

**After design**: unchanged. No amendment of the constitution is needed.

## Project Structure

```text
specs/045-kiln-in-the-browser/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md  tasks.md
├── contracts/{front-door,places}.md
└── design/                                 # approved

kiln/packages/
├── server/src/door/{door,address,pass-on,frame}.ts   # NEW: the one address
├── server/src/read-model.ts                # from the record; all open gates
├── server/src/supervisor/                  # an owner reports itself
├── durable/src/channel/                    # web.door
├── workshop/src/store.ts                   # table visit
├── cli/src/places.ts                       # NEW: the place of every command
├── cli/src/confirm.ts                      # NEW: from bench-routes.ts
├── cli/src/{gate,roadmap,health,policy,team,roster,setup,foundation,scan,explore}-service.ts   # NEW
├── cli/src/*-routes.ts                     # NEW, one for each page's data and acts
├── cli/src/*-commands.ts                   # keep their words and output
├── web/public/                             # one html, js for each page; frame.js for all
└── web/samples/                            # the pages with sample data, not served
```

**Structure Decision**: the door is in `server`, which may reach `workshop`, `host` and `durable`. Services are in `cli`, the only package that may reach `team`, `scan`, `bench` and `explore`. `cli` hands its routes to the door when it starts it.

## Order of work

**Part 1, honest pages.** Measure R5. The model from the record. The front door with frame, addresses and passing on. Protection for all pages. Samples out. The list of places with its test, which allows "not yet, part n" until part 6 is done.

**Part 2, deciding.** Overview, Needs you, gate brief, Now, Coming back, Records, Feature record. Then the old front page goes.

**Part 3, roadmap and director. Part 4, workshop. Part 5, team and people. Part 6, beginning.** In parts 4 to 6 each command first gives its work to a service, without a change of behaviour, and the page follows.

Each part ends with a security review, the whole suite, a look at every page in a browser, and a pull request that a person merges. Until a part is done, its pages are not in the menu.

## Risks

- **The door is a way into every factory.** A mistake there opens all of them. It passes on a fixed list only, checks before it passes on, and has tests that try what must not work. Its review comes in part 1, before anything is built on it.
- **Moving work out of commands can change what they do.** It is a step of its own, with the present tests unchanged. `team` and `init` are the largest, and the tests of `init` are among the slowest.
- **The row is large**: 15 screens and 72 tasks. Each part is useful by itself, and the release can be moved between parts if the person decides so.
- **A new address breaks what people kept**, among them the editor's command and links in notifications. The old addresses lead on.
- **Two processes instead of one** for a person with one factory. `kiln owner` alone still serves everything of its factory.
- **Setup keeps processes alive** that it started. It ends them with itself, and a test kills it at each step and looks for what is left.
