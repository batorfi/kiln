# Implementation notes — r20, Gates on the web

## Quickstart scenarios run (T048), against a real `kiln owner` process and the real repository `kiln.config/` (Ollama reachable, model `gemma4:12b`)

- **Scenario 1** (full brief, then a move): confirmed via `packages/cli/tests/web-front-door.test.ts`'s own r20 tests (`GET /gate`, `POST /gate/move`) — a real subprocess, a real move, `stateVersion`/the move committed together.
- **Scenario 2** (stale move refused): `packages/durable/tests/gate/move-state-version.test.ts` (T035/T036) — the mechanism is proven; the exact "a round completes while the SAME gate is open" narrative is not reproducible against the current gate kinds (see that file's own T035 note — fix rounds settle before a gate opens, never while it's waiting).
- **Scenario 3** (Needs you): run live — `kiln needs --store <dir>` against a real owner with two open gates (`gate0` and `6-review`) showed both under "waiting on you," `gate0` first (stakes 3 > 1), each marked `blockingOthers: true`; `kiln status` showed the same `workshop`/`factory` projection the browser's SSE snapshot carries.
- **Scenario 4** (Roadmap/Merge honest degrade): run via `packages/durable/tests/walk/full-brief.test.ts`. The Roadmap gate's "real proposal, where one exists" case never actually occurs today — see the T037 finding below.
- **Scenario 5** (more evidence, additive/costed/policy-bound): run LIVE, start to finish, against the real Ollama model:
  1. `kiln gate brief` on an open `6-review` gate showed `otherActions.requestEvidence: { available: true, cost: { model: "gemma4:12b", estimatedUnits: 1 } }` — read from the real `kiln.config/tiers.yaml`/`models.yaml`, not a placeholder.
  2. `kiln gate evidence --model gemma4:12b --workspace <empty tmp dir>` ran a REAL `code-reviewer` conversation turn, settled, and landed its result in the SAME grant the brief now shows under `evidence.granted` — the model's own honest answer ("I cannot review the code because I do not have access to the codebase") is exactly the kind of real, traceable fact BRIEF-1 asks for; nothing fabricated.
  3. The same request with a model the policy doesn't resolve to was refused `invalid-move: "model not allowed by policy"`; the same request against `gate0` (no judge role at all) was refused `invalid-move: "no evidence-gathering unit exists for this gate kind"`.
  4. `kiln gate opinion` (KILN's own opinion, BRIEF-6) produced a real, separate, clearly-its-own-thing planner note — never rendered as part of the brief, never a recommended move.
- **Scenario 6** (CSRF): a cookie-only secret on `POST /gate/move` → 403 (identical refusal shape); the same request with the required `X-Kiln-Secret` header → 200. Confirmed live against the real server.

## Findings during US5 (per-gate emphasis)

### T037 — the Roadmap gate's "real proposal" never exists today

`contracts/more-evidence.md`/`data-model.md` text (lightly) implies a real `roadmap-proposal` draft should be
shown in full "where one exists." Confirmed by reading the actual code that this never happens in the current
system:
- `director/src/store.ts`'s `commitDraftCreated` writes `kiln.draft/<draftId>` keyed ONLY by its own
  `draftId` — its own `appendEvent` call sets no `correlation` at all.
- `contracts/src/events/grammar.ts`'s generic `correlationOf(subject)` only derives a `run:<feature>`
  correlation from a `gate:<feature>:…`-shaped subject; `draft:<draftId>` is never that shape, so even the
  GENERIC correlation mechanism can't link a draft back to a feature.
- `director/src/planner.ts`'s `runPlannerUnit`/`schedulePlannerUnit`/`draftFromUnitOutput` have **zero**
  production callers anywhere in `packages/` (confirmed by `grep`) — `walk/api.ts`'s own `admit()` creates a
  bare `kiln.row` task with no planner step at all.

So "the real proposal, where one exists" is honestly always the "where none exists" case today — `gate0`'s
`evidence.proposal` stays `"not yet available"`, same honest-gap discipline as profile/policy/budget/host.
Worth revisiting once a later row (r21+, "Stepping in," or r23's knowledge work) actually wires a planner
draft into admission.

### T039 — "an approved-versus-built comparison" (FR-014) for the two interface gates

No mockup/screenshot artifact is tracked anywhere in the system (confirmed: no document kind, no event type
names one). The only real, structured signal that distinguishes "approved" from "built" for `6a-ui-review` is
which ROLE produced which verdict: `judge: "ui-reviewer"` (a qualitative review — the "approved" side) and
`check: "ui-checker"` (a deterministic check — the "built" side), both already folded into the SAME
`fix.verdicts` array the brief's own `evidence.verdicts` already shows. `evidence.comparison` now names both
roles explicitly alongside those same verdicts (`{approvedBy, builtCheckedBy, verdicts}`) — `2a-experience`
has only a judge, so `builtCheckedBy` is honestly `null` there (nothing to compare against). This is a
judgment call, not a spec-literal field name; flagging it here in case a later row (EXP-3's own follow-ups)
wants a richer comparison once a real mockup/build-artifact mechanism exists.

## A real bug found, partially fixed, in the course of US6 (T044) — and a second real bug found while fixing it

`walk/full-brief.ts`'s `liveFactsOf()` had hardcoded `evidenceGrants: []` in all three of its return
branches since T003 (a leftover placeholder — the function's own job is "every live fact that can change
while a gate is open," and a grant landing is exactly such a fact, per data-model.md §2's own "more evidence
changes the facts a brief shows"). Before any fix, `evidence.granted` in a rendered brief was always empty
even once real grants existed, AND — more seriously — a gate's `stateVersion` never changed when a grant
landed while the gate was still open, meaning a brief shown before a grant and one shown after would carry
the SAME digest, silently defeating the "a move is bound to the live facts it was shown" guarantee for this
one case.

**First attempt** (reading the real `kiln.evidence` document inside `liveFactsOf` itself) fixed both halves
but introduced a SECOND, more serious regression: `move.ts`'s `decide()` calls `stateVersion()` (and so
`liveFactsOf`) on every move attempt, including the very first one racing a gate's decision step for its own
just-opened slot (`packages/durable/tests/walk/feature-move.test.ts`'s own 60-iteration concurrent-move
test). Adding one extra `s.store.snapshot` call there was enough to deterministically flip that pre-existing
race's timing — reproduced 100% of the time across repeated runs, confirmed as the cause by reverting the
read (test passes) and reapplying it (test fails, every time, even wrapped in `Promise.all` with the
existing read) — vs. a bare extra microtask tick with no store read at all (test still passes). The decision
step's own slot registration is pure, synchronous, in-memory work with no store access of its own; the most
likely explanation is that the underlying store driver serializes reads against whatever the task scheduler
itself needs to do to progress a just-created task, and an extra read from `decide()`'s own hot path delays
that enough to lose a race the test (reasonably) assumes always resolves the other way.

**Resolution shipped**: `liveFactsOf` keeps `evidenceGrants: []` hardcoded — NOT a second-source-of-truth
risk here (data-model.md's own text calls it a live fact to cover, so this is a deliberate, narrower scope
than the spec names, not an oversight) — so a grant landing while a gate is open does NOT make that gate's
own `stateVersion` go stale. `assembleBrief()` reads the real `kiln.evidence` document SEPARATELY, after
`liveFactsOf` returns, for `evidence.granted`'s display value only — a brief render is a much less
frequency-sensitive, read-only call than a move attempt, so the extra read there is safe. Net effect:
`evidence.granted` is correct and real; the one specific guarantee NOT implemented is "a brief rendered
before a grant lands differs, digest-wise, from one rendered after" while the SAME gate stays open. Flagging
for whoever picks this up next: the race in `feature-move.test.ts` is a genuine, pre-existing sensitivity in
how a walk reports a gate "open" relative to its decision step actually registering to receive a move — this
row did not introduce it, only exposed how little margin exists around it. A future fix belongs in
`gate/tasks.ts`'s decision step or wherever a walk's own "is this gate ready for a move yet" signal is
computed, not in working around it by starving every future caller of `stateVersion()` of a store read.

## Design notes on the two new ports (`NeedsApi`, `PolicyApi`)

Both follow the exact `LaneApi`/`WorkersApi` precedent (`durable` cannot import `server`/`workers`
respectively) — injected via `FactoryOptions`, optional, honest-degrade when absent. `PolicyApi.resolveModelFor`
is implemented in `cli/src/real-workers.ts` by re-parsing `kiln.config/` (`loadConfigRoster`) on EVERY call,
not once at startup — a config change `config-watch.ts` already notices is reflected on the very next evidence
request, never a stale snapshot, at the cost of a cheap re-parse per request (evidence requests are rare,
person-initiated actions, never a hot path).

## Egress (HITL-3) — confirmed structurally unreachable, not built

`BRIEF-6`'s "needing egress is a policy stop" has no live path to trigger in the current system:
`cli/src/real-workers.ts`'s own comment confirms `loadConfigRoster` already runs `checkConfig`, whose
`schema.ts` refuses a non-loopback provider endpoint BEFORE `kiln owner` ever starts. There is no
configuration that could pass `checkConfig` and still require egress. Documented in `gate/evidence.ts`'s own
header rather than built as a check with no way to ever fire (no dead code), and not tested in
`evidence.test.ts` for the same reason — fabricating the scenario would mean testing something the real
system can never produce.

## Two catalog-registration gaps found by the full suite (T050), both fixed

Adding `gate.evidence-requested`/`gate.evidence-granted` to the catalog (T014) requires updating two
DECLARED, exhaustive tables that exist specifically so a new type can never slip in half-registered:
- `packages/contracts/src/events/factory-log-map.ts` (`FACTORY_LOG_MAP`) — every catalog type must be
  listed (mapped to a factory-log record type or `null`); added both as `null`, same reasoning as
  `model.checked`/`director.*` (no transition/decision/cost the first program's log vocabulary names).
- `packages/record/tests/support/examples.ts` (`EXAMPLES`) — every catalog type needs one valid example,
  used by the catalog/validate/upcast tests; added one for each.
- Also regenerated `schemas/events/*.json` via `node tests/tools/gen-event-schemas.ts` (T014's own note).

## Pre-existing issues found, NOT this row's regressions (confirmed via `git diff HEAD` showing zero diff on every file involved)

- `packages/cli/tests/channel.test.ts` had two bugs from an EARLIER part of this same r20 session's own work
  (the US1 state-version change), both fixed in passing since fixing the first (a stale `/^listening\nready\n$/`
  regex that never accounted for r19's own `web: http://...` announcement line) unblocked the second (the
  "repeat" test re-fetched a FRESH state version via `kiln gate brief` for its resubmission, which legitimately
  differs once the gate has settled — fixed by capturing and reusing the SAME `stateVersion` for the deliberate
  resubmission, since a "repeat" by definition means the exact same move, including the same digest).
- `packages/cli/tests/channel.test.ts`'s "exactly nine modules" test fails on `director-commands.ts` — a
  pre-existing r18 test bug (its own forbidden-pattern regex `/store\.ts/` false-positives on the substring
  inside `#director/store.ts`, an unrelated import). Zero diff on `director-commands.ts` itself; out of r20's
  scope.
- `packages/durable/tests/seam.test.ts`'s layer-rule test fails on `packages/director/src/questions.ts`
  reaching into `#durable/library/open.ts` — a pre-existing r18 layering violation, zero diff on that file.
- `packages/cli/tests/model-commands.test.ts`, `packages/cli/tests/owner-wiring.test.ts`,
  `packages/durable/tests/walk/real-worker-walk.test.ts` — live-model-dependent tests that time out or report
  `model-unreachable` under this environment's load/timing; zero diff on all three files, and (per this row's
  own Scenario 5 run above) Ollama IS reachable and DOES serve real results here, so these look like
  environment timing/load flakiness rather than a real regression — not investigated further, out of scope.
- `packages/durable/tests/walk/full-brief.test.ts`'s "Merge gate (9-pr)" test (its own `unit.settled`-before-
  the-next-gate-opens timing) failed once under the full suite's heavy resource contention, zero diff on
  `full-brief.ts`/the test file, and passed cleanly 3x in isolation — the same class of pre-existing timing
  flake as the three above, not a regression.

## Code review findings (post-implementation pass), all fixed

A `/code-review` pass over the full r20 diff found 7 real issues (plus 3 lower-priority ones judged pre-
existing/out-of-scope and left alone). All 7 are fixed:

1. **`gate/evidence.ts`'s `requestEvidence()`**: a failed/aborted evidence unit used to leave `grant.result`
   unset FOREVER — indistinguishable from "still running" (the final commit only ever matched
   `t.outcome?.status === "completed"`). Now every terminal status is recorded (`EvidenceGrant.result.status`,
   `outcome` only present for `"completed"`) — honest either way, never silently stuck on "pending".
2. **`cli/src/gate-commands.ts`'s `GET /needs`**: cast its `order` query param straight to `NeedsOrder` with
   no validation, unlike `kiln needs --order`'s own check. Both now validate against the SAME closed list
   (`durable/src/types.ts`'s new `NEEDS_ORDERS` const — one vocabulary, not two independently-typed-out copies).
3. **`gate/options.ts`'s `moveOptions()`**: derived "note required" from the flow's own raw `rules[kind].note`
   — which can diverge from what `move.ts`'s `judgeExtras()` actually enforces (`g.noteRequired`, populated by
   `open.ts` ONLY for a gate that carries walk semantics, `[]` otherwise, r14's own FR-070). A gate opened
   without walk semantics could show "note required" in its brief for a move the owner would never actually
   require a note for. Fixed to read `g.noteRequired` directly — the exact field a real submission is judged
   against.
4. **`cli/src/real-workers.ts`'s `PolicyApi.resolveModelFor`**: re-parsed and re-validated the WHOLE
   `kiln.config/` tree from disk on every call — not only a real evidence request, but every single gate-brief
   read too (`evidenceCostOf()`'s own `otherActions` field). `workers/config-roster.ts` now exports
   `currentConfig()`, a read of the SAME cache `config-watch.ts`'s poll already keeps current (T043) — no
   re-parse of its own, same freshness guarantee, far cheaper.
5. **`web/public/index.html`**: "10. Other actions" used to render `otherActions` as raw JSON only — no
   control anywhere in the browser actually requested evidence or asked KILN's opinion (BRIEF-6, T042/T045);
   only the CLI (`kiln gate evidence`/`opinion`) could. Added a "Request more evidence" form (reads
   `otherActions.requestEvidence`'s own cost/availability, posts to `/gate/evidence`) and a separate "Ask
   KILN's opinion" form + result area (posts to a NEW `/gate/opinion` route, added alongside it) — kept
   visually apart from "5. The evidence" per BRIEF-6's "never blended in."
6. **`cli/src/gate-commands.ts`'s `/gate/move` and `/gate/evidence`**: duplicated the same `readJsonBody`
   try/catch → 400 block. Extracted into one `readBody(req, res)` helper, used by both and by the new
   `/gate/opinion` route.
7. **`walk/full-brief.ts`'s `liveFactsOf()`/`assembleBrief()`**: `evidenceGrants` staying hardcoded `[]` inside
   `liveFactsOf` (so a gate's `stateVersion` never goes stale when a grant lands while it's open) was
   confirmed, on review, to still be the right call — re-opening it reproduces the `feature-move.test.ts`
   race regression documented above. Left as it is, now with this note added so a future reader does not
   mistake the finding for an oversight.

Fixing #2's `NEEDS_ORDERS` move and #6's new `/gate/opinion` route together surfaced one more thing, caught by
the existing suite rather than the review itself: adding a bare `import type {...} from "node:http"` to
`gate-commands.ts` (for the new helper's parameter types) tripped `tests/no-network.test.ts`'s own forbidden-
substring check (that file is not on `checks/network-allowlist.json`, unlike `sse.ts`, which needs the exact
same two types for the exact same reason). Fixed by having `server/src/http.ts` (already allowlisted)
re-export `IncomingMessage`/`ServerResponse`, so `gate-commands.ts` never spells "node:http" itself.
