# Feature Specification: Remote Judges

**Feature Branch**: `030-remote-judges`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "r45 — Remote judges (kiln-v1.x program, row r45). A judges-only hybrid: architecture critic, code reviewer and verifier on a remote frontier model through a direct provider or OpenRouter, pinned (`only`, `allow_fallbacks: false`, `data_collection: deny`, `zdr` where required, `require_parameters: true`); judge-context egress policy; budgets that pause; model served and provider recorded, with a mismatch on a judge a broken guarantee. Workers and the planner stay local. Scope: PRD MOD-6 only (MOD-1…5's own full catalog/profile/routing/budget generality is row r33's)."

## Clarifications

### Session 2026-12-17

- Q: This row's own closed destination is "judges only" (architecture critic, code reviewer, verifier) — but every other role (worker, planner, keeper, researcher) could, in principle, also be bound to a remote model simply by an administrator editing `tiers.yaml`/`models.yaml` the same way. Should this row forbid a non-judge role from ever resolving remote, or allow it (unenforced) while building only the judge-specific pinning/egress/budget/recording machinery? → A: **Allow it structurally, build nothing extra for it.** The PRD's own words are "workers and the planner stay local **unless an Operator binds them remote**" — this is already true today of any config edit; this row adds no new restriction stopping a non-judge role from resolving to a remote model entry, but it also builds none of MOD-6's own pinning/egress/budget/broken-guarantee machinery for that case — an Operator who does this gets a working remote call (the same generic remote-provider path this row builds), but none of the judge-specific guarantees (pinned routing is still enforced structurally since it's a property of the model entry itself, not the role; egress allowlisting, budget-pause and served-model broken-guarantee checking apply only to a role this row's own config marks as a judge).
- Q: MOD-1's own words name "credentials in the OS secret store" as a Should for remote models — no OS-keychain (or any other native secret-store) integration exists anywhere in this codebase today, and building one is a genuine, separate, cross-platform undertaking. Should this row build real OS-keychain integration, or scope it down? → A: **Scope it down.** A remote provider's credential is read from a named, non-repository location its own provider file points to (an environment variable name, or a file path outside the repository and outside the record) — never written into `kiln.config/`, the event log, or any log line. Real OS-keychain integration is explicitly left to row r33 (MOD-1's own "Should (remote)" scope), not built here.
- Q: "Decided at the Roadmap gate, changeable only at the next Roadmap gate" (the concept doc's own framing for a factory's hybrid policy) has no existing attachment point — no per-factory "profile," egress-policy, or budget document exists anywhere in `packages/durable` today; `kiln.config/` is a single, administratively-edited tree per `kiln owner` process, not a document a Roadmap gate commits. Should this row invent a new Roadmap-gate field/document to carry this decision, or build the mechanism as administratively-edited, checked configuration instead? → A: **Configuration, not a new gate field.** This row's own provider/routing/egress/budget declarations live in `kiln.config/` files `kiln check config` validates — the same discipline every existing provider/model/tier file already follows. Actually wiring a factory's hybrid choice into a real Roadmap-gate decision, reversible only at the next gate (MOD-2's own "profiles"), is row r33's own later, fuller-scope work.
- Q: What should one configured dollar budget actually be a ceiling on — a single global number, one per declared provider, or one per judge role? → A: **A single, global ceiling across all remote judge spend together**, regardless of which provider or judge role spent it — consistent with the prior clarification's own finding that `kiln.config/` is one administratively-edited tree, not a per-provider or per-role document; the simplest shape that still satisfies "budgets that pause" (PRD MOD-6) without inventing new per-entity bookkeeping this narrow row doesn't otherwise need.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Bind a judge to a pinned remote model (Priority: P1)

An administrator declares a remote provider (a direct vendor API, or OpenRouter) and a model entry naming it, pins the provider list, forbids fallback beyond it, and denies data collection; they bind one or more judge roles (architecture critic, code reviewer, verifier) to that model through the existing tier mechanism. The judged gate now runs its review on the pinned remote model instead of a local one — the worker and the planner are unaffected and keep running locally.

**Why this priority**: this is the row's whole reason to exist (PRD MOD-6, hybrid-deployments.md §1): without a working, pinned remote-judge binding, nothing else in this row — egress, budgets, recording — has anything to operate on.

**Independent Test**: configure a judge role's tier binding to a remote model entry with a pinned provider list, run a feature through that gate, and confirm the judge's conversation actually ran on the named remote model and provider, not a local one, and that the worker/planner steps of the same feature still ran locally.

**Acceptance Scenarios**:

1. **Given** a `kiln.config/providers/` entry declaring a direct-provider or OpenRouter kind, with its own credential location and, for OpenRouter, a pinned provider list, **When** `kiln check config` runs, **Then** it accepts the entry only if the provider list is non-empty, fallback is disabled, data collection is denied, and (where the policy requires zero data retention) `zdr` is set — and refuses it by name otherwise.
2. **Given** a judge role's tier bound to a model entry resolving to a remote provider, **When** that gate's judged step runs, **Then** the conversation is sent to the pinned provider(s) only, never to any other provider or any other model, and never through an automatic router-chosen model.
3. **Given** a model entry naming two providers for the one pinned model (e.g. a vendor and a second vendor hosting the identical model), **When** the first is unreachable, **Then** the request may still reach the second named provider of the **same** model — never a different model.
4. **Given** the same configuration tree, **When** a worker, planner, keeper, or researcher role's own tier binding is left as it was (local), **Then** that role's steps continue to run locally, completely unaffected by any judge's remote binding.

---

### User Story 2 - A remote judge sees only its own narrow context, and never a secret (Priority: P1)

A remote judge's conversation can read only the material its own judge-context policy allows (the diff, the specification, the design document, the files the diff touches, and the direct dependents' own interfaces) — never the whole repository, and never anything that scans as secret-shaped. An attempt to read anything outside that allowance, or anything secret-shaped, is refused, named, before it ever leaves the machine.

**Why this priority**: this is the row's whole safety property (Constitution VIII, PRD MOD-4's "a violation blocks, never trims") — without it, "remote" simply means "unrestricted repository access to an outside party," which no other part of this row can make safe after the fact.

