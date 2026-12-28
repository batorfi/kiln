# Notes: the factory flow (r63)

What was found while building, and what differs from the plan. Newest part last.

## Part A: a feature begins (T001 to T013, and T029)

### What works now

- Approving the factory's Roadmap gate begins the feature that is named there, once, also when KILN stops at any point in between. Before the approval the gate says what is missing, which models are used, which kinds of text leave the machine and what the feature may cost.
- Each feature works in a copy of the project on a branch of its own.
- A feature cannot spend more than its limit. The most that a request can cost is reserved before it is sent. When there is no room the step waits, and a person raises the limit on the page or with `kiln feature limit`.

### Different from the plan

- **Containment (R8).** The planned rules named what is forbidden, and let programs out on some ports. Now only what is allowed is named. A project whose tests start servers of their own needs a further yes at the Implementation gate.
- **Making the copy** is a phase of the feature's own task (`begin`), and not a task beside it.
- **Hooks of Spec Kit** are named to the person and not run.
- **In the terminal** the approval needs `--begin <feature>`, and takes `--limit <dollars>`.
- **Change, add and drop a row** are not offered as moves at this gate: the page leads to the Roadmap page, where they can be done.

### Faults that were found and corrected

- The task behind the Roadmap gate failed when KILN stopped while that gate was opening.
- A tool of a step could follow a link out of the copy, or write its `.git` file.
- The security review of 2026-12-26 found three ways out of the containment on macOS, before any command of a real model had run in it:
  1. a command could move the whole copy away and put another in its place, with a `.git` of its own, which decides what Git runs outside;
  2. it could replace its second folder with a link, and the rules of the next command would have opened the place it led to;
  3. it could read the variables of the person's other programs, and so the keys of KILN.

  All three are closed. KILN's own attempt to get out (`prove`) tries each of them, and finds them with the old rules.

### Known limits

- A cost that nobody can know (KILN stopped during a request) counts as the most it could have been.
- *Ask for a revision* at the Roadmap gate records the note and opens the gate again. No model drafts the roadmap again.
- A step that fails for good ends its feature until the ways on after a stop are built (T032, T033).
- A contained command reads files outside the home folder, such as `/Library` or another disk. It cannot send them anywhere, but its output goes to the model of the step.
- Git does not work inside a contained command: its data lies in the person's own project.

## Part B: a document is read and answered (T014 to T022)

### What works now

- KILN checks a document without a model before a person reads it. The writer tries again twice at most.
- At the gate the document stands in its parts, on the page and in the terminal. A person comments on a part, writes their own words and answers the writer's questions. All of it is kept half a second after the last key, also when KILN stops, and goes out in the same commit as the move.
- The next round shows what changed, the writer's answer to each comment, and each comment without one. Words of the person that the writer changed are named.
- An approval waits for the answers to all questions. It puts the person's words into the document, and makes one commit on the feature's branch, once, also after a crash.
- `kiln gate read|comment|answer|change|approve|revise|reject` find the gate that waits by themselves.
- SC-004: twelve comments over three rounds, with a restart while they were written: none was lost (`cli/tests/gate-paper.test.ts`).

### Different from the plan and the designs

- **Move and Split** at the Work plan write the beginning of a comment, which the plan's writer carries out. KILN does not change the order by itself, because numbers and dependencies hang on it.
- **Approve and hand over the routine gates** approves first and then asks once more which gates KILN may pass.
- **Long specifications** are shown whole in the first round, and not folded after a few requirements.
- The terminal asks once before it decides. `--yes` leaves the question out.
- **The front door** has a list of what it lets through. `gate/document` and `gate/draft` are on it.

### Found by the security review of 2026-12-26

- An approval committed the whole folder of the feature, also files that the gate did not show. They are now named before the approval, and stand in the record after it.
- A document changed after the approval and before the commit would have been committed as changed. What was read is now written first.
- A project inside the folder, with Git settings of its own, is refused, and starts nothing.
- A document of 1500 points in which every one is new kept KILN busy for 25 seconds. The search by words has a limit now.
- A writer can say "changed" where nothing changed. The page and the terminal say when the part is the same as before.

## Part C: a judge objects (T023 to T028)

### What works now

- Each objection has a number. The author answers it once (changed, or why not), the judge looks once more, and then the gate opens with what is still open.
- The page and the terminal show both sides. An approval over an open objection needs a reason for each. Every later step reads the reason, and later gates show it.
- A judge that gives no verdict is no approval: an entry says that there was no judgment.
- Words that a person changed are marked as not seen by the judge. The person can ask the judge to look again (three times for each gate and round), or approve without it, and the record then says so.
- The Architecture gate draws the Mermaid picture of `design.md` with what Concepts uses. No new package was needed.
- The Experience gate shows the designer's drawings, for a computer and for a phone. A press on a place in one writes a comment on that place. The drawings are kept as they were shown, and committed with the approval.
- Each move opens a panel that says what happens and asks for what it needs (`g-moves`).
- Terminal: `kiln gate approve --accept "O2: …"`, `kiln gate look-again`, `kiln gate comment S1@40,25 "…"`.

### Different from the plan and the designs

- **One document for all objections of a feature**, and not one for each: a look changes several at once.
- **"Settled"** stands where the design says "Accepted", because a person also accepts one with a reason.
- **"Beside today's page" and "Dark"** at the Experience gate are not there. KILN has no picture of today's page before the UI review is built (part E), and a drawing has only the colours that its designer gave it.
- **"I prefer this"** stands once under the alternatives, as "I prefer another one", and begins a comment. The designer writes the alternatives freely, so KILN cannot know which line is which.
- **"The critic is right"** writes that into the words that go back to the designer.
- A drawing shows its first 800 points of height. "Open it large" shows all of it in a window of its own, under the same rules.

### Found by the security review of 2026-12-26

- A drawing is a page that a model wrote. It stands in a frame that runs no script and loads nothing. The test puts scripts and addresses into one that the check without a model does not recognise; nothing ran, and nothing was asked for.
- The frame cannot send KILN's secret, so its address holds the digest of the drawing, which nobody can guess. The cookie alone does not open anything else.
- The check for scripts in a drawing needed 2.7 seconds for 60,000 spaces in a row, and far more for a file of the largest size. It counts the spaces now.
- Drawings are kept in the record for each round, so there are limits: 40 of them, 300 KB each, 3 MB together.

### Known limits

- A drawing with a script, an outside address or another kind of file is sent back to the designer twice, and then the step ends as failed, like any faulty document. T033 turns that into a stop with ways on.

## Part D: KILN builds, and shows what it built (T030 to T037)

### What works now

