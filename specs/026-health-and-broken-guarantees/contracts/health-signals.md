# Contract: signals (OBS-3)

Governs every surface that reads or acts on a signal: `kiln health` (contracts/kiln-health-cli.md), a future web
screen (not built this row), and the pause-only director rule (contracts/broken-guarantee-events.md shares its
enforcement hook).

## Anatomy (FR-002)

Every signal, at every surface, MUST show all ten parts, with any undeterminable part honestly absent rather than
guessed (Edge Cases):

1. Headline
2. Subject
3. Severity (`critical` | `warning` | `info`)
4. Since (first-raise time) + recurrence count
5. Why it matters
6. Evidence
7. Likely cause (labelled a guess, may be absent)
8. What a person could do (may be absent)
9. What the director already did, by which rule (present only when something acted)
10. What clears it

Backed by `data-model.md` §1's `health_signal` row — every field above maps 1:1 to a column; a surface renders
the row, it never recomputes or re-derives any of these ten parts itself.

## Lifecycle

```text
          new evidence of the
          SAME conditionKey            clearing condition holds
raised ───────────────────────► updated ───────────────────────► resolved
  │                                │
  │ person acknowledges            │ person acknowledges
  ▼                                ▼
acknowledged (stays visible, marked seen, no repeat notification beyond
              one digest line/day while it persists — FR-026)
  │
  │ person snoozes (warning only — FR-007/FR-012)
  ▼
snoozed (quiet until snoozedUntil, then re-evaluated as if newly raised)
```

A `brokenGuarantee: true` signal (data-model.md §1) skips the snoozed branch entirely — attempting it is refused
(Acceptance Scenario US2.5), not silently ignored.

## De-duplication (FR-006)

Two observations of the SAME `(domain, conditionKey, subject)` within the signal's own open lifetime (raised
through resolved) MUST update the one existing row, never create a second. A `conditionKey` that resolves and
later re-raises is a NEW lifecycle on the SAME row, with `since` preserved and `recurrenceCount` incremented —
never a fresh `since`.

## Baseline-relative firing (FR-004/FR-005)

A signal MUST NOT fire against a fixed constant while `data-model.md` §2's `sampleCount` is below the
"still learning" threshold (research.md R6) for that `(domain, conditionKey)` on THIS host. Once learned, it
fires when the new observation is more than the configured deviation (research.md R6 default: 3 standard
deviations) from the running mean — never against another host's baseline (FR-031; structurally impossible,
research.md R2).
