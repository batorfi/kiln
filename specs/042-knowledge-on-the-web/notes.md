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
