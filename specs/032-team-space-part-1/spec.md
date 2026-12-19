# Feature Specification: Team Space, Part 1

**Feature Branch**: `038-team-space-part-1`

**Created**: 2026-12-19

**Status**: Draft

**Input**: User description: "r38 — Team space, part 1 (kiln-v1 program, row r38). The team-space repository with subscribe and publish, members' signing keys and signed acts, the team floor, the team roadmap decided by quorum; personal workshops on their own machines, no shared host required. Scope: PRD TEAM-1, TEAM-2, TEAM-3, TEAM-8 — TEAM-4 (claims), TEAM-5 (cross-workshop decisions), TEAM-6 (team-aware Merge gate), TEAM-7 (team knowledge) and HITL-4 (hand-over) are row r39's own scope, built on top of this one."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A team founds its shared space, and a person joins it with a key only they hold (Priority: P1)

A founder creates the team space — a git repository holding the team roadmap, team rules, and the team's members — and that act of creation is itself the team's genesis: the founder's own name becomes the first, and so far only, roadmap decider, with no quorum required for that very first list. Afterward, anyone who wants to join generates their own signing key, kept on their own machine, and asks to join; they become a member, and specifically a roadmap decider, only once the team's current quorum signs that decision.

**Why this priority**: every other mechanism in this row — subscribing, publishing, team-roadmap votes, team-rules votes — depends on there being a team space to point at, a known list of members whose signatures are worth verifying, and a founder's own key already proven to work before anyone else's needs to.

**Independent Test**: create a new team space as its founder, confirm the founder's own member record and decider status exist with no quorum needed for that first act; separately, have a second person ask to join, confirm they are not yet a decider until the founder (the current, one-person quorum) signs their membership, and confirm they are a real member immediately afterward.

**Acceptance Scenarios**:

1. **Given** no team space exists yet, **When** a person runs the founding act, **Then** a new team-space git repository is created, the founder's own public key and roadmap-decider status are recorded in it as the team's genesis act, and no quorum check is applied to that first act.
2. **Given** an existing team space, **When** a second person generates their own signing key and asks to join, **Then** their request is recorded but they are not yet a decider, and the team roadmap's own decider list is unchanged until the current quorum signs.
3. **Given** a pending join request, **When** the current quorum signs the decision to admit that person, **Then** their public key and decider status are recorded in the team space, and their own future signed acts are now accepted as a member's.
4. **Given** a person's private signing key, **When** it is inspected anywhere outside that person's own machine — the team-space repository, any workshop's configuration tree, the record, or a log — **Then** it never appears; only the matching public key does.

---

### User Story 2 - A workshop turns the team space into events it can trust (Priority: P1)

A workshop pulls the team space, checks every file's signature against the team's own known members, and turns what it finds into events in its own record — a changed team roadmap, a changed set of team rules, a new member, a revoked key. A file whose signature does not check out against a known member is never turned into an event at all; it is surfaced as a problem, not accepted as fact.

**Why this priority**: nothing downstream (team-roadmap votes, team-rules votes, a factory adopting a team feature) can be trusted unless the workshop's own copy of "what the team decided" is first proven to be exactly what the team's members actually signed.

**Independent Test**: publish a signed change to the team space from one workshop, subscribe from a second workshop, and confirm the change appears as a named, attributed event in the second workshop's own record; separately, tamper with a file's content without re-signing it and confirm subscribing refuses to turn it into an event and instead surfaces the mismatch by name.

**Acceptance Scenarios**:

1. **Given** a team-space file signed by a known member, **When** a workshop subscribes, **Then** the signature is checked against that member's own recorded public key, and only once it checks out does the workshop record the corresponding event.
2. **Given** a team-space file whose signature does not check out — tampered content, an unknown signer, or a signer whose key has since been revoked — **When** a workshop subscribes, **Then** no event is recorded for that file's content, and the mismatch itself is surfaced by name, never silently ignored or accepted anyway.
3. **Given** a workshop that has never subscribed before, **When** it subscribes for the first time, **Then** it recovers the team space's own full current state — every current member, the team roadmap, and the team rules — as a coherent set of events, not just whatever has changed since some assumed starting point.
4. **Given** a workshop offline for an extended period, **When** it reconnects and subscribes, **Then** it catches up to the team space's current state correctly, with no event for a now-superseded intermediate state presented as if it still held.

---

### User Story 3 - A workshop shares only what its own policy allows, always signed (Priority: P1)

