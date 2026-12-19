# Feature Specification: Models Beyond The Machine

**Feature Branch**: `031-models-beyond-the-machine`

**Created**: 2026-12-17

**Status**: Draft

**Input**: User description: "r33 — Models beyond the machine (kiln-v1 program, row r33). Building on r45's remote judges: the model catalog with locality, profiles, per-role routing with cross-family judging, egress policy checked before sending, budgets, fallback as policy, policy stops in Needs you, and the Models & policy screen in the browser (S9). Scope: PRD MOD-1 through MOD-5 in full generality, for every role, not just judges — MOD-6 (the judges-only slice) was r45's own narrower scope, already built and merged."

## Clarifications

### Session 2026-12-17

- Q: When a provider is self-hosted (not loopback, not a known third-party vendor), how should KILN decide it counts as the new `private` locality tier rather than `remote`? → A: **An explicit field on the provider.** Every provider declares its own locality directly — `local`, `private`, or `remote` — regardless of its type; KILN never infers it from the provider type alone, since the same API shape (for example `openai-compatible`) could honestly be either `private` or `remote` depending on who actually runs the endpoint.
- Q: When a private or remote provider's data-handling terms (retention, training use, region) are missing or incomplete in its catalog entry, should it be usable at all under a factory's egress policy? → A: **Refuse by default.** A provider with missing or incomplete data-handling terms fails `kiln check config` and cannot be bound to any role under a hybrid or remote-first factory until the terms are filled in — fail-closed, the same all-or-nothing discipline every other config check in this program already uses, never a silently "unverified-but-usable" state.
- Q: When a factory carries both a factory-level budget and a roadmap-row-level budget, is the row's budget a separate ceiling counted independently, or a sub-allocation drawn down from the factory's own ceiling? → A: **Independent ceilings.** Each row's own spend counts toward both its own row-level ceiling (if one exists) and the shared factory-level ceiling, as two separately tracked counters; reaching either one pauses the step that would spend against the one reached — no nested allocation/release bookkeeping, consistent with how r45's own single ceiling already behaves.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The model catalog tells the truth about where a model runs (Priority: P1)

An administrator declares providers and models in a real, three-way catalog: `local` (this machine, Ollama on loopback), `private` (self-hosted infrastructure a human controls — a team GPU host, for example), or `remote` (a third-party vendor or router). Every catalog entry names its own pinned version, model family, measured capabilities, cost model, the provider's own data-handling terms, and the one endpoint it is reached at. A model's credential is read from a named, non-repository location — never written into the configuration tree, the record, or any log.

**Why this priority**: every later story in this row — profiles, routing, egress, budgets, the screen — reads this catalog to decide anything at all; without a real three-way locality and a credential that never leaks, nothing downstream can be trusted.

**Independent Test**: declare one provider of each locality (local, private, remote) and a model entry for each; run `kiln check config` and `kiln check model` against all three, and confirm each is checked, accepted or refused by name, and that no credential value ever appears in the configuration tree, the record, or a log line.

**Acceptance Scenarios**:

1. **Given** a provider declared as self-hosted on infrastructure the human controls (not loopback, not a third-party vendor), **When** `kiln check config` runs, **Then** it is accepted as `private` — distinct from both `local` and `remote` — and its own endpoint, not a guessed one, is what the network allowlist is built from.
2. **Given** a model entry naming its provider, pinned version, family, and cost model, **When** `kiln check model` probes it, **Then** the probe's own measured capabilities (tool calling, streaming, usage reporting, context limit) are recorded against that exact pinned version, and a later version of the same model is treated as a different, separately-checked entry.
3. **Given** a provider's own data-handling terms (retention, training use, region) declared in the catalog, **When** a factory's policy is later checked against it (User Story 4), **Then** the catalog's own terms are what the policy check reads — never a value invented at check time.
4. **Given** a provider's credential pointer (an environment variable name, a file path outside the repository, or a named keychain entry), **When** the configuration tree, the record, or any log output is inspected, **Then** the real credential value never appears in any of them — only its own named pointer does.
5. **Given** an Ollama model id carrying a `:cloud` or `-cloud` tag, **When** it is catalogued, **Then** it is recorded as `remote`, never `local` — unchanged from today's existing check (Assumptions).

---

