# Research: Existing codebases, part 2

No `[NEEDS CLARIFICATION]` markers remain in spec.md (both real ambiguities — whether PR-opening is gated on a
real remote, and the baseline's own repeat-run count — were resolved in `/speckit-clarify` on 2026-12-22). The
decisions below resolve the *technical* unknowns Technical Context named, each grounded in a direct read of the
current codebase rather than assumed.

## R1: Territory storage and its tool-level refusal — a new field plus a second trigger, not a new mechanism

**Decision**: `territory?: string[]` (gitignore-style glob patterns, e.g. `services/billing/**`) is added to
`RoadmapRowDocData` (`durable/src/types.ts`) and to `editRoadmapRow`'s own patch shape, propagated mechanically
through `factory.ts`/`channel/client.ts`/`channel/protocol.ts` exactly as `short`/`deps`/`pinned` already are. The
tool-level refusal (FR-012/FR-013) is a SECOND trigger added to `workers/src/conversation.ts`'s existing
`executeOrPause`: `if (decl.risky || (call.name === "write-file" && input.isOutsideTerritory?.(call.name,
call.arguments)))`, where `isOutsideTerritory` is a new, optional field on `TurnInput`'s locally-duplicated shape,
built and injected from `durable/src/tasks/unit.ts` the SAME way `decisionFor` already is today (line ~97: a
closure over `s`/`task.id`, never a static import).

**Rationale**: Read `contracts/src/tools.ts` directly — its own comment states r21's `risky` flag is "declared
once per TOOL, never per call," a deliberate, settled contract. Territory is inherently per-call (the identical
`write-file` call is safe inside the territory and risky outside it), so reopening that settled, per-tool contract
would be the wrong fix; adding a second, orthogonal trigger at the same dispatch site preserves it. Read
`checks/boundaries.json` directly: `durable -> [contracts, record]` and `workers -> [contracts, record, lane]` —
neither lists the other, confirming `durable` cannot statically import `workers`'s own concrete types (and does
not need to: `workers/src/conversation.ts`'s own header comment already says its `TurnInput` duplicates
`durable/src/types.ts`'s own `WorkersApi` port shape "WITHOUT importing it" — the existing convention this row
extends, not replaces).

**Alternatives considered**: Changing `write-file`'s own static `risky` declaration to `true` — rejected, since
most writes (inside territory) are not risky, and this would pause every single write, not just out-of-territory
ones. Giving territory its own, parallel pause-and-record mechanism — rejected, since `durable/src/tasks/risky-slots.ts`'s
own `waitForDecision`/`decideRisky`/`kiln.risky-decision` plumbing already does exactly "pause, allow once,
record" (confirmed by reading the file in full) — reusing it is strictly smaller than a second implementation of
the same idiom.

## R2: The baseline — a new durable document, triggered by gate0's own approve, not a knowledge page

**Decision**: A new durable document kind, `kiln.baseline` (one per factory, overwritten in place on each
refresh — not an append-only history of past baselines), holding the 3-run pass/fail/flaky classification, build
warnings, lint findings, and untested areas. `durable/src/tasks/baseline.ts` exports `runBaseline(repoPath,
testCommands): Promise<BaselineResult>`, reading `testCommands` from r30's own `scan/src/build-ci.ts` inventory —
passed in as plain data by the `cli`-layer caller (`cli/src/gate-commands.ts`), never imported directly (`durable`
cannot import `scan`; the same `cli`-layer-bridges-the-layers pattern r30's own `scan-commands.ts` already
established for `server`/`knowledge`). The refresh itself is triggered as a side effect of gate0's own `approve`
move settling, in `durable/src/gate/move.ts` (confirmed: this file's own `move.kind !== "approve"` check on
`gateKey === "gate0"` is exactly where admission is decided).