A workshop writes its own signed files into the team space and pushes them — proposing a team-roadmap or team-rules change, casting its vote on someone else's proposal, or registering a new member's key — following its own publishing policy for what may leave at all. Every published file is signed by the person who made the decision it records, never by the workshop or the team space itself, and every publish is itself recorded as an event in the workshop's own record.

**Why this priority**: TEAM-2's own coordination floor and every quorum mechanism this row builds only work if a workshop's own published acts are provably a real person's decision, not an unattributed write anyone could have made.

**Independent Test**: from one workshop, publish a signed vote on an existing team-roadmap proposal, confirm it appears correctly in the team space after the push, confirm the workshop's own record shows the publish as an event, and confirm a second workshop's own subscribe picks it up correctly as that specific person's vote.

**Acceptance Scenarios**:

1. **Given** a person's decision to make — casting a vote, proposing a change, registering their own join request — **When** it is published, **Then** the file recording it is signed with that person's own private key before it is written and pushed.
2. **Given** a successful publish, **When** the workshop's own record is inspected, **Then** the publish itself appears as a named, attributed event.
3. **Given** a workshop's own publishing policy, **When** a publish is attempted for content that policy does not allow to leave, **Then** the publish is refused, named, before anything is written to the team space.
4. **Given** two workshops publishing at nearly the same time, **When** both push, **Then** neither publish is silently lost or silently overwritten — a genuine conflict is surfaced by name, never resolved by discarding one person's signed act without telling anyone.

---

### User Story 4 - The team roadmap and the team's own rules change only when the quorum actually signs (Priority: P2)

Anyone the team already recognizes as a roadmap decider can propose a change to the team roadmap or to the team's own rules — including the decider list and the quorum threshold itself. The proposal takes effect only once enough of the team's *current* deciders have signed it to meet the quorum; a decider who never signs is never counted as having agreed, by default or by silence. A proposal that never reaches quorum within fourteen days changes nothing and is marked expired.

**Why this priority**: TEAM-3 is this row's own namesake guarantee — without a real, counted, time-bounded quorum mechanism, "decided by the team" would mean nothing more than "written by whoever felt like writing it."

**Independent Test**: with a three-decider team, propose a team-roadmap change, sign it with two of the three deciders, and confirm it takes effect and is recorded as the team roadmap's own new state; separately, propose a different change, sign it with only one decider, let fourteen days pass, and confirm it is marked expired and never took effect.

**Acceptance Scenarios**:

1. **Given** a roadmap decider, **When** they propose a change to the team roadmap or the team rules, **Then** the proposal is recorded in the team space, naming exactly what would change and who proposed it.
2. **Given** an open proposal, **When** enough of the team's *current* deciders sign it to meet the quorum threshold, **Then** the change takes effect immediately and is recorded as the team roadmap's or team rules' own new state, attributed to every signer.
3. **Given** an open proposal, **When** fewer deciders have signed than the quorum requires, **Then** nothing changes — a missing signature is never counted as agreement, by default or by any timeout short of the fourteen-day expiry.
4. **Given** an open proposal that never reaches quorum, **When** fourteen days pass from the moment it was proposed, **Then** it is marked expired and permanently changes nothing, even if signatures trickle in afterward.
5. **Given** a proposal to change the decider list or the quorum threshold itself, **When** it is checked, **Then** it is held to exactly the same quorum-of-the-*current*-deciders rule as any other team-roadmap or team-rules change — no different, looser mechanism exists for changing who gets to decide.
6. **Given** a signature on a proposal from someone whose membership was later revoked before quorum was reached, **When** the remaining signatures are counted, **Then** the revoked member's earlier signature no longer counts toward reaching quorum.

---

### User Story 5 - A factory sees the team roadmap at its own Roadmap gate, and can adopt an item into its own roadmap (Priority: P3)

When a person decides a factory's own Roadmap gate, the gate's brief shows the team roadmap beside that factory's own roadmap — what the team has lined up, in what order, with what dependencies and owners. Adopting a team-roadmap item into the factory's own roadmap is an ordinary Roadmap-gate decision, exactly like adding any other row; it names the team-roadmap item it came from.

**Why this priority**: this is the row's own payoff for an individual factory — without it, the team roadmap is a document only the team space itself can see, never something a factory's own gate actually uses.

**Independent Test**: with a team roadmap carrying at least one item, open a factory's own Roadmap-gate brief and confirm the team roadmap is shown beside the factory's own; adopt one item into the factory's own roadmap, and confirm the resulting row names the team-roadmap item it was adopted from.