**Independent Test**: run a judged gate on a remote binding for a feature whose diff touches a known, narrow set of files; confirm the judge's own file reads never reach outside that set and its direct dependents' interfaces, and that a deliberately-planted secret-shaped string in an otherwise-in-scope file is refused rather than sent.

**Acceptance Scenarios**:

1. **Given** a remote-bound judge's own conversation, **When** it reads a file that is the diff, the specification, the design document, one of the diff's own touched files, or a direct dependent's own interface, **Then** the read succeeds and the content is sent to the pinned remote model.
2. **Given** the same conversation, **When** it attempts to read any file outside that allowance, **Then** the read is refused by name, never silently returning nothing and never substituting different content.
3. **Given** an otherwise in-scope file whose content matches the secret-scan, **When** the remote judge attempts to read it, **Then** the read is refused by name, stating that the file is withheld as secret-shaped — the content is never redacted-and-sent, only withheld outright.
4. **Given** a LOCAL judge's own conversation (no remote binding), **When** it reads any file its own tools already allow, **Then** nothing about this row changes that — the allowlist and secret-withholding apply only to a remote-bound judge.

---

### User Story 3 - A reached budget pauses; an unreachable judge waits and says why (Priority: P2)

A configured dollar budget for remote judge spend, once reached, pauses judged steps for that configuration — never silently skipping the judge, never downgrading to a cheaper or local model. Separately, if the pinned provider or model is genuinely unreachable, the judged step waits and says why, with no automatic substitution. Both arrive where every other policy stop already does: as a visible, named decision in Needs you, never as a silent workaround.

**Why this priority**: hybrid's whole trade is egress and cost in exchange for judge strength (hybrid-deployments.md §2) — without a real, visible stop at a reached budget or an unreachable judge, that trade is silently broken the first time either happens.

**Independent Test**: configure a small budget, run judged gates until the configured ceiling is crossed, and confirm the next judged step pauses and surfaces in Needs you naming the budget reached — separately, point a judge's pinned provider at an unreachable endpoint and confirm its judged step waits, named, rather than falling back to any other model.

**Acceptance Scenarios**:

1. **Given** a configured dollar budget for remote judge spend, **When** recorded cost crosses it, **Then** the next judged step that would spend against it pauses, and the pause is surfaced in Needs you naming the budget and the amount reached.
2. **Given** a paused budget, **When** a person raises the global ceiling, **Then** judged steps resume without any other change — the ceiling never raises or resets itself on any schedule.
3. **Given** a judge's pinned provider or model is unreachable (the network is down, or the provider refuses the pinned request), **When** its judged step is due to run, **Then** the step waits, and Needs you names the judge and the reason — it never substitutes a different model, a different provider outside the pinned list, or a local fallback.
4. **Given** either kind of stop, **When** it is viewed anywhere in the product, **Then** it reads as a decision awaiting a person, never as an error swallowed or retried silently.

