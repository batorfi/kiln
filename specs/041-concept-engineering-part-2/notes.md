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

All tests of this story use a played model. What a real one does is under T049, below.

### Tests

The whole suite after story 3 gave two names that the baseline does not have: the live Ollama test and the test runner's own test. Both ran out of time while six groups ran at once, and both pass alone. Of the slow files, `init-commands` has the one failure it has on the untouched branch. `walk/real-worker-walk` was not run. `npm run check` has the one known failure, `agent.try-run`.

## T049: real local models on planted contradictions (SC-006)

A merge is a small feature of one or two files that is compared with one or two concepts, four or five sentences each. Every feature exists twice: with one changed line that contradicts a sentence, and without. *Found* means that the right sentence and the changed line were named. Everything else that was reported counts as *wrong*, also in a planted merge. This was fixed before the first run.

The first ten features showed two faults of KILN's own question, so they became the ones to tune on, and their figures do not count:

- The answer's field for the code was called "quote". The model found the contradiction and then copied the concept's sentence into it, so KILN dropped it: 0 of 10 found. Renamed to "code", with a clearer sentence: 7 of 10, none wrong.
- The example in the question was the same as one of the features. It is another one now.

Then ten new features for another product were written, and the question was not changed again:

| Model | Run | Found of 10 | Wrong, in 10 planted | Wrong, in 10 clean |
|---|---|---|---|---|
| gemma4:12b | 1 | 5 | 0 | 1 |
| gemma4:12b | 2 | 4 | 0 | 1 |
| gemma4:12b | 3 | 4 | 0 | 0 |
| qwen3.8:27b | 1 | 6 | 3 | 4 |
| qwen3.8:27b | 2 | 9 | 0 | 3 |

Between the two runs of qwen3.8:27b KILN learned to read an answer that comes after thinking aloud, or twice; in run 1 it had thrown away one right answer for that. One clean merge of run 2 got no usable answer, and is not counted as right.

What this shows:

- Every reported difference had an existing sentence and existing lines. That says nothing about whether it is one.
- **The small model misses about half.** It found the same three each time (*hold*, *waiting-page*, *leave-library*) and never a condition that had gone missing (*fees*, *sign-in*, *to-everybody*).
- The larger model finds more and reports more that is none. Read one by one, some were strict readings that a person may want to see, and some were simply wrong.
- "Nothing new" is no proof that code and concept agree. The command says so.

Limits: 20 small merges, written by the assistant that also wrote the question; one reader; two models. Real merges are larger and mixed.


## T050: privacy and interruptions (SC-011, SC-015)

Planted private phrases are in none of the shared places. A process that is really killed during an approval, a comparison or a resolution leaves one version and one difference. Tests: `cli/tests/concept-part-2-privacy.test.ts` and `concept-kill.test.ts`.

## T051: nothing changes for others (SC-013)

The code of r59 (`f501493`) and this code ran the same features, and every brief, event and command output was compared line by line.

- **Without a set**: about 8,900 lines, no difference. The first comparison found one: the Roadmap brief had two empty lists, `changed` and `marked`. They are gone.
- **With a set from r59**, and a feature that r59's code had admitted: only the new background, the two lists in the Roadmap brief, the words "as it should be" in the lists of concepts, and the event that an ended feature is archived. Task numbers move by a few.

`cli/tests/concept-unchanged.test.ts` keeps the first case.

## T052: the quickstart by hand

With the real `kiln owner` in a full copy of the repository, a new store, and gemma4:12b.

| Step | Result |
|---|---|
| 1. a concept revised during a feature | As written: the check names the row and the feature, the brief says a newer version exists, one waiting row is marked, approving works, *adopt* opens no gate. |
| 2. a judge that names only a concept | Not by hand; the tests cover it with a played judge. |
| 3. the concept of existing code | On a small example, without a model: space, draft, correction, factory from the space, approval, changed code, second draft. The repository was only read. The try with a model stopped with a reason, because another program was using another model in the same Ollama. |
| 4. a difference after a merge | Four planted contradictions, four found, and nothing reported for two merges without one. All three decisions left concept, rows and code as they were. A model that could not be reached was listed, and `kiln concept compare` worked later. |
| 5. interruptions | `kill -9` during a comparison: done after the restart, one difference. |