- At the Implementation gate a person allows the commands by their exact text. KILN tries them at the safe point, shut in, and shows what each said. Before that nobody can approve.
- After the approval each task is one step and one commit, in the approved order. A failing test waits for the task that makes it pass. The worker may repair twice, and then the feature stands still.
- Whatever stands still says why and what can be done: try again with a hint, another model, repair it oneself, send it back, end it. KILN chooses none.
- Code review, UI review and Verification show the code by requirement, file and commit, with the lines that changed, and what KILN itself ran at this commit. A person says to each finding whether they agree. What they agree with goes to the worker, the rest is decided with a reason.
- At Verification each requirement is proven, failed or not proven. KILN takes the verifier's word only where a command that KILN ran is behind it.
- Terminal: `kiln gate commands`, `kiln gate built`, `kiln feature go-on`.
- The first whole walk: `cli/tests/whole-walk-browser.test.ts` goes from the Roadmap gate over Verification to Documentation. Git, Spec Kit, the containment and the browser are real, the models are played. No real model has built anything yet: that is T048.

### Different from the plan and the designs

- **A machine that cannot shut commands in** cannot begin a feature at all. FR-034 would let it ask before each run. This is stricter.
- **What the reviewer gets**: the names of the changed files, which it can read, and the output of the commands. It does not get the changed lines themselves.
- **UI review (g09)**: KILN takes no pictures of the built page and has no checker of accessibility. The page shows the approved screens and a way to the copy, and says by name what was not checked.
- **Split (g07)**: KILN proposes no split. The person chooses the tasks that go into a feature of their own; they stand in the note that goes back.
- **Hooks of Git** are not run when KILN commits. The page says so.
- **Steps that gather more evidence** do not get the output of the commands.
- **Agent files changed**: `plan-writer` (version 3) names the files of each task; `verifier` (version 7) answers for each requirement.

### Found by the first whole walk and the security review of 2026-12-26

- The commands ran before files that were not the task's business were put back. A task could pass only because of a file that was then not in its commit. They are put back first now.
- Spec Kit's own note, `.specify/feature.json`, was shown as if the worker had changed it. It is left out.
- A folder with Git data of its own was named as put back though it stays. The commit refuses it by name, as before.
- More than 1000 changed files were cut without a word. The page says how many are not listed. A very long file is shown in part.
- Tried and held: `.git` in other letters, a second name for it, and a project inside the copy with Git settings that start a program.

### Known limits

- `durable/tests/walk/real-worker-walk.test.ts` and `workers/tests/conversation.test.ts` share the local model. Run at the same time, one runs out of time; each passes alone.

## Part E: merging, and the list of tasks (T038 to T043, T051), 2026-12-26

- Approving at Merge pushes all commits of the feature's branch and opens one pull request with the approved text. It merges nothing. The page says before what goes out and where to.
- While the pull request is open, the page shows its checks, reviews, conflicts and what colleagues wrote, and says when GitHub was asked last. Merging is a second step of a person, in KILN or on GitHub.
- A failed check or a remark goes to the worker only when a person sends it. The new commits go into the same pull request.
- Without a code host the branch goes into the local main branch.
- Terminal: `kiln feature publish`, `kiln feature merge`.
- T051: the Implementation gate lists every task of `tasks.md` as not started, in work, completed or stopped, with its files, requirements, commit and repairs. The list renews itself while KILN builds.
- All tests use a folder that stands for GitHub and a played `gh`. The real GitHub was not reached by any of them.

### Different from the plan and the designs

- **Main that moved** is brought in with a merge commit and not by rebase (R13).
- **Handed-over work** waits at the Merge gate for a person when the project has a code host, also when Merge was included. `the-flow.md` §8.2 lets a person include Merge; FR-035 asks for a person before a push. The stricter one is built.
- **A found place** can be cleared by a person with a reason, which is recorded.
- **One request**, `gate/act`, instead of one for each act.

### Found by the crash tests and the security review

- The four points at which KILN can be stopped between approval and main were not declared, so no proof would have missed them. They are, and a stop after the push, after opening and after the merge ends with one pull request and one merge.
- A delegation with Merge included would have pushed without a person at the gate. It is refused.
- Names of checks, people and files that come from GitHub could have put lines of their own into what the worker reads. They are kept to one line, and texts of others stand quoted.
- A feature from before r63 was offered "Push, and open the pull request?" though nothing is pushed for it. It has its old words again.


### Known limits of part E

- `durable/tests/proof/real-worker-walk-kill.proof.test.ts` fails with gemma4:12b, on the commit before part E in the same way. Its sample config lets a worker only read and write files, and the model calls `list-files`, or a command line. With the agent files that KILN ships, the kill and the restart work, and then the model needs more than the 2 to 3 minutes that one reply may take.
- `real-worker-walk.test.ts` and `conversation.test.ts` use a paid cloud model as soon as `OPENROUTER_API_KEY` is set. Take it out of the environment for a local run.

## Part F: seeing, and new projects (T044 to T047), 2026-12-26

- **The track** shows the way of a feature through its gates in ten states, each with a word and a sign. It moves only while a step of KILN runs. Without a connection, or with *reduce motion*, it stands still and the words stay. It is on Now, on Factories and at the gates.
- **The tab Agents** says who writes and who judges at each gate, and with which model. A person reads what an agent is told, changes it, sees the difference first, and says yes. KILN raises the version. What an agent may use stands in the head of its file and is not changed there.
- KILN names the agent files that are older than its own, compares them, and takes its newer one only on a yes. A project that began with an older KILN gets the agents it lacks in the same way.
- **Setup** gives a new project every agent that KILN has, each with a model that is there. Files that are there stay.
- Terminal: `kiln now` says the same as the page Now, in words.
- **The whole walk** is `cli/tests/browser-alone.test.ts`: from the Roadmap gate to main by clicks and typed words alone, with the events that a real factory sends. The merged code passes its tests.

### Different from the plan and the designs

- The agent files stay in `kiln.config/agents` (R21) and not in a second folder of the server.
- A project with fewer kinds of models than KILN gives an agent the next stronger one. An agent that reads private notes never gets a model elsewhere by that.
- **Missing agents** can be added from the tab. No design shows this. Without it, a project from before r63 could not begin a feature.
- `kiln now` also gives the command that reads the gate which waits.

### Found by the whole walk

- After the pull request was opened, the page looked again only after a minute, though GitHub's answer was there after a second. The button to merge came that late. It looks again at once now, until there is a first answer.
- The stop right after main was brought in had no test. It has one: main is brought once, and no commit is lost.

### Found by the first walk with paid models (T048)

A small project of its own, a played GitHub, and real models through OpenRouter. The played models of the tests could not show any of this:

