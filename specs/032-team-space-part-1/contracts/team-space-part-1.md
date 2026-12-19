# Contract: the team space, part 1 — founding, joining, signed subscribe/publish, the quorum-decided team roadmap

## Founding a team space (`kiln team init`)

```sh
$ kiln team init /path/to/kiln-team-space --member zsolt
```

Creates `/path/to/kiln-team-space` as a new git repository, generates Zsolt's own Ed25519 key pair (the private
half written to `~/.config/kiln/team-keys/zsolt.pem`, never committed anywhere), and writes, in one signed
genesis commit:

```yaml
# members/zsolt.yaml
publicKey: |
  -----BEGIN PUBLIC KEY-----
  ...
  -----END PUBLIC KEY-----
joinedAt: "2026-12-19T09:00:00Z"
decider: true
revoked: false
```

```json
// roadmap.md's own structured head
{ "deciders": ["zsolt"], "quorum": 1, "items": [] }
```

This workshop's own `kiln.config/team.yaml` is written to point at it:

```yaml
# kiln.config/team.yaml
remote: /path/to/kiln-team-space
memberId: zsolt
```

No quorum check applies to this act — the founder's own first list is the team space's genesis act
(data-model.md §4).

## Joining an existing team space (`kiln team join`)

```sh
$ kiln team join /path/to/kiln-team-space --member anna
```

Clones the repository, generates Anna's own key pair, and writes a join request:

```yaml
# members/anna.yaml
publicKey: |
  -----BEGIN PUBLIC KEY-----
  ...
  -----END PUBLIC KEY-----
joinedAt: "2026-12-19T10:00:00Z"
decider: false
revoked: false
```

Anna is now a real member — her future signatures on anything OTHER than a roadmap/rules vote are already
meaningful — but not yet a decider. Zsolt (the team's current, one-person quorum) admits her:

```sh
$ kiln team members admit anna
```

which signs a change to `roadmap.md`'s own head — `{ "deciders": ["zsolt", "anna"], "quorum": 1, ... }` (a
2-person team's own majority is still 1, since `ceil((1+1)/2) = 1`) — met instantly by Zsolt's own single
signature, since the quorum in effect BEFORE this change (1, from the 1-decider team) is already satisfied.
`anna.yaml`'s own `decider` flips to `true` in the same commit.

## Subscribing and publishing

```sh
$ kiln team subscribe
```

Pulls the team space, verifies every file against `members/*.yaml`'s own known, non-revoked public keys, and
commits `team.subscribed` plus whatever specific events the pull actually found (`team.member_joined` for
Anna's own admission, in this example). A file whose signature does not check out commits nothing for its own
content and surfaces the mismatch by name instead (data-model.md §6).

```sh
$ kiln team publish
```

Signs and pushes whatever this workshop owes — a pending vote, a proposal, this workshop's own prior join
request — after checking each against this workshop's own publishing policy; a disallowed item is refused,
named, before anything is written (data-model.md §7).

## The team roadmap, changed by quorum (`kiln team roadmap propose` / `vote`)

```sh
$ kiln team roadmap propose --add '{"id": "billing-v2", "short": "A rebuilt billing export", "deps": []}'
```

Writes `proposals/p-20261219-1/proposal.json` — the FULL new `roadmap.md` head this proposal would replace the
current one with — signed by the proposing decider, and pushes it (an implicit `kiln team publish`).

```sh
$ kiln team roadmap vote p-20261219-1
```

Run by a second decider: writes `proposals/p-20261219-1/votes/anna.sig`, a signature over `proposal.json`'s own
`contentDigest`. Once enough CURRENT, non-revoked deciders have signed to meet the quorum in effect before this
proposal (data-model.md §5), the next `kiln team subscribe` from any workshop sees `roadmap.md` itself updated
and commits `team.roadmap_changed`. A proposal still short of quorum fourteen days after `proposedAt` is marked
`expired` and permanently changes nothing, even if a vote arrives afterward.

`kiln team rules propose` / `vote` work identically, against `rules.md` instead.

## Adopting a team-roadmap item into a factory's own roadmap (`kiln team adopt`)

```sh
$ kiln team adopt billing-v2
```

Calls the EXISTING `editRoadmapRow` exactly as a person's own direct edit already would — creating a new
`kiln.roadmap-row` document with `short: "A rebuilt billing export"`, `origin: "person"`, and the one new field
this row adds, `teamSourceId: "billing-v2"` (data-model.md §10). No claim is created (that is r39's own
addition, FR-090) — this factory's own roadmap simply gains a new row, exactly as if a person had typed it in by
hand, with a record of where its content actually came from.

## What a factory's own Roadmap-gate brief shows

For a workshop that has subscribed to a team space, `kiln gate brief <feature> gate0`'s own output gains a
`teamRoadmap` region listing the team roadmap's own current items (data-model.md §9); for a workshop with no
`kiln.config/team.yaml` at all, the brief is byte-identical to today's, with no such region at all (FR-035).
