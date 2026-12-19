# Data Model: Team Space, Part 1

This row's state lives in three places: one new, additive `kiln.config/` file (`team.yaml`), a genuinely new
team-space git repository with its own file shapes (owned entirely by a new `packages/team/`, not by
`kiln.config/`), and seven new committed event types recording what a workshop does with both. No new durable
store beyond what `packages/team/` manages directly inside the team-space repository itself, and one additive
field on the existing `RoadmapRowDocData` document (research.md R3-R4, R6-R7).

## §1. `kiln.config/team.yaml` — NEW file: this workshop's own pointer into a team space

| Field | Type | Notes |
|---|---|---|
| `remote` | `string` | a git remote URL or local path to the team-space repository; absent means this workshop has joined no team space at all (unchanged behavior everywhere this row touches, research.md R5). |
| `memberId` | `string` | this person's own id in that team space — matches a `members/<memberId>.yaml` file in the team-space repository itself (§3). |

The matching private key's own file lives OUTSIDE `kiln.config/` (itself a git-tracked repository, `configuration.md` §2) at a fixed, derived path (`<memberId>.pem` under the OS user's own local configuration directory) — never named by a field in this file, never committed anywhere (research.md R6).

**Validation (`checkConfig`, extended)**: `team.yaml`, when present, must name a non-empty `remote` and `memberId`; this row adds no further check here — every real validation (is this member known, is this signature valid) happens against the team-space repository's own content, not against `kiln.config/`.

## §2. The team-space repository — a genuinely new git repository, not a `kiln.config/` file

