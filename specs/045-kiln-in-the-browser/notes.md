# Notes: The whole of KILN in the browser

## Part 1

**Baseline (T002, 2026-12-25, `main`'s code)**: the whole suite in six groups on a copy of the tree. 2,747 tests, 13 that fail, all of them the same as before r61. They come from one cause, a type in the catalog that nothing writes any more (`agent.try-run`), and from tests that look at the output of all checks together. `npm run check` fails for that reason only. No new name may join this list.

**Reading a whole record (T003)**: a scratch store with 100,400 events of 1,000 features was read and folded in 0.13 seconds, three times in a row, with about 50 MB of memory for a model that kept every step. With 20,000 events it took 0.03 seconds. So the model is built before the front door opens, and no page has to say that KILN is still reading. The model keeps the last step of each feature only; the others are read from the record when somebody opens the feature.

**Found while building**:

- A decision was news for ever once the whole record is in the model. *Worth knowing* shows the decisions of the last seven days.
- With two gates open, deciding one hid the other, and *needs attention* went off. Both are lists now.
- A step that was stopped before it began stayed among *what comes next*.
- A page that connected while the model was behind the record lost the events in between.

**Differences from the plan**: the port of the front door is `--web-port`, because `--port` of `kiln workshop start` is the model server's. The factory used last is kept beside the address, not in the table of visits. `workshop.owner-up` is a notice; the door keeps its own connection to each owner.

**The list of commands (T014)** found two things that Bench and Concepts could not do, and both are there now: lines of the repository's code can be kept as a note, and the offer of a concept set can be declined for good.

**The person's name (T016)**: what is decided in the browser is recorded under the name of the workshop's owner. Old records still say `human@web`, and that is still recognised. A name in a request is refused.

**Security review of the door (T017)**, by the one who built it. Found and repaired, each with a test:

1. One malformed address (`GET //`) ended the process of an owner, without any secret. A web page in the same browser could have sent it to any port. This was there before r61.
2. When the port was taken, the address moved but the secret stayed. A program at the old port could have read it from the browser's storage. A new port now has a new secret.
3. An answer of a factory could have been opened as a page at the door's address, where the browser keeps the secret. Every answer that is passed on now has a policy under which nothing runs.
4. A factory of another version, or a list of factories that could not be read at that moment, could have ended the door for all factories.
5. `/feed/capture` and `/feed/upload` passed over a name in the request. They refuse it now.

Looked at and in order: host, origin and header on every path; how paths are written; the fixed list of paths; what reaches a factory and what comes back; the file of the address; every text that the first page puts into its HTML.

**What stays**: the address is plain HTTP on this machine, and the browser keeps the secret for it. While KILN is not running, another program of this machine could listen at its port, and a browser that opens the kept address would give it the secret. On a machine that several people use, that is a risk; on a machine of one person, such a program could read the file of the address anyway. A review by a second person is still missing.

**The whole suite**: 2,775 tests on a copy of the tree. Besides the known 13 one failed: the check of the owner's network sockets. An owner that runs alone holds the front door too, and the door talks to the owner over 127.0.0.1. The test allows that now, but only where one end of the connection is a port of the same process. Afterwards the files that need a local model were run one after another: all pass but `kiln init --step models checks and binds a judge`, which runs into its own limit of 60 seconds here and did so before r61.

## Part 2

**One way to decide**: the pages ask `/gate/read`, `/now`, `/gate/decide` and `/gate/act`. They name a gate, a feature or a step and nothing else. The person, the model and the folder are worked out by KILN. The eight older paths (`/feature`, `/gate/move`, `/gate/evidence`, `/gate/opinion`, `/gate/delegate/arm`, `/gate/delegate/disarm`, `/unit/steer`, `/unit/decide-risky`) are gone. Two of them took a folder from the request.

**The old first page (T028)** is gone. Its parts moved: the list of gates to *Needs you*, the brief to the gate's page, the running step, steering, a waiting command, the delegation and focus to *Now*, the feature's record to *Records*. Only its Roadmap part has no page of its own yet. It stands at the factory's *Roadmap* as it was, and still asks for ids, a model and a folder. Part 3 replaces it.

**Differences from the designs**:

- *Notify me about* and focus stand on a factory's *Now*, not on the overview, because both are kept by a factory.
- A suggestion in *Needs you* has no *Not now*. It is declined on the page it leads to.
- Asking a colleague comes with part 5, *Code* and *Foundations* with their parts. No page shows an entry for them before.
- A feature can be handed over once. That is KILN's rule since r21, and the page says so before and after.

**The same record (T029)**: one feature with an interface was decided at all 14 gates in the terminal, another in Chrome, with one rejection and a restart in the middle. Both records hold the same events. Only the archive is left out of the comparison, because KILN writes it some time after the end. Ten waiting gates were still there after a restart, and all were found from *Needs you* and decided.

**Found by it**: a page that renews itself took away a question that it had just asked, and what was chosen. It waits now until the person has answered.

**Size (T030)**: 1,000 features with 100,000 events. The first list came in 0.13 seconds, a feature in 0.003, and the check of the whole record in 0.25. The limit is 2 seconds. `server/tests/door/many.test.ts` holds it.

**Security review of part 2 (T031)**, by the one who built it. Found and repaired, each with a test:

1. A waiting command could hold characters that do not print or that turn the direction of the text, so a person could allow something else than they saw. Each stands on the page as its code now, and the page says how many there are.
2. Settings of the Roadmap gate, the price of a model and the gates of a delegation could change between the question and the answer. The answer is bound to all of them now, and the question comes again if one is different.
3. The old paths for more evidence and an opinion took a folder and a model from the request. They are gone.

Looked at and in order: every act needs the header and refuses a name; a command is allowed only as it was shown; a gate is decided only with the brief that was read; notes, commands and names are always set as text; the lists read records and change nothing.

**What stays**: pressing a button that asks once more already counts as being here, so *Coming back* begins again also when the person then says *Not now*. A review by a second person is still missing, and so is a trial with a screen reader.

## Part 3

**The roadmap without ids (T032 to T035)**: the page asks `/roadmap`, `/roadmap/compare`, `/roadmap/why` and `/roadmap/pages`, and changes with `/roadmap/act` alone. Seven older paths are gone (`brief`, `evidence`, `row`, `shape`, `ask`, `alternative` and `proposal`), and `/roadmap` and `/roadmap/act` got a new content. Of the old ones, five had to be told an id, a session, a model or a folder. The old page with its form of ids went with them.

**Differences from the designs**:

- The planner asks in one sentence and gives no answers to choose from, so there are no ready buttons, only *In my words*. The answer is added to what the person gave the planner, which reads it when it is asked again. It is not asked again by itself, because that can cost money.
- An alternative is a group of proposals, because that is what the planner makes. *Accept all* stands where the design has *Put to the gate*, *Drop* declines them all, and each can be decided alone. The comparison shows what the roadmap would be with all of them.
- What the planner costs is said as the price of a million tokens and as the factory's budget. A highest price would be a guess, because the planner may look into files.
- The director's questions are chosen: why a feature waits, what happened since then, what is under way, and, at an entry of the record, why it is there. They are answered from the record. Any other question goes to a model, after KILN has said which one, where and at what price.
- A planned feature cannot be removed or put at another place. There is no command for it in the terminal either. *Moved* appears between older versions, in which a changed feature went to the end (see 1 below).
- A draft of an older shaping session has a card of its own. Accepting it is written into the record and makes a version, but the words of the feature stay as they are. That was so before, and the page says it.
- Proposals that were decided are not listed again on the page. They stand in the record.

**The same record (T036)**: every act of `kiln roadmap` and `kiln director` was done once with the real commands and once in Chrome, with the same answers of a planner that the test plays. Both records hold the same events of the roadmap and of the director. On the page nobody typed an id, a model or a folder. `cli/tests/roadmap-browser.test.ts` holds it.

**Found by it, and repaired at the source, so that the terminal has it too**:

1. A feature that was changed went to the end of the order. It keeps its place now.
2. A version kept only checksums, so nobody could see what was reworded. New versions keep the words. Of older ones the page says that no wording was kept.
3. The planner was told the name of the file with the person's inputs, which does not stand in the folder where it works. A free question reached it without the plan. It gets both as text now.
4. A draft whose feature had changed since could not be declined, so it waited for ever. Only accepting needs the unchanged feature now.
5. An answer of the director went away when the page renewed itself. It stays until the next question.
6. The page could say that the planner was done before it showed what the planner made. It reads that first now.

**Security review of part 3 (T037)**, by the one who built it. Looked at and in order:

- Every act needs the header, and refuses a field that it does not know, so a name, a model or a folder in the request is refused and not ignored.
- A model is asked only after a second press, bound to the model, its place and price, the budget, the wish and the person's inputs. If one of them changes in between, the question comes again. While the planner works, nothing else is asked.
- A change carries what the person read, so nobody writes over what somebody else wrote meanwhile. The same press sent twice makes one feature.
- What the planner, a page or a person wrote is always set as text. A title with markup in it was accepted in the test and stood there as it was written.
- What the person gave the planner stands in a marked place of the prompt, and cannot close it. It can hold lines from the Feed that somebody else wrote. The planner can only propose, so the worst that such a line does is a bad proposal, which waits for a person.
- No word of a question or of a plan is in an address, and no message names a folder.
- A file with inputs that cannot be read is never written over.

**What stays**: a review by a second person and a trial with a screen reader. No real model was asked in this part. The planner's answers were played.

**Checks**: the whole suite ran on a copy. It shows the failures known from before, and one test that had passed its checks and then could not delete its scratch folder (`full-brief.wiki`, 4 of 4 passes alone). Of the tests with the local model, one fails as before (`init-commands`, a judge on the strongest tier). `npm run check` shows its one known failure.

## Part 4

**What is there (T038 to T043)**: *Health*, *Models & policy* with its tabs, *Roles and their models*, and *Add a factory* and *Take it off the list* on the overview. The front door answers them itself, so they also work for a factory that does not run. A factory that runs records a change of its settings, and a check of a model, by itself. The terminal and the page use the same code: `health-service.ts`, `policy-service.ts` with `model-check.ts` and `concept-setup.ts`, and the list that `enterFactory` and `retireFactory` keep.

**Differences from the designs**:

- There is no row *Backups* on Health, because KILN makes none.
- There is no list of *folders that never leave*. Such a rule looks at the text of a request, not at where a file is, so the page would promise what KILN does not hold. It says which kinds of texts may go instead.
- A budget is one of the factory or of a named feature. There is no budget *for each feature*.
- A feature that has begun keeps the models it began with. The question says so.
- Requests that were blocked are those of the whole workshop, and the card says so.
- *Another model* for a role that works stands on the page of the role. A judge has no such choice.
- A new factory is still made in a terminal. That is part 6.
- The bundle names this machine and folders of the factories. The design said only what it leaves out, so the page says this too.

**Browser and terminal (T044)**: a change of where models may run, a factory put on the list and taken off, an entry that somebody knows of and the bundle were each done from both sides, and left the same files and events. The page and the terminal refuse the same settings. Every kind of problem that the source can raise has words of its own, and a test fails when a new one has none.

**Found by it, and repaired at the source, so that the terminal has it too**:

1. An entry of Health that was left for a time never came back.
2. *I know* on an entry that had closed by itself opened it again.
3. Changing one setting of a factory wrote its file anew, and the person's comments were lost. They stay now, and so does the order.
4. A factory's own file could give a judge a weaker model. It is refused now.
5. Settings that were refused stayed in the file. They are checked before they are written.
6. A model that a factory had chosen for its planner or keeper was not used.
7. A check of a model wrote into the record beside a factory that was running. The running factory records it now.

**Security review of part 4 (T045)**, by the one who built it. Two things were found and repaired:

1. The question before a model elsewhere is tried was bound to its name and price, not to the address. The address could be changed on disk in between, and the key would have gone there. The question names the address now, and comes again when it is another one.
2. *Use them* named the changed files and did not show what is in them. The lines are shown with the question now.

Looked at and in order:

- Every act needs the header, refuses a field that it does not know, and refuses a name of a person.
- What loosens a rule, raises a budget, sends something elsewhere or takes a factory off is done only after a second press, bound to exactly what was shown and to what else would come into use from disk.
- A key is never shown, asked for or read by the page. It says only whether one is set, and the name of its variable.
- A limit of the workshop holds above a factory's own, and the page cannot change it.
- Names, instructions, file contents and evidence are always set as text. A name with markup in it stood there as it was written.
- The four old paths that changed settings without asking are not reachable through the front door any more.
- *Unknown* is never shown as well, also not when nothing is reported.
- The bundle is shown whole before it is saved, says when a line looks like a key, and is sent to nobody.

**What stays**: *Add a factory* tells the person whether a folder holds a factory. Only the person of this workshop can ask. A review by a second person and a trial with a screen reader are still missing. No real model elsewhere was asked, and the answers of the local one were played.

**Checks**: the whole suite ran on a copy and shows only the failures known from before. The two repairs of the security review came after that copy was made; the tests of the settings and of the pages passed again with them. All tests with the local model pass, also the one of `init-commands` that failed in part 3. `npm run check` shows its one known failure. The new pages pass the check for accessibility in Chrome, light and dark, on a wide window and at 390 points.

## Part 5

**What is there (T046 to T054)**: *Team space* with its overview, *Rules* and *Ask a colleague*, the pages to found and join a team, to read and sign a proposal, to answer a request and to publish a page, and *People and roles*. The front door answers them itself, so they also work when no factory runs. What the team asks of a person stands in *Needs you* too. A gate can be handed to another Decider on its own page. The terminal and the page use the same code: `team-acts.ts` and `roster-acts.ts`. The two pages of r39 that only showed something are gone, with their code.

**Differences from the designs**:

- A proposal has no field for a message, so the page shows what would change and not what its author writes about it.
- The team roadmap does not know how far a feature is in the factories of others. It says *Taken* or *Open*, and how far it is in one's own factories.
- The code that two people compare is made of letters and digits, not of words. A colleague finds it under *Rules* after *Fetch*.
- Founding a team makes the shared repository in a folder of this machine, as the terminal does.
- A conflict is shown line by line in one column, not in two.
- *Who works where* is a list and not a table.
- What somebody else has claimed cannot be taken, so *I take it* is not offered there.

**Browser and terminal (T053)**: one story of two people was gone through twice, once with every act in the browser and once with every act in the terminal. Both left the same events of both people, the same shared files, the same roadmap, rules and roles, and the same row in the factory's roadmap.

**Changed for the terminal too**:

1. A page that is marked as restricted, or that seems to hold a password or a key, is not published to the team.
2. The names of roles count in capital and in small letters.
3. A person in the list of roles is the same with and without `human@` before the name.

**Security review of part 5 (T055)**, by the one who built it. Found and repaired:

1. After a conflict, *Keep mine* published everything that was waiting, also what had come there since the question. All of it is shown and asked for again now.
2. For a single page, the check that a person had seen both sides did not hold. It does now, and what the team changed in the meantime is shown first.
3. Things that an earlier attempt could not send went out with a page without being named. They are named now.
4. A key in an address, written as the name of the user, was kept and shown. Such an address is refused, and what git answers is shown without it.
5. The confirmation of a publication covered only the part of a long text that is shown. It covers all of it now.

Looked at and in order:

- Opening a page changes nothing: nothing is fetched, trusted or signed by looking.
- A signature holds for exactly the text that was shown. If it was changed since, nothing is signed.
- Every act needs the header, refuses a field that it does not know, and refuses a name of a person.
- Git asks no questions when the browser started it, and gives up after two minutes. An address that would make git run a program is refused.
- What others wrote is set as text. Proposals with broken contents did not stop the pages.
- The last Decider cannot give the role away.

**What stays**: a moment lies between the last look and the sending, and a file that is changed in exactly that moment on disk goes out as it is then. No real team server was used, only repositories on this machine. A review by a second person and a trial with a screen reader are still missing.

**Checks**: the whole suite ran on a copy with all repairs and shows the failures known from before, and one more: the old test of `kiln gate brief` deleted its folder while its factory still wrote there, and then hung. Its order is corrected and it passes; the suite was not run again for that. A test of the Feed failed now and then, on `main` too, because its front door did not know its workshop. That is repaired as well. All tests with the local model pass. `npm run check` shows its one known failure. The new pages pass the check for accessibility in Chrome, light and dark, on a wide window and at 390 points.

## Part 6

**Built**: Setup, Foundations, Code and Explore (T056 to T066). Every address of KILN now has its page, and every command its place or a stated reason why it has none. "Not yet" is gone from both lists (T068).

**Setup, as built**: the steps are the same functions for the terminal and the browser, and both write the same `setup.yaml`. Some things differ from the plan:

- `kiln init` opens the workshop with its front door and shows the page Setup. The old small server for setup is removed.
- As soon as there is a factory, `kiln init` runs its owner as a child. When `kiln init` ends or is killed, the owner ends too.
- The browser downloads no model by itself. A person sees name, source and size first. The terminal's walk still downloads what it recommends, as before.
- What a person chooses is tried, and no other model is taken in its place.
- The texts for the knowledge base are read by the running factory, not by a second process.
- The first roadmap, the constitution and the concepts are made on their own pages. Setup shows what is left.

**What stays in the terminal**: a feature is begun with `kiln feature admit`, as the clarification of the specification says. A second factory needs a settings folder of its own, and so `kiln init --config-dir <folder>`.

**SC-007**: two pages ask for a path, because only the person knows it: the folder of the repository, on Setup and on Explore. No page asks for a key or an id.

**Security review of part 6 (T067)**, by the one who built it. Found and repaired:

1. A link inside a repository could lead to any file of this machine, and its text would have been offered to a model as a document of the product. Such links are left out, in the terminal too.
2. A copy of a repository that was cut off by a kill was taken for a whole one the next time. It is made beside its place now and moved there when it is whole.
3. A password in an address with `ssh://` was accepted and kept in a file. It is refused, like one with `https://`.
4. An answer of a provider that repeats the key would have been shown. The key is taken out of it.
5. An empty answer to "how many days does the provider keep it" counted as "it keeps nothing". It has to be answered now.
6. The workshop's settings could be written a second time after they were done, and people's roles would have been lost. That is refused.

Looked at and in order: nothing is written before the first step is confirmed; the secret of the address is not printed a second time; no page has a field for a key; the programs that are started get no word of a request as a command; an address of a repository cannot name a program.

**Tests that wrote where they should not**: a test of the team had been adding lines to the real `kiln.host` of this repository, and the old test of `kiln init` would have begun to. Both have a folder of their own now. The lines that are there stay.

**Late answers**: on Roadmap and Team space an answer that came late could draw over the page that was open by then. A slow run of the whole suite showed it. Only the page that asked takes the answer now.

## The whole (T068 to T070)

**The live trial**: the real `kiln init`, an empty home, an invented project of a village library and `gemma4:12b` on this machine. KILN was killed once in every step after the first. Then every page was opened at 1280 and 390 pixels, light and dark, and every control was reached with the Tab key. A second trial went on in the same home: a kept address after a restart, a gate decided in two windows, the account after a kill, and a repository explored, tested and asked. The repository of the person was the same afterwards.

What only the live trial found, all repaired:

1. Setup gave the texts for the knowledge base to the factory in a form that the factory refuses. The stand-in of the test had taken them. The test uses the real routes now.
2. The Bench did not open where KILN has a folder of its own outside a repository. Any folder with a `kiln.config` was taken for a repository that others can read. KILN's own notebook may be there now when no repository is around it. A folder that a person chooses is checked as before.
3. The Roadmap gate of the factory itself said "round 82", which was the number of its task, and asked "May library begin?". It is at round 1 and asks "Is the roadmap of library right?". Old records are read right too.
4. The first rule of the drafted constitution was the title of the README. It is the first paragraph that says something. A README that is a link to a file elsewhere on the machine is not read.
5. The planner was told to read a file that a new factory does not have. The small model then thought aloud, and KILN did not find the answer behind it, though it was right. The file is named only where it is, and what follows the end of the thoughts is taken as the answer.
6. A gate that was opened while its factory still started said "this page goes on by itself", and did not.
7. *Coming back* said "Nothing waits for you" while a factory was not up yet. Both lists name the factories they did not hear, and *Coming back* is read again when one comes.
8. The same gate of the factory itself said that a feature begins with an approval, and that KILN draws the proposal again after any other move. Neither happens: the move is written down, and that is all. The page says so now, and it leaves out the settings that belong to a single feature.
9. A question in Explore that came while the tests still ran was refused with words about "the command that has this space open". It says now that something else works there, and that the question was not asked. Asked after the tests, it was answered in half a minute, with the line in the README.

**Quickstart**: 2, 3, 4, 8, 9 and 10 were done in the live KILN, except these parts: a gate was approved there but not rejected to an earlier one, no trace was followed, and on most pages nothing was changed. 1, 5, 6 and 7 (two factories side by side, comparing roadmaps, raising a budget, two workshops with a team) are covered by the tests in a browser with a played model.

**Seen and left as it is**: the scan counts the files that Spec Kit put into the repository. In a new factory *Code* therefore says that five files hold something that looks like a secret, and names Markdown first among the languages. They are checksums. This belongs to the scan.

**Checks**: the whole suite ran on a copy of the last state, 2,900 tests. It shows the failures known from before, and one more: the test that starts a real owner with a real local model failed beside all the others, as it did in earlier runs, and passes alone. All tests with the local model pass. `npm run check` shows its one known failure. The real `kiln.host` was not touched.