**Rationale**: `scan/src/build-ci.ts`'s own header comment (line 3) already states: "the actual baseline is r31's
own scope" — confirming r30 deliberately left the real execution out, and that this row's own work sits directly
on top of that file's inventory rather than duplicating it. BROWN-2's own text says the baseline is "refreshed at
each Roadmap gate" — gate0's own approve-settling is the one commit point that happens exactly once per admitted
feature, matching that cadence precisely (not, for example, piggy-backing on a full re-scan, which is r40's own
later, separately-cadenced "incremental re-scan" concept). A durable DOCUMENT rather than a knowledge-wiki page,
because Constitution Principle X ("knowledge is context, never authority") reserves the wiki for things that
INFORM, never for a value a gate brief compares against to decide new-vs-pre-existing-vs-not-provable (FR-004) —
that comparison is closer to the risky-decision/roadmap-row precedent (a durable fact a gate reads) than to a
cited knowledge claim.

**Alternatives considered**: Folding the baseline refresh into `packages/scan`'s own `kiln.scan` seven-phase task
— rejected, since that task's own cadence (once per scan, not once per Roadmap gate) does not match BROWN-2's own
"refreshed at each Roadmap gate" text, and conflating the two would make a scan re-run on every gate0 admission,
which nothing in BROWN-2 or BROWN-11 asks for.

## R3: Opening a pull request — the `gh` CLI, from `workshop`, gated on a real remote

**Decision**: A new module, `workshop/src/pull-request.ts`, exports `hasRealRemote(worktreeDir): Promise<boolean>`
(shells to `git remote get-url origin`, treating any non-empty result as a real remote — never cached, always
asked fresh, matching every other git-backed check in this codebase) and `openPullRequest(worktreeDir, opts):
Promise<PullRequestResult>` (shells to `gh pr create --title ... --body ...`, via the same `execFile`/`promisify`
seam `workshop/src/worktree.ts` already uses). Teammate-edit detection (FR-025) is a second function in the same
module, reusing the identical `gh`-shell-out discipline (`gh pr view --json commits` or equivalent, resolved
precisely at `/speckit-tasks` time).

