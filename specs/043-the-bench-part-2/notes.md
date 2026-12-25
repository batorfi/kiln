# r35: notes while building

## Can a local model work in a spike? (T003), 2026-12-24

A script outside KILN gave three local models the same small spike: export 100,000 orders in under one second, with the same text as today, shown for 1,000 orders. They had three tools (read a file, write a file whole, ask to run a command). The first command was always refused, with a reason. Commands ran without network and could write only in the scratch folder. One run each.

| Model | Time | Rounds | Commands asked | Longest reply (tokens) | Answer |
|---|---|---|---|---|---|
| gemma4:12b | 51 s | 11 | 4 | 658 | right, but checked 10,000 orders instead of 1,000 and did not say so; nothing about what stays open |
| qwen3.8:27b-mlx | 64 s | 6 | 4 | 1,810 | right and complete, with what stays open |
| qwen3-coder-next | 78 s | 17 | 10 | 645 | right; first tried a folder that does not exist |

All three changed only their own files, called the tools correctly, went on sensibly after the no, repaired their own faults, and named no number that was not in an output.

**So**: the plan stands, and `LONGEST_REPLY` of 16,000 is far enough. One small task and one run each say that the models can work this way. They say nothing about harder questions.

**What it changed**

- **A no counts for one request, not for the words.** The first version of the script went on refusing the same words, also after the model had done what the person asked and changed the file behind them. The model could not go on. FR-007 now says so.
- **The same words can run other code.** Two of the models changed the file and asked for the same command again. A yes for the whole spike therefore covers code that nobody has read. The design shows how many files changed since the last yes; that must stay visible for a command that runs under a standing yes too (T014, T016).
- The role's instructions get three additions (research R16).

## Baseline (T004), 2026-12-24

Whole suite at `e24beea`: 2,491 tests, 13 failures, all older than this row and the same as in the notes of r56. `npm run check` has one failure, `catalog-dead-type: agent.try-run`, also older.

## Phases 2 and 3

- **The guard refuses at the approval of the Merge gate**, not at its opening, and the brief says so as soon as it is read. A reject is always possible. A gate that was settled is not asked again.
- **The guard compares with the remote's main branch first.** A command in a spike can move the local one, and then the spike's commits would not look new.
- **The same small change made twice is refused too.** A feature that repeats a spike's commit exactly, such as one line in `.gitignore`, is found by check 3. Forgetting the spike's branch lifts that.
- **Files over 20 MB** in a spike's folder are not committed, and named. They would stay in the person's repository.

## Phase 4

- **The label is worked out each time, not kept in the text.** `kiln spike report` and a promotion look every figure up again. The file in the notebook still shows the label as it was written until then.
- **A report becomes a page as it is.** The keeper would word it anew and could change a figure behind the label, so no model is asked. It is promoted by itself, not together with other notes.
- **A note cannot call itself *spike-measured*** in its own header. Only a checked report, or a page captured from knowledge that has the label, brings that origin.
- **A figure from the question** that has no unit, such as the 100,000 of "100,000 rows", is not marked as *not measured*. With a unit it is: "under 100 ms" is a wish, not a result.
- **Found on the way, older than this row (r56)**: promoting a restricted note while the keeper runs elsewhere failed, because the record refuses the slash in the name of its source. Fixed, with a test. The record also no longer names a model for a page that no model wrote.

### The report with a real local model, 2026-12-25

A spike and commands of ours, and gemma4:12b for the draft. Four tries, of which the first two ran out of the time that the script gave them.

- **It thought for 92 seconds** (5,156 tokens) about a small report, and needed 7 seconds (254 tokens) without thinking first, with a draft as good. The session now asks for no thinking, as the comparison of r60 does. This has an effect on local models only.
- **"Between 7.5 and 7.7 ms" was marked *not measured***, though both stand in an output. A figure with a unit that only stands in an output now leads to that run.
- **The search could begin inside a number**: `v143 MB` would have passed as 43 MB. Fixed, with a test.
- It repeated the question under *what stays open*. A person has to correct that.
- In this repository no tier is set for `notebook-keeper`, so it is the strongest, a cloud model. It gets no private material unless the person allows it, and a report is then made from the record alone. Since 2026-12-25 its tier here is `local` (gemma4:12b).

**Whole suite after phase 4**, at `5a6c03e`: 2,569 tests, 13 failures, the same ones as in the baseline.

## Phase 5: candidates (2026-12-25)

