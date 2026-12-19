# Quickstart: validating Team Space, Part 1

## Prerequisites

- Two real workshops (`kiln owner --store <test-store>`), each its own `kiln.config/` — the `factories-anywhere.md`
  "personal workshops on their own machines" topology this row targets, not the shared-workshop one (r25/r37).
- A system `git` binary reachable from both workshops' own processes (research.md R2) — no network server of any
  kind is required; a local filesystem path for the team-space repository is a complete, valid remote for this
  walkthrough.

## Manual walkthrough — the row's own acceptance steps

1. `kiln team init <path> --member zsolt`. Confirm a new BARE git repository exists at `<path>` (every
   workshop, founder included, clones a real working copy from it), `members/zsolt.json` records Zsolt's own
   public key with no quorum check applied (the genesis act),
   `roadmap.md`'s own `deciders` list names Zsolt, and `kiln.config/team.yaml` now points at it
   (User Story 1 Scenario 1).
2. From a second workshop, `kiln team join <path> --member anna`. Confirm `members/anna.json` is written
   (just a public key and a join timestamp — found during implementation that deciderness lives ENTIRELY on
   `roadmap.md`'s own `deciders` list, never duplicated onto the member file itself), and that
   `roadmap.md`'s own decider list is unchanged until Zsolt admits her (User Story 1 Scenarios 2-3).
3. `kiln team members admit anna` from Zsolt's workshop, then `kiln team subscribe` from Anna's. Confirm Anna
   becomes a decider in `roadmap.md`'s own `deciders` list and her own workshop records a `team.member-joined`
   event (hyphen, not the concept doc's own underscore — found during implementation)
   (User Story 1 Scenario 3, User Story 2 Scenario 1).
4. Inspect `<path>`, both workshops' `kiln.config/`, their records, and their logs for Zsolt's or Anna's own
   PRIVATE key value. Confirm it never appears anywhere outside each person's own `~/.config/kiln/team-keys/`
   (User Story 1 Scenario 4).
5. Hand-edit a file in the team-space repository without re-signing it, then `kiln team subscribe` from a
   workshop. Confirm no event is recorded for that file's own tampered content, and the mismatch is surfaced by
   name instead (User Story 2 Scenario 2).
6. From Zsolt's workshop, attempt `kiln team publish` with something this workshop's own publishing policy
   disallows. Confirm the publish is refused, named, before anything reaches the team space
   (User Story 3 Scenario 3).
7. `kiln team roadmap propose` a new item from Zsolt's workshop, then `kiln team roadmap vote` it from Anna's.
   With a 2-decider team (quorum 2), confirm it takes effect only once BOTH have signed, and `kiln team
   subscribe` from either workshop shows the new item and commits `team.roadmap-changed` (User Story 4
   Scenarios 1-2).
8. Propose a second item, sign it with only one decider on a team whose quorum requires two (admit a third
   decider first), and confirm it is NOT applied; after fourteen days (or a test's own clock override), confirm
   it is marked expired and a late vote afterward still changes nothing (User Story 4 Scenarios 3-4).
9. Revoke a member's key (`kiln team members revoke <id>`) after they cast a not-yet-quorum vote on an open
   proposal; confirm that vote no longer counts toward reaching quorum (User Story 4 Scenario 6).
10. Open a factory's own Roadmap-gate brief (`kiln gate brief --store <dir> --gate gate:<feature>:gate0:1`)
    from a workshop whose `kiln owner` was started with a team port wired (this workshop has joined a team
    space). Confirm the team roadmap's own current items appear in `evidence.teamRoadmap`, beside the
    factory's own; from a workshop that has joined no team space, confirm `evidence.teamRoadmap` reads
    `"not yet available"`, the same honest-gap shape as `profile`/`policy`/`budget`/`host`
    (User Story 5 Scenarios 1, 3).
11. `kiln team adopt <team-roadmap-item-id>`. Confirm the factory's own roadmap gains exactly one new row naming
    that team-roadmap item as its own source, through the SAME `editRoadmapRow` mechanism a direct edit already
    uses (User Story 5 Scenario 2).

## Automated check

```sh
cd kiln
node --experimental-strip-types --test packages/team/tests/keys.test.ts
node --experimental-strip-types --test packages/team/tests/git.test.ts
node --experimental-strip-types --test packages/team/tests/roadmap-quorum.test.ts
node --experimental-strip-types --test packages/durable/tests/walk/gate0-team-brief.test.ts
node --experimental-strip-types --test packages/cli/tests/team-commands.test.ts
```

Expected: `keys.test.ts` confirms Ed25519 generation/signing/verification round-trips and that a private key
never appears in any serialized structure this row logs. `git.test.ts` confirms clone/pull/push against a real
local-path remote, including a deliberately tampered, unsigned, or conflicting push. `roadmap-quorum.test.ts`
confirms the full propose/vote/quorum/expiry/revocation-invalidates-a-vote mechanics against `roadmap.md` and
`rules.md` alike. `gate0-team-brief.test.ts` (found during implementation to need a name other than the
originally-planned `gate-extensions.test.ts`, which already belongs to an unrelated r14 test) confirms the
gate0 brief's new `teamRoadmap` region, present only when a `TeamApi` port is wired. `team-commands.test.ts`
is the one end-to-end test covering the full two-workshop scenario (steps 1-9 and 11 above, including
`subscribe`/`publish`'s own mismatch and quorum-snapshot behavior, `kiln.config/team.yaml`'s own read/write
round-trip, and `kiln team adopt`'s `editRoadmapRow` call) — found during implementation that a single
real-CLI, real-git, two-workshop test gave better coverage of this row's actual risk (cross-process git/
signature/quorum interaction) than splitting `subscribe`/`publish` into their own unit-level test file.

## Out of scope — do not expect these to exist

- No claim of any kind (TEAM-4) — adopting a team-roadmap item creates no claim; that is row r39's own addition.
- No opinion request, required-review mirroring, or delegated decider (TEAM-5) — row r39's own scope.
- No team-aware Merge gate (TEAM-6) or team knowledge tier (TEAM-7) — row r39's own scope.
- No hand-over mechanism (HITL-4) — row r39's own scope.
- No Team space screen (S10) or People screen (S18) — this row's entire interface is `kiln team *`; both
  screens are row r39's own named deliverable.
- No real, native identity-provider login or registration flow — a member's own signing key, generated and kept
  on their own machine, is this row's complete, valid membership mechanism on its own.
- No extension of the director's own LLM-assisted roadmap-drafting session to read the team roadmap as context —
  a person sees and adopts from it directly, at their own gate's brief, instead.
