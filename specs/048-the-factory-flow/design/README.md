# r63 designs: KILN builds a real feature

**Status**: approved on 2026-12-26 by human@batorfi. `./render.sh` draws the pictures again. The pages themselves show the motion, which the pictures cannot.

One invented feature, "Retry a failed card payment", goes through all twelve gates. Its numbers follow each other from page to page.

| File | Shows | Story |
|---|---|---|
| `1-now` | a factory at work: the moving line, the step in words, what comes next | 6 |
| `1b-now-states` | the ten states, with and without motion | 6 |
| `2-factories` | all factories, each with its small track | 6 |
| `g01-roadmap` | what approving begins, and the most it may cost | 1 |
| `g01c-planned-order` | where a proposed feature would stand and what it needs; approved on 2026-12-27 | - |
| `g01d-move-and-drop` | moving, dropping and putting back a planned feature; approved on 2026-12-27 | - |
| `g01e-which-one-begins` | choosing which ready feature begins; approved on 2026-12-27 | - |
| `g01f-spec-kit-on-main` | from the rehearsal: what setup made is brought onto main; approved and built on 2026-12-29 | - |
| `g01g-does-it-show` | from the rehearsal: whether a feature changes what people see; approved and built on 2026-12-29 | - |
| `g02-concept` | premises, proven or not, and one question | 2 |
| `g03-architecture` | the structure, alternatives, critic and designer side by side | 3 |
| `g04-experience` | the drawn screens, with a comment on a place | 2, 3 |
| `g05-specification` | questions, comments, one's own words | 2 |
| `g05b-specification-round-2` | the answers, and what changed | 2 |
| `g06-work-plan` | tasks to move and split, files not to touch | 2, 4 |
| `g07-implementation` | the safe point, the commands to allow, a split | 4 |
| `g07b-shut-in` | from the rehearsal: tests that start a server of their own; approved and built on 2026-12-29 | - |
| `h-smaller-places` | from the rehearsal: a delegation that could not approve, nothing proven by a command, why it stands still; approved and built on 2026-12-29 | - |
| `3-building` | task by task, with commits | 4 |
| `3-task-stopped` | a task that did not pass, and four ways on | 4 |
| `g08-code-review` | changes by requirement, findings at their line | 5 |
| `g08b-code-review-round-2` | the repairs, and the answer to each finding | 5 |
| `g08c-what-the-worker-says` | the report of the worker, to each commit (approved on 2026-12-27) | 5 |
| `g09-ui-review` | approved beside built, and checks that did not run | 5 |
| `g10-verification` | each requirement: proven, failed, not proven | 5 |
| `g10b-verification-criteria` | the same for each success criterion, and what only a person can judge (approved on 2026-12-27) | 5 |
| `g11-documentation` | the changed documents | 7 |
| `g12-merge` | the text, all decisions, all that was accepted; approving pushes and opens the pull request | 7 |
| `g12b-pull-request` | the open pull request, its checks and reviews, and merging as the second step | 7 |
| `g12c-merge-states` | pushing, waiting for GitHub, five things that go wrong, no code host, merged | 7 |
| `g13-links` | links between knowledge pages: what is missing or broken, now and then, set by one press; approved on 2026-12-28 | - |
| `g-moves` | what appears when a move is pressed, for all gates | 2, 3, 5 |
| `4-agents` | who works at which gate, and one file | 8 |
| `5-terminal` | reading, answering and deciding in the terminal | 2 |
| `6-narrow` | four of them at 390 px | all |

Dark: `1-now-dark`, `g05-specification-dark`.

## Decisions, approved

1. **Motion means that KILN works.** A moving line for work, a turning ring for a judge. Everything else stands still.
2. **All gates have the same page**: the ten parts of the brief in their order, the document as the third, the moves beside it and always in view.
3. **Each part of a document can be commented on or changed.** Comments wait beside it and go only with a move.
4. **Questions stand above the document**, with a suggested answer that is not chosen beforehand. Approving waits until all are answered.
5. **The next round opens at what changed**, each comment with its answer.
6. **An objection stands with its answer.** One can side with either.
7. **Approve stands first at every gate**, all moves look the same, and none is chosen. Moves that a gate does not have are named, with the reason.
8. **What was accepted although open** follows the feature to Merge.
9. **Nothing goes to the code host** before the Merge gate. Approving there pushes everything and opens a real pull request.
10. **Merging is a second step** of a person, in KILN or on GitHub.
11. **Each move is confirmed once**, and says what is done again and what it costs.

## What changed in the charter, the flow and the design system with the approval

- S1 and S4: the track with its states and motion. S4: building task by task, and a stopped task.
- S6: documents, comments, questions, the exchange with a judge, for each of the twelve gates.
- The flow (`docs/concepts/the-flow.md` §3 and §6.9): approving at Merge opens the pull request, and merging follows as a second step. Before, it said that approving merges.
- S7: what approving begins, and its limit of cost. S9: the tab Agents.
- Design system: motion for work, the parts *track*, *comment* and *question*.