- **Cannot be told counts as no.** A page of which KILN cannot tell whether its code changed, or whether another page contradicts it, does not count towards *ready*. R10 names only *drifted*, *contradicted* and *gone*.
- **One *no* makes it thin**, also beside a *yes*. Who disagrees takes that report off the candidate, with a name in the record.
- **An assumption is proven only while its proof counts.** When the page that proves it drifts, it is unproven again.
- **A report did not drift**, because its page cited no code, although design 9 shows one that has. Now the page cites the product's files that the spike changed, at the commit where it began. New files are not cited, since the product does not have them. When a feature built from the spike changes these files, its report drifts too. That is right for the page, and worth knowing at later gates.
- **Rights**: everybody proposes and adds evidence. The proposer edits until somebody else has touched it. Merging, closing and opening again need a Decider or a Curator, also for one's own candidate.
- **Totals** reach the factory when the work has ended: at once when it is linked or proposed, otherwise within a minute, from the running factory. The event for it names nobody.
- **`--shared`** comes with phase 9, `to-roadmap` with phase 6 and `to-team` with phase 9. The commands do not offer them yet.
- `kiln note link --candidate` came forward from T044, as the totals need it. `--gate` stays there.
- `kiln.correction` is taken by concepts, so phase 6 uses `kiln.roadmap-correction`.
- Evidence that is on a candidate already can prove an assumption that was added later: `kiln candidate evidence <candidate> --page <the same page> --proves <n>`.

**Whole suite after phase 5**, at `e3acf0f`: 2,586 tests, 13 failures, the same ones as in the baseline. The last change after it (`ab9d668`) was tested with the candidate tests, the boundaries and the network list.

**Slow files after phase 5**, one after another with the installed gemma4:12b: 48 tests, 2 failures, both in `walk/real-worker-walk`. In one the model needed more than the 120 seconds it has for the checkpoint. In the other it called `list_files`, a tool that the reviewer does not have. r60's notes already say that this walk was never run to its end with a local model. It was not run on `main` for comparison.

## Phase 6: the Roadmap gate (2026-12-25)

- **What is saved is what was known at the decision**, read again at that moment, in the same document as the move. R11 says "what the person saw". If a page changed between reading and deciding, the two differ. The move does not become stale because of it, since evidence is no part of the state version (FR-056).
- **Nothing here can hold a gate up.** Reading takes ten seconds at most. After that, or when it fails, the brief and the record say that the evidence could not be read, and the move goes through.
- **A candidate becomes a proposal like any other**: it waits, a person accepts or declines, and a decline opens the candidate again.
- **The planner** is not shown evidence from a restricted page when its model runs elsewhere. It sees that there is some. Candidates that do not fit into the model's memory are left out from the end, and the planner is told how many. The very first roadmap does not include candidates.
- **A reply that names a candidate the planner was not given** is refused as a whole.
- **"Its size cannot be told"** follows from there being no evidence, never from a model's opinion.
- **Research and spikes are offered as commands to copy.** The buttons of design 11 come with the Bench screen (phase 7).
- **A correction** can be marked on a planned row only, by a person, and with a page. The keeper does not suggest any: R12 allows it, and no requirement needs it.
- **The page** is the plain front door (`index.html`), not the look of designs 11 and 11b. It was looked at in Chrome with sample data; a correction was settled there.
- **Seen on the way**: a command of one's own in a spike, started at the moment the agent's work is being saved, can fail with git's message that its index is locked. Trying again works. Not changed.
- The walk of quickstart 1 is `cli/tests/bench-walk.test.ts`, with a played model. No real model has done the whole walk.

**Whole suite after phase 6**, at `75e0fbb`: 2,602 tests, 13 failures, the same ones as in the baseline. After it only one line of style changed. The slow files with a local model were not run again.

## Phase 7: the Bench screen (2026-12-25)

- **Front door**: it runs as the owner of the bench, in that person's own process, so there is nobody else whose bench it could open. A page cannot say who it is.
- **A command that has just appeared cannot be allowed** in its first 0.7 seconds, so that a click meant for the one before does not allow it. Nothing is highlighted and nothing has the focus by itself.
- **The first yes of a spike** needs the tick "I will read each command". It is kept in the spike, as in the terminal.
- **Found and closed**: a person could name one of KILN's own provider keys as a variable for a command (`kiln spike run --env`), against FR-008. Now refused in both places.
- **Edit and delete** exist on the screen only, as designed. KILN never does either to a file it did not write. Deleting a note leaves it in the git history of KILN's own notebook, and the screen says so.
- **A report's figures** are judged again whenever it is shown. A figure that a person changed is marked as not measured at once.
- **From the Roadmap gate**, "Research this" and "Try it in a spike" take the question along in the tab's own storage, never in an address.
- **Note this** also takes a Feed item (`feed:<id>`), in the terminal as well.
- **Other than designed**: "Remove what was not measured" and "Measure it" on a report are left out: Edit does the first, the spike the second. "Only let the agent write code" is left out: refusing does it. A branch that a command moved is named with the command that moves it back, without a button. The *Needs you* lines stand on the live page (`index.html`); `s2-needs-you.html` still shows sample data.
- **Left for later phases**: the Focus card and linking to a gate (phase 8), everything with the team (phase 9).
- Nobody has tried it with a screen reader, and no real model has worked behind this screen yet.