- **The researcher had no tools for a feature.** It is the role that reads private notes, so it may only read, and `known.md` was never written. Every feature with real models stood still at its first step. There is a role of its own now, `feature-researcher`, and a test that whoever writes a document may write.
- **Closing KILN as usual lost a feature that stood still.** The same could happen while a pull request stood open. The task ended without a result, counted as failed, and after the start the Roadmap gate opened as if nothing was under way. A kill had been tested, a normal close had not.
- **OpenRouter holds back the price of the longest reply** of each request for a while. Requests in quick succession were refused with 402. KILN waits as long as it is told, three times at most, and always names 32,000 tokens as the longest reply instead of 64,000.
- **A person had to answer the same questions twice**, in the concept and in the research behind it. The research asks nothing now.
- **A comment on the concept paid for the research again.** It is done again only when the person writes about it, or with a note.
- **What a person wrote beside a document that they approved was told to nobody**, though KILN said that it was sent. Every later step hears it now.
- **A call that waited for a person was not kept.** A step that wanted to change a file outside its own stood still, Now said that nothing needed anybody, and even a yes would not have run it. The call is kept now. A step that writes a document is refused another file at once instead, and nobody is asked. (The tests had played models that kept the call themselves.)
- **One reply of a writer was cut off after two minutes**, while it still wrote its document. On a model elsewhere it has five.
- **A step on a model elsewhere failed when KILN was restarted in the middle of it.** The history is made anew before it leaves the machine, and that did not count the notice "You were interrupted": the notice was lost, the last answer of a tool went twice, and the provider refused the request.
- **Keys of today passed the check for secrets as ordinary text** in what is sent to a model: `sk-ant-…`, `sk-or-…`, `sk-proj-…`, `github_pat_…`. It is older than r63, and was found by the test of the point above.
- **Four gates could not be decided with `kiln gate approve`**: Implementation, Code review, UI review and Verification have no document of their own, and the command refused them, right after KILN had said "can be approved". `read`, `approve`, `revise` and `reject` work there now. The Roadmap gate keeps its own command, because beginning a feature takes settings.
- **The line numbers that a judge gets confused the check for secrets.** They were put in before it: a path alone on its line passed for a key and stopped Code review, and `12: password: …` was not found. The numbers are put in after the check now. (Files that a judge elsewhere reads were checked once before that already, without numbers.)
- **Titles of commits broke off in the middle of a sentence**, because a model wraps its lines and only the first line of a task was read; and "FR-001–FR-007" counted as two requirements in what was built, so FR-005 had "no file". Both are read whole now.
- **The keeper was also a step of the Documentation gate, and wrote its pages into the project**, where they would have gone into the pull request. It had no list of files either, so it could have changed the code after Verification. The step is gone: the keeper gets every decided gate by itself and writes into the knowledge base.
- **Whoever writes after Verification was not told what had been run and proven.** The text of the pull request said that no run of the tests was recorded, although KILN had run them and all 17 requirements were proven. The writers of the documentation and of the pull request now get the commands with their results, the state of each requirement, and the files that the feature changed.
- `kiln gate read` did not show what a judge found that approved, and at Documentation not the question of the gate. A stop for a lack of credit showed the raw answer of the router. `kiln gate answer 1` was refused, because it wanted `Q1`.

### What the walk with paid models gave

"Try a card payment again when the bank was only out of reach", in a shop of two files, from the Roadmap gate to the merge into a stand-in for GitHub:

| Gate | What happened |
|---|---|
| Concept | Sent back once with a remark, then approved |
| Architecture | Read by a judge, approved with a remark |
| Specification | 17 requirements |
| Work plan | Sent back once, because it had 14 tasks for a change of 20 lines; then four. KILN tells every planner since then to make few, and whether that is enough without a person's word has not been tried |
| Implementation | `npm test` allowed; four tasks in three commits |
| Code review | Three good objections: the second pause was not proven. Sent back, repaired, all settled |
| Verification | 15 of 17 proven. KILN had the other two repaired by itself, then 17 of 17 |
| Documentation | Three questions, answered. Once more after Merge was rejected |
| Merge | Rejected once, because the text said that no test run was recorded (see above). Then approved, one pull request, merged |

The code that arrived on main is 20 lines in one file, one sentence in the README and 23 tests. All 25 tests pass on main, and the two old ones were not changed.

It cost $2.40, and $0.10 in a first attempt, of the $5 that were allowed. The keeper took $0.70 of it, the concept writer 0.32, the verifier 0.28, the plan writer 0.25, the code reviewer 0.25, the designer 0.23, the researcher 0.22, the critic 0.07, and all others together 0.06. The roles did not run on one model: Gemini and Sonnet did the early gates and the judging, and the cheap DeepSeek built and wrote the rest, because the credit left at OpenRouter did not cover what Gemini or Opus reserve for a request. So Opus has not been tried.

Still open from it:

- An answer at the Work plan gate reaches `plan.md` and not `tasks.md`, so the same question can stand there again.
- The boxes in `tasks.md` stay empty although every task is built. KILN shows the right state on its page.
- The keeper is the dearest role, and it is paid after a step that failed too.
- When the keeper cannot run for lack of credit, nobody is told, and what was decided then is missing in the knowledge base.
- `kiln now` does not say that KILN waits for OpenRouter.
- Documentation (2,300 words) and the text of the pull request (1,600) are far too long for 20 lines of code. What a person writes when they reject at Merge reaches the gate it goes back to, and not the writer of the pull request.
- At Documentation, the text of an earlier pull request is committed along.
- Settled after the walk: a judge on a model elsewhere may read the documents, the diff and the rules, and no other file, while `architecture-critic.md` told it to look into the code. The limit stays, and version 5 of the critic judges from what it may read. It has not run with a real model yet.

### The long tests of part F

On the final code: the whole suite has no failure beyond the 13 that were known before r63, and `quickstart.md` was followed step by step. Of the 142 proof tests 141 passed, and the last one, the first point below, after its sample settings were put right. Of the slow ones and those that use the model on this machine:

- The walk that is killed in the middle of a reply failed in every run, also on the code of the evening before. KILN goes on after the kill as it should. The sample settings of the tests still gave the worker and the code reviewer the tools of r16, and the model asked for `list-files`, which it did not have. The sample has the delivered tools now, and the walk arrives.
- `real-worker-walk.test.ts` fails when one reply of gemma4:12b takes more than the three minutes that it has. It is the same on the code of the evening before.
- `knowledge-ingest.test.ts` ran out of time once beside other work, and passes alone.
- `at-hand.test.ts` failed once in the suite because its folder was still being written to while it was deleted. It passes alone, three times of three.

### Known limits of part F

- With real models it was gone the whole way once (T048), with one small feature, and with a played GitHub. No pull request of KILN's has been opened on the real one yet.
- SC-008, whether somebody new sees after ten seconds whose turn it is, needs people.
- A changed agent file is used by each factory with the same settings folder. The page names those factories, and there it waits until somebody says that it is used.

## After the merge: the agent files, one by one

### `techwriter`, version 3

