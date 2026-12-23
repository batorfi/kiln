# Implementation notes: Explore space (r43)

## Baseline, before any code change (T001, commit a08915d, 2026-12-23)

`npm run check`: only `record` fails (`catalog-dead-type: agent.try-run`), as for r59.

The suite was run in four parallel parts (16 minutes): 1,975 tests, 1,957 pass, 16 fail and 2 are cancelled or skipped. The 18 names below include parent tests. None is new compared with r59's last run.

- a real kiln owner process acquires a lane lease and settles a unit with a real conversation's result
- all six checks together: the real tree passes npm run check's command and the exit code is 0 (three until r14 added `flow`, four until r15 added `record`, six until r17 added `config`)
- an ADDITIVE optional field needs no new version and no upcaster: old events still validate and every replay is identical
- an upcaster that is lossless and pure passes the check; the catalog with version 2 is otherwise accepted
- B1 the real packages pass, and the report names the rules and the number of files checked
- every member of the negative suite is refused with its own code and no noise
- kiln check (all of them) prints SIX PASS lines, flow and record among them
- kiln check record on the real tree exits 0, says PASS, and says how much it examined
- kiln init --step models checks and binds a judge on the strongest tier, from real capabilities (FR-022/FR-023/FR-024)
- kiln scan start, killed mid-run, resumes and finishes with every pass run exactly once, never duplicating the task (SC-002)
- the command line reaches the durable package through exactly ten modules: the channel client, the path arithmetic, the owner runner, (r15) the offline record tools, (r16) the workers port's pure types, (r17) the ownerless admin writer, the event-append helper, and the config blob/event read-side helpers it and the config-apply path commit and read through, and (r25) the shared supervisor-store path constant
- the layer rules hold in the code that exists: durable imports only contracts and record (never lane), and nothing outside durable imports its library directory
- the real kiln check binary, run bare, prints PASS config among the others
- the REAL tree passes, scans a non-trivial number of files, and the allowlist has r16's, r19's, r23/r24's and r25's loopback-only entries
- the shipped tree passes, and says how many types, source files and committed types it examined
- the small-interface walk, with every author/judge step a real conversation, reaches Merge — 0 steps use the stepMs stand-in (SC-001)
- the unmutated data passes in the same harness (a failure above is the fault's, not the harness's)
- US5 (FR-080/081/082): a repository WITH an interface gets both the experience charter and design system offered, discovered-confirmed, and approved for real

## Decisions made while building

### Phase 2, the scan's repairs (T002 to T008)

- **A committed file is read whatever `.gitignore` says.** Before, the scan applied an approximation of `.gitignore` to the folder. A commit needs none. `.kilnignore` still counts, also before it is committed, so that leaving something out never has to wait.
- **One thing is still read from the folder**: the licence of an installed npm package, in `node_modules`. Nobody commits it, and it says nothing about this repository's code.
- **The commit is kept in the scan's checkpoint**, set by its first phase.
- **The secret filter tells code from data files.** `findSecretLike` was made for configuration and would take `token: string` in TypeScript for a secret. In code, only a text in quotes is withheld; in data files also a bare value.
- **Whole-repository pages** (overview, map, history) still count as drifted after any commit. Module pages go by their module's files.

### Phase 2, the six languages (T009 to T017)

- **When a package is shown by its folders**: see research.md R3. The rule is applied for each language, so a Python service beside a web client is not two boxes.
- **What makes a folder a module**: code in it. Folders with only documents are left out, unless the repository has no code at all.
- **Left out of the map, and listed**: data for tests (`fixtures/`, `testdata/`, ...) and copies of other people's code. A `package.json` in a fixture is no package of the repository.
- **A manifest's dependency comes before an import** as evidence, where the manifest names a local package (Rust, C#). Otherwise it is the first import, by file name and line.
- **C#**: where several projects declare a namespace, only those that the project refers to, directly or through another, are looked at. If more than one is left, the name is *not resolved*.
- **A program's output is not read as code**: files over 2 MB, or with lines over 20,000 characters.
- The scan writes a new raw fact, `definitions`, beside `structure`. Facts from earlier scans still read.

**Compared with the languages' own tools** (`tests/languages-tools.test.ts`; a tool that is not installed skips its test):

