# Research: First run

Each item below resolves a real technical unknown Phase 0 found by reading the actual code and the constitution — not a restatement of spec.md's own already-settled Assumptions, though several build directly on them.

## R1: `cli` cannot import `workshop` directly — setup logic lives in a new `server/setup/` module

**Decision**: The first-factory-creation logic (`registerFactory`, `createFactoryWorktree`) and every other piece of setup orchestration lives in a new `kiln/packages/server/src/setup/` directory. `init-commands.ts` (in `cli`) calls into it; it does not import `#workshop/*` itself.

**Rationale**: `checks/boundaries.json` lists `cli`'s permitted imports as `["contracts", "record", "server", "checks", "durable", "lane", "workers", "director", "knowledge", "team"]` — `workshop` is absent. `server`'s own permitted imports include `workshop`. Confirmed directly: `packages/server/src/supervisor/supervisor.ts` already imports `registerFactory`/`retireFactory` from `#workshop/registry.ts`, and `packages/cli/src/workshop-commands.ts` reaches that functionality only through `#server/supervisor/...`, never importing `#workshop/*` itself. Spec.md's own Assumption ("creating the first factory... reuses `durable`'s own `openFactory` together with `createFactoryWorktree`/`registerFactory` directly, in-process") is correct about *which functions* to call and *that no supervisor process is required* — it did not name which layer calls them. This research item supplies that: the existing `cli → server → workshop` layering precedent, not a new one.

**Alternatives considered**: Adding `workshop` to `cli`'s own permitted-imports list in `boundaries.json` — rejected; it would be a real, recorded layering change with no payoff, since the exact same call can be made one layer down with zero new capability lost, and it would be the only command group doing so (every other `workshop`-touching command already goes through `server`).

## R2: `kiln init`'s browser listener reuses `#server/http.ts`'s session mechanism, as a separate process from `kiln owner`

**Decision**: `server/setup/listener.ts` starts its own `startWebServer`-style loopback listener (same function, new call site), generating its own one-time secret, independent of any `kiln owner` process — because no factory exists yet when setup begins, so there is nothing yet for `kiln owner` to serve.

**Rationale**: Constitution Principle IX requires every front door to be "a loopback server that is never a source of truth" and "a non-loopback listener without authentication is refused." `packages/server/src/http.ts`'s existing `startWebServer` already implements exactly this (`checkRequest`'s Host/Origin/secret check, the r58-added `Set-Cookie: kiln_secret=...` so a page's own declarative `<link>`/`<script src>` requests authenticate). Reusing it is mechanical — same function, a second call site — rather than a second authentication mechanism to build and audit.

**Alternatives considered**: Waiting until step 3 creates the first factory, then starting a real `kiln owner` process and serving setup's own remaining steps through it — rejected; it would leave steps 1-2 (machine, models) with no browser surface at all, contradicting FR-001's "both must write the exact same files, with no step reachable in one mode and not the other" (the terminal path can run `kiln doctor` and the models step before any factory exists, so the browser path must be able to as well).

## R3: Hardware/tool measurement uses only Node's own built-ins — no new dependency

**Decision**: `server/setup/machine.ts` measures memory via `os.totalmem()`, CPU via `os.cpus()`, and probes `ollama`/`git`/`node`/`specify`/`uv` versions by spawning each binary with `--version` (`node:child_process`) and parsing its stdout — the same technique `#workers/provider.ts`'s `probePrivateModel`/`probeRemoteModel` already use to probe a model's own capabilities, confirmed by reading `model-commands.ts`'s imports.

**Rationale**: The constitution's own Dependencies section requires a new runtime dependency to "carry its weight... through one seam"; a handful of `spawn(bin, ["--version"])` calls and an `os.totalmem()` read does not clear that bar, and no hardware-measurement library (e.g. `systeminformation`) appears anywhere in `package.json`'s four pinned dependencies today.

**Alternatives considered**: A dedicated systeminformation-style npm package — rejected, fails the "carries its weight" test for what is, in total, under a dozen version/memory probes.