These merges are simpler than those of T049: one number that differs. They say nothing about how often a model finds a difference.

The first merge was compared 155 seconds after it ended, because the model was busy with a knowledge page. The next ones took 7 to 152 seconds.

**Repaired:** the approval of the Merge gate could ask for the branch's head while the rebase was still under way. It now waits for the rebase, five seconds at most.

**Found, not changed: `kiln owner` and a factory that `kiln init` made for another repository.** The owner takes the folder above the settings for the product's code, KILN's own `knowledge/factory` for its knowledge, and the host folder for the list of worktrees. `kiln init` puts these into the factory's folder and beside the settings. So for such a factory:

- `kiln concept as-is` fails with "not a git repository" while the owner runs (seen). A draft with a model needs the owner, so there is none;
- a merge is listed as not compared, because no worktree is found (read from the code, not tried);
- a concept approved while the owner runs goes into another knowledge base than one approved while it is stopped (read from the code, not tried).

It works where the settings lie in the product's repository, as KILN's own do. The assumption is older than r60 and also reaches the baseline, code owners, charter and wiki.

**Repaired on 2026-12-24**, see the last section.

## T053: security review of stage 1

Repaired:

| Found | Now |
|---|---|
| The comparison ran `git blame` with the repository's own converters (`textconv`), so a setting could have started a program. | `--no-textconv`; a test plants one. |
| A file name with a line break or a mark could have ended the material the model reads, and spoken to it. | Such a file is not compared. |
| Control characters in quoted code reached the page and the terminal. | They are made visible or removed in both. |
| A merge of thousands of files would have been read whole. | At most 400 files; the rest is counted as not compared. |
| The reason of a proposed row and the reference in a resolution were not checked for their type. | They are. |

Looked at, and right as it is:

- Only the explorer's model gets code, with secrets withheld, and nothing is sent when that model runs elsewhere and nobody chose it.
- A difference page and the events hold no code beyond the quoted lines on the page; the events hold names, versions and commits.
- The model's reply cannot approve, resolve or write a path: KILN takes the sentence and the lines from its own sources.

Known, and left:

- **Revise can carry a model's sentence about local code to a cloud concept-maker**, with the file's name. The person starts it by choosing *revise* and sending a message.
- Five older readers of a model's answer (`bench` promote, tend, citations and concept reply, `explore/claims.ts`) and the one for the roadmap take everything from the first brace to the last. A model that thinks aloud first gets asked again or its answer is lost. Nothing wrong gets in. Not changed here.

Scope (FR-090 to FR-093): no as-is specification, tour or readiness report, no spike or candidate list, no new gate, judge or move, nothing published to a repository.

## T055: the whole suite, the slow files, and setup with a cloud model

- **Whole suite, compared by name with T001:** no new failure. `npm run check` has its one known failure, `agent.try-run`.
- **`setup/models`, `model-commands`, `knowledge-ingest`:** all pass.
- **`init-commands`:** one test comes and goes, *US5 … experience charter and design system*. gemma4:12b sometimes needs more than the 180 seconds a planner has. It is not r60: the planner's request is the same, byte for byte, on the untouched branch, where one run passed in 141 seconds. Five runs with r60 on 2026-12-24: three passed (120, 167 and 209 seconds for the whole test), two failed; the error, read in one of them, was that limit. *Binds a judge*, a failure of the baseline, also comes and goes.
- **`walk/real-worker-walk`:** never loaded a configuration, so it could not run, before r60 either. Repaired. With DeepSeek V4.1 Flash it goes through ten gates to Merge in 142 seconds. Not run to the end with a local model.

Since 2026-12-24 the tests that do real work use DeepSeek when the machine has the key. `init-cloud.test.ts` runs a whole `kiln init` that way, in about 40 seconds. Tests of Ollama and of the plain, local `kiln init` stay local.

