# Contract: people and roles for a single user (PPL-1, FR-020-025)

## Entirely factory-local; no dependency on the registry or supervisor (research.md R7)

`kiln.config/people.yaml` (data-model.md §3), read by `record/src/config/read.ts`'s extended `readConfig(dir)` the
SAME way `tiers.yaml` already is, independently by EACH factory — a standalone factory with no workshop supervisor
running and no registration ever attempted still gets real role-checking the moment this file exists in its own
`kiln.config/`. Absent entirely: every check below is skipped, unconditionally (FR-025) — today's exact
attribution-only behaviour.

## Where each check lands (research.md R8)

| Action | Role required | Existing entry point |
|---|---|---|
| A gate move (`gate.move`) | Decider | `gate/move.ts`'s `submitMove` |
| Arm/disarm the unattended tail (`delegation.arm`/`disarm`) | Operator | `gate/delegation.ts` |
| Revert a wiki change, resolve a wiki finding | Curator | r23's own wiki-command handlers (unchanged otherwise) |

Each reads `Services.people` (data-model.md §4's sibling field, the SAME "plain path, not a port" shape
`configDir` already is) and, when it is set, refuses with `refused("not-authorized", { detail: ... })`
(data-model.md §4) unless the action's own `by`/actor string is listed in `people` holding the required role.

## One person, several roles (FR-024)

`people.yaml` lists one actor against an ARRAY of roles (data-model.md §3) — `human@batorfi` holding
`[decider, operator, curator]` passes every one of the three checks above under that same, single actor string;
every move/arm/revert it makes is still recorded under `human@batorfi` exactly as today, with no new "acting as"
field — the role checked is implied by WHICH action was attempted, never stored as a separate fact alongside it.

## Unconfigured stays unconditionally open (FR-025)

No `people.yaml` → `ParsedConfig.people` is `undefined` → `Services.people` is `undefined` → every check above is
skipped before it reads anything — not "every actor passes a trivially-true check," but the check never runs at
all, the same "absent means off" discipline `Services.needs`/`Services.policy` (both existing, optional ports)
already use elsewhere in this exact file.
