# Implementation Plan: Explore space

**Branch**: `040-explore-space` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

A person opens a space on a repository, sees how the code is built, and asks about it. Seven design points carry the row:

1. **KILN works on its own clone.** The team's repository is only read to clone or fetch. A test showed that this changes no file and no time stamp (research R2).
2. **The scan is repaired first.** Today it silently loses history above 1 MiB of git output, cites unsaved work as committed, and lets the model call its own text *measured* (R1). Factories gain from the repair too.
3. **Six languages are read by small lexers of our own**, behind one interface and without a new dependency (R3).
4. **Questions reuse r34's private sessions**, so privacy, waiting and crash safety come with them (R8).
5. **KILN finds the lines, not the model.** Each claim quotes its source, and KILN looks up the quotation (R8).
6. **Only KILN writes *measured* sentences**, from facts it has checked in its own index (R9).
7. **A factory copies from a space** and records the scan as done. Every decision is still asked (R14).

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM.

**Primary Dependencies**: None new. `git` on the machine, as today.

**Storage**: Per space: a folder with its store, clone, configuration and knowledge base. Private questions: one new table in `bench.db`.

**Testing**: `node:test` with prepared repositories in six languages and a scripted model. Lexers are compared with Python's `ast`, `cargo metadata` and `go list` where installed. A fingerprint of the repository is taken around every operation. Kill-point tests. A live run with a real local model is part of the row.

**Target Platform**: The command line, and the knowledge base in an ordinary editor. No browser screen; `design/` holds a study of one for a later row.

**Project Type**: One new package, `explore`. Additions to `scan`, `bench`, `durable`, `lane`, `contracts`, `record`, `server` and `cli`.

**Performance Goals**: The profile takes seconds, and everything except understanding, answers and traces works without a model. Feature work waits for at most one reply of a space.

**Constraints**: Nothing is written to the repository. Nothing leaves the machine by default. No question or answer in a store, event or error. Local models may have only 8,192 tokens of context.

**Scale/Scope**: 46 requirements, 4 stories, 7 events, 1 role, 1 command group, 6 languages.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author/judge separation | PASS | A space has no judges and approves nothing. |
| II. Judges on the strongest model | PASS | Unchanged. |
| III. One lane per factory | PASS | A space runs one unit at a time and gives way to factories (R7). |
| IV. Model affinity | PASS, with a cost | A question can cause an extra model load on a machine that also runs a factory. |
| V. A missing person never approves | PASS | Nothing here waits for approval. |
| VI. Roadmap gate is human-only | PASS | A factory made from a space opens the same gate. |
| VII. Everything is recorded | PASS | What a person does is an event. The text of private questions is left out on purpose. |
| VIII. Local by default | PASS | `local-only` until a person changes it for that space. The person's own tests may use the network, which KILN says before running them. |
| IX. One committed state | PASS | One process writes to a space; other commands reach it through its channel. |
| X. Knowledge is context | PASS | Every claim is cited, and none can settle a gate. |
| XI. Portable factory | PASS | A space is one folder; its knowledge is plain files. |
| XII. Sovereign workshops | PASS | A space belongs to the person who opened it. |

**Tier rule**: producers normally run on the cheapest model their next gate can bound. The `explorer` runs on the strongest local model, like the researcher: no gate checks its answers, only KILN's citation check and the reader.

**After design**: unchanged, and no amendment is needed.

## Project Structure

```text
specs/040-explore-space/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contracts/explore.md
└── tasks.md                            # next step

kiln/packages/
├── scan/src/git.ts                     # no silent failure; large output; safe settings
├── scan/src/source.ts                  # NEW: files and content at a commit
├── scan/src/lang/                      # NEW: javascript, python, rust, csharp, go, manifests, index
├── scan/src/structure.ts  entries.ts  complexity.ts
├── scan/src/synthesis.ts  map.ts       # drawn maps, start here, hot spots, tests
├── scan/src/pages.ts  workspace.ts     # drift by passage; secrets withheld
├── explore/src/                        # NEW
│   ├── space.ts  clone.ts              # open, list, remove; its own copy
│   ├── ask.ts  claims.ts  trace.ts     # session, checked claims, steps
│   ├── keep.ts  correct.ts             # pages from answers and people
│   └── adopt.ts                        # into a factory
├── bench/src/                          # session kind `explore`; reader for a space
├── durable/src/tasks/baseline.ts       # environment, output, time limit
├── lane/src/giving-way.ts              # NEW: the file other processes look at
├── contracts/src/events/catalog/explore.ts
├── server/src/setup/                   # the explorer role; from-space
└── cli/src/explore-*.ts                # commands; init --from-space

kiln.config/agents/explorer.md          # and codebase-understanding.md: no label from the model
kiln/checks/boundaries.json             # `explore` may also import scan and bench
```

**Structure Decision**: what reads code goes into `scan`, because factories use it too. What makes a space goes into `explore`.

## Order of work

1. The scan's repairs, each with a test that fails first: git output, content at a commit, labels, secrets, drift, large commits.
2. Languages: the interface, then JavaScript and TypeScript on it, Python, Rust, Go, C#.
3. Story 1: clone, space, maps, hot spots, tests, giving way.
4. Story 2: ask, check, keep, correct.
5. Story 3: entry points and traces.
6. Story 4: a factory from a space.
7. Live run on a real repository, security review, documents.

A real model answers its first questions as soon as step 4 works, not at the end.

## Risks

| Risk | Handling |
|---|---|
| Our lexers misread real code | Compared with the languages' own tools on large real code; anything unresolved is shown, never guessed |
| A language's own tools are missing on some machine | The comparisons run where the tools are installed. On this machine all are (Go 1.27.5 and .NET 11.0.101 since 2026-12-23); the notes say what was not proven |
| Small local models answer badly or quote loosely | KILN picks the first places to read; spacing is ignored when matching; what is not found is not cited; the live run reports the rate |
| A true quotation under a wrong conclusion | The sentence stays *inferred*, and the answer says what the check proves |
| Changed module names in existing factories | Only at their next scan; old pages stay readable; a test covers a factory scanned before |
| The clone takes much disk space | Its size is shown first; `remove` frees it |
| The person's tests do harm | Off by default, commands shown, no keys, own copy; KILN says that it is not a sandbox |
| The row is large | Steps 1 to 4 are the proof and come first; traces and adoption stand on their own |

## Complexity Tracking

| Addition | Why needed | Simpler option rejected because |
|---|---|---|
| Five lexers of our own | six languages were asked for (FR-014) | a parser library adds a runtime and six grammars for imports and declarations |
| A clone per space | FR-003, FR-004 | reading the person's folder mixes in unsaved work, and a worktree writes to the repository |
| A file that other processes look at | FR-006 across processes | the lane knows only its own process; a central service would have to run all the time |
| Facts beside sentences in a reply | FR-021 | trusting the model's label, or never using *measured* in an answer |
