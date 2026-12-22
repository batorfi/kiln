# Contract: Team-space files and `kiln team *` surface (TEAM-4, TEAM-5, HITL-4)

Extends `specs/032-team-space-part-1/contracts/team-space-part-1.md`'s own conventions (`kiln team <sub>`
dispatch via `cli-flags.ts`'s `flags()`, positionals peeled before flags, every event committed to the SAME
host-level `events.jsonl`). Every new subcommand below follows `team-commands.ts`'s own existing shape exactly:
positional(s) first, `--by <actor>` always required, `--path`/`--host-dir`/`--config-dir` always optional with
the same defaults.

## Claims (FR-001 - FR-007, research.md R1/R1a/R1b)

```text
kiln team claim make <team-roadmap-item-id> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team claim refine <claimId> --paths <comma-separated-globs> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team claim release <claimId> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team claim list [--by <actor>] [--path <dir>]   # read-only; also what team-space-screen.ts calls in-process
```

- `make`: refuses with a named "already claimed" message when any OTHER workshop already holds an exclusive
  claim on an identical `itemId` (duplicate-adoption case only — path overlap is checked at `refine`, since
  `make` carries no paths yet, FR-001). Writes `claims/<claimId>.json`, commits `team.claim-made`.
- `refine`: resolves each named path against every OTHER workshop's current claims (`overlapsWith`, live);
  when any intersect a path this team's own rules name protected AND that claim is itself not expired, refuses
  by name (FR-005) rather than writing. Otherwise writes the refined file, commits `team.claim-refined`, and —
  if an overlap exists but is merely advisory — still succeeds, additionally committing `team.overlap-detected`.
- `release`: writes `releasedAt`, commits `team.claim-released`. Called automatically at feature merge/stop by
  the same gate-settling commit path that already triggers other side effects there (resolved precisely at
  `/speckit-tasks` time), never only by hand.
- Renewal has no subcommand of its own — `kiln team publish` (existing) now also renews every active claim this
  workshop owns before computing pending files (R1a); no `team.claim-renewed` event exists, since a renewal is
  observationally identical to the claim file's own `renewedAt` simply being current, read live.
- `team.claim-expired` is committed lazily, by whichever of `make`/`refine`/`list`/a gate brief's own evidence
  assembly is the FIRST to observe (live) that a previously-unexpired claim has now crossed its own threshold —
  guarded by a small idempotency check (the claim's own file is not rewritten merely to flag this; the event's
  own commit is itself the durable record that this observation has already been made once).

## Requests: opinion, required review, delegated decider (FR-020 - FR-023, FR-025, FR-026, research.md R5/R6)

```text
kiln team request send --kind <opinion|required-review|delegated-decider> --to <memberId> --feature <id> \
    [--gate <gateId>] [--scope gate|feature] [--expires <ISO>] --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team request respond <requestId> --decision <opinion-text|approve|decline> --by <actor> [--path <dir>]
kiln team request revoke <requestId> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team request list [--feature <id>] [--by <actor>] [--path <dir>]
```

- `send`: writes `requests/<id>.json`, commits `team.request-sent` (by the sender's own host) — the RECEIVING
  workshop's own next `kiln team subscribe` verifies the signature and commits `team.request-received` on ITS
  OWN host (the SAME two-sided recording discipline `team.roadmap-changed`/`team.rules-changed` already use).
- `respond`: writes `requests/<id>.response.json`, commits `team.response-signed`. For `kind: "required-review"`
  with `decision: "approve"`, this is ALSO what satisfies that rule in the asking feature's own Merge-gate brief
  — no separate "satisfy a required review" command exists.
- `revoke`: only the ORIGINAL `from` workshop may call this, only before a `response.json` exists (FR-026);
  writes `revokedAt` on the request file itself and commits `team.request-revoked`.
- An `opinion` request with no response after 3 quiet days is shown stale, after 7 expired — both computed live
  by every reader (R1a's own pattern); the FIRST such reader past the 7-day mark commits `team.request-expired`,
  the same lazy, idempotent-by-event-presence discipline claims use.

## Hand-over (HITL-4, research.md R5)

```text
kiln team hand-over <gateId> --to <actor> --by <actor> [--host-dir <dir>] [--config-dir <dir>]   # in-workshop
kiln team request send --kind hand-over --to <memberId> --gate <gateId> --by <actor> ...          # cross-workshop
```

- In-workshop: `--to` MUST already hold a role on this workshop's own roster that the waiting gate needs
  (`roleFor`, R3/R4) — refused, by name, otherwise (FR-024). Writes a small, LOCAL (never team-space, never
  signed) record and commits a WORKSHOP-local event naming who handed the wait and to whom (the exact event
  name is resolved at `/speckit-tasks` time against the existing gate-event catalog, reusing it rather than
  adding a second one if an existing gate event already fits).
- Cross-workshop: the SAME `request send --kind hand-over` surface as any other request — the named teammate's
  own `respond --decision approve` is what makes their later gate-settling move actually count (wired through
  `move.ts`'s own `roleFor` check, R4, treating an accepted hand-over grant the same way a roster entry is
  treated for the span the grant covers).
- A one-person workshop with no team space joined, and with no second roster entry, sees neither form offered
  at all (FR-024, SC-007) — the CLI itself refuses with a named "no one to hand this to" message rather than
  silently accepting a `--to` nobody can honor.

## Roster (PPL-1, research.md R3/R4) — not a team-space file; lives in `kiln.config/workshop.yaml`

```text
kiln roster show [--config-dir <dir>]
kiln roster grant <person> --role <Decider|Operator|Curator|Observer|Auditor> --by <actor> [--config-dir <dir>]
kiln roster revoke <person> --role <...> --by <actor> [--config-dir <dir>]
```

New top-level `kiln roster` command group (not `kiln team roster`, since a roster exists for every workshop
whether or not a team space is ever joined, FR-013) — `grant`/`revoke` each call `canEditRoster` (R3) first and
refuse, by name, otherwise (FR-015); on success, write the updated `roster` array to `workshop.yaml` and commit
`roster.edited`; on refusal, commit `roster.action-refused` naming `action: "roster-edit"`.

## Required-review team rule (TEAM-6, research.md R6) — proposed exactly like a protected-path rule

```text
kiln team rules propose --file <path-to-json> --by <actor>   # unchanged subcommand; --file's own content may
                                                                 # now be `{kind: "required-review", paths, reviewer?}`
                                                                 # alongside the existing protected-path shape
```

No new subcommand — `TeamRule`'s own `kind` union simply grows (data-model.md §2); `rules propose`/`vote` are
already kind-agnostic (they read/write `RulesHead.rules` as an opaque array).