---

### User Story 4 - Every remote judge request is recorded, and a served-model mismatch is caught (Priority: P2)

Every request to a remote judge records the model requested, the model actually served, the provider, and the cost. If the model that actually answered ever differs from the one requested, that is caught as a broken guarantee — critical, permanent, and the verdict it produced is not used.

**Why this priority**: Principle VII ("everything is recorded") and Principle II ("never silently downgraded") both depend on this — a remote judge is the one case where "the model that answered" is not simply assumed to be the one asked for, because a third party served the response.

**Independent Test**: run a judged gate on a remote binding and confirm the record names the requested model, the served model, the provider, and the cost for that one request — then simulate a response whose served model differs from the one requested, and confirm a broken-guarantee signal is raised and that request's verdict is not used to settle the gate.

**Acceptance Scenarios**:

1. **Given** a completed remote judge request, **When** its own record is read, **Then** it names the model requested, the model served, the provider, and the cost of that one request.
2. **Given** a remote judge's response whose served model matches what was requested, **When** the gate is judged, **Then** the verdict is used normally.
3. **Given** a remote judge's response whose served model differs from what was requested, **When** this is detected, **Then** a broken-guarantee signal is raised (critical, permanent, never snoozable) naming the mismatch, and that response's verdict is never used to settle the gate.

### Edge Cases

- What happens when a provider file's endpoint is non-loopback but the config names no pinning fields (`only`, `allow_fallbacks`, `data_collection`) at all? `kiln check config` refuses it by name — a remote provider entry with incomplete pinning is a configuration fault, never a partially-enforced remote binding.
- What happens when a judge role has no tier binding at all, or is bound to a tier other than "strongest"? Unchanged from today (`judge-tier.ts`'s existing `checkJudgeTier`) — this row adds no exception to "a judge binds only to the strongest tier."
- What happens if the diff touches a file the judge-context policy's own "direct dependents" computation cannot resolve (e.g. a dynamically-resolved import)? The read for that file is refused, named, the same as any other out-of-allowance read — a judge-context computation that cannot resolve a dependent never silently widens to "allow everything" nor silently narrows the judge's own reviewable material without saying so.
- What happens when two different judge roles on the same gate are bound to two different remote providers (e.g. architecture critic on one vendor, code reviewer on another)? Each request is pinned and recorded independently — nothing about this row requires every judge on one gate, or across gates, to share one remote provider.
- What happens to an in-flight judged step when the budget is reached mid-conversation (not before it starts)? The already-sent requests are not retroactively undone or refunded; the pause applies to the **next** judged step that would spend against the budget, never interrupting a request already underway.

## Requirements *(mandatory)*

### Functional Requirements

**Provider and pinned routing (MOD-6)**

- **FR-001**: KILN MUST support at least one remote provider kind through a direct vendor API and at least one through OpenRouter, declared the same way a local provider is declared today (`kiln.config/providers/`), extending — not replacing — today's local-only provider support.
- **FR-002**: A remote provider's pinning MUST be declared and checked before it is ever used: an explicit, non-empty list of approved providers (`only`), fallback beyond that list disabled (`allow_fallbacks: false`), data collection denied (`data_collection: deny`), required parameters honored rather than silently dropped (`require_parameters: true`), and zero data retention (`zdr`) set wherever the policy requires it.
- **FR-003**: `kiln check config` MUST refuse a remote provider entry that is missing any required pinning field, or that would let a judge's own model choice be automatic (a router-chosen model, an unranked fallback list, a precision suffix that is not pinned) — the same never-vacuous, all-or-nothing discipline every other config check already uses.
- **FR-004**: A judge role (architecture critic, code reviewer, verifier, or any judge a team adds) MAY be bound, through the existing tier mechanism, to a model entry resolving to a remote provider; a non-judge role MAY also resolve to a remote model entry if an Operator binds it there, but this row builds none of FR-002/003 and FR-010 onward's own enforcement for a non-judge role — only for a judge.
- **FR-005**: A pinned model MAY name a second provider of the exact same model as its only allowed fallback (e.g. two vendors hosting the identical model) — never a different model, and never outside the pinned `only` list.

**Judge-context egress (MOD-6, Constitution VIII)**

- **FR-010**: A remote-bound judge's own conversation MUST be restricted to reading only: the diff, the specification, the design document, the files the diff touches, the direct dependents of those files' own interfaces, and the project's constitution, experience charter and design system as text (added by a person's decision, 2026-12-24) — computed once, before the conversation starts, never widened mid-conversation.
- **FR-011**: A read attempt outside that allowance MUST be refused by name, never silently returning empty content and never substituting different content.
- **FR-012**: Every file a remote-bound judge is about to read MUST be scanned for secret-shaped content first (reusing the existing secret-scan matcher); a match MUST refuse the read by name, stating the file is withheld — content already judged secret-shaped MUST NOT be redacted-and-sent in any trimmed or partial form.
- **FR-013**: A LOCAL judge's own file access MUST be completely unaffected by FR-010/011/012 — the allowance and secret-withholding apply only when the judge role's own resolved model is remote.