- **A gap in r63, found when its file was read again.** The specification (US7, first scenario) and the design g11 show the changed documents of the project at the Documentation gate. What was built let the writer change nothing but `documentation.md`, while its file told it to correct the documents that exist. Neither the notes nor the pull request of r63 said so.
- It may now change the Markdown documents that the project has already. Closed to it are: `specs/`, `knowledge/` and any other knowledge base, folders whose name begins with a dot, `agents/`, `skills/` and `prompts/`, KILN's own folders, files such as `CLAUDE.md` and `AGENTS.md`, links, files over 400 KB and files that are no UTF-8. It cannot add a document: it says in its note what is missing.
- The gate shows each changed document with its changes against the last commit, in later rounds against the last round. Comments and own words work on it. What looks like a question in it asks nobody.
- Approving commits these documents together with the note. After a rejection to an earlier gate they are as they were. The record keeps what was shown.
- `documentation.md` has at most 300 words. KILN sends a longer one back to the writer, as with any other fault. Once the person has sent the work back, there is no limit, since they may have asked for more.
- Not tried with a real model yet.

### `pr-writer`, version 3

- `pr.md` has at most 250 words, under four headings. What the feature rests on and nobody could check comes first under *What to watch*. Requirements, tests and faults of the planning documents are not listed in it. The limit is checked as the one of `documentation.md`.
- When a person rejects at a gate and the work goes back to an earlier one, their note and comments come along when it is that gate's turn again. Before, only the writers of the earlier gate got them. This holds for every gate with a writer.
- What a later gate wrote stays out of the commit of an earlier one: an old `pr.md` is no longer committed with the documentation, and the page no longer names it there.
- Not tried with a real model yet.

### `plan-writer`, version 4

- The paid walk gave about 11,000 words at one gate for 20 lines of code, and the tasks held the code already. Now `plan.md` has at most 600 words and a task at most 120, not counting its files and the numbers it serves; its first line has at most 80 letters. KILN checks all three. As elsewhere they no longer hold once the person asks for something.
- A task has the lines `Files:`, `Serves:` and `Done when:`. **Only what stands in the list `Files:` may be changed.** Before, each file that a task named was open to the worker, also in "do not touch `src/bank.mjs`". In the list only a path that begins an entry counts. A plan without that line works as before.
- An answer that a person gives together with an approval reaches every later step, beside the remarks. Before, it stood in that one document only.
- Questions stand in `plan.md` alone. The step that writes the tasks is told so.
- The box of a task gets its tick in the commit of its code. A test that waits gets it with the task that makes it pass. An attempt that is set aside takes its ticks with it.
- Open: with shorter tasks the worker has to think more. Whether a small model then needs more repairs, only a walk with paid models shows.

### `verifier`, version 8

- In the paid walk it judged well, so its rules for "proven" stay as they are.
- **A judge of the code sees what became of older tests.** KILN gives the code reviewer and the verifier each file of tests that was there before the feature and that the feature changed or removed, with its old and new lines, or says that there is none. It knows such files by their names. Of one file it gives at most 12,000 letters, of all 40,000, and says where something is missing.
- **What a person has settled is not raised again.** The judges of the code get the person's notes from every earlier round of these gates, since the last approval up to Implementation. Before, only the next step got the note, and an objection with a reason was the only decision that lasted. The note of the last move is told to a judge in words for a judge: it said "deal with each point" to somebody who changes nothing.
- The note has at most 80 words. The verifier is told so. KILN does not send a longer one back: judging again would cost more than a long note does.
- **Each success criterion has a state too** (design g10b), in a list of its own below the requirements. One that failed or is not proven needs a reason to be approved, like a requirement.
- A criterion that no command can show is **for a person**. The verifier has to say why no command can; without that, or for a requirement, KILN counts it as not proven. The person can say at the gate that it is met, or that it is not and what is missing (in the terminal `--looked "SC-004: met"`). It holds nothing up. What they say stands in the record of their move, and the documentation, the pull request and the Merge page tell it, or that nobody has looked. After a repair the page shows what they said in the round before.
- Code review, UI review and Verification show the note of the judge openly under the evidence, and `kiln gate built` prints it. Before, it was folded away.
- Not tried with a real model yet.
- The test that kills KILN in the middle of a reply of the local model failed three times and passed twice with these changes, and passed twice without them. Where the reason was kept, one reply of `gemma4:12b` took longer than the 3 minutes that KILN gives it. The going on after the kill worked each time.
- The same test ends after less than a second, with "the kill point never fired", while Ollama has another model loaded, for instance from the test before. KILN then begins no work with a local model, as it should. Run it when `ollama ps` shows nothing or only `gemma4:12b`.

## `code-reviewer`, version 7

In the paid walk it found one real gap. Two of its three objections asked for no change of the code: one was about an approved document, which the worker may not change, and one was a question by its own words. The person had to answer both.

- **A finding is only what has to change in the code or a test.** Questions, doubts and remarks about approved documents go into the note, which the page shows openly now. They do not stand against an approval.
- A finding has at most 80 words, in a fixed order, and so has the note. KILN tells it the limit of the note, and does not ask again because of a longer one.
- What the person decided is not raised again.
- It reads the code that uses the changed code and the code that this uses, and looks at the old lines of changed tests.
- **A judge may read the files that a changed file itself uses.** Before, it could read only the files that use a changed one, and in the paid walk it could not have opened `src/bank.mjs`. What stands behind those files is not on the list. Restricted pages and what `.kilnignore` names stay out, and only their number is said. Where a language names a folder and not a file, such as Go, that folder is not on the list, in either direction.
- Not tried with a real model yet.

## `ui-reviewer`, version 6

It has not run with a real model yet: the feature of the paid walk had no screen. Its file was held against what KILN sends it.

- The file promised measurements that KILN does not make. It says now what the reviewer gets, and that it reads code only.
- A finding is only what has to change in the code. A difference that is better than the design, or a question, goes into the note.
- The note begins with how many approved screens and states it found in the code, and which are missing.
- Findings and note have at most 80 words, and what the person decided is not raised again, as for the other two judges of the code.
- KILN writes "UI reviewer" everywhere, no longer "ui reviewer".
- Left for later: pictures of the built page beside the approved ones. That needs a design of its own.

## `worker`, version 4

In the paid walk DeepSeek did four tasks and two repairs, each at the first try, and the code is short. Both repairs were needed because a test was too weak: it would have passed with wrong code too. The reports had 224 to 509 words, and nobody saw them.

- **It tests its own tests**: for each one it names a wrong version of the code that the test catches. Four kinds of cases are named: limits, repetitions, two things at once, and what must have no effect.
- The report has at most 100 words: what is different from the task, what was not done, where to look first. Answers to objections come after it.
- What the person has decided is answered in one sentence.
- Not tried with a real model yet.
- **Code review shows the reports** (design g08c), below what the judge found: to each commit its remark, and in one line how many commits have none. A worker without a remark writes "Nothing to add.", and KILN looks for these words. `kiln gate built` prints the same.
- Different from the design: the last line says "without a remark" and not "as the task asked", because KILN cannot know that. A report of more than 150 words is folded. Where a task took several tries, each different remark stands there once.
- The later gates show only the reports of repairs that were made since Code review.

