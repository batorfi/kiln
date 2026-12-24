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

## Stage 1, story 2 (T023–T037)

### Decided while building

- **The privacy test (T026) is in `cli/tests/concept-as-is.test.ts`**, because the yes is given on the command line. It covers that nothing is sent without `--yes`, that secrets are withheld, and that a local-only factory is never offered a cloud model.
- **`kiln scan start` reads the code again when there is a new commit.** It had a fixed key, so every later scan answered with the first result. A scan of the same commit is still not repeated, and one that was cut off goes on.
- **A refused sentence is matched before it is left out.** Otherwise a refused change would have made the old sentence look gone.
- **These sessions ask a local model not to think first** (`unthinking`, sent to Ollama as `reasoning_effort: none`). No other kind of session does.
- **Areas are named in a step of their own**, from one sentence for each module. A sentence about a module has to rest on that module's own files.
- **An answer belongs to the wording of its question.** When KILN asks in other words, it asks again.

### With a real model (T037): gemma4:12b, on KILN's own code, commit 3ad93c49

The measured sentences: what `uses` says of the 15 packages is the same as a separate count of their imports. The other measured sentences were not counted a second time.

| Try | Result |
|---|---|
| 1. ten or more modules at once | Too slow: no answer in 180 seconds for the second part. |
| 2. six modules, then four, two, one | Too slow again, once for a single module. The model thought for up to 9,700 tokens. |
| 3. without thinking | The whole product in 3 minutes 25 seconds, the area `durable` in 1 minute 11 seconds. Nothing ran out of time. |

| Page (third try) | Kept, inferred | Left out by KILN |
|---|---|---|
| map | 6 areas with 12 of 23 modules | 4 |
| vocabulary | 19 | 6 |
| `durable` | 11 | 1 |

All 36 kept statements were read against their quotations, by the assistant that built this and not by a person. About a quarter need a person's correction. The quotation is really in the code each time, but the sentence says something else or too little:

- *Constitution* rests on the headings of the charter.
- *Session* names a kind "takeoff", which is "takeaways" in the code.
- *Factory* is "a component that requests and holds a lease", and *record* and *plan* are as narrow.
- `server` is described by one of its files, as a scan of the repository.
- In `durable`, "observe these points" does not say which points, and two sentences call something valid that the code only calls present.

So the quotation check stops what is made up, and does not show that a sentence follows from its quotation. The label *inferred* has to be taken at its word. Half of the modules have no sentence about their purpose; they are in the measured part. One run, one small model: a stronger one was not tried.

### Tests

The whole suite after story 2 gives no name that the baseline does not have. An earlier run gave five, while a model was reading code on the same machine; all five pass alone. Of the slow files, `init-commands` has the one failure it has on the untouched branch. `walk/real-worker-walk` was not run.

## Story 3 (T038–T048)

What was decided while building, beyond the plan:

- **Which lines a feature built.** KILN takes the commits between the head at admission and the approved head, without those of the base and without merges, and then the lines of the approved commit that come from them. A rebase, an earlier feature on the same branch and other people's commits are not counted. If a commit is gone, the feature is listed as not compared, with the reason.
- **Which model.** The explorer's. If nobody named a tier for it and the strongest model runs elsewhere, nothing is sent and the list says so. KILN's own `tiers.yaml` names no tier for `explorer`, so here it takes the strongest.
- **When.** After the walk has ended, and again at the owner's start and every hour for what is still due. A model that cannot be reached is asked less and less often, at least once a day. After three other failures it waits for a person: `kiln concept compare <feature>`.
- **What does not fit** in twelve parts, or got no usable answer, is counted and shown as not compared.
- **The line in *needs you*** is made in `durable/src/needs/assemble.ts` and not in `server/src/needs.ts`, which cannot see the record.
- **Revise** puts the sentence, the place in the code and the model's one sentence at the start of the conversation, and never the code itself. If the concept-maker's model runs in the cloud, these go there with the next message.

Not known yet: how often a real model finds a planted contradiction, and how often it reports one that is none. That is T049. All tests of this story use a played model.

### Tests

The whole suite after story 3 gave two names that the baseline does not have: the live Ollama test and the test runner's own test. Both ran out of time while six groups ran at once, and both pass alone. Of the slow files, `init-commands` has the one failure it has on the untouched branch. `walk/real-worker-walk` was not run. `npm run check` has the one known failure, `agent.try-run`.
