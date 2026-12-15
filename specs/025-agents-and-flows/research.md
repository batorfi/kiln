# Research: Agents and flows (r26)

Every item below was checked directly against the real code before being written down; none is asserted from the
concept docs alone.

## R1 — The flow engine already has r26's own shape reserved; only the file loader is missing

**Decision**: Build ONE new loader (`record/src/config/flow-files.ts`, paralleling `read.ts`'s existing idiom) that
reads `kiln.config/gates/*.md` (frontmatter + body) and `kiln.config/flows/*.yaml` and produces exactly the
`GateDefinition`/`FlowDefinition` shapes `packages/contracts/src/flow/types.ts` already declares — no new engine,
no new validator, no new type beyond what this research finds genuinely missing (R3, R4).

**Rationale**: `packages/contracts/src/flow/types.ts` already carries `origin?: "built-in" | "added"` and
`after?: GateKey` on `GateDefinition`, with their own doc-comments naming this row by number: *"Absent = built-in.
`added` is r26's: the check refuses arming on it and follows `after` for cycles"* and *"Reserved for added gates
(r26): where the gate sits."* `validate.ts`'s `validateFlow` already branches on `isAdded(g)` for the
arming-point refusal (`flow-arming-added-gate`) and for built-in-order checks, and already walks `after` pointers
for cycle detection (`flow-cycle`). None of this is latent dead code — `contracts/tests/validate.test.ts` and
`checks/tests/flow-check.test.ts` already exercise it indirectly through the shipped v2 flow, which has no added
gates, so the "added" branches are currently unreached by any real data, only by their own type declaration. This
row is what finally supplies data that reaches them.

**Alternatives considered**: A second, parallel validator for added gates was rejected — `validateFlow` is
already written generically over "every gate, built-in or added," and duplicating it would let the two drift.

## R2 — Two distinct "required" mechanisms must not be conflated

**Decision**: Keep `applicability()`'s existing `"required"` outcome (a PERSON forcing an otherwise-inapplicable
gate to apply at admission, spec Clarification "team-required gates" cites this) entirely separate from a NEW,
flow-file-level marker — `GateDefinition.teamRequired?: { paths?: readonly string[]; labels?: readonly string[] }`
— that `kiln check flow` checks structurally: a chosen flow may not omit a gate whose `teamRequired` rule matches
the feature's own admission facts. The first is a per-feature, per-admission human override; the second is a
per-flow, build-time constraint on which flows are even choosable.

**Rationale**: Conflating them would mean a team-required gate could be silently dropped by anyone who simply
never clicks "require" at admission — the opposite of what FLOW-5's "team-required gates by path or label" means.
Confirmed directly: `applies.ts`'s `required` parameter is a list of gate keys supplied AT CALL TIME by whoever
runs admission, not a property of the flow data itself — there is nothing in today's code that a flow FILE could
set to force this for every future admission matching a path, which is exactly FLOW-5's own ask.

**Alternatives considered**: Reusing `appliesWhen` itself with a `required: true` flag was considered, but
`appliesWhen`'s own semantics ("when does this gate apply at all") and "is dropping it from the chosen flow
illegal" are different questions — folding a second question into one field would make `validateFlow`'s new
check (R3) harder to express as a single, clearly-named fault code.

## R3 — `kiln check flow`'s missing rule: "required gate missing" (FLOW-7)

**Decision**: Add one new check inside `validateFlow` (`packages/contracts/src/flow/validate.ts`): for every gate
across EVERY flow configured in the workshop (not just the one being validated) that carries `teamRequired`,
confirm the flow under check either includes that gate or does not match its `paths`/`labels` rule against the
workshop's own declared required-gate facts. A missing required gate for a matching flow becomes a new fault code,
`flow-required-gate-missing`, reported alongside every other fault in the same all-or-nothing pass `validateFlow`
already runs (FR-015).

