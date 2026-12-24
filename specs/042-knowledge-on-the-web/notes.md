# r56: notes while building

## Baseline (T001), 2026-12-24

Whole suite at `2b1e0a0`; `kiln/` on this branch is the same. 2,384 tests, 13 failures, all older than this row. Tests that need a local model were left out. `npm run check` has one failure: `catalog-dead-type: agent.try-run`.

- all six checks together: the real tree passes npm run check's command and the exit code is 0 (three until r14 added `flow`, four until r15 added `record`, six until r17 added `config`)
- an ADDITIVE optional field needs no new version and no upcaster: old events still validate and every replay is identical
- an upcaster that is lossless and pure passes the check; the catalog with version 2 is otherwise accepted
- B1 the real packages pass, and the report names the rules and the number of files checked
- every member of the negative suite is refused with its own code and no noise
- kiln check (all of them) prints SIX PASS lines, flow and record among them
- kiln check record on the real tree exits 0, says PASS, and says how much it examined
- the command line reaches the durable package through exactly ten modules: the channel client, the path arithmetic, the owner runner, (r15) the offline record tools, (r16) the workers port's pure types, (r17) the ownerless admin writer, the event-append helper, and the config blob/event read-side helpers it and the config-apply path commit and read through, and (r25) the shared supervisor-store path constant
- the layer rules hold in the code that exists: durable imports only contracts and record (never lane), and nothing outside durable imports its library directory
- the real kiln check binary, run bare, prints PASS config among the others
- the REAL tree passes, scans a non-trivial number of files, and the allowlist has r16's, r19's, r23/r24's and r25's loopback-only entries
- the shipped tree passes, and says how many types, source files and committed types it examined
- the unmutated data passes in the same harness (a failure above is the fault's, not the harness's)

## Phase 2

- **T003**: `flags.ts` may not import `scan`. What `scan` can tell comes in as `judges`, from `labels-port.ts`.
- **A commit that cannot be read was reported as a change** by `kiln wiki lint`. It is now *unknown*, in the check and in the flag. The finding is still written, with other words, and no `wiki.page-drifted` event.
- **Contradicted** is known by the word in an open finding. An ingest now writes "contradiction:" before what the model said, unless it said the word itself. Findings from before may lack it.
- **Reading the findings of a store that is not there makes an empty store** (`withReader`). `openKnowledge` looks first. Older commands that read still do it.
- **T008, T011**: `concepts/blocks.ts` was not extended. There a paragraph is an idea with an id, and tables and code are left out on purpose. Ordinary pages have a reader of their own, `page-parts.ts`.
- When the open findings cannot be read, every page asked for says "Contradicted: unknown".

## Phases 4 and 5: asking and filing in the terminal

- **The keeper can only read while it answers.** Its role has tools to write, for an ingest. A private session offers the reading ones only, and a call to another one does nothing (`workers/conversation.ts`).
- **A filed page is restricted when any page that was *read* for the answer is**, not only a cited one. That is stricter than FR-032: the words can come from a page that the model read and did not cite.
- **The same words for a restricted page and for one that is not there.** Otherwise a model elsewhere would learn that the page exists.
- **The keeper's model is fixed when the question is asked.** If the settings name another model, or it moved elsewhere, before the question starts, it stops and says so. The person agreed to the first one.
- **`wiki.query-answered` is retired**: marked as not emitted, still valid and still read by a brief. Filed answers with the feature's name stand beside the old events.
- **A name in a subfolder counts as taken.** Links leave folders out, so two pages with one last name would be one link. A test found that this was not checked.
- **Filing goes through the running factory**, because one process owns the record.
- The tests of filing are in `cli/tests/wiki-query.test.ts` and `knowledge/tests/file-answer.test.ts`; there is no `wiki-file.test.ts`.
- **Safeguards taken out one at a time**, on a copy: eleven, all caught by a test. One was not at first: the list of pages for a model elsewhere could have named restricted ones. It has a test now.

## Phase 6: findings

- **Settling needed no role**, and an id that does not exist was "settled": it made an empty finding and an event. Both are repaired in the one place that the terminal and the screen use. A refusal for want of the role now names who has it.
- **A finding had no kind, and did not say whose page it means.** The workshop's check writes into the same list, with the same paths, so a finding about the workshop's page showed at the factory's page of that name, also in a gate brief. New findings carry `kind` and `scope`. Older ones count as the factory's, and their kind is read from KILN's own words.
- The second person who settles a finding is told who was first. For findings settled before this row the name is not known, and the message says "somebody".

## Phases 6b to 6d: adding documents, writing pages, upkeep