### User Story 2 - A factory's hybrid posture is a human decision, made once, that sticks (Priority: P1)

Each factory runs under one of three named profiles — `local-only` (the default, provable), `hybrid`, or `remote-first` — decided by a person when the factory is admitted, and changed afterward only by a later, explicit, recorded decision. The profile never changes mid-unit, and a factory that configures nothing behaves, and can be shown to behave, exactly like today's local-only KILN.

**Why this priority**: the profile is the single gate every other hybrid behavior in this row (routing, egress, budgets, fallback) checks before doing anything beyond local — without it being a real, durable, per-factory decision, nothing else in this row has a boundary to respect.

**Independent Test**: admit a factory with no profile named at all and confirm it behaves as `local-only` and remains provably free of egress; separately, record an explicit profile change for a running factory and confirm it takes effect from the factory's next unit, never retroactively or mid-run.

**Acceptance Scenarios**:

1. **Given** a newly admitted factory with no profile explicitly chosen, **When** its behavior is inspected, **Then** it runs as `local-only` — the same provable, no-egress-at-all guarantee today's KILN already has.
2. **Given** a factory admitted with an explicit `hybrid` or `remote-first` profile, **When** the decision is inspected, **Then** it is recorded as part of that factory's own admission, attributed to the person who made it, and visible wherever that factory's own state already is.
3. **Given** a running factory, **When** a person later records a different profile for it, **Then** the change is itself a recorded decision, attributed and visible the same way, and takes effect starting with that factory's next unit — a unit already running finishes under the profile it started with.
4. **Given** a `local-only` factory, **When** its network behavior is examined by the existing local-only proof mechanism, **Then** it still passes — this row adds no silent exception to that proof for a factory that has chosen `local-only`.

---

### User Story 3 - Any role may be routed per the factory's own policy, including across model families (Priority: P2)

A factory's tier map may bind any role — not only a judge — to a model of any locality its profile allows, including deliberately routing a judge to a different model family than the role it is checking, when the factory's policy requires it. Every guarantee a judge already has today (pinned-only routing, no automatic model choice, a served-model mismatch is a broken guarantee) carries forward completely unweakened, whatever a factory's profile says.

**Why this priority**: this is the row's own namesake generalization — "per-role routing" only means something once a worker, planner, keeper, or researcher can be routed exactly as deliberately as a judge already can, while the judge's own existing protections stay exactly as strong.

**Independent Test**: configure a factory's `hybrid` profile to route a worker role to a private model and a judge to a remote model of a different family than its author role, run a feature through it, and confirm each role ran on its own configured model and locality, the judge's routing still enforced pinned-only with no automatic fallback, and a non-hybrid factory's own worker/judge routing is completely unaffected.

**Acceptance Scenarios**:

1. **Given** a factory whose profile allows it, **When** a non-judge role's tier binding names a `private` or `remote` model, **Then** that role's steps run on the named model and locality — today's unconditional local-only refusal for a non-judge role no longer applies once the factory's own profile and egress policy (User Story 4) allow it.
2. **Given** a factory's policy requiring cross-family judging for a gate, **When** a judge role is bound to a model whose own catalogued family differs from the author role's model family, **Then** the binding is accepted; **When** it is bound to the same family instead, **Then** `kiln check config` refuses it by name.
3. **Given** any judge role, regardless of a factory's profile, **When** its binding is checked, **Then** every one of its existing guarantees still holds unweakened: pinned-only providers, no automatic model choice, and a served-model mismatch raised as a broken guarantee whose verdict is never used.
4. **Given** a factory with no profile beyond the default, **When** a non-judge role's tier binding is left local, **Then** nothing about this row changes its behavior — the unconditional local-only refusal for a role not covered by an explicit, allowing profile is unchanged.

---

### User Story 4 - Nothing leaves the machine except what the factory's own egress policy allows, checked every time (Priority: P2)

Each hybrid or remote-first factory carries a real, authored egress policy: what category of outgoing material may go to which locality, which providers' own data-handling terms are acceptable, and that every outgoing request — from any role, not only a judge's file reads — is checked against it, scanned for secrets, and redacted where the policy says so, before it ever leaves the machine. A violation blocks the request and raises a signal; it never sends a quietly trimmed version instead.

