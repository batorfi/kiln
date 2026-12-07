# Implementation Plan: Gates on the web

**Branch**: `018-gates-on-the-web` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/018-gates-on-the-web/spec.md`

## Summary

r20 adds the two screens WEB-3's core names — the gate brief (S6) and Needs you (S2) — and the matching `kiln status`/`kiln needs`/`kiln gate brief` CLI text surface, on top of r19's already-working read-only front door. It is the first row to carry **state-changing** requests (moves, more-evidence requests) over that front door, so it also closes the one security gap r19 left open on purpose (ambient-cookie-only auth is fine for reads, not for writes) and adds a **state-version** staleness check to the existing, already-solid move intake. The ten-part brief is assembled fresh from the real record every time — never cached, never partially rendered — reusing `packages/durable/src/walk/brief.ts`'s existing facts as raw material for the parts they cover, and drawing the rest (the work, the yardstick, provenance, history, the options) from the flow definition, the committed record, and r19's own read model. No new gates, no new judge roles, no new runtime dependency, and no new mechanism for *gathering* evidence — only a new, narrowly-scoped request/grant contract and policy/budget check wired to the worker/judge invocation primitives r16-r18 already built.

## Technical Context

**Language/Version**: TypeScript on Node.js (ESM throughout; subpath `imports` maps — `#durable/*`, `#contracts/*`, `#server/*`, `#record/*` — exactly as every existing package already uses; no new language or runtime).

**Primary Dependencies**: none new. `node:http`/`node:crypto` only (as r19), plus this repo's own `packages/durable`, `packages/contracts`, `packages/record`, `packages/server`, `packages/cli`, `packages/web`. Constitution's "Dependencies" section: a runtime dependency is taken only where it carries its weight, through one seam — this row needs none.

**Storage**: Pi Durable's own document/event store, reached only through `Services`/`Tx`/`store.snapshot` (never a new storage layer, never a second source of truth — constitution IX).