**Budgets and availability (MOD-6, Principle II, HITL-3)**

- **FR-020**: A single, global configured dollar budget MUST cover all remote judge spend together (never a separate ceiling per provider or per judge role, per Clarifications); once its recorded cost is reached, it MUST pause the next judged step that would spend against it — never skip the judge, never downgrade to a cheaper or local model, and never silently retry.
- **FR-021**: A paused budget MUST surface in Needs you as a named, visible decision — stating the budget and the amount reached — until a person raises it; the ceiling MUST NOT reset automatically on any schedule (Assumptions).
- **FR-022**: When a judge's pinned provider or model is genuinely unreachable, its judged step MUST wait and say why, in Needs you — never substitute a different model, a different unpinned provider, or a local fallback.
- **FR-023**: A judged step already underway when a budget is reached MUST NOT be interrupted or retroactively charged back — the pause applies to the next judged step that would spend against the budget.

**Recording and the served-model guarantee (Principle VII, Principle II, MOD-6)**

- **FR-030**: Every request to a remote judge MUST record, per request: the model requested, the model actually served, the provider, and the cost.
- **FR-031**: When the model actually served differs from the model requested on a judge's own request, this MUST be raised as a broken-guarantee signal (critical, permanent, never snoozable) naming the mismatch, and that response's verdict MUST NOT be used to settle the gate it was judging.
- **FR-032**: A judge's recorded cost and the model/provider recorded per request MUST be visible on the gate's own brief, the same way every other evidence and cost this program already records is visible.

**Credentials (scope-down, Clarifications)**

- **FR-040**: A remote provider's credential MUST be read from a named, non-repository location its own provider file points to (an environment variable name, or a file path outside the repository and outside the record) — the real credential value MUST NOT appear in `kiln.config/`, the event log, the record, or any log output.

**Scope boundaries (this row's own text; row r33's territory)**

- **FR-050**: This row MUST NOT build a per-factory "profile" (`local-only`/`hybrid`/`remote-first`) field, a Roadmap-gate UI step for choosing one, or per-role routing for every role — all are row r33's own fuller scope (MOD-1…5).
- **FR-051**: This row MUST NOT build real OS-secret-store (keychain) integration — row r33's own scope (MOD-1's "Should (remote)"), per Clarifications.
- **FR-052**: This row MUST NOT build fallback to a genuinely different model for any role, nor any automatic model choice through a router — only a second provider of the identical pinned model, per FR-005.
- **FR-053**: This row MUST NOT build remote binding, pinning, egress-allowlisting, budgets, or served-model checking for any role other than a judge — an Operator-bound remote worker/planner/keeper/researcher gets a working remote call and nothing else this row names (Clarifications).

### Key Entities