A team space is one git repository (research.md R2's own `clone`/`pull`/`push`), holding:

```text
roadmap.md          # the team roadmap: a structured JSON head (deciders, quorum, items) + a markdown
                     #   projection, following specs/ROADMAP.md's own proven convention (research.md R4) —
                     #   a genuinely new schema, not a reuse of the existing single-owner one
rules.md             # the team floor: the SAME head+projection shape as roadmap.md, for team rules instead
                     #   of roadmap items — this row's own content is limited to a protected-path declaration
                     #   with a named owner (FR-037); merge rules, policy floors beyond protected paths, and
                     #   shared role instructions are richer content the SAME mechanism carries, left for a
                     #   later row to populate fully
members/
  <memberId>.yaml    # one file per member: publicKey (PEM text), joinedAt, decider (bool), revoked (bool)
proposals/
  <proposalId>/
    proposal.json    # the exact content being proposed (a new roadmap.md or rules.md head), its own
                     #   contentDigest, proposedBy, proposedAt
    votes/
      <memberId>.sig  # that member's signature over proposal.json's own exact contentDigest
claims/              # RESERVED — r39's own scope (TEAM-4); this row creates the directory, writes nothing in it
knowledge/           # RESERVED — r39's own scope (TEAM-7)
digests/             # RESERVED — r39's own scope
requests/            # RESERVED — r39's own scope
```

Every file above that records a decision — `roadmap.md`, `rules.md`, every file under `members/` and
`proposals/` — is written only as a signed git commit, per TEAM-1's own requirement; the signature itself is a
detached file (`votes/<memberId>.sig`) rather than a git-level commit signature, so a single proposal can collect
several members' own independent signatures as separate commits without any one of them needing the others'
keys to produce a combined signature.

## §3. Member — one person, one key pair, one record in `members/`

| Field | Type | Notes |
|---|---|---|
| `publicKey` | `string` | PEM-encoded Ed25519 public key (research.md R1); the matching private key never leaves the member's own machine. |
| `joinedAt` | `string` (ISO 8601) | when this member's own join request was first recorded — NOT when they became a decider (that is a separate, later quorum-signed fact, §5). |
| `decider` | `boolean` | whether this member currently sits on the team's own roadmap-decider list; `false` for a pending join request. |
| `revoked` | `boolean` | once `true`, no further signature from this member's own public key is accepted by any workshop that subscribes afterward (FR-013); a revoked member's own earlier, not-yet-quorum votes stop counting (User Story 4, Scenario 6). |

A shared workshop (more than one person behind one `kiln owner` host, `factories-anywhere.md`) is still exactly
one `members/<memberId>.yaml` entry — FR-014's own "join as one member" is satisfied by that shared workshop's
own operator choosing, and recording, which specific person's signature authored each individual act; this row
does not need a second, richer member shape to express that, since the signature itself already names the
actual signer for every single act (FR-011).

## §4. The genesis act — the founder's own first, quorum-free write

Founding a team space (`kiln team init`, research.md R8) is one atomic act: create the repository, generate the
founder's own key pair (§3), write `members/<founderId>.yaml` with `decider: true`, and write `roadmap.md`/
`rules.md` each with an empty head naming `deciders: [founderId]` and the default quorum (§5) — all in one
initial signed commit, with no proposal-and-vote cycle, since no quorum exists yet to vote (team-space.md §6,
"the founder's first list is the team space's genesis act").

## §5. Proposal, vote, and quorum — the team roadmap's and team rules' own change mechanism

| Field | Type | Notes |
|---|---|---|
| `content` | the full proposed new `roadmap.md` or `rules.md` head | the exact document this proposal would replace the current one with. |
| `contentDigest` | `string` (sha256 of the canonicalized `content`) | what every vote actually signs (research.md R4) — a later edit to `content` changes this digest, invalidating every signature already cast (FR-034). |
| `proposedBy` | `string` (a `memberId`) | must already be a decider (`members/<proposedBy>.yaml`'s own `decider: true`) at the moment of proposing. |
| `proposedAt` | `string` (ISO 8601) | the proposal expires, unconditionally, fourteen days after this instant (FR-033) if it has not reached quorum. |
| `votes` | one `<memberId>.sig` file per signer | counted only from members whose own `members/<memberId>.yaml` says `decider: true` AND `revoked: false` *at the moment the count is taken* — never a frozen snapshot from proposal time (FR-031, Scenario 6). |

**Quorum threshold**: `roadmap.md`/`rules.md`'s own head names the quorum as a plain count (for example, `2` for
a 3-decider team) alongside the current `deciders` list; the default, enforced at genesis and at every later
change to the list, is `ceil((deciders.length + 1) / 2)` — a majority, never settable lower (FR-032). A proposal
to change the `deciders` list or the quorum count itself is checked against the quorum IN EFFECT BEFORE that
proposal would take effect — never the new quorum its own content proposes (closing the "could a proposal lower
its own bar to pass itself" loophole by construction, not by a special-cased check).

**Taking effect**: the moment enough current, non-revoked deciders' votes exist to meet the quorum count, the
proposal's own `content` becomes `roadmap.md`'s or `rules.md`'s own new committed head, in one signed commit
naming every contributing signature (FR-031). An unreached proposal is marked `expired` at exactly fourteen days
and permanently changes nothing afterward, even if a vote arrives later (FR-033).

## §6. Subscribe — turns the team space into trustworthy events

Not a persisted entity of its own. `kiln team subscribe` pulls the team-space repository, and for every file
whose own signature checks out against a known, non-revoked member's public key (§3), records the corresponding
event (§8); a file that does not check out — tampered content, an unknown signer, or a revoked key — is never
turned into an event, and the mismatch itself is recorded instead, by name (FR-021). The first subscribe, or one
after an extended gap, recovers the team space's full current state as a coherent set of events, never a partial
diff against an assumed prior point the workshop never actually observed (FR-022).

## §7. Publish — a workshop's own signed, policy-checked write

Not a persisted entity of its own. `kiln team publish` writes one or more signed files (a vote, a proposal, a
join request) and pushes them, after checking each against this workshop's own publishing policy (what may leave
at all) — a disallowed publish is refused, named, before anything reaches the team space (FR-023). A publish
that conflicts with another workshop's own concurrent push is surfaced as a named conflict; neither side's own
signed act is discarded to resolve it silently (FR-025).

## §8. New committed events — this row's own seven, plus seven reserved for r39

A new `packages/contracts/src/events/catalog/team.ts` registers all fourteen `Team`-group events
`web-front-door.md` §6.4 already names in prose (research.md R7). This row commits these seven for real:

| Event | Fields | Notes |
|---|---|---|
| `team.subscribed` | `remote`, `changed: {roadmap: bool, rules: bool, members: string[]}` | one event per `kiln team subscribe` run, whether or not anything changed (FR-024). |
| `team.published` | `remote`, `published: string[]` (file paths) | one event per `kiln team publish` run; a policy refusal is its own, separate signal, not this event (FR-023). |
| `team.roadmap_vote` | `proposalId`, `by` | committed by the voting workshop when it publishes its own signed vote. |
| `team.roadmap_changed` | `proposalId`, `contentDigest`, `signedBy: string[]` | committed by every subscribing workshop once it observes a proposal that has reached quorum (§5). |
| `team.rules_changed` | same shape as `team.roadmap_changed`, for `rules.md` | |
| `team.member_joined` | `memberId`, `decider: bool` | committed once a join request (`decider: false`) or its later quorum-signed admission (`decider: true`) is observed. |
| `team.key_revoked` | `memberId` | committed once a quorum-signed revocation is observed. |

The remaining seven — `team.claim_made`, `team.claim_refined`, `team.claim_released`, `team.claim_expired`,
`team.overlap_detected`, `team.request_sent`, `team.request_received`, `team.response_signed` — are registered
with `emitted: false` until r39's own commit sites land (research.md R7), following r33's own precedent for
`model.request-settled`/`model.fallback`.

## §9. The `TeamApi` port and the gate0 brief

Not a persisted entity. A new, optional port on `Factory` (`durable/src/factory.ts`, alongside `RoadmapApi`/
`WikiApi`) — `TeamApi.roadmapItems(storeDir): Promise<TeamRoadmapItem[]>` — built for real in a new
`cli/src/team-port.ts` from `packages/team`'s own functions (research.md R5). `durable/src/walk/full-brief.ts`'s
existing `gate0`-only branch calls `s.team?.roadmapItems(storeDir) ?? null`, adding a `teamRoadmap` field to
gate0's own brief only when a team port is actually wired — absent entirely for a workshop with no team space
joined (FR-035).

## §10. `RoadmapRowDocData` — one new, additive field: `teamSourceId`

| Field | Type | Notes |
|---|---|---|
| `teamSourceId` | `string` *(NEW, optional)* | the team-roadmap item id this row was adopted from (`kiln team adopt`, research.md R4); absent for every row not adopted from a team roadmap, unchanged from today. |

**Mechanism**: `kiln team adopt <team-roadmap-item-id>` calls the EXISTING `editRoadmapRow` (`director/src/
roadmap/rows.ts`) exactly as a person's own direct edit already would — `origin` stays `"person"` (a person
chose to adopt it); `teamSourceId` is the one new fact this row's own write adds. No new move kind, no new
roadmap-editing mechanism (research.md R4, FR-036).

## Out of scope — confirmed, not merely omitted

No claim of any kind (TEAM-4, FR-090) — adopting a team-roadmap item (§10) never itself creates or implies one.
No opinion request, required-review mirroring, or delegated decider (TEAM-5, FR-091). No team-aware Merge gate
(TEAM-6), team knowledge tier (TEAM-7), or hand-over mechanism (HITL-4, FR-092). No Team space screen (S10) or
People screen (S18, FR-093) — this row's entire interface is `kiln team *` (research.md R8). No real,
native identity-provider login or registration flow (FR-094, research.md) — a member's own key, generated and
kept on their own machine, is this row's complete, valid membership mechanism on its own. No extension of the
director's own LLM-assisted roadmap-drafting session to read the team roadmap as context (research.md R9) — a
person sees and adopts from it directly, at their own gate's brief (§9), instead.
