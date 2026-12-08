# Contract: arming, auto-crossing, and ending a delegation

Covers FR-001–008, GATE-4. See research.md R1–R3; data-model.md §1–2.

## Arming

A command `armDelegation(s, feature, { armedBy, mergeIncluded })` is refused, by name, unless:
1. `armedBy` is the SAME actor who just committed the approve move at this feature's Specification gate (`3-spec`) — read from the record, never trusted from the caller.
2. No `kiln.delegation` document already exists (armed-once-per-feature) for this feature.

On success: one commit writes the `kiln.delegation` document and appends `delegation.armed` (already reserved in the catalog, unused until now) naming `armedBy`, `armedAt`, `mergeIncluded`.

## The auto-crossing check (inside `walk.ts`'s `open()`)

Immediately after a gate opens (`walk.gate-opened`), before the walk commits its `"decide"` checkpoint:

1. Read the feature's `kiln.delegation` document. Absent, or `endedAt` already set: do nothing further — proceed exactly as today.
2. Is the just-opened gate's own `delegable` value (from the flow definition) `"never"`? Or `"explicit"` and `mergeIncluded` is not `true`? Then do nothing further.
3. Is the gate judged (`def.judge` is `"code-reviewer"` or `"verifier"`)? If so, read this round's real `Verdict` (data-model.md §2); a missing verdict (the judge unit has not finished, or was scripted with no real binding) means NOT YET CLEAN — do nothing further this time; a LATER open of a later gate may still find a delegation that has simply not yet been exercised against a judged gate, since the walk only reaches `open()` once the round's own units (including the judge) have already settled.
4. **Clean** (`verdict === "approve"`, or no judge at all): submit, through the exact same `submitMove` the gate's own real move intake already uses, `{ kind: "approve", briefRef: <this round's own>, stateVersion: <computed fresh, same transaction window>, decidedBy: "delegation:<feature>" }`. The walk's existing `"decide"` phase picks this up exactly as it would a person's own move — no new consumer, no second settlement path.
5. **Objecting** (`verdict === "objection"`): write the delegation's own end — `endedAt`, `endedReason: "objection"`, `endedBy: <gate key>` — in the SAME commit the gate's open-phase processing already makes; do not submit any move. The gate waits for a person exactly as if no delegation had ever existed.

## Disarming

A command `disarmDelegation(s, feature, { by })` is refused unless an ACTIVE delegation (armed, not yet ended) exists for the feature. On success: one commit writes `endedAt`, `endedReason: "disarmed"`, `endedBy: by`, and appends a new `delegation.ended` event (reason named in its data) — the same shape the objection-caused end already writes, distinguished only by `reason`.

A disarm racing an objection at the SAME currently-open gate: whichever commit actually lands first wins (the document's own idempotent, keyed-command discipline — the same first-commit-wins guarantee every durable command already has); the other finds the document already ended and is told so, never overwriting it.

## What never happens

- No arming request can ever name the Roadmap gate (`gate0`'s own `delegable: "never"` already makes this structurally impossible — FR-007, constitution VI).
- An auto-approved move is never written with a person's own actor id — `decidedBy: "delegation:<feature>"` is a distinct, closed-set-shaped actor kind (`contracts/events/grammar.ts`'s `isActor`), never confusable with `<name>@<token>`.
- Once a gate under delegation is left waiting (an objection, or a disarm), no LATER gate in that same delegation's scope is ever auto-crossed — `open()`'s own check (step 1 above) finds `endedAt` set and does nothing further, for every subsequent gate of this feature.
