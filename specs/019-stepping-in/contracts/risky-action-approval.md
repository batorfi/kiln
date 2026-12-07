# Contract: a risky tool call waits for a person

Covers FR-013–018, HITL-2, constitution V. See research.md R5; data-model.md §4.

## Declaring a tool risky

`contracts/tools.ts`'s `ToolMetaDecl` gains `risky: boolean`, declared once per tool name (Clarifications: whole-tool, never per-call) — read the same way `replaySafe` already is, by `workers/config-roster.ts`'s own tool resolution and by `conversation.ts`'s own execution step.

## Pausing

When `runTurn`'s tool-execution step reaches a call whose declared tool is `risky: true`, and no `kiln.risky-decision` document exists yet for this exact `(unit, callId)` pair:

1. It registers a slot keyed by `(unit, callId)` — the same `Slot`/`SlotRequest` register-wait-deliver idiom `gate/tasks.ts`'s `kiln.decision` task already uses for a gate's own move.
2. It returns `turn.kind: "awaiting-approval"` (never `"continue"` or `"done"`) naming the proposed call.
3. `unit.ts`'s `work()` phase commits a checkpoint of that shape and the unit task becomes `waiting` on the slot — exactly as a gate becomes `waiting` on its own decision step. No timer; nothing settles it but a delivered decision (constitution V).

## Deciding

A command `decideRisky(s, unitId, callId, { decision, decidedBy })`:

1. Refused `"unknown-call"` if no slot is registered for `(unitId, callId)` (already decided, or never paused there).
2. Otherwise: one commit writes the `kiln.risky-decision` document (`tool`, `decidedBy`, `decision`, `decidedAt`) and appends a `tool_approval.decided` event — its own distinct record entry, never a gate move, and incapable of settling any gate (FR-017).
3. Delivers the decision to the registered slot, waking the unit's next invocation.

## Resuming

On delivery, the unit's next invocation reads the decision:
- `"allow"`: the call executes exactly as the model proposed it (no argument is altered); its result is committed as any ordinary tool result already is.
- `"refuse"`: the call never executes; a tool-result entry is committed telling the model plainly that it was refused — never telling it the call ran.

## Remembered across restarts and replays

The `kiln.risky-decision` document is the one and only source of truth for this `(unit, callId)` pair. A restart finds the unit still `waiting` on its slot (re-registered on resume, the same way a gate's own decision step re-registers) — never auto-allowed, never auto-refused (FR-016). A later replay reaching the identical call again (e.g. after a crash re-runs an already-decided step) finds the decision document already populated and reuses it without pausing a second time (FR-015).
