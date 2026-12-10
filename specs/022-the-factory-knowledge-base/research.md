# Research: The factory knowledge base (r23)

Each decision cites the existing code it reuses verbatim, so the Constitution Check and Project Structure can name
real files rather than placeholders.

## R1 — `packages/knowledge` is a pre-declared, not a new, package boundary

`kiln/checks/boundaries.json` already declares `"knowledge": { "imports": ["contracts", "record", "durable",
"workers"] }` — and `"explore"`/`"bench"` already declare they import `knowledge` — even though `packages/knowledge/`
does not exist yet. This mirrors `kind: "keeper"` already sitting in `ROLE_KINDS`
(`record/src/config/schema.ts:13`) unused since before this row: the project's own boundary map anticipated this
package. **Decision**: build `packages/knowledge/`, importing exactly `contracts`, `record`, `durable`, `workers` —
no `director`, no `lane` (its own task-scheduling calls `Factory.tasks.create` directly, the same primitive
`director/src/planner.ts` calls, never through `director` itself). **Gap found**: `boundaries.json`'s `cli` entry
does not yet list `knowledge` — this row's one necessary edit to that file, adding `"knowledge"` to `cli`'s
`imports` array, is the only package wiring work left (the package's own outbound rule was already correct).

## R2 — Ingest, query and lint are each an ordinary `kiln.unit` task; no new task kind

`durable/src/types.ts:132`'s `TaskKindName` is a closed union: `"kiln.roadmap" | "kiln.row" | "kiln.unit" |
"kiln.gate" | "kiln.decision" | "kiln.lane" | "kiln.archive"`. r18's planner never added a kind for itself —
`schedulePlannerUnit` (`director/src/planner.ts:35`) schedules a bare `kiln.unit` with `role: "planner"`,
`kind: "factory"` (not feature-scoped). **Decision**: a keeper operation is the identical call shape —
`f.tasks.create(key, "kiln.unit", { label: "wiki-ingest" | "wiki-query" | "wiki-lint", steps: 1, needsLane: true,
model, workspace: vaultPath, role: "keeper" | "wiki-lint" }, { kind: "factory" })` — reusing r16's real-worker
mechanism, r16's checkpoint/resume discipline and Principle III's one-lane exclusivity (which already makes
concurrent ingests impossible — no new serialization lock is needed; Edge Case "concurrent ingests are serialized"
is Principle III read straight, not a feature this row builds) completely unmodified. This directly implements
FR-061/062/063 and the Clarification 2 answer (real conversations from the start).

## R3 — The keeper's output is the model's plain final message, parsed exactly like a planner's draft

`kiln.config/agents/planner.md` sets `tools: []`; `director/src/planner.ts:78` reads
`unit.outcome.result as unknown as PlannerOutput` — the model's own final text message, cast unsafely, is the
entire mechanism; `workers/src/conversation.ts` never special-cases this (a plain `{ kind: "done", result: {
label, results: [...prior, text] } }`). A SEPARATE mechanism exists for gate judges — `submit-verdict`
(`contracts/src/tools.ts:45`), intercepted by name in `conversation.ts` (`VERDICT_TOOL`) — but that interception is
reserved for actual feature-gate judges inside a flow's judge roster (`contracts/src/roles.ts`'s `isJudge`, keyed
by `RoleRoster.judges`, which a non-gate-bound role never joins). **Decision**: the keeper's ingest/query output and
the lint role's findings output both use the SAME plain-final-message pattern as the planner — no new tool, no
`submit-verdict` reuse. Shapes (`packages/knowledge/src/keeper.ts`):
```ts
interface IngestOutput { operation: "ingest"; pagesWritten: string[]; summary: string; contradictions?: string[] }
interface QueryOutput  { operation: "query";  answer: string; citedPages: string[]; filedAsPage?: string }
interface LintOutput   { findings: { page?: string; text: string }[] }
```
The keeper role (`agents/keeper.md`) gets `tools: [read-file, write-file]`; the lint role (`agents/wiki-lint.md`)
gets `tools: [read-file]` only — read-only is enforced by the tool list itself, not by a new runtime check (FR-030
"lint never edits").

## R4 — The vault's own git history is the resumability and attribution mechanism; no new Durable document for state

A keeper's `write-file` calls (replay-unsafe, per `workers/src/tools.ts`) already get r16's existing
checkpoint/structured-interruption-notice treatment for free on a crash mid-conversation — nothing new is needed
there. The ONE new deterministic step is finalize-to-git, run once after the unit settles (mirroring
`draftFromUnitOutput`'s check-after-settle pattern): `git -C <vault> add <pagesWritten...> && git commit -m
"<summary>\n\nkiln-unit: <unitId>"` — never `git add -A`, so an unrelated uncommitted Curator edit in the same vault
is never swept into the keeper's own commit (Edge Case: concurrent direct-edit-vs-ingest race stays two separate
commits, never blended). **Resumability**: before committing, `git -C <vault> log --all --grep="kiln-unit:
<unitId>" --oneline` — a hit means the commit already landed (a prior finalize ran before a crash); the step is
skipped and only the (idempotent, `f.commands`-keyed) event commit is retried. **Decision**: no `kiln.wiki-state`
document; the vault's own git log is the single source of truth for "did this ingest's commit land," read live,
never cached in Durable. This satisfies FR-012 (crash mid-ingest resumes, no partial commit) with zero new
document kind.

## R5 — One new Durable document: `kiln.wiki-finding`, for lint's open/resolved state only

Citations (FR-050/051) are never a stored, mutable "current state" — they are read straight from the already-
committed `wiki.query-answered`/`wiki.answer-filed` events (Principle VII: the stream is primary, other views are
projections), so no citation document exists. Lint findings DO need a queryable open/resolved state (`kiln wiki
lint --list-open`), matching the existing pattern where frequently-queried state is also a materialized document
committed atomically alongside its causing event (`kiln.evidence`, `kiln.risky-decision`, `kiln.draft`).
**Decision**: add `"kiln.wiki-finding"` to `durable/src/store.ts`'s `DocName`/`DOC_NAMES`, keyed by finding id,
`{ id, page?: string, text: string, status: "open" | "resolved", openedAt: number, resolvedAt?: number, resolvedBy?:
string }`. No other new document kind.

## R6 — The vault lives at a fixed, conventional path; no new config file

`.specify/memory/design-system/` is a fixed, conventional path with no pointer file naming it. **Decision**: the
factory wiki vault lives at `knowledge/factory/` at the repository root (sibling to `kiln.config/`, `.specify/`),
a self-contained git repository (its own `.git/`), added to the parent repository's own `.gitignore` the same way
`node_modules/` is — never a nested-submodule or tracked-subtree relationship. The path is a constant
(`packages/knowledge/src/paths.ts`'s `FACTORY_VAULT_PATH`), not a config field; a later row (r37, factories-
anywhere) may make it configurable, out of scope here (Assumptions).

## R7 — Shell out to the system's own `git`; no new npm dependency

Per the constitution's Dependencies section, a runtime dependency must "carry its weight" and is reached through
one seam. `node:child_process`'s `execFile("git", [...], { cwd })` (promisified) needs zero new npm package — `git`
is already a hard prerequisite of working in this repository at all, unlike `isomorphic-git` (a real new
dependency for a capability already on every contributor's machine). **Decision**: shell to `git` from
`packages/knowledge/src/vault.ts`, the one seam every git operation in this row goes through (init, add, commit,
log --grep, revert via `git revert`/`git reset` for FR's revert path) — no second call site duplicates the command
construction.

## R8 — Tier resolution for `keeper` and `wiki-lint`: extend the existing silent-default, don't add a new rule

`workers/src/config-roster.ts`'s `entryFor` special-cases exactly `roleFile.kind === "planner"` with no `tiers.yaml`
entry → tier `"strongest"` (r18, FR-002, research R2) — every other role, explicit or not, resolves or throws
unchanged. Judge-role enforcement (`contracts/src/roles.ts`'s `bindRole`/`isJudge`, which REFUSES a weaker binding
outright) is keyed to a flow's own `RoleRoster.judges`, which a standalone, non-gate-bound role never joins — so
giving `wiki-lint` `kind: "judge"` would buy nothing; `kind: "keeper"` is the honest label for both new role files.
**Decision**: extend the ONE condition in `entryFor` to `roleFile.kind === "planner" || roleFile.kind ===
"keeper"`, and leave BOTH `agents/keeper.md` and `agents/wiki-lint.md` out of `tiers.yaml` (exactly as
`agents/planner.md` is absent today) — both silently default to `"strongest"`. This is precisely Clarification 3's
resolved answer ("strongest-tier default, no family check, mirrors r18's planner precedent"), implemented by
reusing the one existing default rather than inventing a second one. A factory owner MAY still add an explicit,
even cheaper, `tiers.yaml` entry for either role later — nothing here refuses that, matching the planner's own
precedent of a default, not a floor.

## R9 — Gate-brief citation reads raw events directly; `durable` never imports `knowledge`

`durable`'s own declared imports (`boundaries.json`) are `["contracts", "record"]` — it cannot import `knowledge`,
and should not need to: the new `wiki.*` events are declared in `contracts/src/events/catalog/knowledge.ts` (durable
already imports contracts), so `durable/src/walk/full-brief.ts`'s new branch (mirroring r20/r22's own existing
gate0 branches) reads already-committed `wiki.query-answered`/`wiki.answer-filed` events straight from the event
store, filtered by an optional `featureId` tag carried on those events, and renders them as the brief's "Context
from the wiki" entries (FR-050/051). **Decision**: `kiln wiki query` takes an optional `--feature <id>` flag; the
event carries that id; `full-brief.ts` never imports `knowledge`, never imports anything beyond what r20/r22 already
import. No automatic "every gate always queries the wiki" step is built this row — a citation is only ever one a
person (or the keeper, asked) explicitly produced and tagged; FR-050/051 scope it exactly that far.

## R10 — CLI surface and channel ops mirror r22's `kiln roadmap ...` pattern exactly; no browser route (Clarification 4)

New channel ops, added to `durable/src/channel/{protocol,server,client}.ts`'s existing `OPS` array (`roadmap.*`'s
own precedent): `wiki.ingest`, `wiki.query`, `wiki.file-answer`, `wiki.lint`, `wiki.findings.list`,
`wiki.finding.resolve`, `wiki.revert`. New CLI subcommands (`cli/src/wiki-commands.ts`, mirroring
`roadmap-commands.ts`): `kiln wiki ingest --source <path> [--focus <text>]`, `kiln wiki query --question <text>
[--feature <id>] [--file-as <page>]`, `kiln wiki lint`, `kiln wiki findings [--resolve <id>]`, `kiln wiki revert
--ingest <unit-id>`. Per Clarification 4 / FR-063, `server/src/read-model.ts` and `web/public/index.html` are
**not** touched this row — every op still goes through the SAME channel-op pattern r19-r22 established (so a later
row can add a browser screen with zero protocol change), it simply has no caller from the browser yet.