**Why this priority**: this is the row's own safety property, generalized from the single, narrow judge-context mechanism already built — without a real, per-factory, checked-every-time egress policy covering every role's own outgoing request, "remote" means nothing more than "unrestricted access to an outside party, for whichever role an Operator points there."

**Independent Test**: author a factory's egress policy naming what may go where, run several roles' own remote-bound steps, and confirm an allowed request succeeds, a disallowed one is blocked and raises a signal naming the rule, and a secret-shaped match is withheld rather than redacted-and-sent, for every role the policy covers — not only a judge.

**Acceptance Scenarios**:

1. **Given** a factory's own egress policy naming what may be sent and to which locality, **When** any role's remote-bound step is about to send its context, **Then** the content is checked against that policy before the request is made.
2. **Given** a match against the policy's own refusal (a disallowed category, locality, or provider), **When** the check runs, **Then** the request is blocked, named, and a signal is raised — the request is never sent in a silently trimmed form instead.
3. **Given** content that scans as secret-shaped, **When** any role's outgoing request is checked, **Then** that content is withheld outright, never redacted-and-sent in part — the same discipline a remote judge's own file reads already have, now applied to every role the policy covers.
4. **Given** a provider whose own catalogued data-handling terms do not satisfy the factory's policy, **When** a role is routed to it, **Then** the binding is refused by name before any request is ever made.
5. **Given** a remote-bound judge specifically, **When** its own context is checked, **Then** its existing, narrower default (the diff, the specification, the design document, the diff's own touched files, and their direct dependents' interfaces) still applies at least as strictly as it does today — a factory's own broader egress policy never widens a judge's own context allowance beyond what it already is.

---

### User Story 5 - A reached budget pauses; a role may fall back only by policy; a judge never does (Priority: P2)

Each factory, and each roadmap row within it, can carry a spend ceiling that survives a restart. Reaching it pauses the lane for the steps that would spend against it and raises a named, visible signal — it never skips a step, never downgrades a model, and never approves anything silently. A non-judge role may fall back to a different model or provider only when the factory's policy explicitly names that fallback, and every fallback that fires is recorded; a judge never falls back under any policy, exactly as today. Every one of these stops — a reached budget, an unreachable provider, a policy-named fallback that fires, an egress refusal — arrives in Needs You as a visible, named decision, never a silently retried or swallowed error.

**Why this priority**: hybrid's whole trade is cost and egress risk in exchange for a stronger model — without a durable, correctly-scoped budget, a real policy-named fallback for ordinary roles, and every stop surfacing the same visible way, that trade is silently broken the first time cost, an outage, or a policy violation actually happens.

**Independent Test**: configure a small per-row budget, cross it, and confirm the next spending step pauses, named, in Needs You, and that it survives a restart of the running process; separately, configure a named fallback for a worker role, make its primary unreachable, and confirm the fallback fires and is recorded, while the same unreachability on a judge's own binding instead waits and says why, with no fallback at all.

**Acceptance Scenarios**:

1. **Given** a factory-level and a row-level budget both configured, **When** either is reached, **Then** the next step that would spend against the one that was reached pauses, and the pause survives a restart of the process that enforces it.
2. **Given** a paused budget, **When** a person raises the ceiling it was paused against, **Then** the affected steps resume, with no automatic reset on any schedule.
3. **Given** a non-judge role whose factory policy names an explicit fallback, **When** its primary binding is unreachable, **Then** the fallback fires, and the switch is recorded by name, from which model or provider to which.
4. **Given** the same unreachability on a judge's own binding, **When** its step is due to run, **Then** it waits and says why in Needs You — never falling back to any other model or provider, policy-named or not.
5. **Given** any of a reached budget, an unreachable provider, a fired fallback, or an egress refusal, **When** it is viewed anywhere in the product, **Then** it reads as a decision awaiting a person or a recorded fact — never as an error swallowed or retried silently.

---

### User Story 6 - An Operator can see and change all of this from the browser (Priority: P3)

The already-approved "Models & policy" screen (S9) shows, for real: where each factory's work currently runs and how many requests have been blocked so far; every role's own model binding, including a policy note when a judge is deliberately routed cross-family or refused for being too weak; each factory's own budget and how much of it is spent; the model catalog with each entry's own checked or by-policy status; and an audited log of who changed what, and when. An Operator can change a factory's profile, egress policy, budget, or a role's routing from this same screen, each change itself a recorded, attributed decision.

