# Feature Specification: Team space, part 2

**Feature Branch**: `036-team-space-part-2`

**Created**: 2026-12-22

**Status**: Draft

**Input**: User description: "Roadmap row r39 — Team space, part 2: claims and protected paths with overlap at the Work plan gate, requests and mirrored reviews between workshops (required reviews condition approve), the team-aware Merge gate with the code host's merge queue, published progress, team knowledge, the Team space screen in the browser (S10), and the People screen (S18: members and roles, completing r25's own single-user PPL-1)."

## Clarifications

### Session 2026-12-22

- Q: Who is allowed to edit a workshop's own role roster — add or remove a person, or change which roles they hold? → A: Only a current Decider (or, in a solo workshop with no roster configured yet, the workshop's own owner) may edit the roster.
- Q: Does a "required review" team rule apply to every feature merging to `main` by default, or must the team scope it to specific paths? → A: Path-scoped, reusing the same path-pattern matching claims and protected paths already use; a rule naming no paths applies to every feature.
- Q: If an opinion request, a required review, or a delegated-decider grant is never answered or never used, should it eventually expire on its own, or stay open indefinitely until someone explicitly withdraws it? → A: Expire like claims do — an unanswered opinion request goes stale after three quiet days and expires after seven, the same timers as an advisory claim; a delegated-decider grant already carries its own explicit time bound (FR-023) and needs no second expiry rule; a required review is a standing team rule, not a one-off ask, and has no expiry of its own — it changes only when the team rule itself does.
- Q: May the owning workshop revoke a hand-over or a delegated-decider grant before it completes or its time bound expires, taking the decision back? → A: Yes, revocable any time before the delegate decides — recorded the same way the grant itself was.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Knowing who is building what, and keeping out of each other's way (Priority: P1)

When a workshop adopts a team-roadmap feature, or refines its own work plan for one, it claims the paths it expects to touch — visible, signed, and shared with the whole team. A claim is advisory by default: it never stops another workshop from working, it only makes overlap visible early, at the Roadmap gate, the Work plan gate, and in the team space itself. On paths the team has named protected, a claim is exclusive instead: another workshop whose own work plan would touch the same protected path is told plainly, at its own gate, that it is blocked by someone else's claim, and must ask or wait. A claim renews itself automatically every time its own workshop publishes anything; left unrenewed, an advisory claim goes stale after three quiet days and expires after seven, an exclusive one expires after forty-eight hours — expiry only ever releases the claim, never anything about the work itself. When two workshops claim the same exclusive path while both offline, whichever claim reached the team space first holds it, and the other workshop is told so at its own next gate.

**Why this priority**: This is team-space.md's own principle C4 ("explicit hand-offs... recorded on both sides") paired with the concrete promise of §7 ("claims: knowing who builds what") — without it, several people working the same codebase through their own sovereign workshops have no way to see each other's work before they collide. It is independently valuable the moment a team space exists, before any cross-workshop review or team-aware Merge gate is built on top of it.

**Independent Test**: Can be fully tested by having two workshops subscribed to the same team space: one adopts a team-roadmap feature and claims a path, the other's own Roadmap-gate brief is confirmed to show the overlap when its own candidate feature would touch the same path; separately, with a protected path configured, confirm the second workshop's own Work-plan gate is refused with a named "blocked by" message rather than silently allowed, and that a claim left unrenewed for the configured period is shown as stale, then expired, releasing it without touching either workshop's own work.

**Acceptance Scenarios**:

1. **Given** a workshop adopts a team-roadmap feature, **When** the adoption completes, **Then** a signed claim naming that feature and workshop is visible to every subscribed member, with no paths yet (paths are added when the work plan names them).
2. **Given** a workshop's own Work plan gate names the files and modules a feature will touch, **When** the plan is recorded, **Then** the feature's own claim is refined to name those same paths.
3. **Given** two workshops each claim paths that overlap, **When** either workshop's own Roadmap, Work plan, or Merge gate brief is shown, **Then** the overlap is named plainly, with who holds the other claim — in both workshops' briefs, and in the team space itself.
4. **Given** the team names a path protected, **When** a second workshop's own work plan would touch a path another workshop already holds an exclusive claim on, **Then** the second workshop is told, at its own gate, that it is blocked by the first workshop's claim, and nothing it attempts on that path is allowed to proceed silently.
5. **Given** a claim has gone unrenewed for three quiet days, **When** any brief or the team space shows it, **Then** it is marked stale; **when** seven days pass with no renewal, **then** it expires and is released — the feature's own work is untouched by the expiry.
6. **Given** an exclusive claim on a protected path, **When** forty-eight hours pass with no renewal, **Then** it expires and releases that path for any other workshop to claim.
7. **Given** two workshops each claim the same protected path while both were offline, **When** both reach the team space, **Then** whichever claim arrived first holds it, and the other workshop is told so, by name, at its own next gate.
8. **Given** a feature merges or its work stops, **When** that happens, **Then** its own claim is released immediately, regardless of any renewal or expiry timer.

