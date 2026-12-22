# Implementation notes: The bench, part 1 (r34)

## Baseline, before any code change (T001, commit fadc64f, 2026-12-22)

`npm run check`: only `record` fails — `catalog-dead-type: agent.try-run is marked emitted but no source file commits it`.

The whole suite as one command did not finish in 10 minutes, so it was run in a separate checkout of the same commit, in parallel parts, with a limit on each test. Later runs are compared with this list by test name.

**Fail also when run alone**

- `B1 the real packages pass, and the report names the rules and the number of files checked`
- `the real kiln check binary, run bare, prints PASS config among the others`
- `the REAL tree passes, scans a non-trivial number of files, and the allowlist has r16's, r19's, …`
- `the shipped tree passes, and says how many types, source files and committed types it examined`
- `every member of the negative suite is refused with its own code and no noise`
- `the unmutated data passes in the same harness …`
- `an upcaster that is lossless and pure passes the check; …`
- `an ADDITIVE optional field needs no new version and no upcaster: …`
- `a real kiln owner process acquires a lane lease and settles a unit with a real conversation's result`

**Failed in the full run, not rerun alone**

- `all six checks together: …`, `kiln check (all of them) prints SIX PASS lines, …`, `kiln check record on the real tree exits 0, …`
- `the command line reaches the durable package through exactly ten modules: …`
- `the layer rules hold in the code that exists: durable imports only contracts and record …`

**Fail only while other tests run at the same time** (they passed alone)

- the live model tests in `cli/tests/model-commands.test.ts` and `server/tests/setup/models.test.ts` (five names), which share one Ollama
- `kiln scan start, killed mid-run, resumes and finishes …`
- `the runner works from any working directory and reports its count`

**Slow files, run beside the main parts, so competing for Ollama; limit 240 s per test**

- `cli/tests/init-commands.test.ts`: `kiln init --no-browser walks all seven step names …`, `US5 (FR-080/081/082) …` and `T054 (FR-002, SC-005) …` fail
- `cli/tests/knowledge-ingest.test.ts`: `a real kiln init --no-browser's own knowledge step ingests a ticked source …` times out
- `durable/tests/walk/real-worker-walk.test.ts`: no result after 9 minutes; stopped

## Decisions made while building

- **Labels on an unlabelled page (T005)**: updating a page that had no labels gives *exploratory*. Its older text was never judged, so a new addition cannot make the page look settled.
- **`stopCode`, not `code` (T007)**: the catalog reserves the key `code` for source code. `data-model.md` §7 is corrected.
- **`TurnInput.brief` (T010)**: a fourth field beside the three planned. A step's inputs are references kept in the factory's store, so a private question needed another way to reach the model.
- **Identifiers (T011)**: random and short, not the record's `uuid7`, which is made from a time and a sequence number.
- **A kill during creation (T012)**: the factory task is created before the private session leaves `planned`, so a session cannot wait for a task that was never made.

- **Where private things live (T015)**: the private store is `<host dir>/bench` (by default `kiln.host/`, which git ignores), not the configuration folder: that one can be inside a shared repository. The notebook is in the configuration folder only if first run made it there and others cannot read it; otherwise it is in the host folder. Factory repositories, knowledge vaults and team spaces are refused as a notebook, also through links.
- **`bench.about` (T024)**: the command line asks the factory which bench, configuration, repository and vaults it uses. Otherwise a note could be promoted by a factory that has another bench.
- **Fallback page (T022)**: if the keeper writes no page for a confirmed promotion, KILN writes the confirmed text itself, so a confirmation is never lost.
- **T026's test** is in `packages/cli/tests/note-commands.test.ts`, and T036–T038's are in `packages/cli/tests/research-*.test.ts`. They need the real lane, wiki port and command line, which `bench` may not import.
- **Code is searched by git at the plan's commit (T031)**; the model gets names it can read, and must read before it can cite.
- **A reference shows that a source was read, not that it supports the finding (T035)**. The draft says so. The checks also cover quotation marks inside a finding.
- **One draft for each session (T035)**: the note's identifier comes from the session's, so finishing twice after a kill makes one note.
- **An answer in the wrong form twice** is kept as it came, marked as not checked, instead of being thrown away.
- **After 14 reads the model is told to answer (T035)**: the conversation ends at 20 rounds, and without this a small model can use them all on reading.
- **A model that moved (T035)**: if the confirmed model no longer runs where the plan said, the session stops before anything is sent.
- **Cancelling keeps what was read**, as an incomplete draft, if anything was.
- **A research draft based on a restricted source** is itself restricted, and cannot be promoted outside that source's vault.

- **What a plan allows on the web (T043)**: the addresses given, and links on those same hosts. With a search source, also what it finds, on the hosts the policy allows. A link must stand literally in a page already read, so a model cannot put private text into an address. Following a link tells a site only what a site wrote.
- **Search words are chosen by the model** and may reflect anything it read, so the plan says so and names who receives them. They are limited to 200 characters and checked for secrets.
- **A policy tightened after a plan was confirmed wins.**
- **`bench.web-read` goes to the workshop's log, before each request**, not to the factory's: a kill cannot lose it. It names the host, never the address.
- **The readable copy is text**: opening the page itself would run its scripts and call the site again.
- **IPv6**: only `2000::/3` is public, without its reserved parts. A network that reaches IPv4 sites only through `64:ff9b::` cannot read them.
- **Not yet tried on a real site**: the tests use a local server, so the certificate path is first used in T057.
- **The network check missed `node:dns/promises`**: fixed. No file used it.

## Results

- Killed with SIGKILL at each of the four points, first and second time (seven runs): it finished every time, only an unsaved reply was asked again, and there was one draft.
- On the real lane, feature work waited for one reply, three times out of three. A lane held for a judge was left alone.

- **With a real local model** (`gemma4:12b`, this repository, a question about the lane): the first run ended after two tool calls because the model wrote `read_source` for `read-source`. In a private session a misspelled name is now understood, and an unknown one is handed back as an error. The second run took 41 seconds and gave three findings from two sources; the checks removed two false references or quotations. The third finding misread what *held* means: checked references do not make a finding right.
- Its follow-up took 53 seconds and answered correctly from quoted lines. It gave a source read before a second number; now a source keeps its number.
- Research reads the last commit, not uncommitted changes.

## Existing defects found

1. **`redact: true` did nothing** — fixed (T003, T004). The redacted text was computed and then the original sent. Tool-call arguments were not checked at all, even for blocking.
2. **An unreachable model looks like an empty answer** — fixed for bench sessions only. The provider library returns a reply with `stopReason: "error"` instead of throwing (measured against a closed port: `runTurn` returned `done` with an empty result). For ordinary steps this means a configured fallback is not used and the step completes with nothing. Changing that for every step would start sending work to fallback models, so it needs its own decision.
3. **Ordinary steps do not record model costs** in a running factory (research.md R8.2) — not changed here.
4. **A bare person name loses events without an error.** An event's actor must look like `human@name`; one with `--by zsolt` is refused, and `kiln wiki ingest` does not report it. Fixed for everything the bench does; other callers are unchanged.