Found by it, and repaired. None of it comes from r60:

| Found | Now |
|---|---|
| **After `kiln init` for a repository with a README, the knowledge base could stay empty.** The roadmap step and the worker that reads the first sources need the same store; the worker came second and ended without a word. Local models too. | The second waits. The worker writes `knowledge-ingest.log` in the factory's folder. |
| `kiln init` bound a cloud judge but gave the factory no permission for it, so KILN refused the configuration it had just written. | Permission is written when the person adds `--profile remote-capable`. Without it setup stops before there is a factory and says what would leave the machine. |

Known, and left: a cloud model that the installed `pi-ai` does not list gets no price from `kiln init`, so a budget cannot count it until somebody adds `cost` to its entry in `models.yaml`.

## After stage 1: a factory for another repository (2026-12-24)

- **`kiln owner` finds a setup-made factory's folders from its store.** `kiln init` keeps store, wiki and worktree together, so `--store` is enough: settings, code, knowledge base, workshop wiki, the registry of worktrees and the factory's name follow from it (`cli/src/factory-home.ts`). The same goes for `kiln concept` while the owner is stopped, and for `kiln skeleton`. Settings inside the product's own repository work as before.
- **Reference pages, digests and the drift check read KILN's own code**, whatever the product. They read the product's now.
- **An owner started right after setup** ended with an error, because setup was still reading the first sources. It waits up to ten minutes and says so. It does not wait for another owner.
- **If the factory's worktree is gone**, the owner does not start.
- **A planner on a local model has 360 seconds** instead of 180. A cloud planner keeps the time of its tier.
- **The first roadmap "from the TODOs" had no TODOs.** The planner was told to find them itself, and can read a file but not list or search. Asked much the same with no facts, directly at gemma4:12b, it invented issues and thought until it was cut off at 75 seconds in two of three tries. That, more than the limit, is why *US5* failed: with 360 seconds it failed again. KILN now gives it the list of files and the lines with a TODO (`cli/src/repository-facts.ts`), without what `.kilnignore` names. A roadmap that setup drafted from TODOs before this may hold invented items.
- **A right answer with something before its JSON was refused**, for example gemma4:12b's `<channel|>`. First roadmaps, proposed rows and the keeper's answers are read by one function now (`contracts/src/object-in.ts`). An answer in words alone is still refused.

Tried with a small made-up shop and DeepSeek: `kiln init`, a scan, `kiln owner --store …`, then `kiln concept as-is`. The map named both modules, and that one uses the other. A question to the wiki was answered from the shop's own knowledge base, but the command reported an error, because the model's reply was not the JSON that KILN asks for. Not looked into.

Not tried: a whole walk to Merge in such a factory, with the rebase and the comparison after it. Only the lookup of the worktree is tested.

Checks: the whole suite gives the baseline's failures and no other; `npm run check` only `agent.try-run`. *US5* with gemma4:12b, the final version of the planner's request and reader: four of four runs passed, 37 to 107 seconds for the whole test. `init-cloud` with DeepSeek: six of six full setups since the reader changed, two of five failed before it; the reason of those two was not seen. The Merge gate test in `walk/full-brief` still fails now and then, when two events fall in one millisecond.

## Stage 2: the Concepts screen and pictures (2026-12-24)

**Decided while building**

- *Waiting on you* (FR-055) means a draft that somebody shared and nobody approved yet. Nothing in r60 asks for a review in another way.
- `kiln concept setup` is not on the screen. The page says so and shows the command.
- No accessibility checker was added: it would be a download, and nobody was asked. KILN's own test measures contrast, names, heading levels, ids and width on 15 pages, light and dark, wide and narrow, and walks from start to approval with the keyboard alone. It does not replace a person with a screen reader.
- The network check has one entry more, for the page's own requests to the server it came from. `connect-src 'self'` has the browser refuse any other; both are tested.

**Found by building and testing it, and repaired**

