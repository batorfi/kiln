# Quickstart: validating Models Beyond The Machine

## Prerequisites

- A real workshop (`kiln owner --store <test-store>`), same as any other walkthrough in this program.
- r45's own remote-judge config already in place (`providers/anthropic-direct.yaml`, a `strongest`-tier model
  entry with `providers`/pinning) — this row builds on it, never replaces it.
- A second provider declared with `locality: private` and a complete `data_handling` block, for the
  private-locality and cross-family scenarios below (contracts/models-beyond-the-machine.md).
- `kiln.config/factories/<test-factory>.yaml` with `profile: hybrid`, an `egress.rules` list, a small
  `budget.factoryUsd`/`budget.rows`, and a `tierOverrides` entry binding a judge cross-family.

## Manual walkthrough — the row's own acceptance steps

1. `kiln check config --config-dir <dir>`. Confirm a provider missing `locality`, or declaring `private`/`remote`
   with an incomplete `data_handling`, is refused by name (User Story 1 Scenarios 1/4, data-model.md §1).
2. `kiln check model <private-model-id>`. Confirm the same real round trip discipline a local/remote probe
   already uses, now for a `private` provider (User Story 1 Scenario 2).
3. With the test factory's `profile` absent (default `local-only`), confirm `kiln check config` refuses ANY
   role — including a judge — bound to a `private`/`remote` model (User Story 2 Scenario 1, data-model.md §6).
4. Set `profile: hybrid` and bind a `worker` role to the private model via `tierOverrides`. Run a feature through
   it and confirm the worker's own step actually ran on that model/provider, recorded in a `model.request-settled`
   event (User Story 3 Scenario 1, data-model.md §8).
5. Bind a judge cross-family via `egress.crossFamilyJudging` + `tierOverrides`; confirm the binding is accepted.
   Rebind it to the SAME family as its author role and confirm `kiln check config` refuses it by name
   (User Story 3 Scenario 2, contracts "Cross-family judging").
6. Add an `allow: false` egress rule for a path pattern; have a role's step attempt to send content matching it.
   Confirm the request is blocked, named, with an `egress.blocked` signal raised — never a trimmed send
   (User Story 4 Scenario 2).
7. Confirm a remote-bound judge's OWN narrower default allowance (diff/spec/design/touched files/dependents)
   still refuses a read outside it, even though the factory's own broader `egress.rules` would otherwise allow
   that category (User Story 4 Scenario 5, data-model.md §7).
8. Configure `budget.rows: { <row>: 1.00 }` below the cost of one request; run two steps against that row.
   Confirm the SECOND pauses, names the row and the amount, and survives a restart of `kiln owner` in between
   (User Story 5 Scenario 1, data-model.md §9).
9. Add `fallbacks: { <work-role>: <other-tier> }` to `tiers.yaml`; make the primary unreachable. Confirm the
   fallback fires once, is recorded in a `model.fallback` event, and that adding an equivalent entry for a judge
   role is refused outright by `kiln check config` (User Story 5 Scenarios 3-4, data-model.md §10).
10. Read "Needs you". Confirm the reached budget (step 8) and the blocked egress (step 6) both appear as named,
    attributed entries — not only in `kiln health` (User Story 5 Scenario 5, data-model.md §11).
11. `GET /models-and-policy`. Confirm every region (where things run, roles and models, budgets and spend, the
    catalog, the changes log) reflects steps 3-10 above, not the screen's own former static fixture
    (User Story 6 Scenario 1). `POST /factory/budget` raising the row ceiling from step 8; confirm it resumes
    and the change appears in the changes log (User Story 6 Scenario 3).

## Automated check

```sh
cd kiln
node --experimental-strip-types --test packages/record/tests/config-schema.test.ts
node --experimental-strip-types --test packages/record/tests/config-check.test.ts
node --experimental-strip-types --test packages/workers/tests/conversation.test.ts
node --experimental-strip-types --test packages/server/tests/needs.test.ts
node --experimental-strip-types --test packages/server/tests/health/pause-rules.test.ts
node --experimental-strip-types --test packages/cli/tests/gate-commands.test.ts
```

Expected: the extended config-schema/config-check suites confirm the new `locality`/`credentials`/
`dataHandling`/`factories/<name>.yaml`/`policies/*.yaml`/`fallbacks` validation (every refusal named in
data-model.md §1/§3/§4/§5). `conversation.test.ts` confirms per-role routing under a `hybrid` profile, the
general egress check running alongside a judge's own unchanged default, and fallback dispatch excluding judges
by construction. `needs.test.ts` confirms the new Needs You fold. `pause-rules.test.ts` confirms the durable,
per-factory-and-per-row budget projection. `gate-commands.test.ts` confirms the new S9 read/write routes refuse
exactly what a direct config edit would refuse.

## Out of scope — do not expect these to exist

- No real, native OS-keychain resolution — a `keychain:<name>` locator is accepted and checked, never resolved
  to a live credential (FR-071).
- No host-level "is Ollama's cloud feature toggle off" check — r28's own, later, separate deliverable (FR-092).
- No Insights screen (S16) or model-versus-model recommendation surface (FR-093).
- No change to r45's own same-model, multi-provider pinning shape (`models.yaml`'s `providers` field) — this
  row's `tiers.yaml` `fallbacks` map is a genuinely different mechanism, for a genuinely different model.
- No weakening of any judge guarantee r45 already built — pinned-only routing, no fallback, judge-context
  egress, served-model-mismatch all continue exactly as they already run today (FR-090).