**Rationale**: Grepped the whole codebase for any GitHub/host-API client (octokit, `github.com/repos`, etc.):
zero matches — this row adds the first one. `team/src/git.ts`'s own `commitAndPush` is the closest EXISTING
precedent for "shell to a system binary, caller-supplied remote, no npm dependency, no URL literal in the file" —
but it pushes to the TEAM SPACE's own separate shared repository (`team-space.md`'s own concept), never the
factory's own target codebase; reusing it directly would conflate two different remotes. `workshop/src/worktree.ts`
and `workshop/src/overlap.ts` already own the factory's own target-codebase worktree lifecycle (`git worktree
add/remove`, `git diff --name-only`) — the right existing neighbor for this row's own new git-remote-adjacent
work on that SAME worktree. `gh`, not an HTTP/octokit client, because it is the one tool this very development
program's own workflow already uses to open its own pull requests, keeping this row's new network-reaching
surface to one auditable shell-out with no token-handling code of its own (`gh`'s own existing authentication,
already set up on the host, is reused as-is).

**Alternatives considered**: An octokit-based HTTP client — rejected, since it would be the first npm dependency
with its own credential-handling surface in a codebase that otherwise reaches every external tool (`git`,
`specify`, `ollama`) by shelling to a system binary; adding one specifically for GitHub (and eventually needing a
second for GitLab, etc.) is a larger footprint than one `gh` shell-out needs to justify. Gating PR-opening through
`workers/src/conversation.ts`'s own `checkEgress` — rejected (see Technical Context's own Constraints row):
`checkEgress`'s `{role, content, locality}` shape exists to screen MODEL-provider content for secrets; a `gh pr
create` call sends no model-generated content and has no role, so there is no sensible way to call it that does
not misuse its own contract.

## R4: Real `CODEOWNERS` parsing — a new module, distinct from both of r30's own code-owner fields

**Decision**: `workshop/src/codeowners.ts` exports `parseCodeowners(text): CodeownersRule[]` (gitignore-style
path pattern → owner list, `CODEOWNERS`' own real syntax) and `ownersFor(rules, path): string[]` (last-matching-rule-wins,
`CODEOWNERS`' own documented precedence rule).

**Rationale**: Read `scan/src/profile.ts` (lines 98-100) directly: its own `conventions.codeOwners` field is the
RAW TEXT of the `CODEOWNERS` file, never parsed into rules. Read `scan/src/repository.ts` directly: its own
`codeOwners: Record<string, string[]>` is a DIFFERENT, history-derived "who commits here most" heuristic (built
for r30's own `Ownership.md` page) — neither gives BROWN-5 the real, path-pattern-based ownership rule FR-021
needs ("the real people or teams CODEOWNERS assigns to the paths this feature's own work plan touches"). This row
is the first to need that real parse, and builds it once, read by both the Work plan and Merge gate briefs
(reusing `profile.ts`'s own already-captured raw text as this new parser's input — zero re-reading of the file).

**Alternatives considered**: Extending `scan/src/profile.ts` itself to parse the rules at scan time — rejected,
since `scan`'s own scope (per r30's spec) is read-only profiling/scanning, not territory- or review-gate-facing
logic; the parsed rules are consumed by `workshop`'s own gate-facing code (Work plan/Merge gate briefs), making
`workshop` the right home, with `profile.ts`'s raw text as its plain input.

## R5: Base drift and rebase — reusing `DiffFacts`, never a second diff shape

**Decision**: `workshop/src/rebase.ts` exports `rebaseAt(worktreeDir, point): Promise<RebaseResult>` — shells to
`git rebase` against the current base, then calls `record/config/diff-facts.ts`'s own existing `diffFactsOf` a
second time (once before the feature started, once after the rebase) to compute which of the feature's own
work-plan-named files also changed upstream. A genuine conflict (detected via `git rebase`'s own non-zero exit and
`.git/rebase-merge` presence) stops the function and returns it as a `RebaseResult` carrying the conflict,
surfaced as a decision for a person (FR-032) rather than resolved by this function itself.

**Rationale**: Read `record/config/diff-facts.ts` directly: `diffFactsOf(baseRef, worktreeDir)` already computes a
real `git diff --name-status` against a feature's own base ref — exactly the shape "drift in touched files" needs,
just computed again after a rebase instead of once at Work plan time. No existing rebase wrapper exists anywhere
(grepped: zero) — `workshop/src/worktree.ts`'s own `git worktree add/remove` and `overlap.ts`'s own `git diff
--name-only` are the closest existing precedent, confirming `workshop` (not `record`, which does no process-level
git lifecycle management, only the pure diff computation) is the right home for the actual rebase ACTION.

**Alternatives considered**: A second, rebase-specific diff mechanism — rejected; `DiffFacts`'s own shape already
answers "what changed" precisely, and computing it twice (before/after) is simpler than inventing a second one.

## R6: The real new-event list — 3, not spec.md's own guessed 5

**Decision**: Exactly 3 new event types: `baseline.refreshed`, `pull-request.opened`, `rebase.completed` — one new
catalog file, `contracts/src/events/catalog/process-fit.ts`.

**Rationale**: Read `contracts/src/events/catalog/roadmap.ts` directly: `roadmap.row-edited` already exists
(`{rowId, by, pinned, contentRef, contentDigest}`), committed by the SAME `editRoadmapRow` mechanism territory
reuses (R1) — adding `territory` as a new field on the same row needs no new event, it already fires on any row
edit. Read `durable/src/tasks/risky-slots.ts` directly: `decideRisky` already commits `tool-approval.decided`
(`{unit, tool, callId, decision, decidedBy}`) for every risky-call decision — since R1 makes a territory-outside
write risky through the SAME mechanism, the SAME event already records "a write outside territory was refused (or
allowed once), by whom, and when," with no new event needed. This revises spec.md's own Assumption, which guessed
5 new events before this plan's own direct reads of the existing catalog confirmed two of them already exist.

**Alternatives considered**: A dedicated `territory.write-refused` event, for audit clarity distinct from a
generic risky-tool-call decision — considered, but rejected as unnecessary duplication: the existing
`tool-approval.decided` event's own `tool`/`callId` fields, read alongside the call's own logged arguments (already
part of the existing `ToolCallLogEntry`) and the roadmap row's own `territory` field, already let a person
reconstruct "this call was refused for being outside territory" without a second event saying the same thing in
different words.