| Found | Now |
|---|---|
| A letter of more than one byte could be damaged when a request arrived in two parts. All routes of the front door read that way. | Decoded as one text (`server/src/http.ts`). |
| Invisible characters were refused in pictures, but not in the text around them. An imported document could have hidden words from the person who approves it. | They stop the approval, with the line and the words around them. |
| The screen showed whose idea it is, but not that somebody else had reworded it. The record had it. | *Reworded by*, *written up by* stand beside the origin (FR-024). |
| After a button was used, the keyboard's place was lost. | It stays, or goes to the part the button stood in. |
| gemma4:12b wrote `Participant` with a capital, and a kind before the outline. | Both are read. |

**Security review (T077)**: every change needs the secret in a header, so a cookie alone changes nothing; the page can name 27 commands with their own options and no others, no path and no person; a draft and a conversation are read only as their author; a harmful page was opened in Chrome on three screens: no request left, nothing ran, no element came about.

**With gemma4:12b, on this machine (T067, T076)**

- The whole of it from KILN's overview to an approved page with the keyboard alone: written, asked, accepted, checked, approved. `kiln concept list` said the same as the screen, and no request went elsewhere. The page reads well as plain Markdown, and its picture is ordinary Mermaid. It was read as a file, not opened in Obsidian.
- **It is slow**: 95 to 190 seconds for an answer with a picture. One was cut off at the limit of 180 seconds, while the test suite ran beside it. The concept-maker has 360 seconds on this machine now, as a planner has.
- **Of six pictures of the four kinds, two could be drawn as they came** (the system pictures). A flow, two mock-ups and an infographic failed on form only: a capital, a line that names the kind, too much indentation, none at all. KILN reads all four forms now. Each is a test with what the model wrote; the model was not asked again after that.
- An empty set offered only the vision to begin with, and the terminal command on the page lacked the bench's folder. Both repaired.

**What changed against the outline of phases 8 to 10 (T061)**: pictures came before the screen, because the screen draws them; `trace.ts` also goes from a feature back to its code; the screen shows a shared draft; the browser tests drive Chrome over its own debugging port, without a library.

**Checks (T079)**: the whole suite was run twice. The first run found a missing example for `concept.visual-added` and an old count in the network check's test: repaired. The second gave the baseline's names and one more, *the runner works from any working directory*, which ran out of its 60 seconds beside the model; alone it passed twice. `npm run check`: only `agent.try-run`. After the second run changed: the concept-maker's time, how the indentation of a picture's source is read; their own tests pass.

## T108: security review of stage 3 (2026-12-24)

Read as a member who means harm: they have a key of their own, and can write anything into the team's repository, past every command of KILN. Each attack was a test first (`cli/tests/concept-team-harm.test.ts`), and failed against the code as it was.

| Found | Now |
|---|---|
| **A proposal could say that somebody else made it.** The others would have been asked to sign "Ann's" version. | It counts only with the signature of the member it names. |
| A page's *owner* and *approved by* are outside its digest, and nobody was shown them. Both could be false. | They have to be the proposer and the agreed owner. |
| Marks that nobody can see stopped an approval on one's own machine, but not a page from the team. | They stop it there too. |
| A person signed after comparing 12 characters of a digest. Whoever writes both texts can look for two that begin alike. | The whole digest. The code that two people compare for the team's state is 32 characters instead of 16. |
| A text could be exchanged between looking and signing. | The signature is refused when the text is not the one that was shown. |
| Any page could claim to hold the product brief and take the place of the deciders'. A shared brief could do the same to a vision that holds one. | Only the vision and the brief speak for it. While the agreed vision holds the brief, a brief of its own is not taken in. |
| One version that a factory refused stopped every other concept from being taken in. | It is named, and the others go on. |
| Text of a page could end the material a model reads, with a capital letter or a space in the mark, and a title was not looked at. | Neither can. This also covers the concept-maker's own conversations. |
| **A page marked `restricted` lost the mark when a new version was approved**, and could be shared after that. Older than stage 3. | The mark stays until a person takes it away. |