## R4: Spec Kit scaffolding is added by shelling out to the real `specify` CLI, never reimplemented

**Decision**: `server/setup/speckit.ts` runs `specify init --here --ai pi --script sh` via `node:child_process` inside the factory's own managed worktree, diffs the resulting working tree against what was there before the call to produce the "show every file it would add" list FR-045 requires, and only commits that diff once the engineer approves.

**Rationale**: First-run.md §8.1 and the constitution's own Dependencies section ("KILN never forks Spec Kit — it runs its commands/templates as installed") both already settle this; the open technical question Phase 0 resolves is *how* the "show every file before committing" requirement is satisfied without forking or reimplementing `specify`'s own template logic — a working-tree diff around a real `specify init` call, not a reimplementation of what it writes.

**Alternatives considered**: Re-implementing Spec Kit's own template-writing logic inside KILN to get a dry-run preview without a real filesystem write — rejected outright; it is exactly the "fork Spec Kit" the constitution forbids, and would drift from whatever `specify`'s own templates actually do on the next version bump.

## R5: Remote provider credentials reuse `providers/*.yaml`'s existing three-form pointer, confirmed by direct schema read

**Decision**: When the engineer picks the remote-capable path (Clarification, 2026-12-19), `server/setup/models.ts` writes the collected credential as one of the three forms `packages/record/src/config/schema.ts` already validates for a provider file's `credentials` field: an environment variable name, a file path, or `keychain:<name>` — never a raw secret value in the YAML itself.

**Rationale**: Confirmed directly by reading `schema.ts`'s own `provider-credentials-missing` check: `"an env var name, a file path, or \"keychain:<name>\""` — a slightly richer shape than spec.md's own shorthand ("a keychain pointer"), but the same non-secret-in-git-tracked-config principle. No new credential-storage mechanism is introduced; setup writes into the exact same `providers/*.yaml` shape `kiln check config` already validates.

**Alternatives considered**: A setup-specific credential file separate from `providers/*.yaml` — rejected; it would be a second, competing provider-configuration mechanism, exactly what FR-024 already forbids for models generally.

## R6: Event catalog — one new file, four existing placeholders finally wired

**Decision**: `contracts/src/events/catalog/setup.ts` (new) registers `setup.step_completed`, `speckit.adopted`, `speckit.initialized`, and `constitution.approved`, following `team.ts`'s own established conventions (hyphenated multi-word verbs, no field colliding with `FORBIDDEN_KEYS`, a committed example in `record/tests/support/examples.ts`, an entry in `contracts/src/events/factory-log-map.ts`). `experience.ts`'s four existing placeholders (`charter.approved`, `charter.amended`, `design-system.approved`, `design-system.amended`) flip from `emitted: false` to `emitted: true`, with this row supplying their first real commit sites.

**Rationale**: Confirmed by grep (this session, before plan phase): no `setup.*`/`speckit.*`/`constitution.*` catalog entries exist at all; the four `experience.ts` entries exist with zero commit sites anywhere. This is completing an already-agreed catalog entry, not inventing one, for the charter/design-system pair — and following an established, not a new, convention for the rest.

