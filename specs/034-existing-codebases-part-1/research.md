# Research: Existing codebases, part 1

No `[NEEDS CLARIFICATION]` markers remain in spec.md (the one real ambiguity — a scope cap for pass 5 when no
territory exists — was resolved in `/speckit-clarify` on 2026-12-21: no separate cap). The decisions below resolve
the *technical* unknowns Technical Context named, each grounded in a direct read of the current codebase rather
than assumed.

## R1: The new package's name, position, and import set — confirmed against `checks/boundaries.json`

**Decision**: `packages/scan`, importing `contracts`, `record`, `durable`, `workers`, **and `knowledge`**.

**Rationale**: Read `kiln/checks/boundaries.json` directly. `knowledge: { imports: ["contracts", "record", "durable", "workers"] }`
is the real, current entry. `server` is NOT permitted to import `knowledge` (`server`'s own import list stops at
`host`), which is exactly why `server/src/setup/knowledge.ts` stays a pure repository-reading module today.

**Correction found during implementation (T014)**: the plan originally read this as "scan mirrors knowledge's
own import set, as a sibling package at the same layer" — i.e. `scan` would NOT import `knowledge` itself. That
assumption broke on contact with real code: `scan/src/pages.ts` (the measured/inferred page-writing wrapper,
data-model.md §4/§5) needs `knowledge/src/vault.ts`'s own `ensureVault`/`writeVaultFile`/`addRawSource`
primitives directly — reusing them, not reinventing a second vault-writer. `kiln check boundaries` caught the
real violation (`scan/src/pages.ts imports #knowledge/vault.ts`) the moment `pages.ts` was written. The fix:
`scan`'s own entry in `checks/boundaries.json` adds `knowledge` to its import list; `scan`'s own `kiln.json`
states this directly. No cycle results — `knowledge` itself never imports `scan`. `cli`, by contrast, already
imports `contracts`, `record`, `server`, `checks`, `durable`, `lane`, `workers`, `director`, `knowledge`, `team`,
`scan` — everything a lane-scheduling, role-binding, `scan`-calling, `artifacts.ts`-updating caller needs, in one
layer.

**Alternatives considered**: Giving `scan` the same import set as `director` (`contracts`, `record`, `durable`,
`lane`, `workers`) so it could schedule pass 5's own lane units itself. Rejected — it would blur the exact
`knowledge`/`server` boundary split this plan is deliberately mirroring, and there is no need: `cli` already has
every import `scan`'s own lane-scheduling caller needs, so the scheduling logic belongs there, not inside the
package the scan's own deterministic passes live in.

## R2: Pass 5's own per-module checkpointing — one `kiln.unit` per module, run/collect, not a `completedModules` array

**Decision**: The full scan is one new task kind, `kiln.scan`, with a discriminated-union checkpoint (the same
shape `durable/src/tasks/row.ts`'s own `RowCheckpoint` already uses for `kiln.row`). Phases `inventory` →
`structure` → `repository` → `build-ci` → `reconciliation` → `synthesis` each run inline (no model, no lane).
Between `structure` and `reconciliation`, two more phases — `understanding-run` and `understanding-collect` —
loop exactly like `kiln.row`'s own SCRIPT form: `understanding-run` creates one `kiln.unit` for the next
not-yet-processed module (role `codebase-understanding`, `needsLane: true`), commits `{status: "waiting",
checkpoint: {phase: "understanding-collect", moduleIndex, unitIds}, on: [id]}`; `understanding-collect` reads that
unit's outcome via `run.outcomes([id])`, writes the resulting module page, and transitions back to
`understanding-run` with `moduleIndex + 1` — until every module pass 2 found has one.

**Rationale**: Read `durable/src/store.ts` (`TaskKind`, `NextState`, `Runtime.outcomes`) and
`durable/src/tasks/row.ts` in full. `kiln.row`'s SCRIPT form already does *exactly* this — create one child unit,
park on it with `{status: "waiting", on: [id]}`, resume in a `collect` phase when it settles, advance an index,
repeat — proven, checkpointed, and resumable (a kill between modules re-enters `understanding-collect` for the
module already running, or `understanding-run` for the next one, never re-running a finished module). This is a
closer, already-proven fit than spec.md's own Assumption (a single phase carrying a hand-rolled
`completedModules: string[]` field) — that Assumption was written before this plan read `row.ts`'s own existing
run/collect idiom; this decision supersedes it without needing to revise spec.md itself, since spec.md's
Assumptions were explicitly flagged as the author's own calls, open to revision at planning.

**Alternatives considered**: (a) The `completedModules: string[]` design spec.md's own Assumptions section
proposed — rejected once `row.ts`'s own proven idiom was found, since inventing a second checkpointing shape for
the same "process a list one at a time, resumably" problem `kiln.row` already solves adds complexity with no
benefit. (b) One `kiln.unit` scheduled for the WHOLE understanding pass, holding the lane for all modules in one
long conversation — rejected: FR-031 requires pass 5 to be pausable and resumable "without losing work already
completed on a finished module," and `unit.ts`'s own single-unit conversation shape checkpoints per tool call
within ONE conversation, not per module across many; one unit per module is the only shape that checkpoints at
exactly the grain FR-031 and SC-002 require.

