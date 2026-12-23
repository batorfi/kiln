# Implementation Plan: The bench, part 1 — notebook and research

**Branch**: `038-the-bench-part-1` | **Date**: 2026-12-22 | **Spec**: [spec.md](./spec.md)

## Summary

A new `bench` package gives each workshop owner a private notebook, promotion into knowledge, and research steps with checked citations. Three design points carry the row:

1. **Private work gets its own task kind.** Ordinary steps keep their conversation in the factory's store. `kiln.bench` keeps only a session identifier and round number there; everything else is in a private store (research R2).
2. **The lane gains a background queue.** Research waits behind feature work and gives way after its current reply (R3).
3. **Web reading is one guarded module**, limited by the confirmed plan, with no way to write or run anything (R5, R6).

Two existing defects matter here (R8). Egress redaction has no effect today and is fixed first. Model requests are not accounted for in a running factory; bench work records its own, and the rest is reported as separate work.

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM.

**Primary Dependencies**: None new. Node's `https`, `dns`, `sqlite` and `child_process`, plus the system's `git`.

**Storage**: Private: markdown notes and `bench.db` in the KILN home. Shared: the existing knowledge vaults, with two new front-matter keys. Factory store: one new task kind, no new document kinds.

**Testing**: `node:test` through `kiln/tests/run.ts`. Web tests use a local server and an injected resolver; nothing contacts the internet. Kill-point tests cover research and promotion.

**Target Platform**: The existing command line and factory owner process. No browser screen.

**Project Type**: One new package and additions to `contracts`, `record`, `lane`, `durable`, `workers`, `knowledge`, `scan` and `cli`.

**Performance Goals**: Capture needs no model and no running factory. Feature work waits at most one research reply.

**Constraints**: Nothing leaves the machine without policy and confirmation. No private content in the factory store, events or errors. Local models have an 8,192-token context.

**Scale/Scope**: 42 requirements, 4 stories, 8 events, 2 roles, 4 tools, 2 command groups.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author/judge separation | PASS | Nothing here judges or settles. A person confirms every plan and promotion. |
| II. Judges on the strongest model | PASS | No judge role added; judge binding is unchanged. |
| III. One lane per factory | PASS | Bench work takes the same single lease; only the order of waiting changes. |
| IV. Model affinity | PASS, with a cost | The researcher shares the judges' tier and keeps the lane between replies. Between two feature steps it can still cause one extra model load (R3). |
| V. A missing person never approves | PASS | An unconfirmed plan or promotion waits indefinitely. |
| VI. Roadmap gate is human-only | PASS | Nothing reads or edits the roadmap. |
| VII. Everything is recorded | PASS | Events carry who, what and cost. Content is deliberately left out (FR-011), and the private store keeps it for its owner. |
| VIII. Local by default | PASS | Web and remote models are off until policy allows; each contact is recorded with its host and policy. |
| IX. One committed state | PASS | The private store is the record for private content only; task state stays in the factory. |
| X. Knowledge is context | PASS | Labels inform and are never a condition of a gate. Unpromoted notes are never cited. |
| XI. Portable factory | PASS, with a limit | A factory moved to another host leaves private sessions behind; its bench tasks stop with `internal` and no decision changes. |
| XII. Sovereign workshops | PASS | The team tier receives only what the owner confirms. |

**After design**: unchanged. The network check gains a second kind of entry, which loosens a safety check, so it is limited to entries that name a policy key and a test file (R6).

## Project Structure

```text
specs/038-the-bench-part-1/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contracts/bench.md
└── tasks.md                      # next step

kiln/packages/
├── bench/src/                    # NEW
│   ├── store.ts                  # bench.db
│   ├── notebook.ts  capture.ts   # note files, capture sources
│   ├── session-task.ts           # kiln.bench
│   ├── plan.ts  research.ts      # plan, follow-ups, draft
│   ├── sources.ts  web.ts        # plan-bound reading
│   ├── citations.ts  caps.ts
│   ├── promote.ts  tend.ts
│   └── events.ts
├── contracts/src/                # tools.ts, events/catalog/bench.ts
├── record/src/config/            # page-labels.ts, web and research policy, role kinds
├── lane/src/lane-task.ts         # background queue, contended()
├── workers/src/                  # redaction fix, tools, sources, noFallback, onUsage
├── durable/src/                  # ports, channel operations, labels in briefs
├── knowledge/src/                # label stamping, review ages
├── scan/src/pages.ts             # labels
└── cli/src/                      # note-commands.ts, research-commands.ts, bench-port.ts

kiln/checks/                      # boundaries, network-lint, network-allowlist
kiln.config/agents/               # researcher.md, notebook-keeper.md
```

**Structure Decision**: The reserved `bench` layer, with everything outside its allowed imports injected by `cli`.

## Order of work

1. Redaction fix, labels module, lane queue, private store.
2. Story 1: capture and promotion.
3. Story 2: research without the web, then with it.
4. Story 3: labels on every route, briefs, review ages.
5. Story 4: suggestions and questions.

The web module comes after research works without it, so the riskiest part lands on tested ground.

## Risks

| Risk | Handling |
|---|---|
| Private text reaching the factory store by a new path | A test plants a phrase and searches the raw store files, not only the events (SC-003) |
| Small local models give weak research or malformed drafts | One retry on a malformed draft, then an incomplete draft with the sources read. Quality needs a live run with a real model. |
| A page tricks the model | It can still distort a finding. It cannot reach anything outside the plan. |
| Lane change affects feature work | Existing lane tests stay unchanged and must pass |

## Complexity Tracking

| Addition | Why needed | Simpler option rejected because |
|---|---|---|
| A second task kind that runs conversations | FR-010 | `kiln.unit` stores the conversation in the factory |
| A private database beside the notebook | Resume, caps, citation checks | Files alone cannot give one-write-per-round safely |