**Whole suite after phase 7**, at `9f83623`: 2,621 tests, 13 failures, the same ones as in the baseline. After it only tests and documents changed. The slow files with a local model were not run again.

## Phase 8: links and focus (2026-12-25)

- **A link to a gate is private and stays so.** It is in the bench only. The brief is put together by `kiln owner`, which reads the bench of the person who runs it, and shows pages only. Until the linked work is a page, the brief shows nothing, not even that something is there. In a team, a colleague's own KILN does not show it: they have the page in the knowledge base all the same.
- **The Roadmap gate takes no links.** It shows candidates with their evidence, so work for it is linked to a candidate.
- **A link to a gate can be taken off**, since others see its effect. A link to a candidate cannot, as before.
- **"Look into this first"** follows from rules: the judge's findings in this brief, findings marked against the feature, open questions in the pages that are known here, and pages that share code or a link with them. At most three of each. No model, and nothing starts. It is no part of the state version.
- **What comes through focus**: a gate whose judge has looked, a budget that is reached, an address that policy refused, and a command that waits in one's own spike, because it stands still under a rule. A model that does not answer is no policy stop and is held back.
- **Focus never adds a notice.** A judged gate rings only if the person chose its kind under Notifications, as without focus. In the number beside *Needs you* it always counts.
- **What was held back is not saved.** It is read again from where it stands, so a gate that was decided meanwhile shows as decided. The limit: something that came and went during focus is not told.
- **What a person decided themselves** is not told to them as held back, whether they decided at the terminal or on the first page. A colleague's or a delegated decision is.
- **Nobody learns that somebody has focus on.** It is in no event and no document of the factory.
- `packages/durable/src/notify.ts` keeps the choice of gate kinds, as before. The rules of focus are beside it, in `focus.ts`.
- `s2-needs-you.html` still shows sample data. Focus stands on the live first page and on the Bench screen.

## Phase 9: in a team (2026-12-25)

- **What a push takes along is looked at whole**: every version of every file in the spike's commits, and their messages. A line that the base has already does not count, nor does a checksum. A finding names commit, file and line, never the text.
- **Added to the design: a line that is no secret can be let through**, one by one, by its commit, file and line. Without it a false alarm would keep a spike here for good.
- **The base must be with the team already.** Otherwise a push would take a person's other commits along unseen. KILN says to push the main branch first, and does not do it.
- **What is pushed is the commit that was shown**, under the spike's own name and never with force. If the folder changed since, the digest is another one and nothing is pushed.
- **Stopped halfway** (pushed, but the team space out of reach), it goes out with the next publication.
- **A colleague gets a spike of their own**: new identifier, clock and folder, the same commit. No yes comes with it, and neither does "I read each command". The first runs are shown as the other's, and a report cannot take a figure from them.
- **A shared result is the text that was shown.** The file beside a note, other notes and the outputs of runs stay. Sharing it again replaces it; the history of the team space keeps the old text, and the page says that it cannot be taken back.
- **Its labels are its author's.** A report that a colleague shared as measured counts as measured here. The signature says who stands behind it; KILN here did not see the runs.
- **A candidate for the team** takes what its evidence says along, since the others may not have those pages. A restricted page keeps the candidate here until that evidence is taken off. Only a Decider can propose, as with every change of that roadmap.
- **`kiln team roadmap show`** is new: until now `vote` showed a proposal and signed it in one step. The Bench screen has no vote; it is given at the terminal.
- **The Team page shows what was fetched last**, with the time. It fetches only when asked to.
- A handed spike is announced on the Bench, not in *Needs you*.
- Nobody has tried handing on over a real server; the tests use folders as servers.

**Whole suite after phase 9**, at `bc31b55`: 2,646 tests, 14 failures: the 13 of the baseline, and the test that counts the files that may start a program. That count is 29 now, with `bench/src/spike/remote.ts`; the test was corrected after the run and passes. The slow files with a local model were not run again.