**Why this priority**: this row's own mechanism (catalog, profiles, routing, egress, budgets) is only actually usable by a person once it is visible and changeable somewhere real — the screen's own design was already approved specifically for this row's own data.

**Independent Test**: open the Models & policy screen against a workshop running at least one hybrid factory, and confirm every one of its regions shows that factory's real, current state rather than the screen's own former static fixture; make one change (for example, raising a budget) from the screen, and confirm it appears correctly on a refresh and in the screen's own changes log, attributed to the person who made it.

**Acceptance Scenarios**:

1. **Given** the Models & policy screen, **When** it is opened, **Then** every region (where things run, roles and models, budgets and spend, the model catalog, and the changes log) shows real, current state for the workshop's own factories — none of it is the screen's own former static mock content.
2. **Given** a policy note shown against a role (for example, a refused weaker judge, or a deliberate cross-family binding), **When** it is inspected, **Then** it names the real, current reason, matching what User Story 3 and User Story 4 would independently report for that same binding.
3. **Given** an Operator changing a factory's profile, egress policy, budget, or a role's routing from the screen, **When** the change is submitted, **Then** it is recorded as an attributed decision the same way every other change this product already records is, and it appears in the screen's own changes log without a page reload being required to discover it happened.
4. **Given** a workshop with no hybrid factory at all, **When** the screen is opened, **Then** it shows a factory running `local-only` exactly as such, with nothing to block and nothing spent — never an empty or broken region.

### Edge Cases

- What happens when a factory's profile is changed to `local-only` while a non-local unit is already running? The running unit finishes under the profile it started with (User Story 2); the new profile applies starting with that factory's next unit, never interrupting one already underway.
- What happens when a factory's egress policy is edited while a step's own request is already in flight? The already-sent request is not retroactively blocked; the edited policy applies to the next request any role's step would make.
- What happens when a role's tier binding resolves to a model whose provider's own data-handling terms satisfied the factory's policy when it was last checked, but the provider's terms have since changed? The binding is re-checked, the same way a changed model version already triggers a re-check today (User Story 1) — a stale "it was fine before" is never assumed.
- What happens when a non-judge role's policy-named fallback chain itself points at a model the factory's own egress policy would refuse? The fallback is refused by name at configuration-check time, the same as any other policy-violating binding — a fallback is never exempt from the same egress check its primary binding already passed.
- What happens when two different roadmap rows in the same factory would both spend against that factory's own budget at the same time? Each row's own spend counts against both its own row-level budget (if one exists) and the shared factory-level budget; reaching either pauses the step that would spend against the one reached.
- What happens when an Operator changes a role's routing from the Models & policy screen to something the factory's own profile does not allow (for example, binding a role remote under a `local-only` profile)? The change is refused by name at the moment it is submitted, the same way `kiln check config` already refuses an equivalent edit made directly to the configuration tree — the screen is never a second, looser path to the same decision.
- What happens to a judge's own existing guarantees (pinned-only routing, no fallback, served-model mismatch) under a `remote-first` profile? Nothing changes — every judge guarantee this row inherits from the row before it holds regardless of a factory's own chosen profile.

## Requirements *(mandatory)*

### Functional Requirements

**The model catalog (MOD-1)**