- **The code is in `cli/src/knowledge-acts.ts`**, not in `knowledge-service.ts`, which only reads. `knowledge-acts.ts` holds what changes something and runs beside the open factory. `wiki-commands.ts` did not have to change: the checks are in the factory and its wiki port, where terminal and screen meet.
- **Who may write is one rule** (`record/src/config/knowledge-rights.ts`): Curators in the factory's knowledge, everybody in the workshop's (KNOW-4), nobody in the team's. Before, the workshop's needed a Curator for an ingest, a take-back and maturity, and a check needed no role at all. Proposing a learning writes in the workshop's, so everybody may.
- **A Feed item arrived as one line about it** (T051). It now arrives whole. What cannot arrive (no text, a secret, no right, no running factory) is refused before or taken back, so the item is not shown as sent.
- **`kiln wiki ingest` and the documents of `kiln init` are checked too**: no secret, at most 1 MB, plain text. A document refused there is written in its log.
- **The same name in the two knowledge bases counted as one source**, so the second one could not be added. `wiki.ingest-started` now says whose it is, with the model and where it ran. Older events do not say it, and still count for both.
- **Work is read from the record.** Only documents that a person gave are listed. Ingests from before this row are not. The reason of a failure that came before anything was recorded is known until the factory stops.
- **After a restart** `KnowledgeActs.resume()` finishes what was begun. Nothing calls it yet: the server has to when it opens the factory (T038).
- **Taking back** used `git revert`. On a conflict that stopped halfway and left the files in between, and two ingests after one another always meet in `index.md`. Now the result is worked out beside the files. In the two lists the ingest's own lines go. Any other conflict changes nothing and names the pages. A page whose maturity was changed since is such a conflict.
- **A commit takes only the named files.** Before, whatever a person had staged in the knowledge base went into KILN's next commit.
- **A page and a source may not share a name.** A test found that a new page, or a filed answer, could take a source's.
- A document that is kept as a page because no model may read it leaves no source in `raw/`. The page is the document.
- A new page is not put in `index.md`: a save is one commit of that page only (FR-068). It is found by searching, and flagged as linked from nowhere.
- **Quickstart 4b by hand in the terminal**, gemma4:12b on this machine, a scratch knowledge base: a planted key refused with its line; the factory killed 12 s into an ingest, asked again, finished once in 57 s; a Feed item of three paragraphs whole in `raw/` after 94 s; the first ingest taken back, the second one kept. Two things about the model, not repaired: it named its page like the source (`harbour`), so a link by that name has two meanings, and it did not add its page to `index.md`, so the page is flagged as linked from nowhere.
- **A check that was interrupted lost its result.** Its unit ran on after a restart and kept the model busy, and nobody wrote what it found. Now `wiki.lint-started` and `wiki.lint-completed` say which unit it is: the next check, or `resume()`, waits for it, and it counts as the check when the pages are still the same.
- **Every check wrote each open finding again.** What stands open already is now counted and not written a second time.
- **A check with gemma4:12b** took more than 280 s on 16 long pages, and missed a planted contradiction between two short ones. Another run stopped at the limit of 180 s for one reply; what KILN had found before that was kept. What KILN finds itself does not depend on the model.
- **T034**: whole suite, no new failures by name; `npm run check`, only the known one. By hand: finding, asking, filing (with a name that is taken) and settling, and 4b. Parts 1 and 3 of the quickstart need a played model and are automatic tests only. Whatever needs the screen is still to do.
- **Safeguards taken out one at a time**: seventeen, fifteen caught. The other two (a link in place of a file or a folder) are second locks: the listing of pages already leaves links out, and that has a test.

## Phase 7: the screen

- **What the Concepts and the Knowledge screen share is in `screen-kit.js` and `screen-kit.css`**: it was moved out of the Concepts screen. It is the only place that asks the server, so the list of network uses names that file.
- **A factory made by `kiln init` could never check its knowledge base**: the role `wiki-lint` was missing in its settings. `kiln init` writes it now.
- **"These are its words" could not appear.** An answer in the wrong form was not told apart from one without a citation. `Outcome.words` says it now, in the terminal too.
- **Three models are named, not one.** Documents and checks run on the model of the factory's role, questions on the bench's. The contract said "the keeper's model".
- **Beyond the contract as it was approved**: `keep`, `/knowledge/document`, and `restricted` on `save` and `from-feed`. Without them a restricted document could not be added where the model is elsewhere, the source of an ingest could not be opened, and a restricted page could not be written. The contract has them now.
- **What came too late was shown over the next place**: whoever left a place before its answer arrived saw it there. Such an answer is dropped now.
- **A gate brief names pages in its evidence**; each is a link with its labels. A concept that links to an ordinary page leads to it.
- **Not as in the designs**: no estimate of the cost before asking, no list of steps while a question is answered, and no count of added lines on the cards of what was added. KILN does not know the first two, and does not record the third.
- The tests of the screen are skipped, and say so, on a machine without Chrome.

