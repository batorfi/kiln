# Implementation Plan: Observability in full

**Branch**: `047-observability` | **Date**: 2026-12-26 | **Spec**: [spec.md](./spec.md)

## Summary

KILN shows where time went, what its gates and models did, how a factory looked at any entry, and what a feature did step by step. All of it is worked out from the record. Six design points:

1. **Now and then are the same code** with an upper limit; nothing is stored for the past (R1, R2).
2. **Each moment counts once**: work, waiting, or neither. The three add up (R3, R4).
3. **One function decides how a number may be shown**, by its count, on the server (data-model).
4. **A few new facts go into the record**, all optional: role, model, verdict and number of findings of a step; step and duration of a request; when KILN started (R5, R7).
5. **Tools of a step are telemetry** in a file of their own, and may age out (R8).
6. **The export reads behind the record**, to this machine only, without a library (R10, R11).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser. **New dependencies**: none. **Storage**: no new table; optional fields in two events, one event that is now written, one new event, one folder of telemetry. **Testing**: `node:test`; prepared records; a played collector; an installed Chrome; a live run with a local model. **Platform**: macOS and Linux. **Performance**: SC-007, three seconds at 100,000 entries.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I, II. Judges | PASS | They are counted, not changed. A comparison never names a winner. |
| III, IV. One lane, local models | PASS | No model is used. |
| V, VI. People decide | PASS | No number acts. A page of the past offers no decision. |
| VII. Everything is recorded, every view a projection | PASS | Everything can be worked out again from entry 1. |
| VIII. Local by default | PASS, to be read closely | The export is off, goes to this machine only, and carries no content. What a collector does afterwards KILN cannot see, and says so. |
| IX. One committed state | PASS | No second truth. Telemetry has no authority. |
| X. Knowledge is context | PASS | Untouched. |
| XI. Portable factory | PASS | The export setting stays on the machine. |
| XII. Sovereign workshops | PASS | No figures about other people, no comparison between workshops. |

## Structure

```text
kiln/packages/
├── contracts/src/events/catalog/{unit,config,system}.ts   # optional fields, one event
├── workers/src/conversation.ts        # step and duration of a request, begin and end of a tool
├── durable/src/tasks/unit.ts          # role, model, verdict, findings when a step is settled
├── server/src/records.ts              # an upper limit
├── server/src/insight/journey.ts      # NEW: whose time it was
├── server/src/insight/measures.ts     # NEW: definitions, cases, the form of a number
├── server/src/insight/trace.ts        # NEW: the parts, and their numbers
├── server/src/insight/tools-file.ts   # NEW: telemetry, aging out
├── server/src/insight/export.ts       # NEW: OTLP, cursor, 127.0.0.1
├── cli/src/insight-{service,commands}.ts, flow-commands.ts  # NEW
├── record/src/config/flow-files.ts    # each flow by itself
└── web/public/insight-pages.js, insights.html, screen-kit.css  # NEW page; Journey, Trace, the past in existing ones
kiln/checks/network-allowlist.json     # one entry more, loopback only
```

## Order of work

Four parts, each with its own pull request:

- **A** the journey, and the new facts, so that they are collected as early as possible
- **B** insights, and the line in a gate's brief
- **C** the past
- **D** traces, export, flows, documents and the live walk

## Risks

- **Few cases for a long time.** Pages are built for lists first. Trends will rarely be seen in the first months.
- **New facts begin now.** The findings of older reviews stay unknown. The page says since when it counts.
- **"Neither" may be large and puzzling.** It is split into "KILN did not run" and "between steps".
- **A measure may invite a wrong conclusion.** Each says what it does not say.
- **The one who decides can be read in the record.** Insights hides colleagues' names; the record does not, on purpose.
- **Real collectors differ.** One real program should be tried before the release. Installing it needs a yes.
