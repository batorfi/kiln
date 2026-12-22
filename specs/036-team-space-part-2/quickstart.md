# Quickstart: Team space, part 2

Validates each user story independently, against two workshops already subscribed to the same team space (r38's
own `kiln team init`/`join` — see `specs/032-team-space-part-1/quickstart.md` for that setup). Prerequisites
below assume that starting point; nothing here repeats r38's own setup.

## US1 — Claims and protected paths

```sh
kiln roadmap adopt <team-item-id> --store <workshop-A-store> --by alice   # existing, unchanged
kiln team claim make <team-item-id> --by alice                             # expect: team.claim-made
kiln team claim refine <claimId> --paths "services/billing/**" --by alice  # expect: team.claim-refined
```

Expected: `kiln team claim list` on workshop B shows the claim; a second workshop's own Roadmap/Work-plan brief
names the overlap when its own candidate feature touches the same path. With the team's own rules naming
`services/billing/**` protected, workshop B's own attempt to name that same path in ITS OWN work plan is
refused, by name, citing workshop A's claim (FR-005).

## US2 — PPL-1 roster

```sh
kiln roster show                                            # before: single owner, every role
kiln gate move --gate gate0 --feature <f> --move approve --by someone-else   # expect: refused, not-authorized
kiln roster grant someone-else --role Decider --by <owner>   # expect: roster.edited
kiln gate move --gate gate0 --feature <f> --move approve --by someone-else   # expect: now succeeds
kiln roster grant another --role Decider --by someone-else   # anyone now-Decider may also grant further roles
```

Expected: the FIRST move attempt is refused by name before any roster entry exists for `someone-else`; after
the grant, the identical move succeeds. A workshop that never joins a team space and never edits its roster
behaves exactly as before this row (SC-004's own "0 effect" half).

## US3 — Asking a teammate, and handing over a decision

```sh
kiln team request send --kind opinion --to bob --feature <f> --gate gate3 --by alice
kiln team subscribe --by bob                                 # expect: team.request-received
kiln team request respond <requestId> --decision "looks fine" --by bob
kiln team subscribe --by alice                                # expect: team.response-signed visible in <f>'s brief, settles nothing
```

Required review: propose a `required-review` rule (`kiln team rules propose --file rule.json --by alice`),
vote it in, then confirm `<f>`'s own Merge-gate brief names it outstanding until a matching
`request respond --decision approve` lands.

Hand-over: `kiln team hand-over gate3 --to someone-else --by alice` (in-workshop, immediate, no grant needed
once `someone-else` is on the roster) vs. `kiln team request send --kind hand-over --to bob --gate gate3 --by
alice` (cross-workshop, needs bob's own `respond --decision approve` before bob's own later move counts).
Opinion-expiry: leave a request unanswered past 7 days (or move the clock in a test) and confirm it shows
expired, then `respond` anyway and confirm the late answer is shown, attributed, as late. Revocation:
`kiln team request revoke <requestId> --by alice` before any response exists, and confirm the grant ends
immediately and a response attempted afterward by the delegate is refused.

## US4 — The team-aware Merge gate

With a required-review rule and at least one required check configured on the real (or test) code host, run a
feature through to its own Merge gate and confirm the brief names each outstanding condition, resolves once
satisfied, and shows the feature's own real merge-queue position when the host has one — base drift (`evidence.
rebase`) is shown exactly as it already was before this row (FR-033).

## US5 — Team knowledge

```sh
# write and publish a page to knowledge/ (the team space's own reserved dir), then on another workshop:
kiln roadmap adopt <next-item> --store <workshop-B-store> --by bob   # gate0 admission pins team/
```

Expected: the published page appears, read-only, under that factory vault's own `team/` subdirectory.

## US6 — Screens

Open S10 (Team space) and S18 (People) against a workshop with at least one other member, one claim, one
pending proposal, and one asked-for opinion; confirm every region shows real state, and that admitting a new
member or making a new claim is reflected on a refresh.