Looked at, and right as it is:

- Names, ids and paths from the team space are checked before they are used; only plain files are read; a page may not be longer than a shared page may be.
- Drafts, conversations and opinions are neither in the team space nor in the events. A test plants a text in each.
- The screen puts text in as text. It cannot send a version without the digest of what it showed.
- A model whose drafts may not leave the machine is not offered for an opinion, and an opinion changes nothing by itself.

Known, and left:

- **A member can still fill the repository**, with many proposals or announcements. They stand under that member's name; the answer is to revoke them.
- **Git writes the name and email address of a member's own git settings** into each commit of the team space, as in any repository.
- A review rule is not applied to a version that was signed before it, when a workshop fetches both at once.
- A proposal made with stage 3 before this review, whose maker had not signed it, has to be made again. No released KILN could make one.

## T110: the whole suite, and the quickstart of stage 3 by hand (2026-12-24)

- **Whole suite, compared by name with T001**: 2,342 tests, no new failure. `npm run check`: only `agent.try-run`. After that run one sentence of `kiln concept team` changed; its own tests, those of the screens and the check were run again.
- **The quickstart**, with three workshops, real git repositories, KILN's own commands, and for parts 7 and 8 a running factory:

| Part | Result |
|---|---|
| 1. An exchanged key, a changed roadmap and a link in the team space | each is named at both fetches, the agreed state stays in use, and `trust restore` puts it back |
| 2, 3. A page after an admission; two who publish at once | everything arrives |
| 4. One concept revised from both sides, a vision and a PRD agreed | the second is told, compares and goes on; the deciders sign. That no gate or running feature changes is an automatic test, not repeated by hand |
| 5. A restricted page among others | nothing is shared, and the page is named |
| 6. An owner who was removed | the list says so; the deciders name another |
| 7. A planted contradiction, two local models | qwen3.8:27b-mlx named both statements in 37 seconds; the approval went on without acting on it, and the page does not mention it |
| 8. One model, and one in the cloud that may not be used | the cloud model is named with the reason, and after a conversation with the only other one KILN says that nobody is left |

Found by it: for a concept that the team did not have yet, KILN said that "the earlier version stays in force". Repaired.

**Known, and left** (older than r60): `kiln owner` does not know `--vault-path` and does not say so. A factory whose store does not lie as `kiln init` lays it uses KILN's own knowledge base. A trial wrote a page there that way; it was taken out again.

**Repaired after r60**: the owner takes `--vault-path`, refuses an option it does not know, and says at its start which knowledge base it uses. The workshop's knowledge base still has no option of its own there.

### A restricted page went to a model elsewhere (2026-12-24, branch `fix-restricted-pages`)

Found while planning r56. A page marked `restricted: true` was kept out of promotions and of what a team shares, but a keeper whose model runs in the cloud got its text. Tried with this repository's own configuration and a played connection: the planted sentence stood in the request. No page of this repository's knowledge base is restricted, so none was sent from here.

- **The rule is in one place**, `record/src/config/restricted.ts`, and the worker asks it before every request that leaves the machine: for what an earlier round read, and for a fallback model too. Held back are a restricted page, a page that names one among its `sources:`, the raw source it was made from, and the lines of `index.md` and `log.md` that name it.
- A model elsewhere cannot write over a restricted page, and lines it was not shown stay in the index.
- Ingest: such a keeper is not given restricted material. KILN refuses, or writes what a person confirmed itself.
- Private research, the notebook keeper, a restricted concept as background, a session or second opinion about one, and comparisons after a merge follow the same rule.
- The explorer, the scan's neighbour pages and the list of other concepts leave such pages out wherever the model runs.
- The mark is now read as a person may write it: `yes`, `"true"`, a list of sources over several lines, Windows line ends. Before, promotions passed over these forms. A page whose properties do not end counts as restricted.

**What it cannot do**: a page that repeats restricted text without naming its source is not recognised. Raw sources of earlier promotions are not marked; they are held back only when the restricted page names them. A person's own words in a question are sent as they are.
