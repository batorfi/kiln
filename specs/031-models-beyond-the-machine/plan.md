# Implementation Plan: Models Beyond The Machine

**Branch**: `031-models-beyond-the-machine` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/031-models-beyond-the-machine/spec.md`

## Summary

Generalizes r45's judges-only remote-model slice into the full, per-role, per-factory shape PRD MOD-1 through
MOD-5 describe, for every role kind. Three new, additive `kiln.config/` file shapes carry the genuinely new
decisions — `factories/<name>.yaml` (a factory's profile, egress rules, budget, tier overrides), `policies/
egress.yaml`/`policies/budgets.yaml` (workshop-level floors) — all three already named, in their exact YAML form,
by `docs/concepts/configuration.md` §3/§5/§6 (research.md R1-R2). `ProviderFile` gains `locality`/`credentials`/
`dataHandling` fields in the same already-final shape; `ModelEntry` gains `cost`; `tiers.yaml` gains a `fallbacks`
map (configuration.md §6.2's own worked example). The genuinely new MECHANICS: `checkLocality` is rewritten
around a factory's own profile rather than a role-kind carve-out (research.md R4); cross-family judging is
checked against the catalog's already-existing `family` field (R3); a general, per-factory egress check runs
ALONGSIDE (never instead of) a remote judge's own r45-built, narrower default allowance (R5); a NEW committed
event (`model.request.settled`) replaces r45's log-only, non-durable spend tracking with a real, rebuildable,
per-factory-and-per-row projection (R6); fallback dispatch for work roles is gated on role kind BEFORE any
fallback lookup, so a judge is excluded by construction, never by a runtime check that could be bypassed (R7);
policy stops fold into the existing three-section `NeedsYouItem` model by reading the SAME health-signal store
`kiln health` already writes to — a gap r45's own spec claimed closed but the code never built (R8). The already-
approved, static S9 "Models & policy" screen is backend-wired with new read/write routes that reuse the EXACT
`kiln check config` → apply → `config.changed` pipeline every other configuration change already uses (R10) —
never a second, looser path to the same decision.

**Calls resolved by this author, not the user — flagged here and in spec.md's own Clarifications/Assumptions,
confirmed or refined against the actual code and concept docs during this plan**: a factory's profile/egress/
budget live in the concept-doc-already-named `factories/<name>.yaml`, written by the SAME generic `config.changed`
pipeline a gate0 `approve` move's own `admit.factorySettings` extension triggers (research.md R2 — refines
spec.md's own Assumption, which had guessed the gate-payload-only shape before this plan's own direct reading of
`configuration.md` found the real, already-designed config-file attachment point). Cross-family judging and the
egress-policy language are exactly as narrow as the catalog's own `family` field and a per-category rule list
allow (R3/R5) — no new identity or policy-DSL concept invented. Budgets durable via a projection over a NEW
committed event, never a second, independently-mutated aggregate store (R6). Fallback-as-policy keyed off
`tiers.yaml`'s own already-named (but never-read) `fallbacks` map, excluding judges by the call-site branch
structure itself (R7). "Policy stops in Needs you" — found, during this plan's own deeper reading, to be a real
gap: r45's own promise was fulfilled only via `kiln health`/a separate S15 Health screen, never the `NeedsYouItem`
surface the roadmap row's own text names by name — resolved as a new, small fold over the existing signal store
(R8), not a second signal-raising mechanism. Credentials accept a declared `keychain:<name>` locator shape with
no real resolution behind it, named explicitly as still out of scope (R9).

## Technical Context

**Language/Version**: TypeScript, this codebase's existing `packages/record`/`packages/workers`/`packages/cli`/
`packages/server`/`packages/durable`/`packages/contracts` conventions throughout. No new language or runtime.

**Primary Dependencies**: no new package. Builds entirely on r45's own already-integrated
`@earendil-works/pi-ai` provider registration (`anthropicProvider()`/`openrouterProvider()`) plus a new
`openai-compatible`-shaped provider factory pi-ai already ships (confirmed real, same package, used for a
`private`-locality endpoint) — never a hand-rolled HTTP client.

**Storage**: no new durable store. Three new, additive `kiln.config/` file shapes (`factories/<name>.yaml`,
`policies/egress.yaml`, `policies/budgets.yaml`, data-model.md §3-§4), three new additive fields on existing
shapes (`ProviderFile.locality`/`credentials`/`dataHandling` §1, `ModelEntry.cost` §2, `tiers.yaml.fallbacks` §5).
One new committed event type (`model.request.settled`, §8) and one new event (`model.fallback`, §10), both via
the EXISTING `appendEvent`/event-catalog mechanism (`packages/contracts/src/events/catalog/`). Durable,
per-factory-and-per-row spend is a READ-SIDE PROJECTION over the first — never a second, mutable aggregate store
(§9, research.md R6).

**Testing**: `node --test`, extending existing suites exactly as r45 did: `packages/record/tests/config-schema.
test.ts` and `config-check.test.ts` (every new field/file/refusal), `packages/workers/tests/conversation.test.ts`
(per-role routing, the general egress check alongside a judge's own unchanged default, fallback dispatch
excluding judges by construction), `packages/server/tests/needs.test.ts` (the new policy-stop fold),
`packages/server/tests/health/pause-rules.test.ts` (the durable, per-factory-and-per-row budget projection),
`packages/cli/tests/gate-commands.test.ts` (the new S9 routes refusing exactly what a direct edit would refuse).

**Target Platform**: the same single-host `kiln owner` process every other mechanism in this codebase already
runs inside — no new process, no new server. A `private`/`remote` role's call leaves the host over the network;
scheduling, the one-lane-per-factory guarantee, and the record all stay exactly where they already are.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`); no new package. Changes span `packages/record`
(the config read/schema/check extensions — by far the largest share of this row), `packages/workers` (routing,
egress, fallback dispatch in `conversation.ts`), `packages/contracts` (two new event-catalog entries),
`packages/server` (the needs fold, the durable budget projection, the new web routes), and `packages/durable`
(the gate0 `Admit` extension). `packages/lane` is read, not modified — the one-lane-per-factory guarantee
(research.md confirms r45's own finding still holds: nothing about WHERE a model runs changes how the lane is
held).

