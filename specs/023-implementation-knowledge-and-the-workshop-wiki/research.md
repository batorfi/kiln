# Research: Implementation knowledge and the workshop wiki (r24)

Each decision cites the existing code it reuses verbatim, so the Constitution Check and Project Structure can name
real files rather than placeholders — the same discipline `specs/022-the-factory-knowledge-base/research.md`
already established for r23.

## R1 — `packages/workshop` is pre-declared, but it is NOT this row's package

`kiln/checks/boundaries.json` already declares `"workshop": { "imports": ["contracts", "record", "durable",
"lane", "workers", "director"] }`, even though `packages/workshop/` does not exist yet — the SAME pre-declared-
boundary pattern r23's own research.md R1 found for `knowledge`. But `workshop` imports `director`, which a second
wiki never needs (r23's own `knowledge` package already imports exactly `contracts`, `record`, `durable`,
`workers` — nothing more, and still nothing more after this row). `director` is for scheduling and coordinating
WORK across factories; a wiki is content. **Decision**: `workshop`'s own pre-declared boundary is r25's job ("One
workshop, several factories" — the factory registry, the model pool, the host scheduler), not this row's. r24
extends the EXISTING `knowledge` package instead; `boundaries.json` is not touched by this row at all.

## R2 — The workshop wiki reuses `vault.ts` and `lint.ts` completely unmodified; only a second path constant is new

Every exported function in `packages/knowledge/src/vault.ts` (`ensureVault`, `addRawSource`, `commitUnitWork`,
`findCommitForUnit`, `revertCommit`, `commitsTouching`, `headCommitAuthor`, `listUncuratedCommits`,
`listVaultFiles`) already takes `vaultPath` as its own first parameter — none of it is hardcoded to the factory
vault. The SAME is true of `lint.ts`'s `lintMechanical(vaultPath)`. **Decision**: add
`DEFAULT_WORKSHOP_VAULT_PATH` beside `DEFAULT_FACTORY_VAULT_PATH` in `packages/knowledge/src/paths.ts`
(`knowledge/workshop/`, the same `new URL("../../../../knowledge/workshop/", import.meta.url).pathname` pattern),
add `knowledge/workshop/` to `.gitignore` next to the existing `knowledge/factory/` line, and call every existing
`vault.ts`/`lint.ts` function with this second path wherever the workshop wiki needs it. No new git-seam code.

## R3 — "A separate, sibling vault/store" (Clarification 2) means a second git vault, not a second event-sourced database

The concept doc's own "recorded in the workshop's own event stream" (factory-wiki.md §7a/§11) reads as if the
workshop wiki needed its own, separately-instantiated Pi Durable store. No second store exists anywhere in this
codebase today — there is exactly one `Factory`, one event-sourced record, one owner process (r17's own "single
person, no permissions system" assumption, carried through r23's own Scale/Scope). Building a genuinely separate
Pi Durable instance (its own SQLite file, its own owner process, its own lane) is explicitly `HOST-2`'s job ("host
runtime separable from the workshop") — r25's and later rows' territory, not reachable from this row's own
dependency (r23 only). **Decision**: the workshop wiki's own events (`wiki.workshop-updated`, etc.) are committed
to the SAME single factory's existing Pi Durable record, through the SAME `f.commands`/`appendEvent` plumbing
`store.ts` already uses — distinguished from factory-wiki events only by which vault path and event types they
name, never by a second database. What IS genuinely separate, and is what Clarification 2 actually settled, is
the **git vault itself** (R2): a second, independent git repository at `knowledge/workshop/`, so r25 can later
register further factories against the SAME workshop wiki's git history with zero rework to its content, even
though its event *record* stays the one store every other event already lives in until a real multi-factory host
exists.

## R4 — Implementation digests and a growing feature story both reuse `runIngest` verbatim

`operations.ts`'s `runIngest(f, vaultPath, storeDir, model, sourceSlug, sourceContent, focus, by)` already does
exactly what FR-001 through FR-013 need: it adds a new, uniquely-slugged `raw/` source (`addRawSource`), schedules
an ordinary keeper conversation with a `focus`/`inputs` hint, and finalizes whatever pages the keeper touches into
one commit — all through `lookupIngestState`'s own idempotent fresh/resume/retry/done classification (r23's own
T040 crash-resume fix). **Decision**: a gate's own digest is an ordinary ingest whose `sourceSlug` is
`record/<gateId>` (a NEW raw-source naming convention, not a new mechanism) and whose `sourceContent` is the
digest text assembled from that gate's own record (decision, rejected alternatives, judge findings, fix rounds,
restarts, steering, tool approvals — the SAME fields `durable/src/walk/full-brief.ts`'s own `gateHistoryOf`/`work`
already fold for a brief). The `focus` hint names which gate just settled and which page types are appropriate at
that point (a technical overview after Architecture, an explainer after Code review/Verification, a how-to after
Verification, the feature story at every gate) — **the keeper's own role prompt decides which pages to touch,
not new orchestration code**; `keeper.md`'s prompt grows to describe these page types and when each applies
(exactly the same kind of prompt-only change r23's own version 2→4 history already made for this role). Each
gate's digest is a genuinely new, uniquely-slugged source, so FR-011's "never re-ingest the same source" refusal
never blocks a feature's next gate — it only protects a single gate's own digest from ever being ingested twice.

## R5 — The real automatic trigger is `durable`'s own already-general `Consumer`/backbone mechanism — no new walk-engine hook, no invented idle-polling

`durable/src/hooks.ts`'s `Hooks.at(point)` is confirmed TEST-ONLY — a kill-point injected by the test-only child
owner for crash testing (its own file header says so plainly); it is never a product extensibility point, and no
product code anywhere registers a real callback on it. Searching the whole CLI and director packages for any
existing idle-tick or background-polling loop turns up exactly one `setInterval`
(`cli/src/config-watch.ts`, for watching config files) — no general "the factory noticed it is idle, so do
background work" mechanism exists. What DOES already exist, and IS a real, general, already-intended extension
point, is `durable/src/record/consumer.ts`'s `Consumer` interface — "something that wants to react to committed
events — the factory-log projection first, later the screens, the notifier, the metrics" — registered via
`Factory["backbone"].register(consumer)`, confirmed live today at `cli/src/gate-commands.ts:382`:
`owner.factory.backbone.register(makeReadModelConsumer(model, (batch) => sseHub.broadcast(batch)))`, called once
from the owner process's own startup code, exactly the same injection shape `wikiPort` already uses for ingest/
query/lint. A `mode: "effect"` consumer's `deliver(batch, signal)` runs **at least once**, so it must be
idempotent — which `runIngest`'s own `lookupIngestState`-driven fresh/resume/retry/done classification (R4)
already guarantees for free. **Decision**: add one new consumer (`packages/knowledge/src/digest-consumer.ts`,
`mode: "effect"`), filtering the batch for `gate.settled` events, calling `runIngest` with that gate's own digest
(R4) for each one not yet ingested; register it from the SAME owner-startup call site `gate-commands.ts:382`
already registers the read-model consumer, right alongside it. No new durable-level mechanism, no new hook type,
no invented polling — reusing an extension point the record layer already built for exactly this purpose.

## R6 — Learnings reuse the SAME consumer mechanism, filtering a different, already-committed event set

A judge's own structured verdict is captured the moment a gate's own judge-task settles (`walk.ts`'s own existing
comment: "a real judge unit's own structured verdict, captured the moment it settles"); a failed fix round
commits `walk.fix-round`; a unit's own failure is visible in its outcome status (`full-brief.ts`'s existing
`work` mapping already reads `unit.failed`/`"aborted"` off committed history). **Decision**: extend R5's digest
consumer (or add a second, equally small one) to also filter for these event types, and for each one not yet
turned into a learning, call `runIngest` with a `record/learning-<event-id>` source slug and a focus hint
describing what happened and inviting a learning page — the SAME ingest machinery (R4), the SAME idempotent
consumer discipline (R5), a different trigger filter only.