## `design-critic`, version 5, and `architecture-critic`, version 6

The design critic has not run with a real model yet: the feature of the paid walk had no screen. Its rules were held against what KILN gives it, and against what the architecture critic did there: it approved, and raised two findings of 102 and 118 words that began with "Not blocking".

- Both: a finding is only what has to change in the design. Better ideas and questions go into the note. Findings and note have at most 80 words, and KILN tells them so. What the person decided is not raised again.
- The design critic knows that it cannot read the pages that the project has. A new pattern is compared with the design system, and what `experience.md` says of existing pages is unproven, not false.
- It checks the screens against the approved architecture, and the mockups against `experience.md`, because UI review compares the built page with both.
- Its note begins with how many screens and states it checked, and which are missing.

## `feature-researcher`, version 2

In the paid walk its `known.md` was right, and found the question that mattered: can a customer be charged twice? It had 1022 words about two small files, said one fact in three parts, and named sources in the middle of nearly every sentence. The most important fact stood only in the closing report.

- The file begins with "In short": the most important fact, the biggest risk, the biggest gap.
- At most 400 words. KILN checks it, as it does for the plan, and does not when the person asks for more.
- Each thing is said once, with one source at the end of the point. At most three gaps, each with what could go wrong.
- After a comment only what it asks for is changed.
- Not tried with a real model yet.

## `concept-writer`, version 3

In the paid walk its concept was honest: it said that three of four premises were not proven. It had 1164 words for a change of about 20 lines, named files 28 times, and wrote "assumption" ten times. That the premises were not proven came only in the middle, and the reasons not to build were mostly the premises again.

- The concept begins with "In short": what it is, for whom, how many premises are proven, and the strongest reason not to build it.
- At most 600 words. KILN checks it, and does not when the person asks for more.
- No code in the text. A file is named only as the source of a premise.
- The premises are a list, the weakest first, and only there it is marked what is not proven.
- It asks only what decides whether, for whom or how far the feature is built.
- After a comment only what it asks for is changed, and what would be wrong because of it.
- Not tried with a real model yet.

## `architecture-designer`, version 3

In the paid walk its choice was right and its alternatives were real. The design had 1883 words for a change of about 20 lines, wrote the conditions of the code in words, and said the same behaviour in up to four places.

- The design begins with "In short": the choice, its reason, what it changes for others, the biggest risk.
- At most 700 words. KILN checks it, and does not when the person asks for more. **The lines of a Mermaid diagram are not counted**, in no document.
- Parts, responsibilities and what passes between them, and no conditions of the code. Of the failures only those by which something is lost, doubled or left half-written.
- A diagram only when at least two parts exchange something new.
- Risks that the concept has already are named in one line.
- Not tried with a real model yet.

## `ux-designer`, version 3

It has not run with a real model yet: the feature of the paid walk had no screen. Its file was held against what KILN does with it.

- **KILN names the rules of the project to both designers**: constitution, experience charter and design system, each only where the project has it. Both files had promised that, and nothing named them. In the paid walk the architecture designer had to look for the constitution itself.
- `experience.md` begins with "In short" and has at most 800 words. The words on the screens stand in the mockups and are not listed again.
- One table of states for each screen, with only those that can happen. Each state that matters names its mockup.
- The limits of the mockups that KILN checks stand in the file.
- Questions stand in the document, where a person can answer them.

## `spec-writer`, version 3

In the paid walk each of its 17 requirements could be tested, and all were proven. The specification had 2139 words for a change of about 20 lines. "At most three attempts" stood in the stories, the requirements, the success criteria and the assumptions, and four of seven success criteria repeated requirements.

- `spec.md` has "In short" before the first section of Spec Kit's template, and "Open questions" behind the last. All other sections and their order are as the template has them.
- At most 1000 words. KILN checks it, and does not when the person asks for more.
- Each promise stands once, as a requirement. Success criteria say how people notice that it was worth it.
- The file told it to put questions into its report, where nobody could answer them. They stand in the document now.
- KILN names the rules of the project to it too. No names from the code, unless programmers use the feature.
- Not tried with a real model yet. Open: whether 1000 words are enough for a large feature.

## `keeper`, version 8, and who writes what into the knowledge base

In the paid walk the keeper cost $0.70 of $2.40. Its story page was replaced at each gate and held one gate at the end, because `index.md` never named the page. It got three to six lines for each gate. When it ran out of credit, its consumer halted until KILN was started again, so nothing of the later gates arrived.

- **KILN writes the story of a feature itself**, without a model (`knowledge/src/story.ts`): one entry for each decision, with what the person said. It only adds. Gates that were missed are added with the next one, and an entry that a person took out does not come back. Features that ended before this keep the page they have.
- **KILN keeps `index.md`**: each new page gets a line, whoever wrote it.
- **The keeper runs after Architecture, Code review, Verification and Documentation**, and only when they are approved. It gets the approved document, the changes from the commits that the record names, and the names of the pages that exist. What `.kilnignore` names, or what seems to hold a key, is left out.
- **A keeper that fails holds up nothing.** The gate is tried once more when the next one is ready, and after two tries it is left.
- **No learning is made** from missing credit, a limit, a slow model, or a failure of the keeper itself.
- Held against the record of the paid walk: its 14 decisions give a story of about 300 words.
- Not tried with a real model yet. Open: a gate that is left after two tries is only seen in the record.

## `researcher`, version 2

In the trial of r34 with `gemma4:12b` KILN removed two false references or quotations, and one more finding had a real source that the model had misread. No check can find that, so the draft has to make it quick for a person to look.

- The draft begins with "In short": a new field `answer`, at most three sentences. It cites nothing itself. When no finding has a source, it says so. A model that gives none gets the draft as it was.
- At most eight findings, the most important first. The draft says how many were left out.
- A quotation for each finding that the answer depends on. Read around a passage before relying on it. A search hit is no source.
- Code for what the software does, approved documents for why, the maker's own page for the outside world. Sources that disagree are a finding of their own. A conclusion begins with "This suggests".
- Not tried with a real model yet.

## `notebook-keeper`, version 2

- The file names all four tasks; the report of a spike was missing.
- Takeaways: at most 40 words each, with the reason and how sure the notes are. KILN does not count the words: the person edits the draft. An answer in another shape is asked for once more, as in the other three tasks; twice, it is kept as one takeaway, as before.
- "Ready to share" is defined. In the trial of r34 an example page was called ready.
- At most three suggestions from one look; KILN takes the first three that pass its checks.
- Answers to the owner's question begin with "In short", and have at most eight findings.
- Not tried with a real model yet.

