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