**Rationale**: FLOW-7's own text (`extensible-flow.md` §9) lists "team-required gates present for matching
features" as one bullet among the others `validateFlow` already implements structurally the same way (anchors,
placement, cycles) — this is the one bullet with no existing branch at all, confirmed by reading the whole
function (`validate.ts:19-159`): no `teamRequired`, no required-gate pass exists today.

**Alternatives considered**: Checking this at admission time only (inside the Roadmap-gate decision, R6) instead
of inside `validateFlow` was rejected — `kiln check flow`'s whole point (and FLOW-7's own text) is that a BROKEN
flow file is refused before anyone ever tries to admit a feature with it, the same fail-closed discipline every
other `validateFlow` rule already gives.

## R4 — `applies_when`'s diff predicates: three hardcoded UI facts today, a generic deterministic set for added gates

**Decision**: Add a NEW, generic `DiffFacts` interface (`contracts/src/flow/types.ts`) alongside the existing
`BuiltFacts` — `dependencyChanged`, `lockfileChanged`, `fileTypesChanged: readonly string[]`, `sizeExceeds:
readonly number[]` thresholds matched — and a small, real, deterministic check
(`contracts/src/flow/diff-facts.ts`) that computes them from a `git diff --name-status` against a feature's own
admission base, reusing the SAME `globProblem`/`firstMatch` glob machinery `applies.ts` already uses for `paths`.
`BuiltFacts`'s own three existing fields (`ui_files_changed`, `tokens_changed`, `routes_changed`) are untouched —
they stay whatever still-manual mechanism supplies them today.

**Rationale**: Confirmed directly that `BuiltFacts` is never actually COMPUTED anywhere in production code today —
`durable/src/walk/input.ts:59` only ever RECEIVES it as an already-computed value from whichever caller drives the
walk (today, only tests supply one). FLOW-4's own text is explicit that added-gate diff predicates must be
"computed by checks, never by an LLM" — this row is the first to need a REAL computation, since it is the first
to add gates whose `applies_when` can mid-flight turn on for a reason nobody hand-supplies. Reusing the existing
three-field `BuiltFacts` shape for the new, broader predicate set was rejected (next paragraph) because the two
serve genuinely different gates with different lifecycles.

