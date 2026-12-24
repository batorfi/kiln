# Notes: Concept Engineering, part 2 (r60)

## Baseline (T001)

On the untouched branch (`861919a`), 18 tests fail by name. All of them are in r43's list. Five slow files were not run: `init-commands`, `knowledge-ingest`, `model-commands`, `walk/real-worker-walk` and `setup/models`. `npm run check` has one known failure: `agent.try-run`.

## Stage 1, foundations and story 1 (T002–T022)

### Decided while building

- **A judge in the cloud gets no background.** r45 allows such a judge named files only. It fails closed.
- **The five judge roles say that a concept is no yardstick.** The two with `submit-verdict` also name what each finding rests on. `kiln init` writes no judge roles, so there are no other defaults to change. The rule stands beside the background as well, for role files that are older.
- **Pin, brief and marks are tested in `concept/pin.test.ts` and `cli/tests/concept-walk.test.ts`**, not in one file for each: the second runs whole features with a real knowledge base.
- **Shaping waits up to ten minutes for a planner**, as the first roadmap does. It was ten seconds.

### With a real model (T022): gemma4:12b, on this machine

| What | Result |
|---|---|
| a roadmap shaped again | Two proposals in 34 to 96 seconds, for exactly the two requirements that had no row. Both named existing requirements. |
| shaped a second time | It proposed the same two rows again. The planner is now told what waits. Tried once more after that: it asked a question and repeated nothing. |
| a step with background | Concept, Architecture and Specification each got their own part, Work plan and Code review none. |
| a judge | An objection with one finding, and its basis: specification. It could not find the files, so this shows the form of the answer and not how good it is. |

One run each, on a very small example. Nothing here says how much the background helps.

### Tests

The whole suite after story 1 gave two names that the baseline does not have. Both use the installed model, timed out under load, and pass alone. Of the slow files, `init-commands` has one failure, *binds a judge on the strongest tier*, and has it on the untouched branch too. `walk/real-worker-walk` was not run.

### Found, and repaired in a commit of its own

- **A step failed when a model wrote `read_file` for `read-file`.** Research roles accept it since r34; now every role does. It can only reach a tool the role has, and an unknown name still ends the step.
- **A failed step ended the walk without a word.** The walk now writes `unit.failed` with the reason (at most 300 characters), its state is `failed`, whoever waits for the next gate is told, and *needs you* shows it. The feature itself still cannot go on from there: that would be a feature of its own.

### Found, and not changed

- The test *Merge gate (9-pr): the end-to-end story* fails now and then: 3 of 12 times on the untouched branch, and 3 of 12 with these changes. It compares two times that can be the same millisecond.
