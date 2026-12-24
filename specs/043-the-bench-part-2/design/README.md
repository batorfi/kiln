# r35 designs: the bench

**Status**: for review. Nothing here is approved yet. `./render.sh` draws the pictures again.

| File | Shows | Story |
|---|---|---|
| `1-notes`, `2-note` | the notebook; one note and what can be done with it | 5 |
| `3-research` | a plan before it runs, research at work, the day's use | 5 |
| `4-spikes`, `4b-start` | spikes; starting one | 1 |
| `5-spike` | a spike at work, with a command that waits | 1 |
| `5b-commands` | the first command, a hidden character, running, left over, a moved branch, interrupted, a secret, no agent | 1 |
| `6-time-up` | the time is over | 1 |
| `7-report` | the answer, what was measured and what was not | 2 |
| `8-candidates`, `8b-propose`, `9-candidate` | the list; what others will see; one candidate | 3 |
| `11-gate` | the Roadmap gate with evidence and a correction | 4 |
| `11b-first-gate` | the first gate of a feature that began with a spike | 4, 6 |
| `12-needs-you` | a waiting command; focus on and ended | 5, 6 |
| `13-team` | sharing, handing on, telling the team, a push that was refused | 7 |
| `14-empty` | the first visit | 5 |
| `15-narrow` | four of them at 390 px | all |

Dark: `5-spike-dark`, `11-gate-dark`. Small headings such as "It moved a branch" name a state for the reader of the drawing. They are not on the screen.

## Decisions that need a yes

1. **Four tabs**: Notes, Research, Spikes, Candidates. The first three are private, the last is the factory's.
2. **No button is highlighted when a command waits.** "Allow once" and "Refuse" look the same, as the moves at a gate do. A person confirms once per spike that they will read each command.
3. **A spike that answers *no* never makes a candidate *ready*.** It counts as *thin*, and KILN suggests closing the candidate. This narrows the rule in FR-043, which asks only for measured evidence.
4. **A page that drifted, or is contradicted, no longer counts towards *ready*.** This narrows FR-043 too.
5. **The Bench screen gets a new purpose in the charter** (version 0.7.0, below).

## The charter, proposed as 0.7.0

- S17 Bench is no longer "experiments on models and prompts". New: *a person's place between gates: notes, research and spikes that only they see, and the factory's candidates; nothing here decides or moves a gate*. It serves J15.
- New journey J15 **Work at the bench**: J15.1 keep a note and make it knowledge → J15.2 let KILN research, after seeing its plan → J15.3 try an idea in a spike and allow its commands → J15.4 conclude with a measured report → J15.5 propose a candidate and add evidence → J15.6 share with the team, or hand a spike on. Screens: S17, S2.
- J9.2, mapping roles to models, stays with S9 and S12, which serve it already. Comparing models by experiment, which only S17 named, would belong to S12. Nothing is built for it in this row.
- S6 and S7 gain a region: the evidence behind each proposed feature, what was learned, and what speaks against a planned one.
- S2 may show a waiting command. The decision itself is made on the spike's page.

The approved charter is not changed until a person has said yes.