## Phase 10: review and trials (2026-12-25)

### T050: security review of the row

By the agent that built it; nobody else has reviewed it.

| Looked at | Found |
|---|---|
| Commands | every request of an agent waits for a yes to exactly the words that were shown. A yes for the rest of a spike holds for the same words only, and each use still shows how many files changed. A yes does not travel with a spike that is handed on. KILN's own keys for providers cannot be given to a command |
| Paths | `change-file` and the reading tools follow links first and refuse what lies outside the spike's folder, and all of git's own data, also under odd spellings of `.git` |
| The guard | three ways to know a spike's code; when git cannot answer, it refuses |
| The screen | a fixed list of acts with fixed fields; what leaves this machine or cannot be undone is shown first and confirmed by its digest. Text from models, commands and teammates is shown as text, never as HTML |
| The push | the commit that was shown, never with force, after every version of every file, every message and every author was looked at. KILN reads the stored objects, so a `textconv` that a command planted hides nothing |
| Scope (FR-081) | no sandbox, no spike on another host, no Feed on the bench, no browser extension, no comparison of models |

Findings, all repaired, each with a test unless it says otherwise:

1. **git can be told to show another object in the place of one** (`git replace`), or another history (`.git/info/grafts`). A command in a spike could write either, and the look before a hand-on would then have seen something harmless. With `git replace` a push sends the real object. KILN's git calls now ignore both, in the look and in the guard.
2. **A key of 32 or more hexadecimal digits looks like a checksum**, and checksums were let through. Where the line speaks of a key, a token or a password it is now found.
3. **The author's name and address** of a commit were not looked at, and a message with an odd control character was cut short.
4. **Outputs that go along** with a hand-on were not looked through again with the stricter look. Now they are, unless their owner cleared them.
5. **A date or a state from a teammate's file** could carry control characters to the terminal. Only a date as KILN writes it, and the known states, are taken. The lines of a proposal to the team lose such characters too (no test of its own).
6. **A secret that a person typed into a command** was shown to a model elsewhere in the brief of the next task. It is withheld.
7. **A note that its owner had cleared** could still not be shared. Now it can.

What stays as it is, and is said:

- **No sandbox.** An allowed command runs as the person. It can do what they can: read other files, use the network, change git's settings, and also answer for them in KILN. The yes is the only protection, which is why each command is read.
- The look for secrets goes by patterns. A key in a form it does not know is not found.

### T051: one spike by hand with a cloud model and one with a local model

The same small shop, question and task for both: 100,000 orders exported with a slow search for the customer, "less than a tenth of the time, both outputs identical". Each in a real `kiln owner` with its own settings and home, driven through the routes of the Bench screen. Around both was a contained folder: writing outside it was blocked by macOS. The agent that built the row read each command and allowed or refused it; commands that only list or show files were let through by a script.

| | Cloud: `gemini-4-neon` | Local: `qwen3-coder-next` |
|---|---|---|
| Commands it asked for | 2 | 11, one of them refused |
| Time of the spike used | about 3 minutes, with the person's five runs | about 6 minutes |
| Cost | $0.15 | none |
| Its answer | yes: 850 ms to 27 ms, same bytes | yes: 838 ms to 42 ms, same text |
| Right? | yes. It named what it had not checked | yes, after a detour. It named nothing that it had not checked |
| Report by `gemma4:12b` | right | right |

- **The local model took `code:src/…` for a folder `code/`** and then could not find its own file. `change-file` now says which name was meant. The trial itself ran before this repair, so it was not seen to help a real model.
- **A no with a reason, and words said in between, reached the local model.** It still needed four more commands to find the file.
- **A number that stands in no run was refused** as a measurement, and figures that the draft had rounded are marked *(not measured)*.
- **`O(1)` was marked as not measured** in the report. Repaired: it is no figure.
- **Left**: the draft can repeat one of the person's measurements under another name. Two different things may have the same value, so KILN does not take one away.
- One task on one small repository says little about how good either model is. No candidate was made from these spikes: that part was walked with a played model only (`bench-walk.test.ts`).

### T054: tests at the end

**Whole suite**, at `46a79e4`: 2,653 tests, 13 failures, the same ones as in the baseline. After it only documents changed. The run before it had one more, the Merge gate story in `walk/full-brief`: run alone twice, it failed once and passed once, as it was known to.

**Slow files with the installed local model**, one after another: 47 tests, 1 failure, `walk/real-worker-walk`. The reviewer called `list_files`, a tool it does not have. On `main` (`b1f2711`) the same walk fails too, at an earlier gate: the model needed more than its 180 seconds.