## T044: security review of the row

By the agent that built it; nobody else has reviewed it.

| Looked at | Found |
|---|---|
| Text from pages and models | shown as text only. A page, a question and an answer with scripts, pictures and links cause no request and run nothing (`knowledge-browser.test.ts`). The policy of the page allows only KILN's own files |
| Paths and names | a page is looked up in the listing, never opened by the path that was sent; names of new pages and documents are checked; links on the disk are left out |
| The secret | every read and change needs it; a change needs it in the header. It leaves the address line when the page opens |
| Acts | a fixed list with fixed fields; anything else is 400. None of them reaches a gate |
| Private questions | only in the person's own store; not in the factory's record, events or log |
| Restricted pages | refused before sending, in the one place that all ways go through |
| Scope (FR-050, FR-051) | nothing of it was built. Taking an ingest back removes the pages that only it made, as designed |

Two findings, both repaired:

- **After a restart, a document could go to another model than the person had confirmed**, when the settings were changed in between. Restricted ones were stopped, others were not. Now the work stays as "stopped", and the person can begin it again. The same for a check.
- **"Propose to the workshop" did not say which model reads the learning**, and where it runs. It does now.

## T026: the old and the new way, ten questions, a model on this machine

gemma4:12b, 14 documents of `docs/concepts` as a scratch knowledge base. One run each. Nine questions have an answer in the pages, one has none.

| | New | Old |
|---|---|---|
| Finished as it should | 9 | 4 |
| Right text, but not accepted as an answer | 1 | 5 |
| Stopped after 300 s | 0 | 1 |
| Seconds for a question | 33 to 103 | 36 to 300 |

- Compared with the pages, by the agent that built it: no wrong answer in the new way; the one on hybrid deployments is thin. **A person who knows the pages has not judged them yet**, so T026 stays open.
- The old way failed mostly on form: the model answered in plain words, and that was an error. The new way asks once more, and then shows the words as unchecked.
- **Ranking, repaired before the run of ten**: it only counted whether a word stands in a page, and always put the first part of a long page in front. A trial question got a poor answer because of that. Now BM25, and the part with the most to do with the question. The page with the answer went from place 4 at worst to 3.
- **One misplaced quotation mark** made a right answer "unchecked", twice. It is read now, when answer and pages are whole and nothing with words follows. This was repaired after the run, and the ten were not asked again.

## T045: ten questions with the configured cloud keeper (2026-12-24)

With the user's yes. Gemini 4 Neon through OpenRouter, the same 14 documents of `docs/concepts` in a scratch knowledge base, the same ten questions, one run each.

| | Cloud keeper | gemma4:12b on this machine |
|---|---|---|
| Finished as it should | 10 | 9 |
| Text not accepted as an answer | 0 | 1 |
| Seconds for a question | 10 to 37 | 33 to 103 |
| Cost of all ten | $1.93 | nothing |

- The question without an answer in the pages was "not found". No citation had to be removed.
- **A person has not judged the answers yet**, so SC-011 has no share of right ones, and T045 stays open.
- **The first tries failed, and it was KILN's fault.** OpenRouter holds back the price of the longest reply that a request allows, until it is over. KILN named no limit, so that was up to 64,000 tokens, about a dollar, for an answer of some cents; with little credit the second request was refused (402). A question now allows 8,000 tokens in one reply, thinking included. Research, opinions and the other sessions of the bench still name no limit.
- **KILN only said "the model could not be reached".** It now says that the provider reports too little credit. Only the code 402 is read; the provider's own text stays out, because it can repeat what was sent.
- The ten were asked with a trial copy of KILN that had the limit for every request, before the repair was written in its present form.

## T047: whole suite and quickstart

- **Whole suite** on this row's code with the repairs of T044 and T045: no failure that is not in the baseline, by name. The last change, to the list of questions, came after it; the tests of the screen, its routes and the front end were run again with it. `npm run check`: only the known failure.
- **On the screen by hand**, with a real `kiln owner`, gemma4:12b on this machine and a scratch knowledge base: the owner killed during a question and started again: answered once, 9 s later. Killed 8 s into a document and started again: its page is there once, in one commit, after 72 s. Taken back: the files as before.
- **Found that way**: the list of questions said "Being answered" long after the answer had come. It now looks again while something is being answered.
- **With tests only, not by hand**: a restricted document with a keeper elsewhere, the planted key, the conflict of two edits, a Feed item, a learning, and the same files as from the terminal.
- **Not finished by hand**: a check started on the screen, with gemma4:12b and three short pages, was still running after 330 s, and the trial ended there. The screen said so all the time. That a check ends and shows its findings on the screen is tested with a played model only.
