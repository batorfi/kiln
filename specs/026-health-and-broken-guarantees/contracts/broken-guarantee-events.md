# Contract: broken-guarantee signals and events (OBS-5)

## The five conditions, and what actually detects each one (research.md R5)

| # | Condition (FR-010) | Detected by | New code this row adds |
|---|---|---|---|
| 1 | Gate settled without a committed move | `record/src/streams.ts`'s existing `checkStream`, `stream-silent-approval` fault | a live call against a running factory's committed events (not just offline/`kiln check record`) |
| 2 | Judge step off the strongest model | `lane/src/lane-task.ts`'s existing `bindAll`/`judgeUnitsBoundStrongest` throw | catching the existing throw and turning it into a signal + event, instead of only propagating as an error |
| 3 | Disallowed egress reached | the existing `policy` `Services` port (BRIEF-6/HITL-3) | wiring a signal to this port now, even though `durable/src/gate/evidence.ts` confirms no path reaches it yet — dormant, honest, ready for whenever one does |
| 4 | Non-identical projection rebuild | NEW: live rebuild-and-diff, modeled on `record/src/replay.ts`'s own byte-identical comparison | the only genuinely new detector this row writes |
| 5 | Two store owners | `durable/src/owner-lock.ts`'s existing `StoreOwned` refusal | catching the existing refusal at both call sites (`factory.ts`, `server/supervisor.ts`) and turning it into a signal + event |

## Invariants (every condition, no exceptions)

- **FR-011**: severity is always `critical`; `kiln.config/health.yaml`'s own schema validation (research.md R8)
  REFUSES a hand-edited attempt to configure it down — this is checked at config-read time, not left to the
  watcher to ignore a lower value it was handed.
- **FR-012**: `state` can reach `acknowledged`, never `snoozed` — enforced at the SAME boundary every other
  snooze request passes through (contracts/health-signals.md's lifecycle), by checking `brokenGuarantee` first.
- **FR-013**: committed via `appendEvent` (data-model.md §4), which has no deletion path — permanent by
  construction, not by a retention exemption that research.md R9's pruning query has to remember to skip.
- **FR-014**: the signal's own `directorAction` field (data-model.md §1) is populated from whatever `health?.
  shouldHold` (research.md R4) actually did, attributed to the director's OWN rule name — a signal never claims an
  action Health itself took, because Health never takes one (FR-008).

## The fail-closed stop itself

`durable/src/tasks/row.ts` (the only caller of `walk.ts`'s phase functions — research.md R4) calls the injected
`health.shouldHold(feature)` before dispatching the NEXT phase, never mid-phase: a step already running is never
aborted, only the step boundary after it is held. This matches `health.md`'s own "Health does not act; the
director's own fail-closed checks do" — the check lives where `durable` already dispatches steps, Health only
supplies the signal data the check consults.
