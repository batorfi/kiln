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

### Faults found on the way, and fixed

- The baseline ran `npm run test (node --test)`, text in brackets included. No shell accepts that, so **every npm test suite was reported as failing** (`cli/src/baseline-port.ts`).
- A new factory had no `codebase-understanding` role, so its scan described no module. `kiln init` now writes it.
- `knowledge/src/code.ts` read a file larger than 1 MiB as one that does not exist.
- The profile page cited `HEAD` instead of a commit.
- `kiln scan report` never looked at module pages for drift.
- `kiln scan start, killed mid-run, ...` failed in the baseline because it waited a fixed 500 ms. It now waits for the task.