---

### User Story 2 - A real person, with real roles, behind every decision (Priority: P1)

Every workshop keeps a roster naming, for each of the five roles (Decider, Operator, Curator, Observer, Auditor), exactly who holds it — one person, in a solo workshop; the team's own members, once one joins. A gate move, a delegation, or a wiki edit that needs a given role is refused, by name, when its own actor is not on the roster for that role at that workshop — closing a gap this program has carried, unresolved, since its very first gate: nothing before this row ever actually checked whether the person named behind a decision was allowed to make it. Joining a team space turns the roster from one person holding every role into the team's own member list, each holding whichever roles they were given; leaving one out, or not joining a team space at all, leaves the single-person roster exactly as workshops already know it.

**Why this priority**: Every later story in this row — asking a teammate, mirroring a required review, handing over a waiting decision — only means something once "a permitted Decider" is a checked fact, not an unchecked name. This closes a "Must" requirement (PPL-1) that has sat open since it was first specified, with nothing behind it but an unused refusal code; every other story in this row builds on the roster it creates.

**Independent Test**: Can be fully tested by configuring a roster naming one person as Decider only, attempting a gate move under that person's name (succeeds) and under a name the roster does not recognize (refused by name, not merely logged); then joining a team space with a second member given the Decider role at the same workshop, and confirming a move under that second person's own name now also succeeds.

**Acceptance Scenarios**:

1. **Given** a workshop's roster names one person as holding the Decider role, **When** a gate move is attempted under that person's name, **Then** it proceeds normally.
2. **Given** the same roster, **When** a gate move is attempted under a name the roster does not list for the Decider role, **Then** it is refused, by name, rather than merely recorded under an unchecked actor string.
3. **Given** a workshop joins a team space, **When** the team names a second member as also holding the Decider role at that workshop, **Then** a gate move under that second person's own name succeeds from then on.
4. **Given** a workshop has joined no team space, **When** any role-gated action is attempted, **Then** the roster behaves exactly as a single-person roster always has — nothing about this row narrows or changes a solo workshop's own existing behavior.
5. **Given** a person holds more than one role, **When** they take an action needing any one of those roles, **Then** it proceeds, and the record shows which person acted and which role they acted under.
6. **Given** the People screen is shown, **When** a workshop has joined a team space, **Then** it lists every team member and the roles they hold at this workshop; **when** it has not, **then** it shows the single configured person and their roles, unchanged in shape.
7. **Given** a person who is not a current Decider, **When** they attempt to edit the roster, **Then** the edit is refused by name; **given** a current Decider, **when** they edit the roster, **Then** the change takes effect.

---

### User Story 3 - Asking a teammate, and handing over a decision (Priority: P2)

A workshop can ask a teammate three different things. An **opinion**: a gate's own brief, redacted to policy, is shared with a named teammate, and their answer appears in the brief as attributed evidence — it settles nothing on its own. A **required review**: the team's own rules name a check a Merge gate must satisfy before it may approve — for example, one teammate's own sign-off, scoped to the paths the rule names (or to every feature, when it names none) — shown as an outstanding condition in the brief until a named teammate's signed approval arrives; the owning workshop's own move still settles the gate. That approval is mirrored both ways: a signed approval given through KILN is posted to the real pull request, and an approval given directly on the pull request is shown in the brief with who gave it. A **delegated decider**: a workshop can name a teammate as the one who may decide a specific gate or feature, time-bounded, recorded on both sides — their decision settles the gate exactly as the owning workshop's own would. Separately, a currently-waiting gate decision can be **handed over**, explicitly, to another permitted Decider — someone else on this same workshop's own roster, or a teammate the workshop explicitly names — so the wait continues under a different, named person rather than staying stuck on someone unavailable; with no one else to hand it to, the option simply does not appear. Every one of these is a signed act by a real person, recorded on both sides where two workshops are involved; an unanswered request never approves anything on its own.

**Why this priority**: This is team-space.md's own §8 made real, plus the hand-over PRD asks for separately — the two are closely related (both move a decision to a different named person) but distinct in shape (a standing grant for a gate or feature, versus moving one specific currently-open wait), so this story builds both together rather than splitting them across stories that would otherwise duplicate the same "signed act, recorded on both sides, never silent" discipline. It depends on User Story 2's own roster to mean anything — "a permitted Decider" has no check behind it without one.

**Independent Test**: Can be fully tested by sending an opinion request between two subscribed workshops and confirming the answer appears as attributed evidence in the asking workshop's own brief without settling anything; separately, configuring a required-review team rule and confirming the Merge gate's own brief shows it outstanding until a named teammate's signed approval arrives (through KILN or directly on the real pull request, each shown with who gave it); separately, naming a delegated decider for one gate and confirming their own decision settles it; separately, handing over a currently-waiting gate to a different permitted Decider and confirming the wait continues under that person's name, with the hand-over itself recorded.