| Language | Compared with | Over | Differences |
|---|---|---|---|
| Python | `ast` | 579 files of the standard library, 20,108 imports and definitions | 0 |
| Go | `go list` | 382 packages of the standard library, 6,408 imports | 0 |
| Rust | `cargo metadata` | the prepared repository only | 0 |
| C# | `dotnet list reference` | the prepared repository only | 0 |
| TypeScript, JavaScript | the old scan | 999 files of this repository, 5,972 imports | 198, all inside texts or comments, which the old scan counted wrongly |

The comparison found two faults, both fixed: a Go variable named `importPath` was read as an import, and a Python block ended early after a long text that closed at the left margin. Rust and C# have not yet been tried on a large real repository (T056).

### Phase 3, the map and the pages (T020, T024 to T026)

- **The scan has its own finder for build and test commands.** The Merge gate's stays as it was, so no gate behaves differently because of this row.
- **Every module has a page, also without a model.** A page that a model wrote is not overwritten by a later scan without one.
- **A dependency that only tests have is drawn dotted**, and does not count for "used by".
- **Page names from r30 are kept**, so that links to them go on working.
- **"What it does" on the start page** is a quotation from the README and the first paragraphs of the module pages. It takes no extra model call.
- **Added to the data model**: the fact `complexity`; `externalUses`, `services`, `testUses` and `testsOnly` in `structure` and `build-ci`.
- **Screens and design** (T031) is a new page, only when something was found. Until now these findings were seen only during `kiln init`.

### Phase 3, giving way (T027)

- Each KILN process with models has a small file in `<host dir>/lane/`, renewed every 15 seconds. It is ignored when its process is gone or it is older than 90 seconds.
- **Models of other KILN processes count towards the memory budget** and are not unloaded. Models left by a killed process are.
- **Limit**: commands that build workers without naming the machine (`kiln scan start`, framing) still take another process's model for a stranger.

### Phase 3, the space (T021 to T023, T028 to T030)

- **The copy is made by `git fetch` into an empty bare repository, not by `git clone --no-hardlinks` (R2).** Only what a commit, branch or tag leads to comes along: no stash and nothing that was only staged. There is no folder of files, so no link, filter or hook of the repository can act. The settings of the person and the machine are left out.
- **Scanned commits are kept** under `refs/explore/read/`, also after a branch is rewritten.
- **A repository is recognised by its path and its first commit.** With another first commit it is another repository, and the scan refuses.
- **The store of a space has only the unit and scan tasks.** Its channel answers one operation, `space.run`, and refuses all others with the contract's sentence. Commands with `--store` on a space are refused too, before they open anything.
- **A second command goes through the first.** If the first one ends, the second takes over. Each command has a key, so nothing is done twice. The owner's channel now ends open connections when it closes: before, a waiting client kept it from closing.
- **Scanning the same commit again** does only what is missing: modules that no model described. With nothing missing it says so. Raw facts are never rewritten, so a second attempt is stored as `understanding.2-<module>`.
- **Raw facts are written whole or not at all.** One cut short by a kill could never have been repaired.
- **A model elsewhere** needs `--allow-remote`. The permission is recorded before the setting changes. Without the option the command shows what would leave and to whom, and exits 1. The space stops at the workshop's own ceiling, `policies/budgets.yaml`.
- **The repository's own tests**: stopping the command stops everything it had started. All commands found are run; one cannot yet choose among them.

**Found by killing it** (T032): a `git` that a killed command had started goes on for a moment. It kept a half-made space from being deleted, and its lock could stop the next scan. Both are handled, and tested.

**Not tried**: a scan in a space with a real model. The tests use a pretend Ollama with a worker's whole conversation. The Mermaid drawings were checked for grammar, not looked at.

**Checks after Phase 3**: 2,100 tests, run in four groups at once. Eight names failed that are not in the baseline. Six use the real local model and ran out of time beside the other groups; one counted the network allowlist (23, now 25); one was the test runner's own. All eight pass when run again, the model tests one file at a time. `npm run check`: only `record` fails, as before.

### Phase 4, questions (T033 to T042)

