# Implementation Plan: KILN in Zed, part 1

**Branch**: `046-kiln-in-zed` | **Date**: 2026-12-26 | **Spec**: [spec.md](./spec.md)

## Summary

Every place that KILN cites opens in Zed, other agents may ask what KILN knows, and Zed runs KILN's commands. Six design points:

1. **KILN starts Zed itself**, without a shell. Tried in Zed 1.33.0 (R1).
2. **A page sends back a sealed place**, so it can open only what KILN cited (R2).
3. **Judges name places, and KILN looks them up** when the verdict is recorded (R5).
4. **The agents' protocol is written by hand**, in both versions, without a network address (R6).
5. **A client is a name that a person allowed.** The factory's rules decide what it gets (R7, R8).
6. **Commands find their factory** from the folder they run in (R10).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser. **New dependencies**: none. **Storage**: two tables in the workshop's database, five events, one optional field in a finding. **Testing**: `node:test`; a stand-in for Zed; a played agent; an installed Chrome; a live run with a local model. **Platform**: macOS and Linux. **Performance**: SC-008, lookups under one second in 5,000 files.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I, II. Judges | PASS | A finding gains a place. Verdicts, models and independence stay. |
| III, IV. One lane, local models | PASS | Questions of agents wait for feature work. |
| V, VI. People decide | PASS | Nothing here can decide or change. |
| VII. Everything is recorded | PASS | Each answer and refusal, by name and not by words. |
| VIII. Local by default | PASS, to be read closely | A client elsewhere is treated like a model elsewhere. An unknown one counts as elsewhere. |
| IX. One committed state | PASS | Zed and agents read; they hold nothing. |
| X. Knowledge is context | PASS | Answers carry their labels. |
| XI. Portable factory | PASS | Clients and copies belong to the workshop on this machine. |
| XII. Sovereign workshops | PASS | Claims are read, and bind nobody. |

## Structure

```text
kiln/packages/
├── contracts/src/tools.ts                    # places in a finding
├── contracts/src/events/catalog/client.ts    # NEW
├── workers/src/conversation.ts               # reads places
├── durable/src/…                             # looks them up when the verdict is recorded
├── cli/src/place-service.ts                  # NEW: seal, compare, which copy, open
├── cli/src/agent-{service,answers,protocol}.ts  # NEW: who may, what they get, MCP
├── cli/src/here-commands.ts, editor-commands.ts, agent-commands.ts  # NEW
├── web/public/place.js                       # NEW: the place, the same on every page
└── web/public/agent-pages.js                 # NEW: Other agents, Zed
kiln.config/agents/{code-reviewer,ui-reviewer,verifier}.md
docs/editor-zed.md
```

`cli` alone may reach knowledge, team, scan and explore, so the services are there. The layer `editor` stays free for r50.

## Order of work

Three parts, each with its own pull request: **A** places and findings; **B** what agents may ask; **C** tasks, knowledge bases, documents and the live walk.

## Risks

- **An agent may ignore what it is told.** KILN informs; the claims rule at the gate stays.
- **A name proves nothing.** The page says so.
- **Judges may name wrong places.** They are looked up. How often it happens with a strong judge is not known without a paid trial.
- **`[[links]]` in Zed may not work well enough.** Then this *Should* stays open and is said to be.
- **Zed may change its command.** Then *Open* fails with a reason, and *Copy* stays.