## R7 — `addRawSource`'s flat-slug assumption needs a small fix for a `record/<gateId>` subdirectory slug

`vault.ts`'s `addRawSource(vaultPath, slug, content)` calls `writeFile(join(vaultPath, "raw", \`${slug}.md\`),
...)` directly, with no `mkdir` first — fine while every slug was a single file name directly under `raw/`, but
`record/<gateId>` (R4) needs `raw/record/` to exist as a subdirectory first, or the write throws. **Decision**:
`addRawSource` gains one `mkdir(dirname(path), { recursive: true })` call before its `writeFile` — a one-line,
purely additive fix; every existing caller (a flat slug) is unaffected since `dirname` of a flat path inside
`raw/` is already `raw/`, which `ensureVault` already created.

## R8 — The reference page is the one page type never written by a keeper conversation — new, model-free, deterministic code

Open question #4 (factory-wiki.md §14, decided 2026-10-21) is explicit: reference pages are "generated
deterministically from the code... not written by the keeper." This cannot reuse `runIngest` at all — it is the
same KIND of model-free, pure-over-files code `lint.ts`'s mechanical checks already are, just producing a page
instead of a finding. **Decision**: a new module (`packages/knowledge/src/reference.ts`), taking a feature's own
merge-commit path and set of touched files, walking them with plain static analysis (exported symbols, CLI
subcommand names, config keys — whatever each feature's own interfaces are) to produce one `pages/<feature>-
reference.md`, written and committed the same way `finalizeKeeperWork` commits any other page, but never through
a `kiln.unit` task and never through a model call.

## R9 — Drift and code-grounded-claims checking need a NEW, read-only git seam into the OUTER repository — nothing like it exists today

Every existing `git` call in this codebase (`vault.ts`'s own `git(vaultPath, args)`) runs against a VAULT's own
git repository. Checking whether a page's cited code has drifted means comparing the citation's named commit
against the SAME file's current content in the repository this very package lives in
(`/Users/batorfi/repos/software-factory-template`, the one git history `kiln/` itself is a subdirectory of) — no
existing code anywhere reads that repository's own git history (confirmed by grep: zero hits for `rev-parse`,
`git show`, or any `execFile`-based git call outside `knowledge/src/vault.ts`). **Decision**: a new module
(`packages/knowledge/src/code.ts`), a second, read-only `git()`-style seam bound to the repository root
(`new URL("../../../../", import.meta.url).pathname` from this package's own `src/` — the identical relative
depth `paths.ts` already uses, one level shallower than the vault path since it stops at the repo root rather
than descending into `knowledge/factory/`), exposing `currentContentAt(path)` and `contentAt(commit, path)` for
lint's new drift check (compare a citation's commit against HEAD) and the code-grounded-claims check (read the
cited excerpt back for the model to verify a claim against). **This seam is never exposed to a keeper
conversation as a tool**: `workers/src/tools.ts`'s `resolveInWorkspace` already refuses, by name, any
`read-file` path outside a unit's own `workspace` (the vault) — a real security boundary, not an oversight, and
this row must not weaken it. Code excerpts a digest should cite are therefore fetched by the digest-assembly
step itself (outside the keeper's own tool sandbox, research.md R4 step 3) and baked into
`raw/record/<gateId>.md` before the keeper ever runs; the keeper only ever copies an excerpt already placed in
front of it.

## R10 — Restricted-content marking does not exist in code anywhere yet — this row must build it, not reuse it

The concept doc names "front-matter can mark a source or page as restricted" (factory-wiki.md §12) as a planned
safeguard, but grep across every `.ts` file in `knowledge/` and every `.md` role file turns up zero implementation
— it is concept-doc prose only. FR-032 (Clarification 1: automatic block) depends on this existing.
**Decision**: this row adds the marking itself — a simple `restricted: true` front-matter boolean (one more of
Obsidian's already-allowed simple property types, so `lint.ts`'s existing minimal front-matter scanner needs no
new parsing capability), and the learning-proposal step (R6) reads a learning's own source page's front-matter
before proposing it to the workshop wiki, refusing outright when `restricted: true` is set anywhere in its
sources. No new dependency, no new parser — one new front-matter key and one new check at the one place a
learning ever crosses from a factory wiki to the workshop wiki.

## R11 — Gate-brief citation generalizes r23's existing branch, which is hardwired to the Merge gate alone

`durable/src/walk/full-brief.ts`'s `addsToKnowledgeOf` is only ever called when `g.gateKey === "9-pr"` (the Merge
gate) — r23's own scope, since r23 had nothing to show before then. FR-050 through FR-053 need a feature's
growing knowledge story visible at ANY of its open gates, not only its last one. **Decision**: lift the
`g.gateKey === "9-pr"` condition for `evidence.addsToKnowledge` so it runs for every gate (the query already
reads events by `featureId`, unaffected by which gate is asking), and extend the SAME function to also fold in
this row's own new events (`wiki.digest-added`, `wiki.page-drifted`, `wiki.learning-recorded`) filtered the same
way — still reading raw events directly, still never importing `knowledge` from `durable` (R1's own boundary
stays untouched; `contracts/src/events/catalog/knowledge.ts` is the only file both packages already share).

## R12 — New page types are new `operation` values on the SAME keeper role and output contract, never new role files

`keeper.ts`'s `IngestOutput`/`QueryOutput` are already a discriminated union on `operation`, and `scheduleKeeperUnit`
already takes a `role: "keeper" | "wiki-lint"` parameter selecting which `kiln.config/agents/<role>.md` prompt
runs — the SAME role can be asked to do several kinds of work across different calls (ingest and query already
share `role: "keeper"`). **Decision**: this row adds no new role file and no new `role` string; it extends
`keeper.md`'s own prompt (version 4→5) to describe the new page types (feature story, technical overview,
explainer, how-to) and when each applies, and extends `IngestOutput` with the already-optional fields a digest-
ingest's own summary may now include (e.g. which page TYPE each written page is) — read defensively, exactly as
`operations.ts`'s own `arr()` helper already treats every model-shaped field.

## R13 — The workshop wiki's own CLI/channel surface reuses r23's existing `wiki.*` ops with a target, not a parallel command tree

`cli/src/wiki-commands.ts`'s commands and `channel/protocol.ts`'s `OPS` array already carry everything an ingest/
query/lint/revert needs; the only thing that differs for the workshop wiki is WHICH vault path and WHICH actor-
permission framing applies (R2/R3) — never a different wire shape. **Decision**: every existing `kiln wiki ingest
|query|lint|revert` command gains one new, optional `--workshop` flag that selects `DEFAULT_WORKSHOP_VAULT_PATH`
over the factory vault, carried through the SAME channel ops rather than a second, duplicated `wiki workshop
ingest` command tree. Per this row's own Clarification (spec.md Assumptions, following r23's Clarification 4
precedent, still this author's own unconfirmed call) no browser screen or region is added — every op still goes
through the SAME `kiln` CLI / owner-channel path r19-r23 already established.

No violation requires an entry in Complexity Tracking.