- **FR-001**: KILN MUST catalog a provider's locality as one of three values — `local` (this machine, Ollama on loopback), `private` (self-hosted infrastructure a human controls), or `remote` (a third-party vendor or router) — as an explicit field every provider declares directly, never inferred from the provider's own type or API shape alone (Clarifications): the same provider type (for example, an OpenAI-compatible endpoint) can honestly be either `private` or `remote` depending on who runs it.
- **FR-002**: A model catalog entry MUST pin its own provider, exact version, family, and cost model; a changed version MUST be treated and checked as a separately-catalogued entry (unchanged from today's existing behavior).
- **FR-003**: `kiln check model` MUST measure and record a catalogued model's own capabilities (tool calling, streaming, usage reporting, context limit) against its pinned version, for a `private` or `remote` entry exactly as it already does for a local one.
- **FR-004**: A provider's own data-handling terms (retention, training use, region) MUST be part of its catalog entry, readable by the egress-policy check (FR-030 onward) without being re-declared anywhere else; a `private` or `remote` provider whose own data-handling terms are missing or incomplete MUST fail `kiln check config` and MUST NOT be bound to any role under a hybrid or remote-first factory until they are filled in (Clarifications) — never usable in a silently "unverified" state.
- **FR-005**: A provider's credential MUST be read from a named, non-repository pointer — an environment variable name, a file path outside the repository and the record, or a named keychain-style locator (FR-070) — never a literal value anywhere in the configuration tree, the record, or any log output.
- **FR-006**: An Ollama model id carrying a `:cloud` or `-cloud` tag MUST continue to be catalogued as `remote`, never `local` (unchanged from the existing r17 check) — this row makes no change to that existing safeguard.

**Profiles, decided once, per factory (MOD-2)**

- **FR-010**: Each factory MUST run under exactly one of three named profiles — `local-only` (the default when none is chosen), `hybrid`, or `remote-first`.
- **FR-011**: A factory's profile MUST be decided by a person at that factory's own admission (the existing per-factory Roadmap gate's own admission decision) and MUST be visible wherever that factory's own state already is.
- **FR-012**: A factory's profile MUST be changeable only by a later, explicit, attributed, recorded decision — never inferred, never defaulted silently, and never applied to a unit already running; it takes effect starting with that factory's next unit.
- **FR-013**: A factory running under the `local-only` profile MUST remain exactly as provably free of egress as today's KILN — no mechanism this row adds MAY weaken that proof for a factory that has not opted into anything else.

**Per-role routing and cross-family judging (MOD-3)**

- **FR-020**: Any role — worker, planner, keeper, researcher, or judge — MAY be bound to a model of any locality a factory's own profile allows, generalizing today's judge-only exception into a real, profile-driven decision available to every role kind.
- **FR-021**: A factory's policy MAY require a judge's own bound model to be of a different catalogued family than its author role's own model; `kiln check config` MUST refuse a judge binding that the policy requires to be cross-family but resolves to the same family instead.
- **FR-022**: A role not covered by an explicit, allowing profile MUST keep today's unconditional refusal of a non-local binding — FR-020 only ever widens what a factory's own profile has explicitly allowed, never the unconfigured default.
- **FR-023**: Every guarantee a judge role already has (pinned-only providers, no automatic model choice, a served-model mismatch raised as a broken guarantee whose verdict is never used) MUST continue to hold completely unweakened under this row, whatever a factory's profile or routing policy says.

**Egress policy, checked before every request (MOD-4)**

- **FR-030**: Each hybrid or remote-first factory MUST carry an authored egress policy naming what category of outgoing material may be sent, and to which locality.
- **FR-031**: Every outgoing request from any role's own remote-bound step MUST be checked against the factory's egress policy, scanned for secret-shaped content, and (where the policy says so) redacted before being checked again — never only at setup time.
- **FR-032**: A request that violates the egress policy MUST be blocked, named, and raise a signal; it MUST NOT be sent in a silently trimmed or partially redacted form instead.
- **FR-033**: Content that scans as secret-shaped MUST be withheld outright from any outgoing request, for any role, never redacted-and-sent in part.
- **FR-034**: A role MUST NOT be routed to a provider whose own catalogued data-handling terms fail to satisfy the factory's egress policy; `kiln check config` MUST refuse such a binding by name.
- **FR-035**: A remote-bound judge's own default context allowance (the diff, the specification, the design document, the diff's own touched files, and their direct dependents' interfaces) MUST continue to apply at least as strictly as it already does — a factory's own broader egress policy MUST NOT widen a judge's own narrower allowance.

**Budgets and fallback (MOD-5)**

- **FR-040**: A configured spend ceiling MUST be able to apply at the factory level and, separately, at the level of one roadmap row within a factory, as two independently tracked counters (Clarifications) — a row's own spend counts toward both its own row-level ceiling, if one is configured, and the shared factory-level ceiling at the same time; reaching either kind of ceiling MUST pause the next step that would spend against the one reached.
- **FR-041**: A configured budget MUST be durable — it MUST survive a restart of the process that enforces it, never silently resetting to zero.
- **FR-042**: A reached budget MUST never skip a step, downgrade a model, or approve anything silently — it pauses, and resumes only when a person raises the ceiling it was paused against.
- **FR-043**: A non-judge role's own model binding MAY name an explicit, policy-approved fallback (to a different model or a different provider); the fallback MUST fire only when its own named condition (its primary being unreachable) is met, and every fallback that fires MUST be recorded by name, from which binding to which.
- **FR-044**: A judge role MUST NOT fall back to any other model or provider under any factory policy — when its own pinned binding is unreachable, its step waits and says why (unchanged from today).
- **FR-045**: A policy-named fallback binding MUST itself satisfy the same egress-policy check (FR-030 onward) its primary binding already passed; `kiln check config` MUST refuse a fallback that would violate the factory's own egress policy.

**Policy stops, visible in Needs You**

- **FR-050**: A reached budget (factory- or row-level), a role's own unreachable provider, a fired policy-named fallback, and an egress-policy refusal MUST each arrive as a visible, named, attributed entry in Needs You — never as a silently retried or swallowed error.
- **FR-051**: Every policy stop this row adds MUST reach Needs You through the same mechanism today's judge-only budget-pause and unreachable-judge stops already use (unchanged, generalized to every role this row covers) — no new, separate surfacing mechanism is built.

**The Models & policy screen (S9)**

- **FR-060**: The Models & policy screen MUST show, for real, each factory's own current locality/profile summary and its own count of requests blocked so far, replacing the screen's own former static fixture.
- **FR-061**: The screen MUST show, for real, every role's own current model binding, including a policy note naming why a binding was refused or deliberately made cross-family, matching what User Story 3 and User Story 4 would independently report for that same binding.
- **FR-062**: The screen MUST show, for real, each factory's own budget and its own current spend, matching the durable figures FR-040/041 maintain.
- **FR-063**: The screen MUST show, for real, the model catalog's own checked and by-policy status for every entry, matching what `kiln check model`/`kiln check config` already recorded for it.
- **FR-064**: The screen MUST show an audited log of changes — who changed what, and when — covering at least a profile change, an egress-policy change, a budget change, and a routing change.
- **FR-065**: An Operator MUST be able to change a factory's profile, egress policy, budget, or a role's routing from this screen; each change MUST be recorded as an attributed decision the same way every other write this product already performs, and MUST be refused by name if it would violate anything FR-010 through FR-045 already requires — the screen is never a second, looser path to the same decision a direct configuration edit would make.

**Credentials (MOD-1's "Should (remote)" clause)**

- **FR-070**: A provider's credential pointer MAY be declared in the keychain-locator form the configuration concept already names (for example, `keychain:<name>`), in addition to an environment-variable name or an out-of-repository file path; this row MUST accept and check that declared shape.
- **FR-071**: This row MUST NOT build a genuine, cross-platform, native OS-secret-store integration behind the keychain-locator form — resolving that pointer to a real credential through a native OS call remains out of this row's own scope (Assumptions).

**Scope boundaries (this row's own text)**

- **FR-090**: This row MUST NOT change or weaken any judge guarantee r45 already built and merged — pinned-only routing, no automatic model choice, judge-context egress, budget-pause, unreachable-waits, and served-model-mismatch broken-guarantee all continue exactly as they already run today, for a judge specifically.
- **FR-091**: This row MUST NOT build real, native OS-keychain integration (FR-071) — only the declared locator shape.
- **FR-092**: This row MUST NOT build the Ollama-cloud-features host check ("kiln doctor") model-routers.md names — that remains row r28's own scope, a separate, later row.
- **FR-093**: This row MUST NOT build or change the Insights screen (S16) or any model-versus-model recommendation surface — model-routers.md's own "insights compare, never recommend" decision belongs to whichever row builds that screen for real, not this one.

### Key Entities

- **Catalog entry**: a declared model, naming its provider, locality (local/private/remote), pinned version, family, measured capabilities, cost model, and the provider's own data-handling terms.
- **Provider**: a declared, named destination for a model request, carrying its own locality, endpoint, and credential pointer (an environment variable, an out-of-repository file path, or a keychain-style locator).
- **Factory profile**: one of `local-only` (default), `hybrid`, or `remote-first` — decided once at a factory's own admission, changed only by a later recorded decision, never mid-unit.
- **Egress policy**: a factory's own authored rules for what outgoing material may go to which locality, which provider terms are acceptable, and the secrets-scan-and-redaction check applied before every request any role's step makes.
- **Routing policy**: a factory's own decision about which role may bind to which locality, including whether a judge's own binding must be a different model family than its author role.
- **Budget**: a durable spend ceiling, scoped to a factory as a whole or to one roadmap row within it; reaching it pauses the next step that would spend against it until a person raises it.
- **Fallback policy**: a non-judge role's own named, policy-approved alternate binding, fired only when its primary is unreachable, always recorded; never available to a judge role.
- **Policy stop**: a named, attributed, visible entry in Needs You raised by a reached budget, an unreachable provider, a fired fallback, or an egress refusal.
- **Change record**: an attributed, recorded decision changing a factory's profile, egress policy, budget, or a role's routing — the Models & policy screen's own "Changes" region shows these.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Every catalogued provider reports one of exactly three localities (local, private, remote), and every model entry's own measured capabilities are recorded against its pinned version — **100%** of a representative catalog sample shows a real, checked locality and capability record; **0** show a guessed or unchecked value.
- **SC-002**: No credential value ever appears in the configuration tree, the record, or a log line — **0** occurrences across a representative sweep of all three, for every provider kind this row supports.
- **SC-003**: A factory with no profile chosen behaves, and is shown to behave, exactly as `local-only` already does today — **100%** of a representative local-only proof continues to pass unchanged.
- **SC-004**: A factory's profile change takes effect starting with its next unit and never affects a unit already running — **100%** of a representative profile-change test shows the already-running unit finishing under its original profile.
- **SC-005**: Every role kind can be routed to a non-local model once a factory's profile and egress policy allow it, while every existing judge guarantee still holds — **100%** of a representative routing sample for a non-judge role succeeds under an allowing profile and is refused under a non-allowing one; **0** show a judge's own existing guarantee weakened.
- **SC-006**: Every outgoing request from any role's own remote-bound step is checked against the factory's egress policy and the secret-scan before it is sent — **0** policy-violating or secret-shaped requests succeed across a representative test sweep that deliberately attempts both, for every role the policy covers.
- **SC-007**: A reached budget (factory- or row-level) pauses the correct next step and survives a restart of the enforcing process — **100%** of a representative budget-crossing-then-restart test shows the pause still in effect after the restart.
- **SC-008**: A non-judge role's policy-named fallback fires only when its own condition is met and is always recorded; a judge never falls back under any policy — **100%** of a representative fallback test shows the correct behavior for both role kinds.
- **SC-009**: Every policy stop this row adds (budget, unreachable provider, fired fallback, egress refusal) is visible in Needs You, attributed and named — **100%** of a representative stop-triggering test shows the entry; **0** show a silently retried or swallowed error.
- **SC-010**: The Models & policy screen shows real, current state for every one of its regions, with zero reliance on its own former static fixture — **100%** of a representative walkthrough across at least one `local-only` and one `hybrid` factory shows real data in every region; a change made from the screen appears correctly on a refresh.

## Assumptions

- **This row builds MOD-1 through MOD-5's full generality, for every role; MOD-6's own judges-only slice was r45's own narrower scope and is already built and merged (this author's own call, grounding points per the roadmap's own dependency and r45's own FR-050).** r45's spec explicitly named MOD-1…5's fuller generality as "row r33's own scope, not rebuilt or anticipated beyond what [r45] names" — this row is where that deferral is honored.
- **Locality becomes a real, explicitly declared property of a provider — `local`, `private`, or `remote` — rather than only a guessed pattern on a model id string (grounding point 1; the declared-vs-inferred choice itself is now a Clarification, not an autonomous call).** The existing `:cloud`/`-cloud` string check (r17) stays exactly as it is for the one case it already covers (Ollama's own cloud tags) — it is not replaced, only joined by a genuine `private` tier for a provider at a non-loopback, human-controlled endpoint, and a `remote` tier for every third-party vendor or router provider, neither of which existed as a real catalog property before this row.
- **A factory's profile is decided at that factory's own admission — the existing, already-durable, per-factory "Roadmap gate" admission decision — and changed only by a later, separately recorded decision, rather than inventing a second, parallel decision mechanism (this author's own call, grounding point 2).** This factory-scoped gate already exists, already carries an admission decision a person makes once, and already distinguishes "decided at admission" from "changed later by an explicit act" for the fields it already carries — profile, egress policy, and budget extend that same, already-proven shape rather than a new one.
- **The judge-only remote-routing exception r45 built is generalized into a real, profile-and-egress-driven policy for every role kind, while every one of r45's own judge-specific guarantees is carried forward completely unweakened (this author's own call, grounding point 3).** r45's own `checkLocality` carve-out was deliberately narrow (judge `kind` only); this row replaces the kind-based carve-out with the real policy decision MOD-2/MOD-3/MOD-4 together describe, but changes nothing about what a judge binding itself must satisfy.
- **Cross-family judging is checked using the catalog's own existing `family` field — already present since r17 — with no new entity needed to express "model family" (this author's own call, grounding point 5a).** A model's own declared family string is already exactly what "a judge from a different model family" means; this row makes it a real, checkable policy rule rather than leaving it undeclared.
- **The egress-policy language is a factory-authored set of rules naming what category of material may go to which locality, checked before every request from every covered role, secrets-scanned and redacted where the policy says so — generalizing r45's own single, hardcoded judge-context-allowlist-plus-secret-scan mechanism rather than replacing it (this author's own call, grounding point 5b, open-decisions.md row 58).** A remote judge's own narrower, r45-built default context allowance continues to apply at least as strictly as it already does (FR-035) — a factory's broader policy can only ever add a check, never remove the judge-specific one.
- **Budgets become durable (surviving a restart) and scoped to a factory as a whole and, separately, to one roadmap row within it — generalizing r45's own single, global, process-memory-only ceiling for remote judge spend alone (this author's own call, grounding point 5).** The mechanism that pauses a step and raises a signal when a ceiling is reached is unchanged from r45's own proven shape; what changes is that the ceiling survives a restart and can be scoped more narrowly than "every remote judge request everywhere."
- **Fallback-as-policy becomes real for a non-judge role — a named, policy-approved alternate binding that fires only when its own primary is unreachable, always recorded — while a judge's own existing no-fallback guarantee is completely unchanged (this author's own call, grounding point 6).** r45 only ever validated a second-provider-of-the-same-model shape without any runtime dispatch to it; this row builds the real dispatch, for a work role specifically, never for a judge.
- **New read and write routes expose and change this row's own state from the web front door, following the exact pattern every existing write route (a POST, a recorded command) already uses — no new mechanism (this author's own call, grounding point 7).** The Models & policy screen's own already-approved design already implies an Operator can change things from it; this row builds the routes that make that real, rejecting anything a direct configuration edit would also reject.
- **Credentials gain a declared keychain-locator shape in configuration, but this row does not build the real, native OS-secret-store integration behind it (this author's own call, grounding point 8).** r45 explicitly deferred real OS-keychain integration to this row by name; having read the concept doc's own example configuration (which already shows a `keychain:<name>` credential form), the reasoned call is that accepting and checking that declared shape is squarely this row's own work, but a genuine, cross-platform native credential-store integration is a separate, substantial undertaking of its own — deferred again, named explicitly rather than silently inherited, to whichever row actually builds it.
- **The Ollama-cloud-features host check ("kiln doctor") model-routers.md proposes stays entirely row r28's own scope, not duplicated or anticipated here (this author's own call, grounding point 4).** r28's own roadmap text already claims "kiln doctor checks that Ollama's cloud features are off on local-only hosts" by name; this row's own catalog-level `:cloud` check (r17, unchanged) is the half of that safeguard this row's own scope actually touches.
- **The Insights screen (S16) and any model-versus-model recommendation surface are out of this row's own scope — only the Models & policy screen (S9) is this row's own deliverable, per the roadmap's own text.** model-routers.md's own "insights compare judges, never recommend" decision is real, but belongs to whichever row builds a real Insights screen, not to this row's own S9.
- **No existing row other than r33 claims any part of MOD-1 through MOD-5's full generality.** Confirmed by reading every row's own short text in `specs/ROADMAP.md` for a mention of "profile," "egress," "budget," "fallback," "locality," or "catalog" outside r33's and r45's own entries (grounding point 9).
- **This row depends only on r45 (done, merged as PR #27), and is the row the 2026-12-15/2026-12-16 Roadmap-gate amendments named as a new, direct dependency the release row (r32) itself now waits on.**