**Testing**: `node --test` (this repo's own convention; `kiln/tests/run.ts` the suite entry point), same per-package `tests/` layout as r19.

**Target Platform**: a single workstation's loopback web server plus the `kiln` CLI, same as r19 — no network-shared or multi-host target this row.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`) — this row extends `durable`, `contracts`, `server`, `cli`, `web`; it adds no new top-level package.

**Performance Goals**: none numeric. The PRD names no latency SLA for a local, loopback tool; the real constraint is FR-003's own "complete in every part before presented" — correctness of *completeness*, not a speed target.

**Constraints**: loopback-only (unchanged from r19); every state-changing request additionally carries the secret in a header a cross-site form cannot attach (FR-030); a gate's brief is assembled read-only on every render, never written or cached (constitution IX: no surface holds its own truth); the move intake's state-version check is **additive** to every existing refusal rule in `move.ts` — nothing already proven there may regress.

**Scale/Scope**: single workshop, single factory (confirmed: no `workshop`/`host`/`team` package is wired into the owner process yet) — Needs you's ordering mechanism is built so later rows (r25, team-space) can populate `teammates`/`by-factory` without changing this row's contract, but those options are inert here.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation, the deciding move is always a person's | Unchanged: `move.ts` already refuses `mitigate` as a person's move and requires an actor-shaped `decidedBy`. This row makes `decidedBy` **session-derived** on the web path (FR-031) — strengthens I, never weakens it (a browser request can no longer claim to be someone else's decision). |
| **II** — every judge on the strongest model | Untouched — no new judge role; "more evidence" invokes an *existing* judge role for the gate's own kind, through the existing tier/role binding, never a cheaper one. |
| **V** — a missing person never approves | Needs you (FR-019–024) is a pure, event-driven projection; it never decides or expires anything (FR-023) and never reshuffles on a timer (FR-024). A closed browser or a dropped connection changes nothing about any open gate. |
| **VI** — the Roadmap gate is human-only | Unchanged: gate0's `delegable: "never"` and `move.ts`'s existing rules are not touched; the Roadmap gate's brief (BRIEF-4) gets richer presentation, never a new settlement path. |
| **VIII** — local by default; every connection beyond loopback authenticated | This row is the first to carry **writes** over the front door. FR-029/030/032 keep the loopback bind and the existing Host/Origin/secret check, and add the one new thing a write needs beyond a read: the secret arriving by a means a forged cross-site request cannot attach (a custom header, FR-030) — the concrete, minimal fulfillment of VIII for a state-changing route. |
| **IX** — one committed state; surfaces driven by events, never a timer; the front door is never a source of truth | The brief and its state version are recomputed from the live record on every render (FR-002, FR-007) — nothing is cached as a second truth. Every move this row accepts still commits through the *same* `submitMove`/`decide` path r13/r14 already proved (FR-010/028) — the web and CLI surfaces are two callers of one intake, never two intakes. |
| **X** — knowledge is context, never authority | Honest "not yet available" degrade (FR-004/013) wherever a brief would cite the factory wiki (r23, unbuilt), or the Roadmap gate's "profile/policy/budget/host" facts that also don't exist as structured data yet (spec Assumptions) — never fabricated, never silently omitted. |
| **XII** — workshops are sovereign | No team-space or cross-workshop move path is added; Needs you's single-factory scope matches what actually exists. |

No violation requires an entry in Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/018-gates-on-the-web/
├── plan.md              # this file
├── research.md          # Phase 0 output
├── data-model.md         # Phase 1 output
├── contracts/            # Phase 1 output
│   ├── ten-part-brief.md
│   ├── state-version-and-moves.md
│   ├── needs-you.md
│   ├── more-evidence.md
│   └── web-moves-security.md
├── quickstart.md         # Phase 1 output
├── checklists/requirements.md   # from /speckit-clarify
└── tasks.md              # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/
├── durable/src/
│   ├── gate/
│   │   ├── move.ts            # EXTENDED: + state-version refusal check (additive to existing checks)
│   │   ├── documents.ts        # EXTENDED: Move gains `stateVersion`; GateDocData unchanged in shape
│   │   ├── options.ts          # NEW: ONE shared function enumerating available/unavailable moves+reasons — called by both full-brief.ts (display) and move.ts (enforcement), so they can never diverge
│   │   └── evidence.ts         # NEW: the more-evidence request/grant command (additive, costed, policy-bound)
│   ├── walk/
│   │   ├── brief.ts            # UNCHANGED (r14's own admissionBrief/gateBrief stay exactly as they are — raw material)
│   │   └── full-brief.ts       # NEW: assembles the real ten-part brief + computes the live state-version digest
│   ├── services.ts              # EXTENDED: + optional `NeedsApi` port (shaped like `LaneApi`/`WorkersApi`) — durable calls it, `ownerCommand` supplies it (research.md R9)
│   └── record/
│       └── (no new document kind; evidence grants live in a new `kiln.evidence` document, written the same way `kiln.draft`/`kiln.config-blob` already are)
├── contracts/src/
│   ├── events/catalog/
│   │   └── gate.ts             # EXTENDED: + `gate.evidence-requested`, `gate.evidence-granted` entries
│   └── flow/types.ts           # unchanged — `GateDefinition.question` already exists and is reused for "the decision"
├── server/src/
│   ├── session.ts              # EXTENDED: + the header-based secret check for state-changing requests
│   ├── http.ts                 # EXTENDED: route handlers for the two new screens' data + move/evidence endpoints
│   └── read-model.ts           # READ, UNCHANGED: `person.needs`'s "worth knowing" and `workshop.status` (the EXISTING `model.workshop`/`model.factory`, same shape `sse.ts`'s own `serializeModel` already exposes) both read this module's existing fold directly — no new field, no second read of the record
├── cli/src/
│   ├── gate-commands.ts        # EXTENDED: `kiln gate brief` (text), `kiln gate move` unchanged in shape (+ now carries stateVersion)
│   ├── needs-commands.ts       # NEW: `kiln needs` AND `kiln status` (one file — `status` reads `workshop.status`, a DIFFERENT channel op/payload than `needs`'s `person.needs`, never the same data)
│   └── brief-text.ts           # NEW: the one ten-part-brief-as-text renderer, shared by `kiln gate brief` and nothing else (never duplicated per command)
└── web/public/
    └── index.html               # EXTENDED: + the Gate brief (S6) and Needs you (S2) regions/routes, alongside r19's existing three
```

**Structure Decision**: continue r19's structure exactly — one owner process, one web server inside it, one static page serving every in-scope screen as a region (never a client router, WEB-1's own words), one thin CLI layer that only ever talks to the owner's channel. This row's new work is new *modules* inside the existing packages (`walk/full-brief.ts`, `walk/options.ts`, `gate/evidence.ts`, two new CLI command files), never a new package, a new server process, or a second storage layer.

## Complexity Tracking

> No entries: the Constitution Check above found no violation requiring justification.