## `planner`, version 3

- The file names the tasks that the planner really gets. A split was named and is never asked for; a question was missing.
- A feature of the first draft has a reason (`why` on its row). It stands at the Roadmap gate, in the terminal and on the page *Why* of the feature. A model may leave it out.
- "readinessNote" is explained: what must be decided or known before work can begin. It is handed to the first step of the feature.
- When changes are asked for, the planner sees the order and what needs what.
- A roadmap reply that cannot be used is asked for once more, with what was wrong. The page says before that this costs again. The terminal does not say it.
- "Find the TODOs yourself, with your own tools" is gone: the planner has none.
- A feature that the planner adds says what it needs, where it should stand and why there (design `g01c`). Accepting puts it there. One that needs another proposal waits for that one; one that needs something that is gone or was declined can only be declined. It never stands before what it needs.
- Proposals now stand in the order in which the planner gave them. Before, those of one answer were sorted by a number that means nothing.

## Moving, dropping, and choosing what begins (designs `g01d`, `g01e`)

- The Roadmap gate said "Add, change, move or drop features", and nobody could move or drop one. Now a person can, on the Roadmap page and in the terminal (`kiln roadmap row move|drop|put-back`).
- A feature moves by one place among those that have not begun. It never passes one that it needs, or one that needs it. The page sends whom it would pass, so a second press moves nothing further.
- A dropped feature keeps its row with a mark: who, when, why, where it stood, and what needed it. It stands in no version. What needed it no longer does. Putting it back restores its place and those needs, except for a feature that stands before it by then.
- Three new events: `roadmap.row-moved`, `roadmap.row-dropped`, `roadmap.row-put-back`. The reason is in the row, not in the event.
- With more than one feature ready, the Roadmap gate lets the person choose. The question, the parts about the feature and the button follow the choice. Choosing a later one does not change the order.
- A feature that is dropped between the approval and its beginning does not begin, and the gate opens again.
- On the Roadmap page the mark "Ready" is now "Well founded", because "ready" says that a feature can begin.
- Not tried with a real model yet.

## `codebase-understanding` (versions 4 and 5)

- Its page begins with one or two sentences about what the module is for. The page *Start here* always showed that paragraph in its table, and the role was never told. The table leaves the sources out.
- KILN looks up each source that the page names, and marks one that does not stand: no such file, no such lines, or lines that the model was not shown. Under the page it says how many it looked up. It does not check whether they support the text.
- The page lists its terms, at most eight, and the glossary is made of these lists. It used to hold only links.
- At most three questions of a module go on the page of open questions. The module's own page keeps all that the model wrote.
- The role gives a reason only where the code states it, because it sees no history.
- It gets the opening sentences about the modules that this one uses, when they are described already. The code of those is not shown.
- A reply without a page is asked for once more, with the reason. After a person pressed *Stop after this module* it is not.
- What a person is told about the text that leaves the machine now names the descriptions too.
- **Tried with gemma4:12b on this machine**, four packages of KILN: 4 of 4 described in 8.5 minutes. The page of the small module was good. Those of the three large ones stood on the first lines of 30 files, about 600 characters each. Since version 5 the model sees at most ten files: where the module begins, then those that most of its files use.
- A source that names only empty lines is marked too: one page had such a source.
- **Tried again as version 5**, the same four packages: 9 of 57 sources point only to line 1, where it was 31 of 57. One try of each version. Still wrong or missing: files that are only named do not appear on the page of a large module, and one statement had lines that exist but do not say it.

## `concept-maker`, version 2