**Alternatives considered**: Folding the new setup events into `experience.ts` alongside the charter/design-system ones — rejected; `setup.step_completed`/`speckit.*`/`constitution.approved` are a distinct concern (the setup wizard's own lifecycle, not the experience/design artifacts specifically), and every other catalog file in this codebase is scoped to one coherent concern, not a grab-bag.

## R7: `kiln init`/`kiln doctor` register in `main.ts` exactly like every other command

**Decision**: Two new lines in `packages/cli/src/main.ts`, matching the existing dynamic-import-per-command pattern every other command already uses:

```ts
if (command === "init") return import("./init-commands.ts").then((m) => m.initCommand(rest));
if (command === "doctor") return import("./doctor-commands.ts").then((m) => m.doctorCommand(rest));
```

**Rationale**: Every one of the thirteen existing commands in `main.ts` follows this exact shape (`import("./X-commands.ts").then((m) => m.xCommand(...))`), each with an inline comment explaining why it needs a dynamic import (to keep `kiln check`'s own static path free of heavier dependencies). `init`/`doctor` both need `server`/`workshop`-reaching code, so the same reasoning applies unchanged.

**Alternatives considered**: None — this is a direct, unambiguous precedent with no reason to deviate.

## R8: Recording setup's own first two steps before any store exists to hold them

**Decision**: `server/setup/state.ts` holds each step's real choices (what `kiln doctor` measured, what the engineer picked) in a plain `setup.yaml` file as each step completes — written before any workshop store exists for steps 1-2 (machine, models), since step 3 is what creates that store. The moment the workshop's own durable store is created (end of step 3), setup commits `setup.step_completed` events for steps 1, 2, and 3 in their real original order, each carrying the real choices already recorded in `setup.yaml` — not reconstructed or inferred after the fact, just committed to the record as soon as a record exists to commit to. Steps 4 onward commit their own event live, the moment each completes, since the store already exists by then.

**Rationale**: FR-090 requires the record to "begin with the very first step" and explicitly says "not be backfilled after the fact" — read together with first-run.md §13's "so the record begins with how the workshop was created." These are reconcilable, not contradictory, once "backfilled" is read as *fabricating or reconstructing* history after the fact (which this never does — every choice committed for step 1/2 is the real one, captured in `setup.yaml` at the moment it was actually made), as distinct from the purely mechanical fact that no event store can exist before step 3 creates one. `setup.yaml` is a plain file, not a second authority — once the real events are committed, it is a convenience projection of state already in the record, consistent with Principle VII's "projections, rebuildable from it," and with first-run.md's own data model where `kiln.config/` already holds several small per-concern YAML files.

**Alternatives considered**: Delaying workshop-store creation until the very end of step 3 so steps 1-2's events commit "live" into a store that technically exists a few seconds earlier than currently planned — this is already what's planned; the alternative actually considered and rejected was skipping the `setup.yaml` intermediate file entirely and holding steps 1-2's choices purely in the running process's own memory, which would lose that state entirely if the browser were closed or the terminal killed between step 2 and step 3 (contradicting FR-002's resumability), unlike a file, which survives a restart.

**Found during implementation**: "the workshop's own durable store" above is imprecise — read literally it suggested `openFactory`'s SQLite mechanism, which is a *factory's* own store, not the workshop's. Confirmed by reading `#durable/record/simple-log.ts` directly (already built by r25/r38 for exactly this: "a generic, reusable by BOTH host and workshop" append-only JSONL event log, the SAME mechanism `team-commands.ts` already uses for every `team.*` event) — `setup.step-completed` is a workshop-lifecycle fact, not any one factory's, so all seven steps' own events commit there via `appendEvent(join(workshopDir, "events.jsonl"), {...})`, never through `openAdminWriter`. The *other* new event types this row commits — `speckit.adopted`/`speckit.initialized`, `constitution.approved`, and the existing `charter.*`/`design-system.*` placeholders — are each about one specific factory (a workshop may eventually hold several, each with its own constitution and Spec Kit state, per first-run.md §12's own "Add a factory reuses steps 4-6"), so they commit through the first factory's own `openAdminWriter`, exactly like `model.checked`/`factory.created` already do. Both halves reuse an existing mechanism; neither is new.

## R10: `model.checked`/`config.changed` during setup's own models step (step 2) have the SAME no-store problem R8 solves for `setup.step-completed` — extended the same way

**Found during implementation** (US1, `server/setup/models.ts`): both `kiln check model`'s own `model.checked` commit and `applyConfigChange`'s own `config.changed` commit (`durable/src/record/config-apply.ts`) take a FACTORY's own `--store` path — the same store `model-commands.ts` already requires. At setup's own models step (step 2), no factory exists yet (that's step 4) — so, exactly as R8 found for `setup.step-completed`, there is no store to commit either event into yet.

**Decision**: `models.ts`'s own `recommendModels`/`checkAndBind` during setup do the REAL work live — probing each model's capabilities (`probePrivateModel`/`probeRemoteModel`/`residency.probe`, exactly as `kiln check model` already does) and writing `tiers.yaml`/`models.yaml`/`providers/*.yaml` to disk — but commit NO event themselves. The real choices (which models were checked, their measured capabilities, which role each was bound to) are held in `SetupState` (research.md R8's own mechanism, extended to carry per-step detail beyond just "done"). The moment the first factory's own store exists (step 4, `server/setup/registry.ts`'s `createFirstFactory`), that module (a) calls `applyConfigChange(storeDir, configDir, actor)` once, which naturally discovers every `kiln.config/*.yaml` file changed since nothing was recorded (steps 1-3's own writes) and commits them as the factory's own opening `config.changed` events, in the SAME all-or-nothing pass `kiln check config --apply` already uses elsewhere; and (b) commits one `model.checked` per model already probed in step 2, from the capabilities already measured and held in `SetupState` — never re-probed, since the real measurement already happened once, live, and `setup.step-completed`'s own "real choices, not reconstructed" discipline (R8) applies here identically.

**Alternatives considered**: Giving setup's own models/workshop steps a throwaway SQLite store of their own, just to have somewhere to commit early — rejected: it would mean the eventual first factory's own record does NOT actually begin with these facts (R8's own FR-090 requirement), just references a second, separate store nothing else ever reads; the held-in-`SetupState`-then-committed-as-opening-entries design is the one R8 already established, and extending it is simpler than inventing a second deferral mechanism beside it.

## R9: The two still-open first-run.md questions stay resolved as spec.md's own Assumptions already state

**Decision**: No new research needed — spec.md's own Assumptions section already resolves both (Obsidian-vault-import: out of scope, notebook created empty; version migration: moot, since this row is the first to ever create a workshop). Cited here only so Phase 1 design does not re-open them.

## R11: `KilnHome`'s own sibling layout nests inside `configDir`, not beside it — found during implementation

**Found during implementation** (US2, `server/setup/registry.ts`): data-model.md §3 and first-run.md §7 both read `factories/`/`workshop/`/`notebook/`/`archive/` as `configDir`'s own siblings, one level up — correct for the REAL default (`configDir`'s parent is a dedicated, stable KILN home directory). But every step before this one (`machine`, `models`) already established `configDir` itself as the one path every caller passes directly — confirmed by `init-commands.test.ts`'s own convention, used throughout US1 too: `--config-dir` names a bare, uniquely-generated directory directly, never "a `kiln.config` subdirectory of the real root." Taking `dirname(configDir)` of THAT collapses onto the shared system temp directory, breaking two or more concurrent (or merely sequential) setups: the resumability test ("a second `kiln init --no-browser` resumes") caught this directly — `git worktree add` failed because the previous run's worktree path, computed from the shared non-unique root, still occupied the SAME location.

**Decision**: `layoutFor` nests `factories/`/`workshop/`/`notebook/`/`archive/` as subdirectories OF `configDir`, not siblings of it — `configDir` is already guaranteed unique by construction (whoever calls `kiln init` chose it, or it is this process's own stable default), so nesting inside it keeps that guarantee for free. `KilnHome.rootPath` and `KilnHome.configDir` end up equal (a harmless redundancy) rather than `rootPath` being `configDir`'s parent.

**Rationale**: no existing test anywhere in this codebase asserts the literal top-level sibling paths first-run.md §7 illustrates — it is a concept doc's own illustration of the shape, not a byte-for-byte contract. Changing which directory the four new folders nest under is the smaller, non-breaking fix; the alternative (asking `machine`/`models`/every existing test and the production default to adopt a new "configDir's parent is the real root" convention) would touch far more of this row's own already-shipped US1 work for the same result.

**Alternatives considered**: Deriving a synthetic unique root from `configDir`'s own basename (e.g. `join(dirname(configDir), basename(configDir) + "-home")`) to keep the literal sibling shape — rejected as needless indirection for a guarantee `configDir` itself already provides.
