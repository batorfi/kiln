# Implementation Plan: Stepping in

**Branch**: `019-stepping-in` | **Date**: 2026-12-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/019-stepping-in/spec.md`

## Summary

r21 lets a person step back from routine gates (an unattended tail, armed only at Specification, that auto-crosses clean gates and stops dead at the first objection or a voluntary disarm) and step back in exactly where it matters (steering a running work step, deciding a risky tool call, choosing which gate kinds should actively notify them). The single consequential finding this plan is built around (research.md R1): **no judge's real verdict is machine-readable anywhere in production today** — Verification's own `fix.verdicts` is a scripted test-input fiction, and no other judge role has a verdict field at all. This row adds a judge-only `submit-verdict` tool for exactly the two roles that are both judged AND reachable by a default-armed tail (`code-reviewer`, `verifier`); every other default-delegable gate (Work plan, Implementation, Documentation) has no judge, so it is trivially always clean. The auto-approve itself is never a new settlement path: it is submitted, synchronously, through the exact same `submitMove` a person's own move already goes through, inside `walk.ts`'s existing `open()` phase — closing the delegation-vs-live-move race by construction rather than by locking. Steering and risky-action approval are built against the ACTUAL worker architecture (`conversation.ts`'s own checkpoint-resumable `runTurn` loop), never Pi Durable's Harness-level `mode:"steer"`/`beforeTool` primitives, which are real but unused by KILN's workers (research.md R4/R5) — risky-call pausing reuses the exact register-wait-deliver slot idiom `gate/tasks.ts`'s own decision step already established. No new top-level package, no new runtime dependency, no new storage layer.

## Technical Context

**Language/Version**: TypeScript on Node.js (ESM, subpath `imports` — `#durable/*`, `#contracts/*`, `#server/*`, `#workers/*`, `#cli/*` — exactly as every existing package; no new language or runtime).

**Primary Dependencies**: none new. `@earendil-works/pi-ai` (already used by `workers/conversation.ts`, unchanged version) plus this repo's own `packages/durable`, `packages/contracts`, `packages/workers`, `packages/server`, `packages/cli`, `packages/web`. `@earendil-works/pi-durable`'s own Harness-level primitives (confirmed real, research.md R4/R5) are deliberately NOT adopted — `workers/` stays on its existing, simpler `runTurn` architecture rather than taking on a second control-flow model mid-row.

**Storage**: Pi Durable's own document/event store, reached only through `Services`/`Tx` (constitution IX) — five new document families (`kiln.delegation`, `kiln.steer`, `kiln.risky-decision`, `kiln.notify-prefs`, plus the structured `Verdict` riding inside the existing `kiln.unit`'s own `UnitResult`), no new storage layer.

**Testing**: `node --test` (`kiln/tests/run.ts`), same per-package `tests/` layout as r19/r20. The risky-action mechanism is tested against a declared, policy-flagged FIXTURE tool (research.md R5) — no production tool is risky today, and fabricating one would misrepresent the real system.

**Target Platform**: a single workstation's loopback web server plus the `kiln` CLI, unchanged from r19/r20.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`) — this row extends `contracts`, `durable`, `workers`, `server`, `cli`, `web`; it adds no new top-level package.

**Performance Goals**: none numeric — the PRD names no latency SLA; the real constraint is correctness of the auto-crossing race-freedom (research.md R2) and of "nothing ever settles or escalates from absence or a timer" (constitution V, FR-021).

**Constraints**: every new state-changing route reuses r20's existing header-secret CSRF rule unchanged (research.md R7); the auto-approve path MUST NOT introduce a second gate-settlement mechanism (CORE-3, constitution IX) — it is additive to `submitMove`, never a parallel path; steering and risky-call pausing MUST fit inside `UnitCheckpoint`'s existing resumable shape (CORE-4) — a kill mid-pause must resume exactly as it was, never losing or repeating a decision.

**Scale/Scope**: single workshop, single factory (unchanged); the `submit-verdict` tool is declared for exactly two roles (`code-reviewer`, `verifier`) — this row does not attempt the Architecture/Experience-design critic's own "one answer round" dialogue, since those two gates are `delegable: "never"` and so never need a structured verdict for this row's own purpose.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation; the deciding move is always a person's, live or through a recorded delegation | A delegated auto-approve is still "a person's... through a recorded delegation" (the constitution's own words) — it is submitted through the identical `submitMove` a live move uses, named `decidedBy: "delegation:<feature>"`, never confusable with a human actor id. `submit-verdict` is declared ONLY for the two existing judge roles, producing evidence a delegation reads — the verdict itself never settles anything; `submitMove` is still the one and only settlement call. |
| **II** — every judge on the strongest model | Untouched: `submit-verdict` is a new TOOL a judge role may call, not a new role, model, or tier binding. |
| **V** — a missing person never approves; nothing settles or is inferred from absence or a clock | The auto-approve requires a REAL, committed `"approve"` verdict — absence (no verdict yet) explicitly does nothing (delegation.md step 3), never defaults to clean. A risky call waits exactly as a gate already waits — restart-safe, never auto-decided (FR-016). A notification preference never changes whether or when a gate settles (FR-021). |
| **VI** — the Roadmap gate is human-only, always | Unchanged: `gate0`'s `delegable: "never"` already makes arming it structurally impossible; this row adds no new path to it. |
| **VII** — everything is recorded; a delegated approve stays a distinct entry from a person's move | `delegation.armed`/`delegation.ended` (reason-tagged), `unit.steered`, `tool_approval.decided` are each their own catalog event, never folded into or indistinguishable from the thing they govern. |
| **VIII** — local by default; every connection beyond loopback authenticated | No new egress of any kind; every new web route is loopback-only, behind the same session check as every existing one. |
| **IX** — one committed state; surfaces driven by events, never a timer; the front door is never a source of truth | Every new document is read fresh on every render, never cached as a second truth; the browser's new controls (arm/disarm/steer/decide/notify-prefs) are new callers of the SAME channel-op pattern r19/r20 established, never a second intake. |
| **X** — knowledge is context, never authority | Not touched by this row. |
| **XII** — workshops are sovereign | Not touched — single-workshop scope, as r19/r20. |