**Acceptance Scenarios**:

1. **Given** a workshop that has subscribed to a team space carrying a team roadmap, **When** a person opens that factory's own Roadmap-gate brief, **Then** the team roadmap's own current items are shown beside the factory's own roadmap.
2. **Given** a team-roadmap item a person chooses to adopt, **When** they do, **Then** the factory's own roadmap gains a new row naming that team-roadmap item as its own source, through the factory's existing, ordinary Roadmap-gate decision — never a second, separate roadmap-editing mechanism.
3. **Given** a factory with no team space joined at all, **When** its Roadmap-gate brief is shown, **Then** it reads exactly as it does today — no team-roadmap region appears, and nothing about adopting a row is different.
4. **Given** a factory's own private feature not on the team roadmap, **When** its own Roadmap gate is decided, **Then** nothing about this row requires it to reference the team roadmap at all — a factory can still carry rows the team roadmap never listed.

### Edge Cases

- What happens when a person's signing key is lost or compromised? The team's current quorum signs a revocation naming that member's key; every workshop that subscribes afterward stops accepting new signatures from it, and any not-yet-quorum vote it had already cast stops counting (User Story 4, Scenario 6).
- What happens when the team space has no identity provider at all? Nothing in this row requires one — a member's own signing key, generated and kept on their own machine, is a complete, valid membership on its own (team-space.md §14; Assumptions).
- What happens when a workshop tries to publish something its own policy does not allow to leave? The publish is refused, named, before anything reaches the team space (User Story 3, Scenario 3) — never a partially-redacted version sent instead.
- What happens when two proposals to change the same thing (for example, the quorum threshold) are open at the same time? Each is tracked and counted independently by its own content; whichever one reaches quorum first takes effect, and the other — now describing a state the team roadmap or rules have already moved past — is refused at the moment someone tries to apply it, named as stale, never silently merged with the one that already landed.
- What happens when a quorum is reached, but on a proposal that has since drifted from what some signers actually saw (for example, the file was re-written after some signatures and before others)? Every signature is over the proposal's own exact content; a late edit changes the content a signature matches, so an earlier signer's signature no longer applies to the edited version — this row never counts a signature as applying to content the signer did not sign.
- What happens when a brand-new workshop subscribes to a team space for the very first time, long after its founding? It still recovers the team's full current state correctly (User Story 2, Scenario 3) — it is never left trying to replay every historical proposal, vote, and expiry one at a time.
- What happens when the founder of a team space is also its only decider and is unreachable? Nothing in this row builds a bypass — a one-decider team's own quorum is that one decider; a team that wants resilience against one person's absence sets its own decider list and threshold accordingly, the same choice it would make for any other quorum size.

## Requirements *(mandatory)*

### Functional Requirements

**The team-space repository (TEAM-1)**