**Acceptance Scenarios**:

1. **Given** a workshop asks a teammate for their opinion on an open gate, **When** the teammate answers (or declines, or never answers), **Then** the gate's own brief shows the answer as attributed evidence if one arrives, settles nothing from it, and is never blocked by silence.
2. **Given** a team rule names a required review for the Merge gate, **When** the brief is shown before that review arrives, **Then** it names the requirement outstanding and by whom it may be satisfied; **when** a named teammate's signed approval arrives, **then** the brief shows it, and the owning workshop's own "ship it" move still settles the gate.
3. **Given** a required review satisfied through KILN, **When** the approval is recorded, **Then** it is also posted to the real pull request; **given** an approval given directly on the pull request instead, **when** the Merge gate's brief is next shown, **Then** it names who approved, mirrored the other way.
4. **Given** a workshop names a teammate as the delegated decider for one specific gate, time-bounded, **When** that teammate decides it within the bound, **Then** their decision settles the gate exactly as the owning workshop's own would; **when** the bound expires first, **then** the delegation no longer applies and the gate waits on its own workshop again.
5. **Given** a gate is waiting on a person who is unavailable, **When** that workshop hands the wait over to a different permitted Decider — on its own roster or a named teammate — **Then** the gate continues waiting under the new person's name, and the hand-over itself is recorded, naming who handed it and to whom.
6. **Given** a one-person workshop with no team space joined, **When** a gate is waiting, **Then** no hand-over option is offered at all — there is no one else to hand it to.
7. **Given** any of the three forms of asking a teammate, **When** the request or response crosses workshops, **Then** both sides record it, and neither a request nor an unanswered one is ever mistaken for an approval.
8. **Given** an opinion request goes unanswered, **When** three quiet days pass, **Then** it is shown stale; **when** seven pass, **then** it expires; **given** an answer arrives after expiry, **when** it is shown, **Then** it still appears, attributed, but marked as late rather than timely.
9. **Given** a hand-over or a delegated-decider grant is active, **When** the granting workshop revokes it before the delegate decides, **Then** the grant ends immediately, recorded, and the decision reverts to the owning workshop; a decision already made before the revocation is unaffected.

---

### User Story 4 - The Merge gate knows it is merging into a shared `main` (Priority: P2)