No violation requires an entry in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/019-stepping-in/
├── plan.md              # this file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── contracts/            # Phase 1 output
│   ├── delegation.md
│   ├── steering.md
│   ├── risky-action-approval.md
│   └── notifications.md
├── quickstart.md         # Phase 1 output
├── checklists/requirements.md   # from /speckit-specify + /speckit-clarify
└── tasks.md              # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/
├── contracts/src/
│   ├── tools.ts                # EXTENDED: ToolMetaDecl gains `risky: boolean`; new "submit-verdict" tool, judge-role-only
│   ├── roles.ts                # READ, UNCHANGED: the existing judge-role check (`isJudge`) steering/verdict both reuse
│   └── events/catalog/
│       ├── delegation.ts       # EXTENDED: + `delegation.ended` (reason-tagged); `delegation.armed` already existed, unused until now
│       └── unit.ts             # EXTENDED (or the gate/tool catalog file this project already groups them under): + `unit.steered`, `tool_approval.requested`/`decided`
├── durable/src/
│   ├── types.ts                 # EXTENDED: new doc-data interfaces (data-model.md §1,3,4,5); UnitResult gains optional `verdict`
│   ├── store.ts                 # EXTENDED: DocName gains "kiln.delegation", "kiln.steer", "kiln.risky-decision", "kiln.notify-prefs"
│   ├── gate/
│   │   ├── delegation.ts        # NEW: armDelegation/disarmDelegation + the shared clean/in-scope check, called from walk.ts's open()
│   │   └── slots.ts              # READ, extended-by-analogy: a new risky-decision slot registry mirrors this file's existing Slot/SlotRequest shape
│   ├── walk/
│   │   ├── walk.ts               # EXTENDED: open() calls delegation.ts's auto-cross check before committing the "decide" checkpoint; work()/verify() read a REAL Verdict when realBinding names a judge role
│   │   └── full-brief.ts         # EXTENDED: evidence.verdicts also reads a real code-reviewer Verdict (closes a pre-existing r20 gap for this one role, a side effect of R1, never a separately-scoped fix)
│   ├── tasks/
│   │   ├── unit.ts                # EXTENDED: + "awaiting-approval" checkpoint branch (risky-call pause/resume); pops the unit's own steer queue before each `runTurn` call
│   │   └── risky-slots.ts         # NEW: the (unit, callId)-keyed slot registry risky-action-approval.md describes
│   ├── channel/{protocol,server,client}.ts   # EXTENDED: + delegation.arm/disarm, unit.steer, unit.decide-risky, notify.set-prefs ops
│   └── factory.ts                 # EXTENDED: wires the real implementations of the five new ops into serve()
├── workers/src/
│   ├── conversation.ts            # EXTENDED: runTurn gains the steer-message injection point and the risky-call pause (`turn.kind: "awaiting-approval"`)
│   └── tools.ts                   # EXTENDED: submit-verdict's real run(); a TEST-ONLY fixture tool declared `risky: true` for quickstart/tests (no production tool is risky)
├── server/src/
│   └── sse.ts                     # EXTENDED: marks a pushed `gate.opened` as notification-worthy per the opener's `kiln.notify-prefs`
├── cli/src/
│   ├── gate-commands.ts           # EXTENDED: `kiln gate delegate arm/disarm`, `kiln unit steer`, `kiln unit decide-risky`, `kiln notify set`, + matching POST routes (same file r20's `/gate/*`/`/needs` routes already live in)
│   └── gate-usage.ts              # EXTENDED: usage text for the five new subcommands
└── web/public/
    └── index.html                  # EXTENDED: an arm/disarm control at the Specification gate's own brief region; a steer form on a running work step; an allow/refuse control on an awaiting-approval unit; a notify-prefs settings region
```

**Structure Decision**: continue r19/r20's structure exactly — one owner process, one web server inside it, one static page serving every in-scope region, one thin CLI layer that only ever talks to the owner's channel. This row's new work is new *modules* inside the existing packages (`gate/delegation.ts`, `tasks/risky-slots.ts`, five new CLI subcommands), never a new package, a new server process, or a second storage layer.

## Complexity Tracking

> No entries: the Constitution Check above found no violation requiring justification.
