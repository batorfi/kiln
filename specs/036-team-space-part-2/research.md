# Research: Team space, part 2

No `[NEEDS CLARIFICATION]` markers remain in spec.md (four real ambiguities were resolved in `/speckit-clarify`
on 2026-12-22: roster-edit authorization, required-review path scoping, request/grant expiry, and revocation).
The decisions below resolve the *technical* unknowns Technical Context names, each grounded in a direct read of
the current codebase — most load-bearing of all, in `packages/contracts/src/events/catalog/team.ts`'s own
comment (lines 1-7): r38 already registered seven `team.*` events for this row's own scope, `emitted: false`,
"so r39 extends ONE already-agreed list rather than inventing a second one." This plan follows that list rather
than guessing a fresh one.

## R1: Claims — plain signed files in `team/claims/`, verified by signature, not by quorum

**Decision**: A claim is a plain JSON file at `claims/<claimId>.json` in the team-space repository (one of
`repository.ts`'s own four `RESERVED_DIRS`, already created empty by r38's `ensureSkeleton`): `{claimId,
itemId, workshop, paths, kind: "advisory" | "exclusive", createdAt, renewedAt, releasedAt?, signedBy,
signature}`, where `signature = sign(privateKeyPem, canonicalJson({...fields without signature}))` — the exact
primitive `keys.ts`'s own `sign`/`verify` already provides for votes. `packages/team/src/claims.ts` (new) exports
pure functions: `makeClaim`, `refineClaim`, `releaseClaim` (write a new/updated file), `isExpired(claim, now)`
(three quiet days advisory-stale, seven advisory-expired, forty-eight hours exclusive-expired — FR-004, pure,
no I/O), and `overlapsWith(claims, paths)` (pure path-pattern intersection, reusing `contracts/src/glob.ts`'s
`matches`/`parsePattern`, the SAME primitive `durable/src/tasks/territory.ts`'s `isPathOutsideTerritory` already
uses). `subscribe.ts` gains a fourth change-detection pass (alongside its existing roadmap/rules/members passes):
scan `claims/` for added/changed/removed files since the last pull, verify each one's own `signature` against its
`signedBy` member's own known `publicKeyPem` (`listMembers`), and report `{claimsChanged: {added, updated,
removed}}` — never trusting a changed claim file whose signature does not verify, the same "never silently
accepted as fact" discipline `backedByQuorum` already applies to `roadmap.md`/`rules.md`, just checked by
signature instead of by quorum (a claim is one member's own act, not a team-governance change — it needs no
vote).

**Rationale**: `repository.ts`'s own header comment already states claims live in a RESERVED, EMPTY directory
built for exactly this. `subscribe.ts`'s own header comment states plainly: "`durable` is not reachable from
this package... the caller (`cli/src/team-commands.ts`) turns this module's own plain findings into real
committed events" — the SAME caller-commits-the-event discipline this row's own claim/request detection follows,
not a new one. A claim is NOT quorum-gated content (unlike `roadmap.md`/`rules.md`, which are the team's own
shared governance state, changed by proposal-and-vote) — it is one member's own signed fact about their own
workshop's own work, verified the same way a vote already is (one signature, one known public key), never
needing a second member's agreement to take effect. `publish.ts`'s own `pendingFiles`/`commitAndPush` already
pushes whatever is staged under the repository with no awareness of its shape — a claim file needs zero change
to `publish.ts` itself, only a renewal step (R1a, below) that touches the right files before publishing.

**Alternatives considered**: Quorum-gating claims the same way roadmap/rules changes are — rejected: BROWN-4's
and team-space.md's own text both call a claim "advisory," a fact one workshop asserts about its own intent, not
a team-wide decision needing agreement; gating it on a vote would make ordinary, frequent claim activity as
heavyweight as a rules change, which nothing in the spec asks for. A new durable document type replicated into
every subscriber's own `durable` store — rejected: `TeamApi.claims()` (R1b, below) reads the team-space working
copy directly, the SAME pattern `TeamApi.roadmapItems()` already uses for `roadmap.md`, needing no second,
parallel durable copy of team-space content.

## R1a: Claim renewal — a side effect of `publish()`, never a scheduled job

**Decision**: `packages/team/src/claims.ts` also exports `renewOwnClaims(repoPath, workshop, now)`: touches
`renewedAt` on every still-active claim this workshop itself owns, writing the updated file(s) back to
`claims/`. The CLI's own publish command (`cli/src/team-commands.ts`'s existing `publish` subcommand) calls this
FIRST, before computing `pendingFiles` — so a renewal rides inside the SAME commit/push as whatever else is
being published, never a second, separate push. Staleness/expiry itself is never written anywhere as a
background fact — `isExpired(claim, now)` (R1) is computed LIVE, at the moment any brief, the team space screen,
or `overlapsWith` reads the claim — the exact same "compute live, write nothing" discipline `quorum.ts`'s own
`checkQuorum` already uses for `PROPOSAL_EXPIRY_MS`.

**Rationale**: FR-004's own text ("renews automatically every time its own workshop publishes anything") names
publish as the renewal trigger directly — there is no other periodic activity in this codebase to hang a
background timer on, and Constitution Principle VIII (local by default) gives no reason to invent one. Reading
`quorum.ts` directly confirms expiry-as-a-live-computation is already this program's own established idiom for
exactly this kind of time-bound fact — a SECOND, duplicate "write it to disk when it expires" mechanism would be
new ceremony this row does not need.

**Alternatives considered**: A scheduled background sweep that marks claims expired on a timer — rejected, no
scheduler of this kind exists anywhere in the codebase, and nothing reads a claim's own expiry state faster than
the next time a brief or a new, competing claim attempt actually needs the answer.

## R1b: `TeamApi.claims()` / `overlapFor()` — new methods on the existing port, never a parallel read path

**Decision**: `durable/src/types.ts`'s `TeamApi` (already holding `roadmapItems()`) gains two methods:
`claims(): Promise<TeamClaim[] | null>` (every claim in the subscribed team space, or `null` when no team space
is joined — the SAME "absent degrades to not yet available" discipline every other optional port here already
documents) and `overlapFor(paths: string[]): Promise<{ claim: TeamClaim; blocking: boolean }[]>` (pure
computation over the same data, exposed as a second method so callers needing only "is X blocked" do not have to
re-implement `overlapsWith` themselves). Implemented in `packages/cli/src/team-port.ts` (the existing
`makeRealTeamPort`), reading `claims/` directly from the already-pulled team-space working copy, exactly as
`roadmapItems()` already reads `roadmap.md`.

**Rationale**: `types.ts`'s own comment on `TeamApi` explains it lives on `Services` directly because
`full-brief.ts`'s `assembleBrief(s: Services, …)` has only `services` in scope — the new evidence this row adds
to gate0/`"4-plan"`/`"6-review"`/`"9-pr"` briefs (claims, overlap) needs the identical access path, so it is a
new method on the SAME port, never a second one.

## R2: Exclusive-claim enforcement — a third per-call risky trigger, alongside territory's second one

**Decision**: `workers/src/conversation.ts`'s `executeOrPause` gains a THIRD, orthogonal per-call trigger,
alongside the existing static `decl.risky` and r31's own `isOutsideTerritory`: `input.isBlockedByClaim?.(call.name,
call.arguments)`, a new optional closure on `TurnInput`'s own locally-duplicated shape. Built and injected from
`durable/src/tasks/unit.ts` the SAME way `isOutsideTerritory` already is (a closure reading `s.team.overlapFor`
for the call's own target path, true only when `blocking` on an EXCLUSIVE claim NOT owned by this workshop).
Reuses the SAME `waitForDecision`/`decideRisky`/`kiln.risky-decision` plumbing every other risky-call trigger
already shares.

**Rationale**: Grounded directly in this session's own prior reading of `conversation.ts`'s `executeOrPause`
(~lines 417-427): it already carries exactly this "declared risky OR a second, per-call closure" shape for
territory, and a third clause of the identical form is the smallest possible extension — never a second pause
mechanism, never a change to the static `risky` contract `contracts/src/tools.ts` already settled (r21).

**Alternatives considered**: Folding claim-exclusivity into the SAME `isOutsideTerritory` closure (one check
instead of two) — rejected: territory ("is this path mine to touch at all") and claim exclusivity ("is this path,
though mine, currently held by someone else on the team") are genuinely different facts with different sources
(a roadmap row's own field vs. the team space's own claims) and different failure messages (FR-005's own "blocked
by" naming the OTHER workshop) — collapsing them would blur exactly the distinction FR-005/FR-006 need to name.

## R3: PPL-1's roster — a new, optional `roster` field on `workshop.yaml`, read by a new pure checker in `record`

**Decision**: `record/src/config/read.ts`'s `WorkshopConfigFile` gains one new, optional field: `roster?:
{ person: string; roles: string[] }[]`, read/written alongside the existing `roles` (the solo owner's own flat
list, left entirely unchanged — `roster` is `undefined` until the first roster edit, matching FR-015's own
"a workshop with no roster configured yet" wording exactly). A new, pure module, `record/src/config/roster.ts`,
exports `rosterEntries(workshop: WorkshopConfigFile | undefined): RosterEntry[]` (returns the synthetic
single-entry roster `[{ person: workshop.owner, roles: workshop.roles }]` derived from the EXISTING fields when
`workshop.roster` is absent — zero migration needed for every solo workshop already configured today — or the
real `roster` array once one exists), `roleFor(entries, actor, role): boolean`, and `canEditRoster(entries,
actor): boolean` (true when `actor` holds Decider in `entries`, or when `entries` is still the synthetic
single-owner shape and `actor === owner`). `durable -> [contracts, record]` already permits `durable` to import
this directly — no new port, unlike every team-space-sourced fact in this row.

**Rationale**: Read `record/src/config/read.ts` directly: `WorkshopConfigFile.roles` already exists with exactly
the anticipatory comment this spec's own Assumptions section quotes ("fixed at every role the owner holds until
a team adds more people... never read as a real multi-member roster here"), and a repository-wide grep confirms
`parsed.workshop?.roles` has zero real readers today — only `readWorkshopConfig`/`writeWorkshopConfig` touch it.
Read `record/src/config/read.ts`'s OTHER `roles` field (`ParsedConfig.roles`, `readRoles`, backed by
`kiln.config/agents/*.md`) directly and confirmed, by reading real fixture files (`fixtures/kiln.config-valid/
agents/*.md`), that its own `role:` values (`code-reviewer`, `verifier`, `worker`, `planner`, `design-critic`,
`architecture-critic`, `ui-reviewer`) are AI WORKER roles — a completely different concept from PPL-1's five
HUMAN roles (Decider/Operator/Curator/Observer/Auditor) that merely happens to share the English word "roles."
Naming the new field `roster` rather than reusing `roles` anywhere keeps this collision from ever appearing in
code, even though the two concepts never actually collide in practice (confirmed: no AI role file anywhere uses
a Decider/Operator/Curator/Observer/Auditor name).

**Alternatives considered**: A whole new `kiln.config/roster.yaml` file — rejected: `workshop.yaml` already
exists specifically to hold "who owns this workshop and what they may do," and extending it with one optional
field is smaller than a new file with its own read/write/schema-check path. Cryptographically verifying the
actor behind a gate move (binding `--by` to a real signature) — rejected, out of scope: ordinary gate moves have
never been cryptographically signed anywhere in this codebase (confirmed by grep — only team-space acts
are signed); PPL-1's own FR-011 text says "refused, by name," matching the SAME unauthenticated-name discipline
every other `--by` actor string already uses, not a new identity-verification layer this row does not ask for.

## R4: Wiring the roster check into `submitMove`, `armDelegation`/`disarmDelegation`, and wiki edits

**Decision**: `durable/src/gate/move.ts`'s `submitMove` and `durable/src/gate/delegation.ts`'s
`armDelegation`/`disarmDelegation` each gain one new check, early: read the workshop's own config via
`s.configDir` (already available on `Services` the same way every other config-reading call path reaches it),
call `roleFor(rosterEntries(workshop), by, "Decider")`, and `return refused("not-authorized")` when it is false —
the EXACT, already-declared `RefusalReason` literal that has sat unused in `types.ts`'s own `RefusalReason`
union since r25. The wiki-edit command path (resolved precisely at `/speckit-tasks` time, once the exact
call site is confirmed) gains the identical check against the Curator role.

**Rationale**: `types.ts`'s own `RefusalReason` union already names `"not-authorized"` — this row's own job,
per the spec's Assumptions section, is to finally wire a refusal path that returns it, not to invent a new
reason. `move.ts`'s own `submitMove` and `delegation.ts`'s `armDelegation` are the two already-confirmed,
named commit sites every gate decision and every delegation act passes through — adding one check at the TOP of
each, before any other work, is the smallest change that makes "an actor not on the roster never settles
anything" true everywhere it needs to be true at once.

**Alternatives considered**: A single, centralized "authorize this actor" gate called from `walk.ts` before
dispatching to any command — rejected: `move.ts`/`delegation.ts` are already two of several entry points
(the third being the not-yet-named wiki-edit path), and a shared, pure `roleFor` helper already gives every
call site the same answer without needing a single dispatch chokepoint that does not exist today.

## R5: Asking a teammate and hand-over — one request shape, four `kind`s, reusing r38's own seven placeholder events

**Decision**: A request is a plain signed file at `requests/<id>.json` (the SECOND of `repository.ts`'s own
reserved, empty directories): `{ requestId, kind: "opinion" | "required-review" | "delegated-decider" |
"hand-over", from, to, feature, gateId?, scope?: "gate" | "feature", paths?: string[], expiresAt?, signedBy,
signature }`; a response is `requests/<id>.response.json`: `{ requestId, by, decision, revokedAt?, signedBy,
signature }`. `subscribe.ts` gains a fifth change-detection pass for `requests/`, verified by signature exactly
as claims are (R1) — never by quorum, for the identical reason (one member's own act, not a team governance
change). The SEVEN events `contracts/src/events/catalog/team.ts` already registers `emitted: false` for exactly
this shape — `team.request-sent`, `team.request-received`, `team.response-signed` (plus the five claim/overlap
events, R1) — are committed for real by this row; two genuinely NEW events this row's own clarifications added
(opinion expiry, revocation — neither existed when r38 wrote its own seven-event guess) are added alongside them:
`team.request-expired` and `team.request-revoked`.

A **within-workshop** hand-over (team-space.md's own "a person in the same workshop") needs no request file or
grant at all — once PPL-1's own roster (R3) already lists more than one Decider, any of them may already decide
any gate; the hand-over act itself is a lightweight, LOCAL, workshop-only record (reusing `roster.ts`'s own
`roleFor` check, never a signed team-space file) naming who handed the wait to whom, purely for the brief to show
"waiting on: Anna" instead of a generic "waiting on: a Decider" — authorization was already there, this is
routing, not a new grant.

**Rationale**: `team.ts`'s own catalog comment states outright that these seven events are "this row's own best-
reasoned guess at what r39 will need, not a commitment r39 must honor unchanged" — confirming they are meant to
be extended, not replaced, and that a `kind` discriminator on ONE request shape (rather than four separate file
shapes) is exactly what `team.request-sent`'s own `{requestId, to, kind}` field list already anticipates.
Re-reading team-space.md's own §8 table directly: "delegated decider... a workshop names a teammate as a decider
for a specific gate or feature... while on holiday" reads as a standing grant set up in advance; HITL-4's own
"hand-over of a waiting decision" reads as reactive, acting on a gate already open right now — two different
PRD-named acts, but close enough in shape (both move standing to decide to a named person, time-boundable, signed
on both sides when crossing workshops) that one request `kind` enum fits both without forcing them into a single
name. The in-workshop case needing NO grant at all is the one genuine simplification this research found:
PPL-1's own multi-entry roster (R3) already authorizes any listed Decider to decide any gate, so "hand over to
someone already on my own roster" adds nothing to CHECK, only something to NAME in the brief.

**Alternatives considered**: Four separate file/event shapes, one per `kind` — rejected, duplicating
`team.request-sent`/`-received`/`-signed`'s own already-registered, kind-agnostic shape four times over for no
behavioral gain. Treating in-workshop hand-over as a request too (signed, stored in `requests/`) — rejected: it
never crosses a workshop boundary, so none of `requests/`'s own cross-workshop verification machinery (signature
checked against another member's public key) applies; forcing it through that path would be the ONLY
"signed request to oneself" case in the whole mechanism, a worse fit than a small, local, workshop-only record.

## R6: Required review — a path-scoped `TeamRule` kind, satisfied by the SAME request/response mechanism

**Decision**: `TeamRule`'s own `kind` union (`repository.ts`, currently just `"protected-path"`) gains a second
member: `{ kind: "required-review"; paths: string[]; reviewer?: string }` (an empty `paths` array means "every
feature," per the 2026-12-22 clarification). Satisfying one is simply a `requests/<id>.json` of
`kind: "required-review"` answered by a matching `response.json` with `decision: "approve"` — the SAME mechanism
R5 already builds, with no separate "satisfaction" concept of its own. `contracts/src/glob.ts`'s existing
`matches`/`parsePattern` (the SAME primitive claims and protected paths already use) decides whether a feature's
own touched paths trigger a given rule.

**Rationale**: `repository.ts`'s own `TeamRule` interface already documents itself as deliberately extensible:
"a richer kind... is content the SAME shape carries, built out fully by a later row" — this row is that later
row, and a required review is, mechanically, nothing but a review REQUEST with a team-rule-level trigger
condition instead of a one-off ask — reusing R5's own request/response shape rather than inventing a second
"satisfied" concept keeps exactly one place that knows what a signed approval looks like.

## R7: Mirroring reviews, CI, and merge-queue position — new methods on the existing `PullRequestApi`, never inside `packages/team`

**Decision**: `durable/src/types.ts`'s `PullRequestApi` (already holding `open`/`teammateEdits`) gains three
methods: `postReview(feature, prUrl, approval): Promise<{status: "posted"} | {status: "failed"; failureReason:
string}>` (shells to `gh pr review --approve`, mirroring a KILN-signed approval onto the real pull request),
`requiredChecks(feature, prUrl): Promise<{name: string; status: "pending" | "passed" | "failed"}[]>` (`gh pr
checks`, filling `full-brief.ts`'s own long-standing `evidence.ciResult = "not yet available"` placeholder for
real), and `queuePosition(feature, prUrl): Promise<{position: number; total: number} | "no-queue">` (the code
host's own real merge-queue state, mirrored for display only). Implemented in `packages/server/src/pull-
request-port.ts` (the SAME file that already shells to `gh` and already holds a workshop-store-derived worktree
path for `open`/`teammateEdits`) — never inside `packages/team`.

**Rationale**: `checks/boundaries.json` restricts `team -> [contracts, record, durable]` — it cannot reach
`workshop` or shell out the way `server`'s own existing port legitimately already does; `durable/src/types.ts`'s
own header comment on `PullRequestApi` already states it is "implemented in packages/cli from packages/
workshop's own pull-request.ts and worktree registry" (now, post-implementation, `server`) — the new methods sit
exactly where `teammateEdits` already sits, reached the SAME way, for the SAME reason.

**Alternatives considered**: A new, parallel port on `packages/team` for host-review-mirroring specifically —
rejected: `team -> [contracts, record, durable]`'s own import list makes this structurally impossible without
widening a boundary this row has no reason to touch; the existing `PullRequestApi` is already the one and only
seam to the real pull request.

## R8: Filling the Merge gate's own placeholder evidence — `ciResult`/`requiredReviewers`, plus new `evidence.requiredReviews`/`evidence.queuePosition`

**Decision**: `full-brief.ts`'s `"9-pr"` block's own `evidence.ciResult = "not yet available"` and
`evidence.requiredReviewers = "not yet available"` literals (lines 357-358) are replaced with real calls to
R7's own new `PullRequestApi` methods when `s.pullRequest` is present, falling back to the SAME "not yet
available" string when it is absent — the identical "absent degrades to not yet available" discipline every
other optional port here already documents (`evidence.pullRequest`, `evidence.teammateEdits`, right above them).
Two NEW evidence fields are added alongside: `evidence.requiredReviews` (every `required-review` `TeamRule`
whose `paths` match this feature's own touched paths, each shown outstanding or satisfied by name — R6) and
`evidence.queuePosition` (R7's third method, or `"no-queue"`). `evidence.claims`/`evidence.overlap` (R1b) are
added to gate0, `"4-plan"`, and `"9-pr"` alike (FR-006's own "shown... in Roadmap, Work plan, and Merge gate
briefs").

**Rationale**: The existing comment directly above the two placeholder lines already says, verbatim: "nothing
in this codebase ingests real CI/host-review state yet" — naming these two lines as the exact seam this row
fills, written by this very program at r31's own time in anticipation of r39. No new gate-brief ASSEMBLY
mechanism is needed; `assembleBrief`'s existing per-gate-key branches already have a place reserved for each.

## R9: Team knowledge — one more `Consumer`, mirroring `workshop-pin.ts` exactly, plus a `teamNewerVersionExists` signal

**Decision**: A new module, `knowledge/src/team-pin.ts`, exports `makeTeamPinConsumer(vaultPath, teamKnowledgePath):
Consumer` — the SAME `Consumer` interface `workshop-pin.ts` implements, doing the SAME plain recursive copy, this
time from the team space's own reserved `knowledge/` directory into the factory vault's `team/` subdirectory, at
the identical gate0-admission commit point. `full-brief.ts`'s `addsToKnowledgeOf` gains a
`teamNewerVersionExists` boolean, computed the SAME way `workshopNewerVersionExists` already is (comparing the
pin's own admission time against the latest `wiki.team-updated`-equivalent event — resolved to the exact event
name at `/speckit-tasks` time).

**Rationale**: `workshop-pin.ts`'s own header comment already states the pattern in full; mirroring it one tier
up needs no new idea, only a second directory pair and a second `Consumer` registration — `addsToKnowledgeOf`'s
own existing `workshopNewerVersionExists` field is already named generically enough that adding a sibling rather
than renaming it keeps both tiers' own "live state has moved on" signal independently checkable.

## R10: The Team space and People screens — two data-source modules, following r33's own precedent exactly

**Decision**: `cli/src/team-space-screen.ts` and `cli/src/people-screen.ts` (new), each exporting one function
reading real state (claims via `TeamApi`, roster via `record/src/config/roster.ts`, requests, team rules,
published progress) and shaping it into the SAME JSON structure `data/s10-team-space.js`/`data/s18-people.js`'s
own already-approved fixtures already use — read directly, in-process, the SAME "data-source module" pattern
`cli/src/models-and-policy-screen.ts` already established for S9.

**Rationale**: Confirmed directly in this session's own prior reading of both fixture files and of
`models-and-policy-screen.ts`'s own first ~60 lines: the convention is already settled program-wide, and the two
screens' own fixture shapes are genuinely different (team-wide state vs. a per-workshop roster) — kept separate
for the same reason spec.md's own Assumptions section already states (a roster is needed independent of whether
a team space exists at all; team-wide state is not).
