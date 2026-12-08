# Contract: steering a running work step

Covers FR-009–012, HITL-1, constitution I. See research.md R4; data-model.md §3.

## Sending a steering message

A command `steer(s, unitId, { text, by })`:

1. Reads the unit's own task record. Not found, or status not `running`: refused `"not-running"` (FR-012) — before any write.
2. Reads the unit's own `role` (recorded on the task's input, the same field `work()` already reads). If that role is one of the flow's declared judge roles (`contracts/roles.ts`'s `isJudge`, generalized to this row's two structured-verdict roles and every other judge the flow ever names): refused `"judge-unsteerable"` (FR-010) — before any write, by name, never a silent no-op.
3. Otherwise: one commit appends `{ text, by, at: now() }` to the unit's `kiln.steer` queue and appends a `unit.steered` event naming `by` (constitution VII: recorded under the person's name, its own distinct entry).

## Consuming a steering message

`runTurn`'s own invocation, each time it is about to resume the model conversation (never mid-tool-call), reads the unit's `kiln.steer` queue. If non-empty, it pops exactly the OLDEST entry and prepends it to the conversation as an ordinary user-turn message, before the model's own next response — the model sees it exactly as it would a live person's own interjection. The step's prior, already-committed progress (its checkpoint) is untouched; only the NEXT round's input differs.

## What never happens

- A steering message is never delivered to a judge's running conversation — the refusal in step 2 above happens BEFORE any write, so there is never a window where a queued message could reach a judge even transiently.
- A steering message aimed at a step that finishes (settles, fails, or aborts) in the race between being queued and being consumed is never silently dropped with no record: the queue is read only by that SAME unit's own next invocation; if the unit has already reached a terminal state by then, the queued entry is simply never consumed (the unit never invokes `runTurn` again) — this is reported back to the sender as the SAME `"not-running"` refusal would have been, checked again before delivery in the rare window a message was accepted just before the unit settled.