**Alternatives considered**: Widening `BuiltFacts` itself with the new fields, rather than adding a sibling
`DiffFacts`, was rejected: `BuiltFacts` is read only at UI review's own fixed slot (`atUiSlot`, after
Implementation) for the two BUILT-IN interface gates; an added gate's `applies_when` may need re-evaluating at
EVERY gate crossing (FLOW-6 step 4's "the next gate's brief says so"), not just one fixed slot — the two need
different call sites and should not share one type that implies one evaluation point.

## R5 — Per-feature flow choice: today's `flowOf` is a closed `"v1" | "v2"` lookup; this row widens it, never replaces it

**Decision**: Add a `FlowRef` type — `{ kind: "builtin"; version: "v1" | "v2" } | { kind: "custom"; name: string;
version: number }` — and a loader-backed registry (`record/src/config/flow-files.ts`'s own export) that
`durable/src/gate/flow.ts`'s `vocabularyOf`/`noteRequiredOf` consult for a `"custom"` ref, falling through to the
EXISTING `flowOf(version)` lookup (`contracts/src/flow/index.ts:23-28`) unchanged for `"builtin"`. A feature's
own pinned flow is recorded as one `FlowRef`, stored and replayed exactly where today's bare `"v1"`/`"v2"` string
already is.

**Rationale**: Confirmed directly: `contracts/src/flow/index.ts`'s `flows` constant is a two-key object literal
(`{ v1, v2 }`) and `flowOf` explicitly throws on anything else; `durable/src/gate/flow.ts:7` hardcodes the same
two-value check. Both are small, pure, already-isolated seams — exactly the kind of "one seam" the constitution's
own Dependencies section asks every external surface to be reached through, which is why widening THESE two
functions, rather than teaching every caller about custom flows individually, is the whole of this change.

**Alternatives considered**: Keying a custom flow by name alone (no version) was rejected — FLOW-6's own "pinned
with gate versions at admission" requires the SAME flow name to be able to change later without altering a
feature already pinned to an earlier version of it, mirroring exactly how `agent.version-changed` already keeps
every prior role version forever (R8 reuses the identical discipline).

## R6 — Proposing and pinning a flow at the Roadmap gate reuses the existing admission-facts seam, not a new one

**Decision**: The Roadmap gate's existing proposal step (which already computes `AdmissionFacts` — paths, labels,
journeys — for the two built-in interface gates' own `applies_when`) is extended to ALSO evaluate every configured
flow's and added gate's `appliesWhen`/`teamRequired` against those SAME facts, producing the flow proposal (factory
default, or a matching variant, each with a reason) FLOW-6 step 1 describes. The person's choice and the resulting
`FlowRef` (R5) are recorded on the SAME admission event the Roadmap gate already commits.

**Rationale**: `AdmissionFacts` (`contracts/src/flow/types.ts`) already exists and is already computed once per
admission for the interface gates' own applicability — reusing it for flow-level applicability is additive, not a
second computation of the same facts from scratch.

**Alternatives considered**: A dedicated "flow proposal" pass computing its own, separate facts was rejected —
it would risk the admission-time paths/labels and the flow-proposal-time paths/labels disagreeing on the same
feature, which the single shared `AdmissionFacts` computation makes structurally impossible.

## R7 — A try-run reuses the existing real-worker conversation machinery in a REPLAY mode, writing to its own record only

**Decision**: `kiln gates try <gate> --on <feature>` (new CLI command, `cli/src/gate-try-commands.ts`) opens the
named feature's own store READ-ONLY, reads its state at the point the named gate would sit, and drives the SAME
author/judge conversation machinery `workers/src/conversation.ts` already runs for a live gate — but against a
throwaway, in-memory `Services` projection rather than the feature's real one, so nothing it does can commit a
real event to that feature's own stream. The replay's own occurrence (who ran it, against which feature, which
gate, which role version) is recorded as one `agent.try_run` event in the WORKSHOP's own store (R9), never the
feature's.

**Rationale**: `workers/src/conversation.ts`'s own conversation driver already separates "run the conversation"
from "commit its result to a real gate" (the two are already distinct calls in every existing gate-crossing path,
confirmed by reading `durable/src/gate/evidence.ts`'s own call site) — a try-run is simply the first half invoked
without the second ever happening, which is why "changes nothing" (FR-032) is achievable without inventing a
sandboxed fork of the whole walk engine.

**Alternatives considered**: Running the try-run against a REAL temporary copy of the feature's store (a
filesystem copy, the same idiom `worktree.ts` uses for a factory's own worktree, r25 R10) was considered and
rejected as unnecessary: the conversation driver already works from an in-memory `Services` snapshot without
requiring a real store on disk, so copying one would add I/O this row does not need.

## R8 — Judge-version-needs-a-try-run gate reuses the SAME version-bump check path r17 already built for `agent.version-changed`

**Decision**: Extend `config-commands.ts`'s existing `--apply` version-bump pre-check (the same one that already
refuses an invalid `kiln.config/agents/<role>.md` edit before it commits, per `checkConfig`'s all-or-nothing gate)
with one more rule: if the changed role is a JUDGE (per the caller's own `FlowRoster.judges`, R1's loader now
widened to include added gates' judges too) or is marked team-shared, the new version may only commit once at
least one `agent.try_run` event already names that exact version. A producer role's version change is unaffected.

**Rationale**: `config-commands.ts` already runs one all-or-nothing check (`checkConfig`) before any file's version
bump commits (`apply.md`'s own documented discipline, confirmed directly in the file's own header comment) — this
is the same mechanism, one more rule, not a second commit path to keep in sync with the first.

**Alternatives considered**: Enforcing this at CONVERSATION time (refusing to let a judge run on the new version
rather than refusing the version bump itself) was rejected — it would let an un-tried version sit configured and
silently fail the first time it is actually needed, instead of refusing the configuration change itself, which is
the more honest, fail-closed moment per constitution V's own "nothing is ever inferred from absence."

## R9 — `agent.try_run` is a genuinely new event; its home is `contracts/src/events/catalog/config.ts`, beside `agent.version-changed`

**Decision**: Add `"agent.try_run"` to the same string-literal union `config.ts:24` already defines
`"agent.version-changed"` in, with its own payload (role, version tried, gate, feature, actor, a reference to the
replay's own stored brief). Committed through the workshop's own `kiln.host/` store and event log (r25's
`durable/src/record/simple-log.ts`), since a try-run is workshop-level activity about a role, not a fact any one
factory's own record needs to carry.

**Rationale**: `docs/concepts/configuration.md` §10 already names `agent.try_run` in the same sentence as
`agent.version-changed`, `host.joined`, `host.measured` — confirmed directly that `agent.version-changed` exists
in `config.ts:24` today and `agent.try_run` does not exist anywhere in the catalog yet.

**Alternatives considered**: Committing a try-run event to the FEATURE's own factory record (since the replay is
"about" that feature) was rejected — it would violate FR-032 ("a try-run changes nothing about the feature it runs
against") the moment the feature's own record gained an entry it never asked for; the workshop's own event log
(r25) is the right home precisely because it already exists as a place for workshop-level, cross-factory-adjacent
facts that are not any one factory's own business.

## R10 — The Agents screen follows S1/S2's own established pattern exactly: no framework, one static HTML file, one read-model function

**Decision**: Add one new `<section aria-label="Agents">` to the SAME single `packages/web/public/index.html`
S1/S2 already live in, fed by one new read-model function and route (`server/src/agents.ts`, mirroring
`server/src/needs.ts`'s own shape exactly), re-fetched on the same SSE-driven "only re-fetch on an event that
could change what it shows" discipline `index.html`'s own S2 code comment already states as its rule.

**Rationale**: Confirmed directly: `packages/web` has no framework, no build step, and no router — `public/
index.html` (860 lines) is the entire front end, with S1 ("Workshop overview") and S2 ("Needs you") each a plain
`<section>` inside it, each fed by its own small read-model function (`server/src/read-model.ts`,
`server/src/needs.ts`) through `server/src/http.ts`'s own flat `routes.set(method+path, handler)` map. There is
no "screen" abstraction to extend — building S12 the same way IS the established pattern, not a simplification of
it.

**Alternatives considered**: None seriously — introducing a client-side framework for one new screen, when eleven
others already share zero such machinery, would be the kind of premature abstraction the row's own text gives no
reason to justify.

## R11 — `checkConfig`'s judge-role roster must widen to include added gates' judges, or FLOW-7's role check (R3) and r17's own judge-tier check (CFG-7) can silently disagree

**Decision**: The `FlowRoster` passed into `checkConfig(dir, flowRoster)` (`record/src/config/check.ts:64`) is
built by UNIONING the built-in flow's own roster (`flowOf(CURRENT_FLOW).roster`, unchanged) with every loaded
custom flow's own declared judge and producer roles (R1's loader), computed once per `kiln check config` run.

**Rationale**: `checkJudgeTier` (`judge-tier.ts:16`) already iterates `flowRoster.judges` to confirm each judge
role is bound to the strongest tier — if an added gate's own judge role were left out of this list, `kiln check
config` could pass while `kiln check flow` (R3, which DOES see the added gate) separately refuses it for an
unrelated reason, or worse, neither check would ever catch a weak-tiered CUSTOM judge at all, quietly breaking
constitution II for exactly the roles this row introduces.

**Alternatives considered**: A second, separate judge-tier check scoped only to added gates was rejected —
`checkJudgeTier`'s own rule is already gate-agnostic (it reasons over role names, never over which gate uses
them), so widening its INPUT list is strictly simpler than writing a second copy of its logic.