- **KILN looks for the first places itself**, by the question's words: definitions, lines, page and file names, and corrections. A small model gets them with the question. A place counts by how much of the question stands together in it, not by how often a word appears in the file.
- **A new fact `imports`** says where each import leads. With it *A calls B* is confirmed only when the name can mean one thing. `list.of()` with an unknown `list` is not confirmed, and neither is a name given in an import with `as`.
- **A wrong source number with a right quotation is accepted**: the citation is where the words are.
- **A quotation needs two words or a whole line.** "total" would be found anywhere.
- **A claim that rests on a correction is shown in the person's words**, not the model's. Corrections that share words with the question are shown first, whatever the model replies. A corrected statement is taken out of what a model reads.
- **Corrections are files in the knowledge base** (`raw/corrections/`), not documents of the store. Every write of a scan page puts them back.
- **An event calls a kept page `answer:<digest>`.** The page is named after its question, and no event may hold a question.
- **A question takes its turn like ordinary work**, between two modules of a scan. A private session of r34 waits until nothing else is to be done.
- **The explorer has one more scope, `history`**: commits by message and changed files. Authors are left out.
- **The explorer may not have `read-web`**; the configuration check refuses it. In a space it runs on the space's one model. In a factory it would take the strongest, by its kind: nothing had to change in `config-roster.ts`.
- **A model elsewhere that was allowed before questions existed** may not answer them until a person allows it again. The text that asks now says that questions leave too.
- **Limits**: a statement can be *inferred* and wrong while its quotation is right. The start page's table still shows a module's old purpose after its page was corrected. Which questions rate people is recognised by words, in English only. Questions count towards the bench's daily figures, but its daily caps do not stop them.

### First session with a real model (T043)

gemma4:12b on this machine, a space of this repository at commit `1611179`. Each answer was compared with the code by the author of the questions, not by a second person.

| Set | Right | Partly | Wrong | "I do not know", or no answer | The two without an answer |
|---|---|---|---|---|---|
| Twelve new questions, not used for tuning | 7 | 1 | 1 | 1 | both refused |
| The first twelve, used for tuning, after the repairs | 8 | 1 | 0 | 1 | one refused; one said that the price is not given, and added a design estimate |