## R3: The `codebase-understanding` role needs no new tool — the scan's own deterministic passes stage its workspace

**Decision**: `kiln.config/agents/codebase-understanding.md` is `kind: work`, `tools: [read-file, write-file]` —
the same two tools `worker.md` and `keeper.md` already use. Before scheduling each module's `kiln.unit`, the
`understanding-run` phase (R2) stages a scoped temporary workspace containing only that module's own files, the
excerpts of its dependency-graph neighbors (from pass 2's output), and the relevant existing knowledge pages — the
role reads only what was staged, exactly as `keeper.md`'s own "cite only code excerpts already given to you" rule
already works, and writes its resulting module-page draft back into that same workspace for the `understanding-collect`
phase to pick up.

**Rationale**: Read `workers/src/tools.ts` in full. Exactly three tools exist anywhere in this codebase today:
`read-file`, `write-file`, `submit-verdict` (the judge-only verdict tool). There is no shell, no directory-listing
tool, no grep tool, and `resolveInWorkspace` refuses any path outside the bound workspace by name. A role that
needed to explore the repository itself would need a brand-new tool — out of proportion to this row's own scope,
and precisely the trap `knowledge/src/code.ts`'s own header comment already warns against ("the keeper itself
NEVER calls this [git seam] — every excerpt a page cites must already be baked into its raw source before the
keeper ever sees it"). Staging a per-module workspace from pass 2's own already-computed dependency graph, rather
than giving the role a new exploration tool, keeps this row inside the existing tool surface entirely.

**Alternatives considered**: A new `list-files`/`grep` tool so the role can explore the repository itself.
Rejected — not needed (pass 2 already computes exactly which files a module and its dependency neighbors are),
and it would be a second, broader capability (arbitrary repository exploration by a model) this row's own PRD
text does not ask for and the constitution's "complexity must be justified" line does not support here.

## R4: The discovered charter/design-system signal reaches `settleCharter`/`settleDesignSystem` with no refactor

**Decision**: `cli/src/scan-commands.ts` (or the scan's own completion handling inside it) builds a real
`signals: string[]` array from the scan's own discovered screens/routes/flows/tokens/components (formatted as
labelled strings, e.g. `"screen: /dashboard (measured)"`), and passes it to the exact same, unchanged
`settleCharter`/`settleDesignSystem` functions `cli/src/init-commands.ts` already calls.

**Rationale**: Read `server/src/setup/artifacts.ts` in full and its one real call site, `cli/src/init-commands.ts`
(lines ~268-284). `discoverCharterSignals(repoPath): string[]` is already a separate, exported function — NOT
called from inside `settleCharter`/`settleDesignSystem` themselves, which already take `signals: string[]` as a
plain parameter from their caller. Spec.md's own Assumption flagged a *possible* small refactor "if
`discoverCharterSignals()` is currently called from inside `artifacts.ts` itself" — confirmed, directly, that it
is not: `init-commands.ts` (in `cli`, which already has every import `scan` needs) is free to call a richer
signal-producing function from the new `scan` package instead of `discoverCharterSignals()`, with zero change to
`artifacts.ts`. This resolves spec.md's own flagged uncertainty in this row's favor — no refactor needed.

**Alternatives considered**: Changing `settleCharter`/`settleDesignSystem`'s own signature to accept a richer,
typed signal object instead of `string[]`. Rejected for this row — FR-052 asks only for "better signal," and the
existing flat-string shape already renders cleanly into the charter/design-system draft's own `## Discovered
signals` bullet list (`artifacts.ts` lines ~169, ~182); reshaping a working, r28-owned signature is unnecessary
churn this row's own scope does not require.

## R5: The `measured`/`inferred` label — a new, concrete concept; frontmatter holds the page-level default, inline tags carry a per-claim override

**Decision**: `scan/src/pages.ts`'s page-writing wrapper around `knowledge/src/vault.ts`'s `writeVaultFile` adds a
simple, single-value frontmatter field, `label: measured | inferred`, naming the page's own PREVAILING label; a
claim that disagrees with the page's own prevailing label is marked inline in the page body with a short,
consistent bracketed tag (e.g. `[inferred]`) immediately after the sentence it qualifies — never a second nested
frontmatter structure.

**Rationale**: Read `knowledge/src/vault.ts`'s own `AGENTS_TEMPLATE` constant directly: "front-matter uses only
simple property types (text, number, date, checkbox, list, link) — never a nested object." A per-claim label
cannot live in frontmatter at all under this already-committed vault contract; a page-level frontmatter field for
the prevailing label (simple, a single string) plus an inline per-claim tag for exceptions honors that contract
while still meeting FR-041's "every claim... labelled" requirement.

**Alternatives considered**: A separate, parallel labels file (e.g. `pages/codebase/modules/<module>.labels.json`)
mapping line ranges to labels. Rejected — it duplicates information the page's own prose can carry inline, adds a
second file every reader (and every future drift check) must keep in sync with the page it describes, and has no
precedent anywhere in `knowledge/src/vault.ts`'s own existing contract.

## R6: `.kilnignore` — new, additive, read by pass 1 only; `artifacts.ts`'s own `SKIP_DIRS` stays untouched

**Decision**: A new file, `.kilnignore`, at the repository root, gitignore-style syntax, read by
`scan/src/kilnignore.ts` alongside the repository's own `.gitignore`; combined with built-in heuristics for
generated/vendored/binary detection (a header-comment marker scan, a short list of common vendor directory names
and lockfiles, and null-byte sniffing for binary content). Exclusions are additive only — `.kilnignore` may name
more than `.gitignore` already excludes, never fewer.

**Rationale**: Grepped the whole repository for `kilnignore`/`vendored`/`generated`/`binary` — nothing on-topic
exists. `server/src/setup/artifacts.ts`'s own `SKIP_DIRS` (`node_modules`, `.git`, `dist`, `build`, `.specify`) is
a narrow, hardcoded list built for `hasInterface`'s own shallow, different purpose (detecting *any* frontend
marker quickly) — not a general exclusion mechanism, and not this row's to retrofit; `.kilnignore` is a new,
separate concept pass 1 alone reads.

**Alternatives considered**: Extending `.gitignore` itself to carry KILN-specific exclusions. Rejected — conflates
version-control ignore semantics (what git tracks) with scan-depth semantics (what KILN reads deeply); a team's
own `.gitignore` is not KILN's to repurpose, and the Edge Cases section's own "additive, never re-including"
rule needs a distinct file to make that direction unambiguous.

## R7: Event catalog — one new file, `codebase.ts`, bundling both `codebase.*` and `scan.*`

**Decision**: `contracts/src/events/catalog/codebase.ts`, following `setup.ts`'s own exact convention
(`entry("type.name", obj({...fields}, [requiredKeys]))` from `./builder.ts`, hyphenated names, `emitted: false`
until a real commit site lands — `kiln check record`'s own dead-type scanner enforces this). Seven entries:
`codebase.profiled`, `codebase.profile-corrected`, `scan.estimated`, `scan.started`, `scan.pass-completed`,
`scan.module-written`, `scan.completed` — each needing a matching entry in `record/tests/support/examples.ts` and
`contracts/src/events/factory-log-map.ts`.

**Rationale**: Read `contracts/src/events/catalog/`'s own directory listing (23 files, no `scan.ts` or
`codebase.ts`) and `setup.ts` in full for the exact convention, including its own header comment's correction of
first-run.md's stale underscored prose (`setup.step_completed` → `setup.step-completed`) — the identical
correction applies to brownfield.md's own underscored event names in this row's PRD text. Bundling two related
prefixes into one file by feature area, rather than one file per prefix, already has precedent — `experience.ts`
bundles `charter.*` and `design-system.*` together.

**Alternatives considered**: Two files, `codebase.ts` and `scan.ts`. Rejected in favor of the `experience.ts`
precedent — the two prefixes describe one row's own two halves (profile, full scan), not two independent
features.

## R8: Territory default and its cap — confirmed via the 2026-12-21 clarification, not left as an open risk

**Decision**: `scan/src/structure.ts`'s own scoping logic takes the factory's territory as an input that defaults
to the whole repository when none is configured (no territory concept exists in code anywhere today, confirmed by
grep), with no additional cap of its own on top of that default — the pre-start estimate (FR-010) and pass 5's
own pausability (FR-031) are the only safety valves, per the clarification recorded in spec.md.

**Rationale**: This was the one material ambiguity `/speckit-clarify` surfaced and resolved; restated here only
so the implementation plan's own scoping logic (`structure.ts`) does not reintroduce a second, undocumented cap
later.

## R9: CLI command family — `kiln scan`, dispatched exactly like every other durable-needing command

**Decision**: `kiln scan profile`, `kiln scan start [--estimate-only]`, `kiln scan status`, `kiln scan report`,
`kiln scan correct <field> <value>` — one new dispatch line in `main.ts` (`if (command === "scan") return
import("./scan-commands.ts").then((m) => m.scanCommand(rest[0], rest.slice(1)));`), one `scanCommand(sub, args):
Promise<number>` in a new `cli/src/scan-commands.ts`, argument parsing via the existing `flags()`/`need()` helpers
from `./cli-flags.ts`, `--json` output flag, exit codes 0/1/2 — the exact convention `main.ts` already uses for
`doctor`/`init`/`workshop`/`feed`/etc.

**Rationale**: Read `main.ts` in full (108 lines, every dispatch line follows this one shape) and confirmed
`cli-flags.ts`'s `flags()`/`need()` helpers are already the in-house, non-third-party argument parser every other
command file uses (e.g. `knowledge-ingest.ts`'s own `knowledgeIngestWorkerCommand`).

**Alternatives considered**: None — this is the codebase's one, uncontested CLI convention; no other pattern
exists to weigh against it.
