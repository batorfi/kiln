# Implementation Plan: Remote Judges

**Branch**: `030-remote-judges` | **Date**: 2026-12-17 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/030-remote-judges/spec.md`

## Summary

A judge role (architecture critic, code reviewer, verifier) can be bound, through the existing
`tiers.yaml`/`models.yaml` mechanism, to a model entry that resolves to a pinned remote provider — a direct
vendor API or OpenRouter — while workers and the planner stay local, unaffected. This is almost entirely
composition over mechanisms that already exist: pi-ai's own `Models` registry already supports several
coexisting providers (research.md R1), its own `AssistantMessage` already reports the requested model, the
served model, the provider, and the real dollar cost of every request (research.md R8), and its own per-vendor
credential resolution already reads a fixed environment variable (research.md R4) — none of this needs building
from scratch. What this row genuinely adds: an additive, optional shape for `ProviderFile`/`ModelEntry` carrying
a pinned provider list and required pinning fields (research.md R2), a judge-only exception to the existing
local-only locality check (research.md R6), a real remote round trip extending `kiln check model`'s existing
Ollama-only probe (research.md R5), a narrow allowlist-and-secret-withholding wrapper around the `read-file` tool
result for a remote-bound judge only (research.md R7), one new `BrokenGuaranteeCondition` literal for a
served-model mismatch raised through the exact caller pattern `judge-off-strongest` already uses (research.md
R8), and a budget pause built entirely from r27's own already-working `health.yaml` rules/signal mechanism
(research.md R9) — no second, parallel pause concept. A real, structural failure mode was found and resolved
during this research: OpenRouter's own pinning object cannot reach the wire for a Claude model specifically
(its `anthropic-messages` API shape has no body-merge passthrough, research.md R3) — such a configuration is
refused by name at `kiln check config` time, never silently unpinned.

**Calls resolved by this author, not the user, flagged here and in spec.md's own Clarifications/Assumptions**:
the judges-only scope boundary against row r33's fuller MOD-1…5 generality; credential storage via each
vendor's own fixed environment variable rather than a new KILN-owned field (research.md R4); judge-context
egress enforced at the `read-file` tool-result call site, not a single upfront payload (research.md R7); the new
`judge-served-model-mismatch` condition kept distinct from the existing, differently-scoped `judge-off-strongest`
(research.md R8); the budget as a single global ceiling reusing r27's existing health-rule mechanism, with no
automatic reset (research.md R9, spec.md Clarifications); and — found only during this plan's own deeper
reading, not anticipated in spec.md — the OpenRouter/`anthropic-messages` pinning gap (research.md R3), resolved
as a named config-check refusal rather than a silent gap or a hand-rolled wire adapter.

## Technical Context

**Language/Version**: TypeScript, this codebase's existing `packages/record`/`packages/workers`/`packages/cli`/
`packages/server`/`packages/durable` conventions throughout. No new language or runtime.

**Primary Dependencies**: no new package. `@earendil-works/pi-ai`'s own `anthropicProvider()`/`openrouterProvider()`
factory functions (`node_modules/@earendil-works/pi-ai/dist/providers/anthropic.js`/`openrouter.js`) — real,
already-shipped, confirmed by direct inspection, never previously imported anywhere in `packages/workers` (which
today imports only `createProvider`/`stream`/`streamSimple` from the `openai-completions` surface for Ollama,
research.md R1).

**Storage**: no new durable store. One new, optional, additive shape on the EXISTING `ProviderFile`/`ModelEntry`
config types (`packages/record/src/config/read.ts`, data-model.md §1-2) — every existing local Ollama provider/
model file parses and validates completely unchanged. One new committed event per remote judge request
(data-model.md §5), mirroring the existing `model.checked` event's own shape and commit path
(`packages/cli/src/model-commands.ts`'s `appendEvent`/`openAdminWriter` pattern). One new health-signal kind
(`remote-judge-budget-reached`, data-model.md §7), raised through the existing `raiseSignal` wrapper r27 already
built, bound by an ordinary `health.yaml` rule r27's own schema already validates unchanged.

**Testing**: `node --test`, extending existing suites rather than inventing new test infrastructure:
`packages/record/tests/config-schema.test.ts` (the new provider/model shape, the OpenRouter/`anthropic-messages`
refusal, the judge-only locality exception), `packages/cli/tests/model-check.test.ts` (a remote round trip,
provider injected the same way `conversation.test.ts` already injects a fake `complete` for Ollama),
`packages/workers/tests/conversation.test.ts` (the judge-context allowlist, the secret-withholding, the
served-model mismatch detection — all exercised with an injected fake remote provider, never a real network
call in CI), `packages/server/tests/broken-guarantee.test.ts` (the new `judge-served-model-mismatch` condition,
following the same table-driven shape the existing conditions are already tested with).

**Target Platform**: the same single-host `kiln owner` process every other mechanism in this codebase already
runs inside — no new process, no new server. A remote judge's call leaves the host over the network; everything
else (scheduling, recording, the lane) stays exactly where it already is.

**Project Type**: existing TypeScript monorepo (`kiln/packages/*`); no new package. Changes are contained in
`packages/record` (the config read/schema/check extensions), `packages/workers` (the new provider registration
and the `read-file` wrapper in `conversation.ts`), `packages/cli` (the extended `kiln check model`), and
`packages/server` (the new `BrokenGuaranteeCondition` literal and its caller). `packages/lane`/`packages/durable`
are read, not modified (research.md R11: the existing lane-holding mechanism already covers this row's own
needs with no change).

**Performance Goals**: none numeric. A remote judge's own latency is governed by the vendor's own response time,
not a target this row sets; the existing per-tier timeout (`withTierTimeout`) already bounds every generation,
local or remote, unchanged.

**Constraints**: no fallback to a genuinely different model, for any role (FR-052). No pinning/egress/budget/
served-model enforcement for a non-judge role (FR-004/053). No per-factory profile document or Roadmap-gate field
(spec.md Clarifications). No OS-keychain integration (research.md R4). No new inference/HTTP library — every
remote call goes through pi-ai's own already-pinned provider factories (research.md R1/R3).

**Scale/Scope**: one new, optional config shape (two new `ProviderFile.type` values, five new `ModelEntry`
fields), one new event type, one new health-signal kind, one new `BrokenGuaranteeCondition` literal, one
extended CLI command, one new call-site wrapper inside an existing function (`conversation.ts`'s
`executeOrPause`) — no new package, no new top-level architectural layer.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-checked after Phase 1 design — no violation found either pass.*

| Principle | How this row keeps it |
|---|---|
| **I** — author/judge separation | **Reinforced.** A remote judge is still exclusively a judge — it never authors, and nothing here lets it approve its own or anyone's producer work; the ONLY new behavior is where the judge's own model runs. |
| **II** — every judge runs on the strongest model | **Directly implicated — resolved.** `checkJudgeTier`'s existing "strongest tier only, with a confirmed, trusted capability" gate is extended to a remote model via the SAME `kiln check model` round-trip discipline (research.md R5) — never bypassed, never satisfied by an unconfirmed vendor claim. A served-model mismatch (the one new way "silently downgraded" could happen for a remote judge specifically) is caught and that verdict discarded (research.md R8). |
| **III** — one lane per factory, sequential inside it | **Reinforced, unchanged.** Research confirmed directly (research.md R11) that `requestThroughLane` already skips its own residency-acquire branch whenever the step already holds the lane — true for every judge/worker unit today. A remote judge's step holds the lane exactly as a local one does; no new scheduling mechanism, no change to `lane-task.ts`/`needsLane`. |
| **IV** — model affinity | **N/A to a remote call.** Affinity is a LOCAL-residency cost lever; a remote judge holds no local model, so there is nothing to swap. Local worker/planner affinity is completely unaffected (FR-004/053: this row touches no non-judge role's own binding). |
| **V** — a missing person never approves | **Reinforced.** An unreachable judge or a reached budget both pause/fail the step and wait for a person (research.md R9/R10) — nothing here auto-approves, auto-retries indefinitely, or infers a verdict from a timeout or a missing response. |
| **VI** — the Roadmap gate is human-only | **N/A.** This row adds no new gate and no new path to the Roadmap gate; a remote-judged gate settles by the SAME person-made move every gate already requires. |
| **VII** — everything is recorded | **Directly implicated — resolved.** Every remote judge request commits a record naming the model requested, the model served, the provider, and the cost (data-model.md §5) — the SAME commit discipline `model.checked` already uses, extended, not duplicated. |
| **VIII** — local by default | **Directly implicated — resolved, narrowly.** The existing loopback-only provider check and the existing local-only locality check both stay the default for EVERY role; this row adds ONE pinned, checked, explicitly-configured exception — a judge role bound to a fully-pinned remote model entry (data-model.md §3) — never a default, never silent, never available to a non-judge role. Every egress is recorded (§VII above) and policy-checked before any call (research.md R2/R3). A role that needs the remote resource but cannot reach it (a config fault, an unreachable provider) flags it — a failed step, never a feature-blocking crash (research.md R10). |
| **IX** — one committed state; surfaces driven by events | **Reinforced.** A judge's recorded request, its cost, and any mismatch are read from the SAME committed event stream every other surface in this program already reads from — never a surface with state the event log disagrees with. |
| **X** — knowledge is context, never authority | **N/A.** This row adds no knowledge mechanism; a judge's verdict remains exactly as authoritative (or not) as it already is — a mismatched-model verdict is discarded, never treated as a knowledge fact to reconcile. |
| **XI** — a factory is portable | **N/A.** No change to any factory's own durable store, event stream, or document type — `kiln.config/` and the new event/signal types are host-level config and record, exactly like every other config/record mechanism this row extends. |
| **XII** — workshops are sovereign | **N/A.** This row shares nothing across workshops; a pinned remote provider is this workshop's own administrative choice, read from its own `kiln.config/` tree only. |

No violation requires an entry in Complexity Tracking: every new mechanism (the config shape, the event, the
health signal, the broken-guarantee condition, the tool-result wrapper) extends an already-real, already-tested
precedent in this exact codebase (research.md R1-R11) — nothing here invents a genuinely new architectural
pattern. The one genuinely new finding — OpenRouter's pinning gap for `anthropic-messages`-shaped models
(research.md R3) — is resolved as a named refusal, consistent with every other "never vacuous" check this
config system already enforces, not as a new pattern of its own.

## Project Structure

### Documentation (this feature)

```text
specs/030-remote-judges/
├── plan.md                              # this file
├── research.md                          # Phase 0 output
├── data-model.md                        # Phase 1 output
├── contracts/                           # Phase 1 output
│   └── remote-judges.md
├── quickstart.md                        # Phase 1 output
├── checklists/requirements.md           # from /speckit-specify
└── tasks.md                             # Phase 2 output (/speckit-tasks — not produced by this command)
```

### Source Code (repository root: `kiln/`)

```text
kiln/packages/record/src/config/
├── read.ts                             # EXTENDED: ProviderFile gains "anthropic"/"openrouter" type; ModelEntry
│                                        #   gains providers/allowFallbacks/dataCollection/zdr/requireParameters
│                                        #   (data-model.md §1-2)
├── schema.ts                           # EXTENDED: PROVIDER_TYPES grows by two; checkProvider's loopback check
│                                        #   applies only to type:"ollama"; checkModel validates the new pinning
│                                        #   fields and refuses an undeliverable OpenRouter/anthropic-messages
│                                        #   pinning (research.md R2/R3)
├── locality.ts                         # read, not modified — the NEW structural remote signal lives in check.ts
└── check.ts                            # EXTENDED: checkLocality's refusal is skipped only for a judge role
                                         #   bound to a fully-validated providers-bearing model entry (data-model.md §3)

kiln/packages/cli/src/
└── model-commands.ts                   # EXTENDED: a remote round-trip branch for a providers-bearing model
                                         #   entry, recording the SAME model.checked event shape (research.md R5,
                                         #   contracts/remote-judges.md)

kiln/packages/workers/src/
├── provider.ts                         # read, not modified — createOllamaProvider/modelFor stay Ollama-only
├── conversation.ts                     # EXTENDED: createWorkers registers each configured remote provider
                                         #   alongside Ollama (research.md R1); callModel builds/looks up a
                                         #   remote Model object when the resolved id is remote; executeOrPause
                                         #   wraps a read-file result with the judge-context allowlist + secret
                                         #   scan when applicable (research.md R7, data-model.md §4); callModel
                                         #   compares AssistantMessage.model/responseModel and raises the new
                                         #   broken-guarantee condition + commits the new request record on a
                                         #   mismatch (research.md R8, data-model.md §5-6); a remote connection
                                         #   failure throws a new, named RemoteJudgeUnreachableError through the
                                         #   SAME existing uncaught-error path (research.md R10, data-model.md §8)
└── config-roster.ts                    # read, not modified — bindConversationRole/toolsFor already role-shaped,
                                         #   not provider-shaped; no change needed

kiln/packages/server/src/health/
└── broken-guarantee.ts                 # EXTENDED: BrokenGuaranteeCondition gains "judge-served-model-mismatch"
                                         #   (data-model.md §6) — raiseBrokenGuarantee itself unchanged

kiln.config/ (fixtures/tests only — this row ships no new fixture by itself; an administrator's own tree)
├── providers/anthropic-direct.yaml     # EXAMPLE shape, type: anthropic (contracts/remote-judges.md)
└── health.yaml                        # EXAMPLE rule binding remote-judge-budget-reached to "pause" (data-model.md §7)
```

**Structure Decision**: no new package. The change spans `record` (the config shape/checks this row's whole
guarantee rests on), `cli` (the extended live capability probe), `workers` (the actual remote call path and the
egress/recording/mismatch logic), and `server` (one new closed-enum literal) — each an incremental extension of
an already-real module. `packages/lane` and `packages/durable` are read only (research.md R11) — confirmed
during this plan's own research that neither needs to change for this row's own guarantees to hold.

## Complexity Tracking

*No violations — table intentionally empty.*
