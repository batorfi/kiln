# Quickstart: validating Remote Judges

## Prerequisites

- A real workshop (`kiln owner --store <test-store>`), same as any other walkthrough in this program.
- A real credential for at least one vendor: `export ANTHROPIC_API_KEY=<key>` (direct) or
  `export OPENROUTER_API_KEY=<key>` (OpenRouter) — set before starting `kiln owner` (contracts/remote-judges.md).
  Without one, every remote call fails with an ordinary auth error, the same way a missing local Ollama binary
  would fail today — a valid, testable state, not a crash.
- `kiln.config/providers/anthropic-direct.yaml` (`type: anthropic`) and a `models.yaml` entry binding
  `tier: strongest` to it with `providers`/`allowFallbacks: false`/`dataCollection: deny`/`zdr: true`/
  `requireParameters: true` (contracts/remote-judges.md).

## Manual walkthrough — the row's own acceptance steps

1. `kiln check config --config-dir <dir>`. Confirm a `providers`-bearing model entry with all four pinning
   fields passes; remove one field and confirm it is refused by name (FR-002/003, User Story 1 Scenario 1).
2. `kiln check model judge-remote-strongest --store <test-store> --config-dir <dir>`. Confirm a real round trip
   to the PRIMARY pinned provider, and `PASS model ... toolCalling: true` once it succeeds (research.md R5).
3. Bind `architecture-critic`'s tier to `strongest` in `tiers.yaml` and run a feature through its gate. Confirm
   (from the recorded request, step 6 below) the judge's own conversation ran on the pinned remote model and
   provider, never a local one (User Story 1 Scenario 2).
4. Confirm the SAME feature's worker/planner steps ran on whatever local model their own tier already names,
   completely unaffected (User Story 1 Scenario 4).
5. Feed the judge's own `read-file` tool a path outside the diff/spec/design/touched-files/dependents allowance.
   Confirm the read is refused by name, never silently empty, never substituted (User Story 2 Scenario 2).
6. Plant an obvious secret-shaped string in an otherwise in-allowance file and have the judge read it. Confirm
   the read is refused, stating the file is withheld as secret-shaped (User Story 2 Scenario 3).
7. Read back the gate's own brief. Confirm it shows the requested model, served model, provider, and cost for
   that judge's own request (User Story 4 Scenario 1).
8. Configure a small global remote-judge budget below the cost of one real request; run a second judged gate.
   Confirm the next judged step pauses and Needs You names the budget and the amount reached — then raise the
   ceiling and confirm it resumes (User Story 3 Scenarios 1-2).
9. Point the pinned provider at an unreachable endpoint (or revoke the credential) and run a judged gate.
   Confirm the step fails this attempt, naming the judge and the reason, with no fallback to any other model or
   provider (User Story 3 Scenario 3).
10. (Simulated) force a response whose `responseModel` differs from the model requested. Confirm a
    `judge-served-model-mismatch` broken-guarantee signal is raised and that response's own verdict is never
    used to settle the gate (User Story 4 Scenarios 2-3).

## Automated check

```sh
cd kiln
node --experimental-strip-types --test packages/record/tests/config-schema.test.ts
node --experimental-strip-types --test packages/cli/tests/model-check.test.ts
node --experimental-strip-types --test packages/workers/tests/conversation.test.ts
node --experimental-strip-types --test packages/server/tests/broken-guarantee.test.ts
```

Expected: the extended `config-schema.test.ts` confirms a remote-pinned model entry's own validation (every
required field, the OpenRouter/`anthropic-messages` refusal, the judge-only locality exception, and the refusal
for a non-judge role). `model-check.test.ts` confirms a real (or faked-provider) remote round trip records the
same `model.checked` shape a local probe already does. `conversation.test.ts` confirms the judge-context
allowlist/secret-withholding on `read-file`, the served-model mismatch detection, and the unchanged behavior of
every local role. `broken-guarantee.test.ts` confirms the new `judge-served-model-mismatch` condition is raised
and recorded exactly like every other condition in the union.

## Out of scope — do not expect these to exist

- A per-factory "profile" field or a Roadmap-gate step choosing one (row r33's own scope, spec.md
  Clarifications).
- Real OS-keychain credential storage (research.md R4) — credentials come from the vendor's own fixed
  environment variable.
- Fallback to a genuinely different model for any role, or any router-chosen model (FR-052).
- Pinning, egress-allowlisting, budget, or served-model enforcement for a worker, planner, keeper, or researcher
  role, even one an Operator has explicitly bound remote (FR-053).
- A per-provider or per-judge-role budget — there is exactly one, global ceiling (spec.md Clarifications).