- **Remote provider**: a declared, named destination for judge requests — a direct vendor API or OpenRouter — carrying its own pinning (approved provider list, fallback disabled, data collection denied, zero-retention where required, required parameters honored) and its credential's own named, non-repository location.
- **Pinned model binding**: a model entry resolving a judge role's tier to one model, served only by its provider's own pinned list — never an automatically-chosen model or provider.
- **Judge-context allowance**: the computed, fixed set of files (and their direct dependents' own interfaces) a remote-bound judge's conversation may read for one judged step — computed once, before the conversation starts.
- **Remote judge request record**: one judge's own request to a remote provider — the model requested, the model served, the provider, the cost, and whether the served model matched what was requested.
- **Remote judge budget**: a single, global configured dollar ceiling on all remote judge spend together (Clarifications); once reached, pauses the next judged step that would spend against it until a person raises it.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A judge role bound to a pinned remote model runs its judged gate entirely on that model and provider — **100%** of a representative sample of judged gates on a remote binding show the pinned model and an approved provider in their own record, **0** show an unpinned provider or a different model.
- **SC-002**: A remote-bound judge never sends material outside its own judge-context allowance, and never sends a secret-shaped file — **0** out-of-allowance or secret-shaped reads succeed across a representative test sweep that deliberately attempts both.
- **SC-003**: A reached budget pauses the very next judged step that would spend against it, and that pause is visible in Needs you within the same check cycle that detects the crossing — **100%** of a representative budget-crossing test shows the pause and its named reason.
- **SC-004**: An unreachable judge's step waits and names the reason, with no automatic substitution of model or provider — **100%** of a representative unreachable-provider test shows a wait, **0** show a silent fallback.
- **SC-005**: Every remote judge request's own record names the model requested, model served, provider, and cost — **100%** of a representative sample of remote judge requests show all four fields recorded.
- **SC-006**: A served-model mismatch on a judge's request is always caught, raised as a broken-guarantee signal, and never used to settle a gate — **100%** of a representative mismatch-simulation test shows the signal raised and the verdict unused.

## Assumptions

- **This row builds the judges-only slice MOD-6 names; MOD-1…5's own fuller generality (a per-factory profile, the full model catalog, per-role routing for every role, policy-named worker fallback) is row r33's own scope, not rebuilt or anticipated beyond what this row's own words name (this author's own call, Clarifications).** Building toward r33's own eventual shape without actually delivering it would be unfinished, undemonstrable work; this row's own FR-050 names the boundary explicitly.
- **A non-judge role resolving to a remote model entry (an Operator's own explicit choice) is structurally possible but gets none of this row's own judge-specific guarantees (Clarifications, this author's own call).** The PRD's own words ("unless an Operator binds them remote") describe something an administrator can already do by editing config; this row does not forbid it, and does not build pinning-enforcement, egress-allowlisting, budget-pause, or served-model checking for that case.
- **Judge-context egress is enforced at the point the judge's own tool reads a file, not as a single upfront payload (this author's own call, grounded in reading the existing judge role files).** Every existing judge role (`architecture-critic`, `code-reviewer`, `verifier`) already calls a `read-file` tool mid-conversation rather than receiving its whole context upfront; restricting what that tool may return, for a remote-bound judge only, is the only point narrow enough to actually bound "judge-context egress" as the PRD's own words describe it (the diff, the specification, the design, touched files and their direct dependents' interfaces).
- **A remote provider's credential is read from a named environment variable or an out-of-repository file path, never the OS keychain (Clarifications, this author's own call).** No OS-secret-store integration exists anywhere in this codebase today; building one is a genuine, separate, cross-platform undertaking MOD-1's own "Should (remote)" scope already names for a later row (r33).
- **The served-model mismatch is a NEW broken-guarantee condition, distinct from the existing `judge-off-strongest` (this author's own call).** `judge-off-strongest` (r27) is a static, offline config check — a judge's tier binding resolving to something other than "strongest." A served-model mismatch is discovered only after a real remote request returns, and is a different kind of fact entirely; conflating the two would blur what each actually detects.
- **The one-lane-per-factory guarantee (Principle III) already holds for a remote judge's own step with no new scheduling mechanism — only its own request path differs from a local judge's (this author's own call).** `needsLane: true` already gates one step at a time, independent of what happens inside that step; a remote judge's own step holds the lane exactly as a local one does, simply without needing a locally-resident model.
- **A reached budget and an unreachable judge both reach the person through the same policy-stop surface (Needs you) HITL-3 already names for "blocked egress, budget reached, judge unavailable" — no new UX concept is invented for either (this author's own call).**
- **The global budget ceiling never resets automatically on any schedule — only a person raising it resumes judged steps (this author's own call).** An unspecified reset cadence (daily, weekly, monthly) would be a silent, undiscussed policy decision of its own; the safest, simplest default consistent with "budgets that pause, never skip or downgrade" is that nothing about the pause ever clears itself — the same spirit as Principle V's "nothing is ever inferred from absence," applied here to elapsed time rather than a missing approver.
- **No existing row claims this deliverable.** r27 (done) builds the broken-guarantee signal mechanism this row extends with one new condition; no other row's own short text claims a remote-judge deliverable (confirmed by grepping `specs/ROADMAP.md`).
- **This row depends only on r27 (done) and is the first `kiln-v1.x` row, per the roadmap and `docs/concepts/hybrid-deployments.md` §9's own "r45 comes first" framing.**