**Performance Goals**: none numeric, unchanged from r45 — a `private`/`remote` role's own latency is governed by
that endpoint's own response time; the existing per-tier timeout bounds every generation regardless of locality.

**Constraints**: a judge's own guarantees (pinned-only, no fallback, served-model-mismatch, its own narrower
egress default) are completely unweakened under ANY factory profile (FR-023/035/044, Constitution II/§8's own
"judges have no fallback" rule) — this row widens WHICH roles may route non-locally, never what a judge binding
itself must satisfy. No native OS-keychain resolution (FR-071). No host-level Ollama-cloud-features check — r28's
own scope (FR-092). No Insights screen or recommendation surface (FR-093). No change to r45's own same-model,
multi-provider pinning shape (`models.yaml`'s `providers` field) — the new `tiers.yaml` `fallbacks` map is a
distinct mechanism, for a genuinely different model, never conflated with it.

**Scale/Scope**: three new config file shapes, six new/extended fields across four existing config shapes, one
rewritten check (`checkLocality`) plus three new checks (data-handling completeness, cross-family judging,
judge-fallback-forbidden), one new general egress check running alongside an unchanged existing one, two new
committed event types, one new read-side budget projection, one new read-side Needs-You fold, four new web
routes, zero new packages, zero new top-level architectural layers.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no violation found either pass.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | **N/A, unaffected.** No change to who authors vs. judges anything — only where a role's own bound model may run. |
| **II** — every judge runs on the strongest model | **Directly implicated — reinforced.** A judge's own strongest-tier/cross-family/pinned-only/no-fallback/served-model-mismatch guarantees (r45 plus this row's own cross-family check, data-model.md §3) hold under EVERY factory profile, never only `local-only` — §5/§10's new fallback concept is refused outright for any role whose `kind === "judge"` (research.md R7), by construction. |
| **III** — one lane per factory, sequential inside it | **Reinforced, unchanged.** Confirmed by re-reading (research.md): nothing about a role's own locality changes how or when the lane is held — a `private`/`remote` role's step holds the lane exactly as a local one does. |
| **IV** — model affinity | **N/A to a non-local call**, unchanged from r45 — affinity is a local-residency cost lever; a `private`/`remote` role holds no local model to swap. |
| **V** — a missing person never approves | **Reinforced.** A reached budget, an egress refusal, and an unreachable provider with no configured fallback all pause/fail the step and wait — nothing here auto-approves or infers a verdict from a timeout (data-model.md §9/§11). |
| **VI** — the Roadmap gate is human-only | **Directly implicated — resolved.** A factory's profile is set ONLY at that factory's own Roadmap-gate `approve` move (gate0's own `Admit.factorySettings` extension) or by a later explicit recorded command — never inferred, never defaulted silently, never mid-unit (data-model.md §3, FR-010/012). |
| **VII** — everything is recorded | **Directly implicated — resolved, and a real gap closed.** Every model request — not only a judge's, not only a remote one — now commits a real, durable `model.request.settled` event (data-model.md §8); r45's own "every request recorded" promise was, confirmed by direct reading, fulfilled only by a log line and an in-memory counter (research.md R6) — this row makes it genuinely true. |
| **VIII** — local by default | **Directly implicated — reinforced, generalized.** `local-only` (the default, absent any `factories/<name>.yaml`) now refuses EVERY role's own non-local binding unconditionally, including a judge (data-model.md §6) — stronger than r45's own incidental guarantee, which depended on no remote entry existing at all rather than a policy fact. A `hybrid`/`remote-first` factory's own egress check runs before every request, for every role (§7); every egress is still recorded and policy-named (FR-032). A role needing a resource its policy forbids is refused by name, never silently blocking the whole feature. |
| **IX** — one committed state; surfaces driven by events | **Reinforced.** S9's own every region is a projection over the committed config tree and the event stream (data-model.md §12) — never a surface holding state the record disagrees with; the Needs-You fold (§11) reads the SAME signal store `kiln health` already does, never a second copy. |
| **X** — knowledge is context, never authority | **N/A.** No knowledge mechanism touched. |
| **XI** — a factory is portable | **Reinforced.** `factories/<name>.yaml` and the new event types are host-level config/record, exactly like every other config/record mechanism — a factory's move between hosts changes nothing about its own profile, egress, or budget state. |
| **XII** — workshops are sovereign | **Reinforced.** `policies/egress.yaml`/`policies/budgets.yaml` are THIS workshop's own floor (K5), read from its own `kiln.config/` tree only — nothing here reads or writes another workshop's configuration. |

No violation requires an entry in Complexity Tracking: every new mechanism (three config file shapes, the
locality/credentials/data-handling/cost/fallbacks fields, the rewritten locality check, the new egress/cross-
family/fallback-forbidden checks, the two new event types, the budget projection, the Needs-You fold, the S9
routes) is either a literal, already-final shape `docs/concepts/configuration.md` already names, or a direct
extension of an already-real, already-tested mechanism this exact codebase ships (research.md R1-R11) — nothing
invents a genuinely new architectural pattern. The one genuinely new finding from this plan's own research — r45's
"every request recorded"/"arrives in Needs you" promises were not, in fact, fully built (research.md R6/R8) — is
resolved by building the real mechanism those promises already described, not by a new pattern of its own.

## Project Structure

### Documentation (this feature)

```text
specs/031-models-beyond-the-machine/
├── plan.md                                   # this file
├── research.md                               # Phase 0 output
├── data-model.md                             # Phase 1 output
├── contracts/
│   └── models-beyond-the-machine.md
├── quickstart.md                             # Phase 1 output
├── checklists/requirements.md                # from /speckit-specify
└── tasks.md                                  # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/record/src/config/
├── read.ts                             # EXTENDED: ProviderFile gains locality/credentials/dataHandling;
│                                        #   ModelEntry gains cost; tiers.yaml parsing gains fallbacks;
│                                        #   NEW readFactories()/readPolicies() for factories/<name>.yaml and
│                                        #   policies/egress.yaml|budgets.yaml (data-model.md §1-§5)
├── schema.ts                           # EXTENDED: locality/credentials/dataHandling completeness checks;
│                                        #   factory-vs-workshop-floor check; local-only-under-profile check;
│                                        #   cross-family judging check; judge-fallback-forbidden check
│                                        #   (data-model.md §1,§3-§5)
├── locality.ts                         # read, not modified — the `:cloud`/`-cloud` override is kept as-is,
│                                        #   now layered under the new explicit `locality` field (research.md R1)
└── check.ts                            # REWRITTEN: checkLocality keyed off a factory's own profile/egress
│                                        #   rather than role kind (data-model.md §6, research.md R4); NEW
│                                        #   checkEgress (data-model.md §7) runs for every role, with a remote
│                                        #   judge's existing allowlist check still running first, unconditionally

kiln/packages/contracts/src/events/catalog/
└── config.ts                           # EXTENDED: model.request.settled, model.fallback catalog entries
                                         #   added alongside the existing model.checked (data-model.md §8,§10),
                                         #   same file, same builder
                                         #   pattern (research.md R6/R7)

kiln/packages/workers/src/
└── conversation.ts                     # EXTENDED: callModel commits model.request.settled for EVERY request,
                                         #   local or not (data-model.md §8); on a non-judge role's failure with
                                         #   a configured tiers.yaml fallback, retries once against the fallback
                                         #   tier and commits model.fallback (data-model.md §10, research.md R7)
                                         #   — gated on role kind BEFORE any fallback lookup, so a judge's
                                         #   existing branch is untouched by construction

kiln/packages/server/src/
├── needs.ts                            # EXTENDED: worthKnowing() gains a fold over store.listSignals() for
│                                        #   this row's own conditions (data-model.md §11, research.md R8)
└── health/pause-rules.ts               # EXTENDED: cumulativeCost's source becomes a query over the new
                                         #   model.request.settled projection, scoped per factory AND per row
                                         #   (data-model.md §9) — the existing shouldHold/raiseSignal call sites
                                         #   are unchanged

kiln/packages/cli/src/
└── gate-commands.ts                    # EXTENDED: GET /models-and-policy, POST /factory/profile|egress|
                                         #   budget|routing — each reusing checkConfig + the existing
                                         #   kiln check config --apply/config.changed pipeline (data-model.md
                                         #   §12, research.md R10)

kiln/packages/durable/src/
└── types.ts                            # EXTENDED: Admit gains an optional factorySettings field, carried on
                                         #   a gate0 approve move exactly like require/overrideTriage/fixRounds
                                         #   already are (data-model.md §3, research.md R2)

kiln/packages/web/public/
├── s9-models-and-policy.html           # read, not modified — already-approved markup this row backend-wires
└── data/s9-models-and-policy.js        # read, not modified — the exact shape GET /models-and-policy must match

kiln.config/ (fixtures/tests only — an administrator's own tree)
├── providers/team-vllm.yaml            # EXAMPLE, locality: private (contracts/models-beyond-the-machine.md)
├── factories/billing.yaml              # EXAMPLE, profile/egress/budget/tierOverrides (data-model.md §3)
├── policies/egress.yaml                # EXAMPLE, workshop-level floor (data-model.md §4)
├── policies/budgets.yaml               # EXAMPLE, workshop-level default (data-model.md §4)
└── tiers.yaml                          # EXAMPLE gains fallbacks: (data-model.md §5)
```

**Structure Decision**: no new package. The change spans `record` (by far the largest share — every new config
shape and check this row's whole guarantee rests on), `contracts` (two new event-catalog entries), `workers`
(the actual request/fallback dispatch and recording), `server` (the budget projection and the Needs-You fold,
plus the new web routes registered through `cli/src/gate-commands.ts`), and `durable` (one new optional field on
an existing interface). `packages/lane` is read only — confirmed during this plan's own research that nothing
about where a model runs changes how or when the lane is held.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

*No violations — table intentionally empty.*
