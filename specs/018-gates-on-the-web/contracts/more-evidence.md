# Contract: request more evidence

Covers FR-015–018 (BRIEF-6). See research.md R6; data-model.md §4.

## No recommendation, ever (FR-015/016)

No part of `contracts/ten-part-brief.md`'s assembled object recommends or pre-selects a move — there is no field for one, in any part, at any gate. KILN's own opinion about a gate, when a person explicitly asks for it, is a *separate* call (not part of `assembleBrief()`'s own output), returned as `{ kind: "planner-opinion", text, askedAt }` and rendered, wherever it's shown, under its own clearly labelled heading — never merged into `evidence`.

## Requesting evidence: additive, costed, policy-bound

1. **Cost shown first.** Before anything commits, the caller can ask what a grant would cost (`estimatedUnits`, the model it would run on) for this gate's own evidence-gathering unit kind — a static, named lookup (per gate kind), not a live probe.
2. **The policy/budget check** (research.md R6), run before the commit:
   - the model named is one `kiln.config/tiers.yaml`/`models.yaml` allow for this gate's judge role;
   - this gate's existing grant count is under its named cap;
   - no step of granting it requires network egress the factory's policy disallows (constitution VIII: egress is a configured, recorded, policy-checked choice — a request that would need it and isn't allowed is refused here, not attempted and failed later).
3. **On refusal**: `refused("invalid-move", { detail: "<one of: budget cap reached | model not allowed by policy | egress required but not permitted>" })` — a **named policy stop**, visible to the person making the request, never a silent skip, downgrade, or "ran anyway" (FR-018).
4. **On success**: one `kiln.evidence` grant is appended (never replacing or hiding an earlier one, FR-017); `gate.evidence-requested` then `gate.evidence-granted` commit; the new judge/worker unit runs through the *same* lane-acquire/turn machinery an ordinary walk step already uses.

## Additive means additive

A grant's result, once it lands, is added to the `evidence` part of every later rendering of this gate's brief *alongside* what was already there — the prior verdict stays exactly as it was, word for word; nothing is ever marked superseded or removed (FR-017, User Story 6 Acceptance Scenario 3).

## A gate kind with nothing to gather

Not every gate kind has an evidence-gathering unit defined (spec Edge Cases). Where none exists, `otherActions.requestEvidence` reports `{ available: false, why: "no evidence-gathering unit exists for this gate kind" }` — a request made anyway is refused the same way (`invalid-move`, same detail), never silently accepted and then nothing happens.