- **FR-001**: KILN MUST represent a team space as a git repository, separate from any product codebase and from any single workshop's own configuration repository, holding at minimum the team roadmap, the team's rules, and its members; every file in it that records a decision MUST be a signed commit.
- **FR-002**: Founding a team space MUST be a single, explicit act that creates the repository and records its founder as the team's first, and so far only, roadmap decider, with no quorum check applied to that first act (team-space.md §6, "the founder's first list is the team space's genesis act").
- **FR-003**: A team space MUST require no server of any kind to function — reading and writing it MUST be possible with nothing more than a git remote reachable the same way any other git remote already is.
- **FR-004**: The team-space repository MUST reserve, but this row MUST NOT itself populate, the directories claims, team knowledge, published digests, and decision requests name (r39's own scope) — so that row's own content lands in an already-agreed place, never a second, competing layout invented later.

**Identity and signing (TEAM-8)**

- **FR-010**: Every member MUST have their own signing key pair, generated and kept on their own machine; the private key MUST NOT be committed to the team space, to any workshop's configuration repository, or to the record, and MUST NOT appear in any log output.
- **FR-011**: Every act a member takes in the team space — a join request, a vote, a proposal, a publish of any kind — MUST be signed with that member's own private key and MUST be attributed to that specific person, never to a workshop or to the team space itself.
- **FR-012**: A new member's join request MUST be recorded but MUST NOT grant decider status until the team's current quorum signs the decision to admit them.
- **FR-013**: A member's key MUST be revocable by the team's current quorum; once revoked, no further signature from that key MUST be accepted as valid by any workshop that subscribes afterward, and a not-yet-quorum vote already cast with it MUST stop counting toward any open proposal.
- **FR-014**: A shared workshop (more than one person behind one `kiln owner` host) MUST be able to join a team space as a single member, with every act it publishes still signed by the specific person who made that underlying decision, never by the shared workshop as a whole.
- **FR-015**: Registering a member's key through a team's identity provider MUST be supported where the team has one, but MUST NOT be required — a team with no identity provider at all MUST be able to use signing keys alone as a complete, valid membership mechanism (team-space.md §14; Assumptions).

**Subscribe and publish (TEAM-2)**

- **FR-020**: A workshop MUST be able to subscribe — pull the team space, verify every file's signature against the team's own currently known members, and record the result as events in its own record.
- **FR-021**: A file whose signature does not check out — tampered content, an unknown signer, or a now-revoked key — MUST NOT be turned into an event recording its content as fact; the mismatch itself MUST be surfaced by name.
- **FR-022**: A workshop subscribing for the first time, or after an extended period offline, MUST recover the team space's full current state as a coherent set of events, not merely whatever has changed since an assumed prior point it never actually observed.
- **FR-023**: A workshop MUST be able to publish — write its own signed files and push them to the team space — following its own publishing policy for what content may leave at all; a publish that policy disallows MUST be refused by name before anything is written.
- **FR-024**: Every subscribe and every publish MUST itself be recorded as a named event in the workshop's own record, independent of whether anything changed as a result.
- **FR-025**: A publish conflicting with another workshop's own concurrent publish MUST be surfaced as a named conflict; neither workshop's own signed act MUST be silently discarded to resolve it.

**The team roadmap and team rules, by quorum (TEAM-3)**

- **FR-030**: Any team-roadmap or team-rules change — including a change to the decider list or the quorum threshold itself — MUST be proposed, naming exactly what would change, before it can take effect.
- **FR-031**: A proposal MUST take effect only once a number of the team's *current* roadmap deciders have signed it that meets the quorum threshold in effect at the moment it is checked; a missing signature MUST NOT be counted as agreement under any circumstance short of reaching that threshold.
- **FR-032**: The default quorum threshold MUST be a majority of the team's named roadmap deciders, and MUST NOT be set below a majority by any team.
- **FR-033**: A proposal that has not reached quorum within fourteen days of being proposed MUST be marked expired and MUST permanently change nothing, even if further signatures arrive afterward.
- **FR-034**: A signature on a proposal MUST apply only to that proposal's own exact content at the moment of signing; a later edit to the proposed content MUST invalidate every signature already cast on the prior content.
- **FR-035**: A factory's own Roadmap-gate brief MUST show the team roadmap's own current items beside that factory's own roadmap, for any workshop that has subscribed to a team space; a workshop with no team space joined MUST see no such region at all.
- **FR-036**: Adopting a team-roadmap item into a factory's own roadmap MUST happen through that factory's existing, ordinary Roadmap-gate decision mechanism, naming the team-roadmap item it was adopted from — never a second, separate roadmap-editing mechanism parallel to the one every other row already uses.
- **FR-037**: Team rules MUST change only through the same proposal-and-quorum mechanism as the team roadmap (FR-030 through FR-034); this row MUST record at minimum a protected-path declaration with a named owner as one kind of team rule, even though enforcing a protected-path claim as exclusive is r39's own scope (team-space.md §11a).

**Scope boundaries (this row's own text)**

- **FR-090**: This row MUST NOT build claims of any kind (TEAM-4) — adopting a team-roadmap item (FR-036) MUST NOT itself create or imply a claim; that is r39's own addition on top of the same adoption act.
- **FR-091**: This row MUST NOT build cross-workshop decisions beyond the quorum votes FR-030 through FR-034 already cover — an opinion request, a required-review mirrored with a code host's pull request, or a delegated decider (TEAM-5) are r39's own scope.
- **FR-092**: This row MUST NOT build a team-aware Merge gate (TEAM-6), a team knowledge tier (TEAM-7), or any hand-over mechanism (HITL-4) — all three are r39's own scope.
- **FR-093**: This row MUST NOT build the Team space screen (S10) or the People screen (S18) — both are r39's own named deliverable; this row's own interface is the CLI and the record only.
- **FR-094**: This row MUST NOT build a real, native identity-provider login or registration flow — FR-015's own "registered through the identity provider where one exists" clause is satisfied by accepting a key a person already registered by whatever means their own identity provider uses outside KILN; building that login flow itself is out of this row's scope (Assumptions).

### Key Entities

- **Team space**: a git repository, separate from any product codebase and any single workshop's own configuration, holding the team roadmap, team rules, and members; every write a signed commit.
- **Member**: a person with their own signing key pair; the private key never leaves their own machine; the public key and join status live in the team space.
- **Roadmap decider**: a member authorized to sign a team-roadmap or team-rules proposal; the founder's own first list is the team space's genesis act; every later change to the list needs the current quorum.
- **Quorum**: the number of the team's *current* roadmap deciders whose signatures a proposal needs to take effect; a majority by default, never set lower.
- **Proposal**: a named, pending change to the team roadmap or the team rules, open until it reaches quorum or expires after fourteen days unsigned enough.
- **Team rule**: a floor every member workshop honours for the shared codebase — at minimum a protected-path declaration with a named owner, in this row's own scope; merge rules, policy floors beyond protected paths, and shared role instructions are richer content the same mechanism carries, built out fully in a later row.
- **Subscribe event**: a workshop's own record of pulling and verifying the team space, including any signature mismatch it found.
- **Publish event**: a workshop's own record of writing and pushing a signed act to the team space, including a refusal by its own policy.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A team space can be founded and a second member can join it, with the founder's own first act needing no quorum and the second member's own admission needing the current quorum's signature — **100%** of a representative founding-then-joining walkthrough shows both halves behaving correctly.
- **SC-002**: No member's private signing key ever appears outside their own machine — **0** occurrences across a representative sweep of the team space, every workshop's configuration tree, the record, and logs.
- **SC-003**: A signed, valid change published by one workshop is correctly turned into an event by a second workshop's own subscribe, and a tampered or unsigned file is correctly refused instead — **100%** of a representative subscribe test shows the valid case accepted and the tampered case refused, by name, in both directions.
- **SC-004**: A publish a workshop's own policy disallows never reaches the team space — **0** occurrences across a representative sweep of disallowed publish attempts.
- **SC-005**: A team-roadmap or team-rules proposal takes effect exactly when, and only when, the current quorum's signatures are present — **100%** of a representative quorum test shows the correct outcome for under-quorum, at-quorum, and a revoked signer's signature no longer counting.
- **SC-006**: An unsigned-enough proposal is marked expired at exactly fourteen days and never takes effect afterward — **100%** of a representative expiry test shows this, with **0** late-arriving signature sets reviving an expired proposal.
- **SC-007**: A factory's own Roadmap-gate brief shows the team roadmap when a team space is joined, and shows nothing of the kind when none is — **100%** of a representative pair of walkthroughs (joined and not joined) shows the correct brief content in each case.
- **SC-008**: Adopting a team-roadmap item produces exactly one new row in the factory's own roadmap, correctly naming its source, through the factory's existing Roadmap-gate mechanism — **100%** of a representative adoption test shows this, with **0** second, parallel roadmap-editing paths exercised.

## Assumptions

- **This row builds TEAM-1, TEAM-2, TEAM-3, and TEAM-8 in full; TEAM-4 through TEAM-7 and HITL-4 are row r39's own scope, built on top of what this row lands (this author's own call, grounding from the roadmap row's own text and the PRD's own TEAM-4…7/HITL-4 references to r39 specifically).** Where this row's own mechanism creates a natural seam for r39 to extend — adopting a team-roadmap item (FR-036), the team rules' own proposal-and-quorum mechanism (FR-037) — this row reserves the seam without building past it.
- **A workshop's own git binary, already a hard prerequisite of working in this repository at all, is the one and only mechanism for reaching the team-space repository — clone, pull, and push — with no new third-party dependency (this author's own call, grounding point 5, matching `packages/knowledge/src/vault.ts`'s own documented "the ONE seam to the system's own git binary... no new npm dependency" decision for the factory-wiki vault, research.md R7).** That module only ever runs local git operations (init/add/commit/log) against a vault git already has; this row is the first to perform real clone/pull/push against a *remote*, but the "shell out to the system's own git binary, never a library" discipline carries over unchanged.
- **Signing uses Node's own built-in `node:crypto` Ed25519 key generation, signing, and verification — no new third-party cryptography dependency (this author's own call, grounding point 1).** No signing mechanism exists anywhere in this codebase today; `node:crypto`'s Ed25519 support is complete, already available with zero new dependencies, and matches this program's established minimal-dependency discipline (the same discipline that kept `envApiKeyAuth`-style credential handling dependency-free in r45/r33).
- **The team-space repository's own file shape for the team roadmap and team rules adapts `specs/ROADMAP.md`'s own proven convention — a structured JSON head plus a human-readable markdown projection, validated the same way `kiln/packages/record/src/roadmap.ts` already validates this very file — but is a genuinely new schema, not a reuse of the existing one as-is (this author's own call, grounding point 4).** `specs/ROADMAP.md`'s own schema has a single owner and no signature concept at all; the team roadmap's own head additionally names its deciders, its quorum threshold, and, per open proposal, the set of signatures cast against that proposal's own exact content — fields the existing schema has no reason to carry for a single-owner document.
- **The team roadmap's own quorum decision is never a `kiln owner` gate0 move, and gate0's own closed `MOVE_KINDS` set (`approve`/`revise`/`reject`/`restart`/`split+revise`/`mitigate`/`edit-rows`/`add-row`/`drop-row`) is never extended to express it (this author's own call, grounding point 3).** The team roadmap changes by an out-of-process, cross-workshop, signed-git protocol in the team-space repository itself, which a workshop only ever learns about by subscribing; a factory's own adoption of a team-roadmap item (User Story 5) remains an ordinary `add-row` decision at that factory's own Roadmap gate, sourced from — but structurally separate from — the team roadmap's own quorum-decided state.
- **This row does not build real, native identity-provider login or registration (this author's own call, grounding point from `first-run.md`'s own "registering it with a team's identity provider comes later, if ever" and team-space.md §14's own "a team without an identity provider works with keys alone").** FR-015's own acceptance of an identity-provider-registered key is satisfied by recording whatever registration state a member's own identity provider already establishes outside KILN; a real OAuth/SSO login flow inside KILN itself is a separate, later undertaking this row does not build — named explicitly, the same way r45 named its own deferral of real OS-keychain integration to r33 by name, rather than silently inherited.
- **`kiln.config/` gains exactly one new file, `team.yaml`, naming this workshop's own team-space remote and this person's own member id; the private signing key itself lives outside `kiln.config/` entirely, under the operating system user's own local configuration directory, never committed anywhere (this author's own call, grounding points 6 and 4).** This follows the existing, already-proven convention `providers/*.yaml`'s own `credentials: keychain:<name>` pointer-not-value shape already established (confirmed in r45/r33's own grounding) — `kiln.config/` itself is a git-tracked repository (`configuration.md` §2), so nothing secret can live inside it at all.
- **A new CLI command group, `kiln team *`, is this row's own entire user-facing surface — no browser screen (this author's own call, grounding point 7).** The row's own text names no screen at all, and S10/S18 are r39's own named deliverable; commands include founding (`kiln team init`), joining (`kiln team join`), subscribing (`kiln team subscribe`), publishing (`kiln team publish`), proposing and voting on a team-roadmap or team-rules change (`kiln team roadmap propose`/`vote`, `kiln team rules propose`/`vote`), and adopting a team-roadmap item into a factory's own roadmap (`kiln team adopt`).
- **Of the fourteen `Team` events `web-front-door.md` §6.4 already names in prose, this row commits exactly seven for real — `team.subscribed`, `team.published`, `team.roadmap_vote`, `team.roadmap_changed`, `team.rules_changed`, `team.member_joined`, `team.key_revoked` — and registers the remaining seven (`team.claim_made`, `team.claim_refined`, `team.claim_released`, `team.claim_expired`, `team.overlap_detected`, `team.request_sent`, `team.request_received`, `team.response_signed`) as named-but-not-yet-emitted catalog entries for r39 to commit for real (this author's own call, grounding point 2).** Confirmed by reading `kiln/packages/contracts/src/events/catalog/`: no `team.ts` catalog file exists yet at all, so this row creates it — following the exact `emitted: false`-until-the-real-commit-site-lands precedent r33 itself used for `model.request-settled`/`model.fallback`, rather than leaving seven catalog-named events entirely unregistered until r39.
- **No existing row other than r38 and r39 claims any part of TEAM-1 through TEAM-8 or HITL-4.** Confirmed by reading `specs/ROADMAP.md`'s own row text for every mention of "team," "quorum," or "claim" outside r38's and r39's own entries.
- **This row depends only on r24 (done, merged as PR #19) and r25 (done, merged as PR #21), both already satisfied, with no other row between them and r38 left to build.**
