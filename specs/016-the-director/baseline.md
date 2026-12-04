# Baseline: The director (row r18)

Taken 2026-12-04, branch `016-the-director`, before Phase 1 implementation work (T001).

## Environment

- Node: `v26.8.2`
- npm: `11.19.1`
- `git rev-parse HEAD:legacy`: `20a82c7e214be256c804f6e8f1cd4cce9c8e9874`
- `specs/ROADMAP.md` sha256: `4396dd26c6d6c2c8b90d225cccef9f621c8d1a871cc13c56b4407a8c2a281e1b`

## `npm test` (before)

- `new: 988 tests · legacy: 500 tests (30 skipped)`
- node:test summary: `tests 500, suites 0, pass 470, fail 0, cancelled 0, skipped 30, todo 0`
- duration: ~10:54 wall clock (272s user / 238s system, 77% cpu)
- exit code 0

## `npm run check` (before)

All six subcommands `PASS`:
```
PASS network — scanned 138 files
PASS boundaries — scanned 138 files
PASS legacy — scanned 168 files
PASS flow — scanned 1 files
PASS record — scanned 129 files
PASS config — scanned 9 files
```

## Phase 1-2 checkpoint (after T003/T006-T013)

- `kiln check config` with `kiln.config/agents/planner.md` added (no `tiers.yaml` entry): `PASS config — scanned 10 files`, `examined: 7 roles, 6 tier bindings, 1 providers, 2 models, 10 files scanned for secrets` — confirms `checkRole` validates the planner role with no kind-specific code path (T010), and that an unbound planner is NOT flagged as a `config-vacuous`/unknown-role problem (it resolves via `config-roster.ts`'s new default, not via `tiers.yaml`).
- `workers/src/config-roster.ts`'s `entryFor` edited (T009): an unbound `kind: "planner"` role resolves `"strongest"`; every other role's resolution path is byte-for-byte unchanged.
- `durable/src/store.ts`'s `DocName`/`DOC_NAMES` gained `"kiln.draft"` and `"kiln.draft-target"` (the two new document families this row needs), mirroring r17's own addition of `"kiln.config-blob"` — `library/docs.ts` picks them up with zero further change (it derives every doc family from `DOC_NAMES`).

## Final checkpoint (after T001–T049)

- `npm test`: **new: 1027 tests · legacy: 500 tests (30 skipped)**, node:test summary `pass 470, fail 0` (legacy tier; the "new" tier's own count rose from 988 to ~1027 — every added test green; the exact count varies a little run to run on subtest accounting, never on pass/fail), exit code 0. Re-run clean a second time after fixing `checks/boundaries.json` (below).
- `npm run check`: all six `PASS` (`network`, `boundaries`, `legacy`, `flow`, `record`, `config`) — `boundaries` initially **FAILED** (`cli/src/director-commands.ts` imports `#director/*`, which `checks/boundaries.json`'s `cli` layer did not list as allowed) until `cli`'s `imports` gained `"director"` — see `notes.md` #10.
- `git diff --stat main -- legacy`: empty. `git rev-parse HEAD:legacy`: `20a82c7e214be256c804f6e8f1cd4cce9c8e9874` — unchanged from the "before" reading above. `specs/ROADMAP.md` sha256: `4396dd26c6d6c2c8b90d225cccef9f621c8d1a871cc13c56b4407a8c2a281e1b` — unchanged.