The Merge gate's own brief, for a feature built in a team, shows every condition the team's own rules place on reaching `main`: which required reviews and required checks are still outstanding (reusing User Story 3's own mirrored-review mechanism), and — where the team's code host has a real merge queue — this feature's own position in it, mirrored for display only; KILN builds no merge-ordering mechanism of its own, and where the code host has no queue, any ordering shown is a suggestion, never enforced. Base drift — rebasing onto the current `main` before the Implementation gate and before opening the pull request, with drift in the feature's own touched files shown in the next brief — already exists from an earlier row and needs no change here; this story only places the team's own extra conditions alongside it.

**Why this priority**: This is where User Stories 1 through 3 actually meet the shared codebase — a claim, a role, or a mirrored review all exist to inform this one gate's own decision. It depends conceptually on all three, which is why it sits after them, but it adds comparatively little new mechanism of its own: mostly real conditions filled into a brief that already has a place reserved for them.

**Independent Test**: Can be fully tested by running a feature through to its own Merge gate against a real (or realistic test) code host with at least one required review and one required check configured, and confirming the brief shows each outstanding condition by name, resolves once satisfied, shows the feature's own real position in the code host's merge queue when one exists, and shows base drift exactly as it already does — unchanged by this row.

**Acceptance Scenarios**:

1. **Given** a team rule requires one teammate's approval before merging to `main`, **When** the Merge gate's brief is shown before that approval arrives, **Then** it names the requirement outstanding; **when** it arrives, **then** the brief shows it satisfied, by whom.
2. **Given** the team's code host reports a required check has not yet passed, **When** the Merge gate's brief is shown, **Then** it names that check outstanding, and KILN never states or implies it passed on its own authority.
3. **Given** the team's code host has a real merge queue and this feature's pull request is in it, **When** the Merge gate's brief is shown, **Then** it shows the feature's own real position, mirrored from the code host, never invented.
4. **Given** the team's code host has no merge queue, **When** several workshops are ready to merge overlapping work, **Then** any suggested order shown is named as a suggestion only, and KILN enforces no queue of its own.
5. **Given** the feature's own base has drifted since it last rebased, **When** the Merge gate's brief is shown, **Then** it shows that drift exactly as the existing rebase mechanism already reports it, unchanged by this row.
6. **Given** every team condition is satisfied, **When** the owning workshop approves "ship it," **Then** the gate settles exactly as it already does outside a team — this row adds visible conditions, never a second settlement path.

---

### User Story 5 - What the team learns, every member can read (Priority: P3)

A shared, team-wide tier of knowledge — architecture, conventions, shared services, lessons that hold for the whole team — lives in the team space, editable by any member, and is included, read-only, in every member's own factory vaults as `team/`, pinned fresh at each feature's own admission alongside the existing workshop tier. When a feature merges to the shared `main`, its own feature story and implementation notes are offered for team knowledge at the Merge gate's own brief — publishing them is always the author's own choice, defaulting to not yet, never automatic.

**Why this priority**: The smallest of this row's stories in mechanism — it reuses an already-proven pinning pattern wholesale — and the one whose absence is least immediately blocking: a team can claim paths, check identity, ask teammates, and merge safely before anyone has written a line of shared knowledge. It still matters, which is why it is not cut, but it is naturally last.

**Independent Test**: Can be fully tested by having one member write a page to team knowledge, publishing it, and confirming it appears, read-only, under `team/` in every other subscribed member's own factory vault at that member's next feature admission; separately, merging a feature and confirming its own Merge-gate brief offers publishing its story to team knowledge, defaulting to not yet, and that declining publishes nothing.

**Acceptance Scenarios**:

1. **Given** a member writes and publishes a page to team knowledge, **When** any other member's factory next admits a feature, **Then** that page appears, read-only, under `team/` in that factory's own vault.
2. **Given** team knowledge has changed since a feature's own pinned copy was taken, **When** that feature's own brief is next shown, **Then** it names that the live team knowledge has moved on, without resolving which specific page changed.
3. **Given** a feature merges to the shared `main`, **When** the Merge gate's own brief is shown, **Then** it offers publishing that feature's own story and implementation notes to team knowledge, defaulting to not yet.
4. **Given** the offer is declined, **When** the feature's own gate settles, **Then** nothing is published to team knowledge from it.
5. **Given** a workshop has joined no team space, **When** any factory vault is shown, **Then** it carries no `team/` tier at all — unchanged from before this row.

---

### User Story 6 - Seeing the team, for real (Priority: P3)

The Team space screen and the People screen, already designed and built against mock data, now show this row's own real, current state: who else is in the team and what they are building, the team roadmap with each item's own real status, a pending proposal still needing a signature, an outstanding request for an opinion, lines of recently published progress, the team's own rules, and the real claims list with its advisory, overlap, and protected states — all on the Team space screen; and the real roster of members and the roles each holds — completing, on this screen, the single-user roster User Story 2 began — on the People screen.

**Why this priority**: Both screens already exist and are already approved; what is missing is only this row's own real data behind them, the same "replace the fixture" step every other screen-owning row in this program has already taken once its own data existed. It is naturally last because every other story in this row is what gives these two screens something real to show.

**Independent Test**: Can be fully tested by opening each screen against a workshop subscribed to a team space with at least one other member, one claim, one pending proposal, and one asked-for opinion, and confirming every region of both screens shows that real state rather than either screen's own former static fixture; making a change (for example, admitting a new member) and confirming it appears correctly on a refresh.

**Acceptance Scenarios**:

1. **Given** a workshop subscribed to a team space, **When** the Team space screen is opened, **Then** every region — workshops, team roadmap, a pending proposal, a request, published progress, team rules, claims — shows that team space's own real, current state.
2. **Given** the People screen is opened, **When** a team space is joined, **Then** it lists every real member and the roles they hold at this workshop; **when** none is joined, **then** it shows the single configured person, unchanged in shape from User Story 2.
3. **Given** either screen is open, **When** the underlying state changes (a new claim, a new member, a vote reaching quorum), **Then** a refresh shows the change correctly.
4. **Given** either screen's former static fixture, **When** this row's own real data is wired in, **Then** nothing on either screen still depends on that fixture.

---

### Edge Cases

- What happens when a workshop has joined no team space at all? Every story in this row degrades to exactly today's single-workshop behavior — no claims, no overlap, no team-space-sourced roster entries, no cross-workshop asking, no team conditions at the Merge gate, no `team/` vault tier, and both screens showing only what a solo workshop already has. Nothing in this row narrows a workshop that has not joined one.
- What happens when a claim's own workshop goes offline mid-feature? Renewal simply stops; the claim is shown as stale, then expires on schedule — the feature's own work, wherever it left off, is entirely unaffected by the claim's own expiry.
- What happens when a protected path is claimed exclusively by a workshop that then goes offline for longer than the exclusive expiry? The claim expires at forty-eight hours exactly as it would for any other reason, releasing the path — "offline" is not a special case this row grants an extension for.
- What happens when a required reviewer named by a team rule is also the only person on this workshop's own roster who holds the Decider role for the same gate? Nothing about this row prevents one person holding both — the required-review condition and the gate's own settlement are checked separately, and a person satisfying both is recorded as having done so in each of their own roles.
- What happens when a delegated decider's own time bound expires while a decision is actively being made? The decision already recorded stands; a NEW decision attempted after the bound expires is refused, exactly as if the delegation had never existed.
- What happens when a hand-over is attempted to someone the roster does not recognize, or a teammate who is not actually a member of the joined team space? It is refused, by name, before the hand-over takes effect — the same "refused, never silently accepted" discipline every other check in this row follows.
- What happens when the code host's own merge queue position changes between two renderings of the Merge gate's brief? The brief shows whatever the code host reports at the moment it is rendered — this row stores no separate, possibly-stale copy of queue position.
- What happens when a workshop publishes a claim and a required-review approval in the same publish? Both are pushed together as ordinary signed files; `subscribe.ts`'s own existing verification handles each independently — this row adds no new publish-ordering rule.
- What happens when two workshops, each unaware of the other, both propose the exact same new protected-path team rule? The existing quorum mechanism (r38) already handles two concurrent proposals as two separate, independently-signed proposals — whichever reaches quorum first takes effect; the other, if its own content now duplicates an already-applied rule, is a no-op once applied, not a conflict this row must additionally resolve.

## Requirements *(mandatory)*

### Functional Requirements

**Claims and protected paths (TEAM-4)**

- **FR-001**: Adopting a team-roadmap feature into a factory's own roadmap MUST create a signed claim for that feature, naming the adopting workshop, visible to every team member once published.
- **FR-002**: A feature's own Work plan gate MUST refine its own claim to name the specific paths the work plan itself names.
- **FR-003**: A claim MUST be released when its own feature merges or its work stops — never left to expire on its own in either case.
- **FR-004**: A claim MUST renew automatically whenever its own workshop publishes anything at all; an advisory claim left unrenewed for three quiet days MUST be shown as stale, and MUST expire, releasing it, after seven; an exclusive claim left unrenewed MUST expire, releasing it, after forty-eight hours.
- **FR-005**: A claim MUST be advisory by default — it MUST NOT itself prevent another workshop's own work — except on a path the team's own rules name protected, where it MUST be exclusive: another workshop whose own work plan would touch the same protected path MUST be told, by name, that it is blocked, before that work plan may proceed on that path.
- **FR-006**: Overlapping claims — on the same or intersecting paths, across different workshops — MUST be detected and shown, by name, in both overlapping workshops' own Roadmap, Work plan, and Merge gate briefs, and in the team space itself.
- **FR-007**: Where two workshops each claim the same exclusive path while offline from each other, whichever claim reaches the team space first MUST hold it; the other workshop MUST be told so, by name, at its own next gate.

**People and roles (PPL-1)**

- **FR-010**: Every workshop MUST keep a roster naming, for each of the five roles (Decider, Operator, Curator, Observer, Auditor), exactly who holds it — one person in a solo workshop, the team's own members once a team space is joined.
- **FR-011**: A gate move, a delegation arm/disarm, or a wiki edit that requires a given role MUST be refused, by name, when its own actor is not named on the roster for that role at that workshop — closing this program's own long-open gap between an unchecked `--by` actor string and a real, checked identity.
- **FR-012**: Joining a team space MUST extend the roster from the single configured person to the team's own member list, each holding whichever roles the team itself has given them, without requiring a second, parallel roster to be configured by hand.
- **FR-013**: A workshop that has joined no team space MUST keep exactly the single-person roster it already configures today — this row MUST NOT require a team space to exist before role-checking applies.
- **FR-014**: One person MUST be able to hold more than one role at once; every role-gated action MUST record both which person acted and which role they acted under.
- **FR-015**: Editing the roster itself (adding or removing a person, or changing which roles they hold) MUST be refused unless the actor is a current Decider on that same roster, or — for a workshop with no roster configured yet — the workshop's own owner making its first entry.

**Asking a teammate, and handing over a decision (TEAM-5, HITL-4)**

- **FR-020**: A workshop MUST be able to send a named teammate an opinion request carrying a gate's own brief, redacted to policy; the teammate's answer, if any, MUST appear in that gate's own brief as attributed evidence and MUST settle nothing on its own. An unanswered opinion request MUST be shown as stale after three quiet days and MUST expire after seven, the same timers User Story 1's own advisory claim already uses; an answer that arrives after expiry MUST still be shown, attributed, but MUST NOT be treated as timely.
- **FR-021**: The team's own rules MUST be able to name a required review for the Merge gate, scoped to the paths it names (reusing the same path-pattern matching claims and protected paths already use) — a rule naming no paths MUST apply to every feature; until a named teammate's own signed approval is recorded for every required-review rule a feature's own touched paths match, the Merge gate's own brief MUST show each outstanding requirement by name, and the owning workshop's own approve move MUST remain the only thing that actually settles the gate.
- **FR-022**: A required review's own signed approval MUST be mirrored both ways: an approval recorded through KILN MUST be posted to the feature's real pull request; an approval given directly on that pull request MUST be shown in the Merge gate's own brief, naming who gave it.
- **FR-023**: A workshop MUST be able to name a teammate as the delegated decider for one specific gate or feature, time-bounded; that teammate's own decision, made within the bound, MUST settle the gate exactly as the owning workshop's own would, and MUST NOT apply once the bound has expired.
- **FR-024**: A currently-waiting gate decision MUST be able to be handed over, explicitly, to a different permitted Decider — one named on this workshop's own roster, or a team-space-named teammate — so the same wait continues under the new person's own name; this option MUST NOT be offered at all in a one-person workshop that has joined no team space.
- **FR-025**: Every opinion, required-review approval, delegated-decider grant, and hand-over MUST be a signed act by a real person, recorded on both sides when it crosses workshops; an unanswered request MUST NOT be treated as an approval of anything, ever.
- **FR-026**: The workshop that granted a hand-over or a delegated decider MUST be able to revoke it explicitly, at any point before the delegate actually decides; a revocation MUST be recorded the same way the grant itself was, and a decision already made before the revocation stands.

**The team-aware Merge gate (TEAM-6)**

- **FR-030**: The Merge gate's own brief, for a feature built in a team, MUST show every required review and required check the team's own rules place on reaching `main`, each named outstanding until satisfied.
- **FR-031**: Where the team's code host has a real merge queue and this feature's own pull request is in it, the Merge gate's own brief MUST show the feature's real, current position, mirrored for display only; KILN MUST NOT build, or imply it has built, a merge-ordering mechanism of its own.
- **FR-032**: Where the team's code host has no merge queue, any suggested merge order shown across several workshops' own ready-to-merge work MUST be named as a suggestion only, never enforced.
- **FR-033**: Base drift (the rebase before the Implementation gate and before opening the pull request, and drift in the feature's own touched files shown in the next brief) MUST continue to work exactly as it already does, unchanged by this row.

**Team knowledge (TEAM-7)**

- **FR-040**: Team knowledge MUST be a shared, team-wide tier in the team space, editable by any member.
- **FR-041**: Team knowledge MUST be included, read-only, in every member's own factory vault as `team/`, pinned fresh at each feature's own admission (gate0), alongside the existing workshop-knowledge tier.
- **FR-042**: When a feature merges to the shared `main`, the Merge gate's own brief MUST offer publishing that feature's own story and implementation notes to team knowledge; publishing MUST default to not yet, and MUST happen only by the feature's own author's explicit choice.
- **FR-043**: A feature's own brief MUST name, honestly, when the live team knowledge has moved on since that feature's own pinned copy was taken, without needing to resolve which specific page changed.

**The Team space and People screens (S10, S18)**

- **FR-050**: The Team space screen MUST show, for real, every region its own already-approved design carries — other workshops and what they are building, the team roadmap with each item's own real status, a pending proposal still needing a signature, an outstanding request, recently published progress, the team's own rules, and the real claims list with its advisory, overlap, and protected states — replacing the screen's own former static fixture.
- **FR-051**: The People screen MUST show, for real, every team member and the roles they hold at this workshop once a team space is joined, and the single configured person and their roles when none is joined — replacing the screen's own former static fixture, and completing, on this screen, the single-workshop roster User Story 2 built.

**What this row records**

- **FR-060**: A claim being made, refined, renewed, expired, or released; a role-gated action being refused for an unrecognized actor; the roster being edited, or a roster edit being refused for an unauthorized actor; an opinion being asked, answered, or expiring unanswered; a required review being satisfied (through KILN or mirrored from the pull request); a delegated-decider or hand-over grant being made, ending, or revoked; and a page being published to team knowledge MUST each be recorded as a named event, distinct from one another and from every event r38 already emits.
- **FR-061**: This row MUST NOT emit, reuse, or repurpose any event that belongs to the team-space repository, subscribe/publish, or the team roadmap/rules quorum mechanism (r38's own scope).

**Scope boundaries (this row's own text)**

- **FR-070**: This row MUST NOT build the team-space repository, subscribe/publish, signing keys and signed acts, or the team roadmap/rules quorum mechanism (TEAM-1, TEAM-2, TEAM-3, TEAM-8) — all are r38's own, already-built scope; this row only adds new file shapes and new team-rule kinds the same mechanism already carries generically.
- **FR-071**: This row MUST NOT build shared hosts serving several member workshops (TEAM-9), or the Hosts screen (S14) — both are r37's own scope ("Factories anywhere").
- **FR-072**: This row MUST NOT build research claims or spike hand-over between members (team-space.md §13a) — confirmed the bench's own later scope, not this row's.
- **FR-073**: This row MUST NOT build a real, native identity-provider login or registration flow — a member's own signing identity (who they are, already built by r38/TEAM-8) stays a separate concern from the role roster this row builds (what they may decide, operate, curate, observe, or audit); this row reads the former to populate the latter, and builds no login flow of its own.
- **FR-074**: This row MUST NOT rebuild base drift, CODEOWNERS parsing, baseline comparison, or any other single-workshop process-fit mechanism r31 already built — it reads and extends r31's own evidence, never a parallel copy of it.

### Key Entities

- **Claim**: a signed record naming a feature, its owning workshop, and the paths it expects to touch; advisory by default, exclusive on a protected path; renewed by activity, stale then expired when it is not.
- **Protected path**: a path the team's own rules name, on which a claim becomes exclusive rather than advisory — a kind of team rule r38 already carries generically.
- **Overlap**: two or more workshops' own claims (or a claim and a published diff) naming paths that intersect, shown in every affected workshop's own briefs and in the team space.
- **Roster entry**: one person, at one workshop, holding one of the five PPL-1 roles — Decider, Operator, Curator, Observer, Auditor — checked before any role-gated action proceeds.
- **Opinion request / response**: a signed ask for a teammate's own view on an open gate, and their signed answer (or silence) — evidence only, settling nothing.
- **Required review**: a team rule naming a review the Merge gate must see satisfied before it may approve; satisfied by a signed approval, mirrored between KILN and the real pull request.
- **Delegated decider**: a time-bounded, explicit grant letting a named teammate's own decision settle a specific gate or feature, under the owning workshop's own authority.
- **Hand-over**: an explicit act moving a currently-waiting gate decision to a different permitted Decider, recorded on both sides.
- **Team-aware Merge condition**: a required review, required check, or merge-queue position shown as a condition in a team feature's own Merge gate brief, alongside its own unchanged base-drift evidence.
- **Team knowledge page**: a page in the team space's own shared knowledge tier, editable by any member, pinned read-only into every member's own factory vault as `team/`.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Across a representative sweep of adopted team-roadmap features, **100%** produce a signed, visible claim at adoption and a refined one at Work plan, with **0** claims surviving past their own feature's merge or stop without being released.
- **SC-002**: **100%** of a representative sweep of overlapping claims (including at least one on a protected path) are shown, by name, in every affected workshop's own briefs; **100%** of attempts to touch a protected path already exclusively claimed elsewhere are refused with a named "blocked by" message.
- **SC-003**: **100%** of a representative sweep of claims left unrenewed for the configured period are shown stale, then expired, on schedule, with **0** effect on the underlying feature's own work.
- **SC-004**: **100%** of a representative sweep of gate moves, delegation arms, and wiki edits by an actor not on the relevant workshop's own roster are refused, by name; **100%** by an actor who is on it succeed; **100%** of roster edits attempted by someone who is not a current Decider (and not the solo owner making a first entry) are likewise refused.
- **SC-005**: **100%** of a representative sweep of opinion requests, required reviews, and delegated-decider grants are recorded as signed acts on both sides when they cross workshops, with **0** unanswered requests ever treated as an approval.
- **SC-006**: **100%** of a representative sweep of required-review approvals given through KILN are mirrored to the real pull request, and **100%** given directly on the pull request are shown, attributed, in the next Merge gate brief.
- **SC-007**: **100%** of a representative sweep of currently-waiting gates handed over to a different permitted Decider continue waiting under the new person's own name, with the hand-over itself recorded; **0** hand-over options appear in a one-person workshop with no team space joined; **100%** of a representative sweep of grants revoked before the delegate decides end immediately and revert to the owning workshop, with **0** effect on any decision already made before the revocation.
- **SC-008**: **100%** of a representative sweep of team Merge-gate briefs show every outstanding required review, required check, and (where one exists) real merge-queue position, with **0** cases of KILN stating a check or queue state it did not actually observe.
- **SC-009**: **100%** of a representative sweep of team-knowledge pages published by one member appear, read-only, under `team/` in every other subscribed member's own next feature admission.
- **SC-010**: The Team space screen and the People screen show real, current state for every one of their regions, with **0** reliance on either screen's own former static fixture — a representative walkthrough against a team space with at least one other member, one claim, and one pending proposal shows real data throughout, and a change made in the underlying state appears correctly on a refresh.

## Assumptions

- **PPL-1 (people and roles) was assigned to r25 and never built — this row builds it in full, both for a single workshop and its team extension, rather than treating "People and roles" as merely a UI label over team membership that already exists (this author's own, most significant call this row makes, flagged most prominently for review).** r25's own implementation-report.md states plainly, at its own line 64: "US3 / PPL-1 (people and roles, T026-T034) was not started at all... Only T007 (adding "not-authorized" to the RefusalReason union) landed." A repository-wide search confirms that refusal reason has never been returned or checked anywhere since. No later row ever reclaimed it. `record/src/config/read.ts`'s own `WorkshopConfigFile` interface already carries a `roles` field with its own comment anticipating exactly this: "fixed at every role the owner holds until a team adds more people... never read as a real multi-member roster here." This row's own roadmap text — the People screen "completing r25's own single-user PPL-1" — reads as an instruction to finish the single-workshop mechanism now, as part of building its team extension, not to leave it open a second time. FR-010 through FR-014 reflect this.
- **An exclusive claim on a protected path is enforced the same way territory already is: a second, per-call risky trigger at the same dispatch site, through the same "allow once, recorded" approval plumbing — never a new approval mechanism of its own (this author's own call).** `workers/src/conversation.ts`'s own `executeOrPause` already carries one orthogonal, per-call risky trigger beyond the static per-tool flag (r31's own territory check); this row adds a second one, checking a call's own path against every OTHER workshop's exclusive claims, reusing `durable/src/tasks/risky-slots.ts`'s existing `waitForDecision`/`decideRisky` wait-and-deliver idiom and `contracts/src/glob.ts`'s existing path-pattern matcher — the same primitive r31's own territory check and CODEOWNERS parsing already use.
- **Mirroring a review to the real pull request, reading its CI status, and reading merge-queue position all extend `server/src/pull-request-port.ts`'s own already-real `PullRequestApi` implementation (which already shells to `gh` and already holds a workshop-store-derived worktree path) — never a new module inside `packages/team` itself (this author's own call).** `checks/boundaries.json` restricts `team` to importing only `contracts`, `record`, and `durable` — it cannot reach `workshop` or shell out the way `server`'s own existing port already legitimately does; this row's own new `PullRequestApi` methods (posting an approval, reading CI status, reading queue position) sit exactly where `teammateEdits` already sits, for the same reason.
- **Hand-over (HITL-4) is a genuinely new mechanism, distinct from the already-built "unattended tail" (`durable/src/gate/delegation.ts`, GATE-4) — the two must not be confused or merged (this author's own call).** The unattended tail is an auto-approve chain armed by the SAME person who just approved, ended by a judge's objection; it never involves a second person. HITL-4 hands a currently-waiting decision to a DIFFERENT, explicitly named person. No existing mechanism does this anywhere in the code; FR-024 builds it fresh, deliberately named and recorded apart from the tail.
- **Team knowledge is pinned into every member's own factory vault using exactly the same mechanism `knowledge/src/workshop-pin.ts` already proved for the workshop tier — a plain recursive copy into a `team/` subdirectory at gate0 admission, with a `teamNewerVersionExists` signal mirroring the existing `workshopNewerVersionExists` one — rather than a live, continuously-synced mount (this author's own call, consistent with the existing workshop tier's own, already-accepted limitation).** `full-brief.ts`'s own `addsToKnowledgeOf` already carries this exact pattern for the workshop tier, including its own honest "not resolved to which specific page" limitation; this row's team tier follows it one layer up rather than inventing a richer mechanism the workshop tier itself does not have.
- **The Team space and People screens are wired to real data through two separate data-source modules (`team-space-screen.ts`, `people-screen.ts`), following r33's own "replace the former fixture" precedent for S9, rather than one combined module (this author's own call).** The two screens' own already-approved fixtures (`data/s10-team-space.js`, `data/s18-people.js`) carry genuinely distinct shapes (team-wide state versus a per-person roster), and the People screen's own data (the roster from User Story 2) is needed independently of whether a team space exists at all, while the Team space screen's own data is not — keeping them separate avoids a module that is conditionally half-empty.
- **The shared foundations (constitution/charter/design-system as protected paths with named owners, team-space.md §11a), shared hosts (§13, TEAM-9), and research claims/spike hand-over (§13a) are confirmed out of this row's own scope.** §11a's own protected-path-with-owner mechanism is exactly what FR-005 already builds generically (a protected path with a named owner); nothing about §11a needs a SEPARATE mechanism, only that someone eventually names the constitution/charter/design-system as protected paths using the one this row provides — not this row's own job to do for them. §13 is r37's own, confirmed by its own roadmap text ("shared hosts serving several member workshops of a team"). §13a is the bench's own, confirmed by r41's roadmap text depending on r39 without claiming any TEAM- requirement itself.
- **This row's own minimum event list is one event per fact a later brief or a person needs to see happened: a claim made/refined, a claim renewed, a claim expired or released, a role-gated action refused, the roster itself edited (or a roster edit refused), an opinion asked-and-answered-or-expired, a required review satisfied, a delegated-decider or hand-over grant made, ended, or revoked, and a team-knowledge page published (this author's own call, following the SAME "one event per fact a brief needs" discipline r31 already applied — extended, after clarification, to cover roster edits and revocation as their own facts).** No event is added for "overlap shown" or "merge-queue position shown," since both are read-only information surfaced inside an existing brief, not a durable state change of their own — the same reasoning r30 and r31 already applied to their own read-only evidence fields.
- **This row depends only on r38 and r31 (both already done), with no other undone row between them and this one (this author's own call).** r39 was picked directly, continuing the same "actual next unblocked row in the chain" reasoning used for r28, r30, and r31 — it sits immediately after both its own dependencies in the program's committed ordering, and nothing else blocks it.