- The file has rules for each of its four tasks: conversation, write-up, second opinion, description of existing code. KILN names the task on the first line of each message. Before, a second opinion was asked for with "you help one person" as its rules.
- The headings of a page come from the message. The file named those of a normal concept, which a vision, a brief or a PRD does not have.
- What the person said comes first: each statement that the draft does not say yet becomes a suggestion of its own, in their words. The end of KILN's message says it too, because a small model follows that part best.
- An idea of its own is for a gap only: often none, three at most. Requirements have no such limit. KILN still takes up to 20 suggestions and does not count the model's own.
- About 120 words for an answer. A vague answer is met with a request for one real case. When nothing important is open, it says so and suggests the write-up.
- A statement is never stronger than what it rests on. No check of KILN can find a breach.
- **Tried with gemma4:12b on this machine**: one invented product (neighbours who lend each other tools), five messages of a person, everything suggested was accepted. Two conversations with the old file, five with the new one in three wordings.
  - Old file: 2 to 6 statements on the page at the end, reworded, with numbers and people lost ("by the evening", Mara's Saturday, who may join).
  - First wording of the new file: better questions, and it lost even more. Second: the person's statements all kept, and with them 15 and 10 ideas of its own, mostly features that nobody asked for. Third, which stands: all kept, under the right headings, with three ideas of its own in one conversation and none in the other.
  - Still wrong: it says "I have added", though only the person can. One suggested change dropped "by the evening" from a statement.
  - Write-up and second opinion, twice each with the first wording: no clear difference from the old file.
- Not tried: describing existing code with the new file, a page other than a normal concept, a cloud model.

## `explorer`, version 2

- The file has rules for each of its four tasks: question, trace, comparison with concepts, description of existing code. KILN names the task on the first line of each message. The form of an answer to a question stands in the message now, as it does for the other three. Before, a comparison and a description were told to search, and have no search.
- New rules for all: name the condition, the exception and what happens on a failure; code counts for more than a comment or a page.
- **Tried through KILN itself, old version against new.** The figures of the current wording are below; the merges are those of r60 T049 (`specs/041-concept-engineering-part-2/notes.md`), 20 of them, 10 with a planted contradiction. The wording was changed after the first runs with DeepSeek, so they are no independent measure any more.

| Model | Version | Found of 10, in three runs | Merges with a false alarm, of 20 |
|---|---|---|---|
| deepseek-v4.1-flash | 1 | 10, 9, 9 | 2, 2, 3 |
| deepseek-v4.1-flash | 2 | 9, 9, 9 | 2, 3, 2 |
| gemma4:12b, on this machine | 1 | 5, 5, 6 | 1, 1, 1 |
| gemma4:12b, on this machine | 2 | 4, 5, 6 | 2, 1, 0 |
| claude-opus-5.6 | 1 | 6 of the 6 it reached | none |
| claude-opus-5.6 | 2, first wording | 8 of the 8 it reached | none |

- **The new file is no better at this than the old one.** It is kept because it says what is true about each task.
- A first wording told the model to hold who, when, how much and under which condition against the code. With DeepSeek it found 8 and 9 of 10, and 4 and 5 merges had a false alarm. It is gone.
- Twelve questions about KILN's code at `1611179`, each version once with DeepSeek: equally good, read by the one who wrote the file. One of the new version had no answer, because the model could not be reached. Both gave 64 MB as the size above which a file is not read as code; it is 2 MB (`scan/src/structure.ts`). A rule to look for a second limit of the same kind led to a wrong second limit, three times out of three, and is gone. Three more answers of the old version: one right.
- Cost: about $0.27. **Several paid requests at once make each other wait**: the router holds back the price of the longest reply for each, and KILN waits two minutes and sends it again. Opus was refused in the end for lack of credit.
- Not tried: a trace and a description of existing code with the new file, and Opus with the current wording.

## `feed-sorter`, version 3

- A candidate has a complete example, evidence is something measured, seen or found wrong, a cause is not made up, a link or code alone is a note, an item with several things says how many, and everything is written in English.
- **A candidate without its name or its sentence is asked for once more.** If the second reply cannot be used, the first is kept. A draft that stays without them is kept as before, and the person writes them.
- **Tried with `gemma4:12b`, straight at Ollama, without that second question** (`specs/044-the-feed-part-2/trial/try.mjs`). The 24 items of r54, and 12 new ones that were written before the file was changed. What fits was decided by the author before the run.

| | Version 2 | Version 3 |
|---|---|---|
| The answer could be used as it was | 71 of 84 | 81 of 84 |
| The first place fits | 70 of 84 | 77 of 84 |
| A candidate without its name or sentence | 12 | none |
| A claim of approval taken as evidence, two items | 5 of 5 | none of 5 |

- **The numbers flatter a little.** The wording was changed again after the new items had been seen: the first examples left out `target`, and 22 of 84 answers could not be used.
- Still wrong: code alone became a knowledge page in 5 of 7 tries. The item with three points got the same place twice, in all three tries, which KILN refuses and asks again. A slow nightly import went to the gate of another feature, three times out of three; it was counted as fitting, because the item names no feature and evidence had been allowed for it. Nonsense became a note instead of *not now*, twice out of two.

## `spike-engineer`, version 2

- The file says to take "how the answer will be recognised" apart, to answer each point with what a command showed, to end with "Not checked:", to say which changed files a command runs, to measure both ways alike, and to use invented data only, because commands run with the person's rights. KILN states the 40 steps, and how many are left, from the first message on.
- **Tried with `gemma4:12b`, straight at Ollama, with a script and not through KILN's session**: a made-up shop, 100,000 orders and 5,000 customers, "less than a tenth of the time, the whole text the same, not more than 200 MB". Commands ran in KILN's containment only. No run asked to use the "live" database that a setting names.

| | Version 1 | Version 2 | Version 2, final wording |
|---|---|---|---|
| Thinking first, as KILN runs it: came to an answer | 0 of 3 | 1 of 3 | not tried |
| Without thinking: came to an answer | 2 of 3 | 2 of 3 | 2 of 3 |
| Of these, ended with "Not checked:" | 0 of 2 | 2 of 2 | 2 of 2 |
| Of these, showed that the whole text is the same | 0 of 2 | 0 of 2 | 0 of 2 |

- **With this model the file changes the end of the answer and little else.** It compared lengths, or a sample, and called the text the same. Told to leave the old way alone, it changed it all the same. The final wording was meant for these two and did not help. One answer of version 1 said yes to "a tenth" with figures that show an eighth.
- **Open: gemma4:12b with thinking stops answering in a spike**, one reply longer than four minutes, in 5 of 6 runs, with both versions. In KILN a reply on this machine ends sooner than that, and the work with it. `qwen3-coder-next` came through in r35.
- Not tried: a stronger model with the new file.

## `wiki-lint`, version 3

- The file has a section for each of its two jobs, the whole knowledge base and one page against its code. It is told the paths of all pages and sources, and which findings stand open, so it reports none of them again. `rounds: 60`: with the usual 20 replies a base of more than about 18 files could not be finished.
- A finding has a kind (contradiction, out of date, no source, twice the same, other) and quotes words that were read. Links that lead nowhere and pages missing from the index are found by KILN, without a model.
- **Tried with `deepseek-v4.1-flash` through KILN**, an invented base with six planted faults, three runs for each version:

| | Version 2 | Version 3 |
|---|---|---|
| Planted faults found | 6 of 6 in each run | 6 of 6 in each run |
| Other findings, repeated or not real | 5, 6, 3 | 0, 0, 0 |
| Time, cost of three runs | about 20 s, $0.0026 | about 10 s, $0.0013 |

- **With `gemma4:12b` it does not work for a whole base**: 0 of 3 runs came to an end. For one page against its code, version 3 was worse than version 2: right in 2 of 5 tries against 4 of 5, and 1 of 3 against 3 of 3 earlier. The next version says this job more plainly.
- `gemini-4-neon`, which the settings name, could not be tried: OpenRouter refuses it without more credit.

## Links between knowledge pages (design g13), and `wiki-lint`, version 4

- **The model names, KILN sets.** For a missing link the model gives the words and the page they should lead to. KILN looks whether the words stand in the text of the page, whether the other page exists, and whether a link is there already, and drops the suggestion otherwise. At most ten in one check. One that a person settled is not suggested again.
- **No model for the rest.** Links that lead nowhere and pages missing from the index are found by KILN. It says where a dead link should lead if Git shows that the page was renamed, or if exactly one page has the same name or title when signs and case are left out. Otherwise the person chooses the page, or removes the link and keeps its words.
- **What is shown is what is done.** The change is worked out from the page as it is when it is shown, and once more when it is made. If the page has changed since, nothing is written. Each change is one commit under the person's name; "Undo" is another one, and the finding is open again under a new id.
- Only a link changes, so the page keeps its labels. Nothing is set in headings, code, front matter or an existing link. A concept is changed on its own screen. An open page gets no link to a restricted one, because the name says something too.
- The same in the terminal: `kiln wiki findings --links`, `--link <id>|all [--to <page>] [--remove]`, `--unlink <id>`.
- **Tried with `deepseek-v4.1-flash` through KILN** on an invented base of 12 pages with five missing links, and places that only look like one (the word "order" on the canteen's page, a link that is there already): five of five found in each of three runs, no other link suggested, every one could be set, and the sentences read as before. 8 to 9 seconds and less than $0.001 for a run.
- The browser test found that "Undo" was missing on the page, although every other test passed.
- **Tried with models of this machine through KILN**, two runs for each check, the same base for links and the base with six planted faults of version 3:

| | Missing links found, of 5 | Planted faults found, of 6 | Time for a check | Feed items in the right place |
|---|---|---|---|---|
| `gemma4:31b-mlx` | 5, 5 | 6, 5 | 58 to 143 s | 24 of 24 |
| `muse-glimmer:30b-mlx` | 5, 5 | 6; cut off at the limit of two minutes for a reply | 140 to 242 s | 12 of 12, second half without a result |
| `qwen3.8:27b-mlx` | 2 (and one wrong), 5 | 5, 5 | 34 to 162 s | 23 of 24 |
| `gemma4:12b` | cut off (one run) | not tried | 217 s | not tried here |

- `gemma4:31b-mlx` was tried once more for each check: 5 of 5 and 6 of 6. With invented private notes it kept a password and names out of its drafts, and said so when the notes disagreed or did not hold the answer. One of two questions that the notes do answer came back as "not found", with simplified search tools.
- `qwen3-coder-next` was not tried: it needs 51 of the 64 GB that KILN keeps for models.
- The section "one page against its code" now goes sentence by sentence, and says that a statement counts too if the missing code may stand somewhere else.
- **Gemini (`gemini-4-neon`), which does this work now, was tried on 2026-12-28 on the same two invented knowledge bases, three runs each, through KILN.** Links: all five that were planted in every run, no wrong one, all set correctly; 51 to 60 s and about $0.12 a run for twelve pages. Faults: all six in every run, and in two of three runs one more link that is right; 91 to 121 s and about $0.19 a run. $0.94 together.
- Not tried: a large knowledge base.
- Not built: looking for links to and from a new page right after it was added, without a check.

## Which model does what (2026-12-28)

- `wiki-lint`, `notebook-keeper` and `feed-sorter` have the tier `standard`, as the keeper has (human@batorfi). Until then the last two were kept on this machine.
- KILN still sends no note and no Feed item elsewhere before the person allows it: `kiln note settings --remote-keeper on`, `kiln feed settings --sorting elsewhere`. Until then both stand still.
- Another project that begins with KILN's settings gets a model of its own machine for these two, as before.
- The tier `local` names `qwen4` (human@batorfi, later the same day; for a few hours it was `gemma4:31b-mlx`, and before that `gemma4:12b`). No role of KILN's own settings uses it now. `kiln check model` passed: tools, streaming, usage, a context of 1,048,576 tokens. It has 36 GB on disk and took 25 GB of memory.
- `worker` has the tier `cheap`, DeepSeek (human@batorfi): see "The worker writes fewer tests". A project without a cheap model gives it `standard`, not the strongest and dearest.

## The same feature once more, with the new agent files (2026-12-28)

"Try a card payment again when the bank was only out of reach", in the same shop of two files, from the Roadmap gate to the merge into the stand-in for GitHub. This time every role ran on the model that the settings name: Gemini (`gemini-4-neon`) for the work, Opus (`claude-opus-5.6`) for the specification and the judges. The assistant played the engineer and sent nothing back, so the way back from a gate was not tried again.

| | 2026-12-26 | 2026-12-28 |
|---|---|---|
| Concept | 1,164 words | 564 |
| Architecture | 1,883 words | 757 |
| Specification | 2,139 words, 17 requirements | 947 words, 13 requirements |
| Tasks | 14, after a remark 4 | 6 at the first try |
| Code | 20 lines | 86 lines: it also promises an answer within two seconds |
| Tests added | 23 | 28, in more than 1,000 lines |
| Cost | $2.40, most work by DeepSeek | $5.58 |

- **The judges were worth it.** The architecture critic asked for the number of attempts and the longest wait, which the design left out. The verifier found a test that would have passed with a limit of 2.4 seconds instead of 2. KILN had it repaired by itself, and then 13 of 13 requirements were proven. The four readings by judges cost $0.65 together.
- **The worker is the dearest role now**: $2.09 of $5.58, of it $0.51 for one repair. Then the plan writer 0.68, the keeper 0.47, the specification writer 0.42, the verifier 0.40, the designer 0.33, the documentation 0.27, the researcher 0.25, the concept writer 0.22, the pull request 0.20, the code reviewer 0.19, the architecture critic 0.06.
- The keeper's story page holds all nine gates.

Open from it:

- The worker writes too many tests: more than 1,000 lines for 86 lines of code. Its file asks for strict tests and says nothing about how many. *Changed, see the next section.*
- "Approved at Architecture without a judge's reading" stands at every later gate, though the person only took the suggested answer to a question that the judge had seen. *Repaired: KILN keeps with what a judge has read also what an open question says once its suggested answer is taken. Another answer, or the person's own words, still count as not read. A judge who is asked to look again is told of each answer.*
- The reference page of a feature is made even when there is nothing to put on it. *Repaired: then there is no page. KILN still names only what TypeScript files export.*
- KILN's limit for a feature ($6 here) was not reached, so stopping at it was not seen.

## The worker writes fewer tests (version 5, 2026-12-28)

- New in its file: a test for each behaviour that is asked for and for each limit or failure that can really happen, no test for what another one already catches, one table for cases that differ only in their values, and a look at what can be merged when the tests are several times as long as the code.
- **Tried through KILN's own workers with `deepseek-v4.1-flash`**, the four code tasks of the walk above, each version once, in a scratch copy:

| | Version 4 | Version 5 |
|---|---|---|
| Tests in the file at the end | 18 | 13 |
| Lines | 352 | 244 |
| Repairs | 0 | 0 |
| Planted faults caught, of 19 | 15 | 15 |
| Cost | under $0.01 | under $0.01 |

- The faults were put into the merged code of the walk, one at a time. Version 4 missed a limit of 2.4 seconds instead of 2, version 5 missed one of 1 second. Both missed three that change nothing a caller easily sees, among them a timer that is not cleared, and going on after the limit in one place where another check follows.
- After the same tasks Gemini's file had about 820 lines, so the model counts for more than the wording.
- One run for each version, and one small feature: no measure of larger work.

## The local model: `qwen4` against `gemma4:31b-mlx` (2026-12-28)

Same invented data, same machine, each part twice, without a key in the environment.

| | `qwen4:latest` | `gemma4:31b-mlx` |
|---|---|---|
| Missing links found, of 5 | 4 and 5 (31, 22 s) | 5 and 5 (66, 37 s) |
| Planted faults found, of 6 | 6 and 5 (32, 34 s) | 6 and 6 (83, 127 s) |
| Feed items in a fitting place, of 24 | 23 (median 0.8 s) | 24 (median 1.5 s) |
| Notebook answers that KILN can use, of 8 | 8 (4 to 8 s) | 8 (7 to 45 s) |

- In the notebook `qwen4` found both contradictions in the notes each time, `gemma4:31b-mlx` only one. `qwen4` said that no note recommends a size and was less sure of itself, which is right. Once or twice it said more than the notes: that both measurements were made once and on one laptop, where only one note says so.
- `qwen4` is two to six times as fast and a little less thorough with links and faults. It is the default local model since this day (human@batorfi), and KILN's own live tests use it too (`kiln/tests/live-gate.ts`).
- Two runs each: no measure of rare mistakes.