- **The new set counts.** The first places were tuned on the other one. The new set ran before the last repairs (comment marks, quotations in pieces, more time) and was not asked again.
- **The wrong one**: the size above which a file is not read as code. The answer was 64 MB, the limit for reading a file at all. The limit for code is 2 MB. The quotation was real, and the label was *inferred*.
- **Partly right**: how a Go import finds its module (the match on the import's name is missing), and what happens to a confirmed plan (that a change is refused is missing).
- **Wrongly "I do not know"**: a role without a tier. The model's answer was right, but it had left out the comment marks in its quotations. Such quotations are now found.
- **Still without an answer**: "Which tools may the researcher role use?" The model does not finish its first reply in three minutes. In round 1 it did reply, with a wrong list that was shown as *not confirmed*.
- **One of the first twelve was answered only when asked again**, after a researcher's reply was given 180 seconds and not 120.
- No wrong statement was labelled *measured* or *confirmed*. An answer took 16 to 136 seconds in the new set.

What the session changed: the ranking of first places; a repeated read is refused after two, and reading ends after ten rounds; JSON with escapes that JSON does not know is read; a quotation may leave out comment marks or have a gap marked with `...`; the role says that mock-ups and sample data prove nothing.

### Phase 5, traces (T044 to T047)

- **KILN follows the calls itself**, without a model, as far as each name can mean one thing only. The model gets that code and says what each step does. What leads to a step is a call that KILN found (*measured*), or a gap, with the model's reason if it gave one.
- **A step may follow from any earlier step**, not only from the last: after a call, the code goes on in the caller. When the model leaves out functions between two steps, KILN shows the calls that lead there.
- **A line that begins a function without a name starts there**, not at the long function around it.
- **`explore.trace-kept` is now emitted.** A kept trace is a page of the type `trace`, in `pages/answers/`, with its drawing.
- **Commands are also files that begin with `#!`** in JavaScript and TypeScript. The contract's table says so now.
- **A scan from before this phase** has no list of entry points. They are then looked for when asked, which takes a few seconds.
- **Limits**: a call on an object that is passed in (`this.service.save()`, `tx.doc()`) is never followed: nobody can tell from the code alone what it is. Dependency injection therefore ends most traces of NestJS and ASP.NET at the service. A router's prefix in another file (`app.use("/api", router)`, `include_router(prefix=…)`) is not added to the path. An event is not joined to the code that sends it. Listeners such as `on("error")` are listed too, and can be many.

- **Without an answer from the model, or without a model**, `trace` shows the calls that KILN found, down to the fourth, and says why there is no more.

#### Three traces with a real model (T048)

gemma4:12b on this machine, this repository at commit `1611179`. Compared with the code by the author. This repository uses none of the web frameworks in the table and has no declared job, so each trace began at a line.

| Start | Path | Where it ended | Time |
|---|---|---|---|
| The command `hotspots` | right: eight steps, seven calls found by KILN | in the database library, with the calls it did not follow | 135 s |
| The web server's request handler | right: secret, check, route, handler. **Not told**: the three error replies (403, 404, 500) | at `handle(req, res)`, which only exists at run time: correct | 152 s |
| The structure phase of a scan | right: commit, source, structure, facts. The event at the end is listed as not followed | at `run.commit`: correct | 107 s |

- The first two were made with more code in the brief. The third ran out of time twice that way, and worked with less. The first two were not repeated with less.
- Nothing wrong was *measured*. In a first round two *inferred* sentences were wrong about what a function is for (`at`, `assertBusyTimeout`).
- The model thinks for 6,000 to 7,500 tokens before it answers. That is most of the time.
- Traces that begin at a recognised request, job or event were tested with prepared repositories only.

### Phase 6, a factory from a space (T049 to T051)

- **`kiln init --from-space <name>` runs in the terminal**, also without `--no-browser`: the setup page has no such choice. The repository is the space's own unless another copy is named. A copy is the same repository when its history begins at the same commit.
- **A factory that is there already can be given a space later**, with the same command. So the offer is one line after a factory was made without it, and setup does not stop to ask.
- **Refused before a factory is made**: a space that was never scanned, whose scan is not finished, that another command is working in, or that is about another repository. A clone from a remote address can only be compared after it is made.
- **A name in use** is a page or source of the same path with other text, or of the same name in another folder, because a link names no folder. It is listed and left out. Corrections and scan facts are files of their own and still come along.
- **Drift is written into the page**, as `drifted: true`, in a second commit. Pages about the whole repository count as drifted after any newer commit, as before.
- **The factory's store has no scan task of its own.** `kiln scan status` and `report` say that the space scanned. `kiln scan start` repeats nothing while the code is the same. When a model is set up and the space had modules without a description, only those are described. A commit that adds only `.specify` and `.pi`, which setup makes itself, does not count as other code.
- **The factory must not be at work** while it receives a space.
- **`kiln explore status` lists drifted pages.** Until now drift in a space was computed and tested, but no command showed it (FR-028).
- **Tried on this repository**: the space of T043, and a clone that was two phases ahead. 39 pages and 31 facts were copied, 26 pages were marked as drifted, and every file of the space's knowledge base was the same afterwards.
- **Limits**: a factory made from a space gets no profile corrections from its record, because no command of a space makes any.

- **Checks**: seven tests in `cli/tests/explore-adopt.test.ts`. The full suite had 16 failures: 14 are in the baseline. The other two wait ten seconds for the real Ollama ("LIVE: probe() …", and "the runner works from any working directory …", which runs that test) and passed when run alone. After the suite, the text that setup prints was shortened; the affected tests were run again and passed. `npm run check` shows only the known `agent.try-run`.

### Phase 7: documents and security review (T052, T053)

`kiln/README.md` does not exist, so what is built is told in `docs/concepts/` only: `code-exploration.md` §5.4, `brownfield.md`, `factory-wiki.md` and `open-decisions.md`.

**Events**: every event of the row has a commit site (`npm run check` reports none of them). **Scope**: nothing of FR-070 to FR-072 was built; `kiln explore` has no command for it.

**Found and fixed.** Each was shown with a repository made to do harm, and has a test in `explore/tests/hostile.test.ts`:

| What could happen | Now |
|---|---|
| **A file written outside KILN's folders.** A commit made by hand can hold paths such as `../../name`. A scan with a model writes a module's files to a temporary folder, so such a file landed outside it, with the commit's own content. | The file is not read, and is listed as `unsafe-path`. So is anything below a `.git` folder. |
| **A private file read into the knowledge base.** A model says where it wrote a module's page. Text in the code could make it name any file of the machine. | Only a file inside that module's own workspace is read, links followed. |
| **The terminal obeys a file name.** Control characters in names, routes and commit messages reached the terminal and the pages. | They are taken out in both, and so are characters that turn the direction of text. |
| **A page's front matter was trusted.** The commit it names went into a git command and a path, and broken passages stopped the check for all pages. | The commit has to look like one. A page that cannot be read counts as drifted. |

The first two were there since the full scan (r30). Both needed a model that takes part in the scan.

**Looked at, and in order**: git runs without the repository's hooks and filters, and nothing in the repository changes, also after a kill (`untouched.test.ts`); module names from manifests are made safe before they become page names; texts are given to a model as marked material, and what it says is checked; links are not followed; the space and the private questions are readable by their owner only; provider keys are not passed to the repository's tests.

**What remains**: the repository's tests run as the person, with their home folder, and can do what the person can. KILN says so before it runs them. An instruction hidden in code can still make a model's *description* of a module wrong; it is labelled *inferred*.

### The whole quickstart with a real model (T055)

A clone of this repository, three packages in scope (247 files), gemma4:12b on this machine. Every KILN process was kept off the network, except for this machine (`sandbox-exec`).

| Criterion | Result |
|---|---|
| **SC-001** untouched | Files, times, rights, branches, settings and worktrees were the same after all commands, with one file changed and not committed. Kill tests: `untouched.test.ts`. |
| **SC-002** one command | `open` gave the profile in 4 seconds and asked nothing. |
| **SC-003** dependencies | Prepared repositories in all six languages: 100%, none that do not exist (tests). |
| **SC-004** citations | Those of the three answers with citations were looked up by KILN. Two statements of the trace, whose quotations it did not find, are shown as *not confirmed*. |
| **SC-005**, **SC-012** | Need people (T057). |
| **SC-006** "I do not know" | One question here, and rightly refused. The ten of this criterion have not been asked in one go. |
| **SC-007** labels | Tests: 0 shown as *measured* because a model said so. |
| **SC-008** private | The planted question was in the private store only (`bench/bench.db`), and not in the factory. |
| **SC-009** network | Everything worked with the network refused. |
| **SC-010** adoption | 20 pages, 12 facts, the kept answer and the correction came along. 18 pages were marked as drifted after a commit that changed a cited line. |
| **SC-011** kills | Tests: nothing finished lost, nothing twice. |

Times: a question took 20 to 63 seconds, a trace 103. A question asked during the scan was answered after 325 seconds: it waits for the module that is being described, each time it needs the model.

**What it found.** No real model had described a module in a space before, and it did not work: 0 of 3, in four attempts. The way it was done is as old as the full scan (r30), so factories had it too.

- **The model had to open the files itself, and was never told their names.** It guessed one, got "no such file" each time, and wrote a page about it all the same. With the names it read real files, but then ran out of time, wrote its page to another folder, or sent it as its reply, where nobody looked.
- **Now KILN puts the code in the request, with numbered lines, and the reply is the page.** The role has no tools any more. Small files go in whole, larger ones from their beginning, 18 000 characters in all, because Ollama cuts longer texts without a word. The page says how many files the model saw, and how many only in part. An older role text in a factory still works.
- **The result**: 3 of 3 modules described, in 1.5 to 2.2 minutes each. I read the pages: they fit the code and cite files and lines, and what was not shown is an open question. KILN does not check these citations, as it does for answers.
- **One reply that could not be read stopped the whole scan.** It now costs that module its description.
- **Time**: 180 seconds for a reply, not 120, and 60 for a model to load, not 10.
- **The scan said "0 modules" and no reason.** It now names each module, the reason, and the command that tries only those again.
- **A scan whose space was deleted under it waited for ever.** It ends now.

### Faults found on the way, and fixed

- The baseline ran `npm run test (node --test)`, text in brackets included. No shell accepts that, so **every npm test suite was reported as failing** (`cli/src/baseline-port.ts`).
- A new factory had no `codebase-understanding` role, so its scan described no module. `kiln init` now writes it.
- `knowledge/src/code.ts` read a file larger than 1 MiB as one that does not exist.
- The profile page cited `HEAD` instead of a commit.
- `kiln scan report` never looked at module pages for drift.
- `kiln scan start, killed mid-run, ...` failed in the baseline because it waited a fixed 500 ms. It now waits for the task.
- `checkPageDrift` could not work in a space: it asked the copy for uncommitted work, and a bare repository has none. Found by T035.
- A secret typed into a question would have become part of the kept page's file name. Found by T034.
- An owner killed while it made its socket could leave one with mode 755, and every later owner refused it as unsafe. The kill test showed it once, under load. The socket now has mode 600 from the start.
- The test *the runner works from any working directory* fails when the installed model is busy: it runs the lane's tests, one of which gives the real Ollama ten seconds. Shown by keeping the model busy. It passes alone. Not repaired here.
- A kill between `git init` and the first commit left a knowledge base whose first files were never committed (`knowledge/src/vault.ts`, since r23). Shown once by the kill test of T049. The next use now makes up for it.
