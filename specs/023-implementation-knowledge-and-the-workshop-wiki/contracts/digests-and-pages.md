# Contract: digests and pages (KNOW-5, FR-001-015)

## Automatic digest, triggered by `gate.settled` (research.md R4/R5)

1. A new `Consumer` (`packages/knowledge/src/digest-consumer.ts`, `mode: "effect"`) is registered on the
   factory's own backbone at owner startup (`cli/src/gate-commands.ts`, right alongside the existing
   `makeReadModelConsumer` registration). Its `deliver(batch, signal)` filters `batch` for `gate.settled` events.
2. For each one, it checks `lookupIngestState` (r23's own function, reused unmodified) against the source slug
   `record/<gateId>`. A `"done"` result means this gate's digest already landed (a prior delivery, before a
   crash or a redelivery under the consumer's own at-least-once contract) — skipped. Anything else proceeds.
3. It commits `wiki.digest-proposed { gateId, featureId, source: "record/<gateId>" }`, assembles the digest text
   (the gate's own decision, rejected alternatives, judge findings, fix rounds, restarts, steering, tool
   approvals — read the same way `full-brief.ts`'s `gateHistoryOf`/`work` already fold them), and calls
   `runIngest(f, FACTORY_VAULT_PATH, storeDir, model, \`record/${gateId}\`, digestText, focus, "factory")` — the
   SAME function r23 built, needing no change for this call shape (research.md R4).
4. `focus` names which gate just settled and which page types are therefore appropriate (§ page-type table,
   data-model.md §3) — the keeper's own prompt (role `keeper`, `kiln.config/agents/keeper.md` version 5,
   research.md R12) decides which pages to open, extend, or complete; the code never dictates page selection.
5. On settle, `wiki.digest-added { gateId, featureId, unit, pagesWritten, commit }` is committed — the SAME
   finalize-to-git step r23's own `runIngest` already performs, tagged with `gateId`/`featureId` so a brief
   (contract: workshop-wiki.md is a separate concern; see data-model.md §9) can filter by feature.
6. **Low priority, never delaying a feature step** (FR-003): the digest's own `kiln.unit` is an ordinary task on
   the SAME one lane every other unit already shares — Principle III's existing FIFO exclusivity is the entire
   mechanism (no new priority field, same as r23's own Constitution Check already stated for ingest/query/lint;
   research.md states no priority queue exists anywhere in this codebase).
7. **Labelled factory-produced, no approval step, Curator-revertible** (FR-002/004): the digest's commit message
   names the gate (`kiln-unit: <unit>`, `record/<gateId>`), same trailer convention r23 already uses; `kiln wiki
   revert --ingest <unit-id>` (unchanged) reverts it exactly like any other ingest.

## Reference pages, generated deterministically at Merge (FR-014, research.md R8)

`packages/knowledge/src/reference.ts`'s `generateReference(featureId, mergeCommit, touchedFiles)`:
1. Walks `touchedFiles` with plain static analysis (exported symbols, CLI subcommand names, config keys, event
   names — whatever that feature's own interfaces are), producing one `pages/<feature>-reference.md`.
2. Writes and commits it the same way `finalizeKeeperWork` commits any other page — but **never through a
   `kiln.unit` task, never through a model call** (open question #4's own decision, research.md R8). Called from
   the SAME place the digest consumer's `gateId` filter recognizes the Merge gate ("9-pr").
3. A later merge touching the same files regenerates the SAME page in place (front-matter `updated` bumped,
   `code` citations refreshed) — never a second, stale reference page per feature.

## Code citations (FR-015)

Every claim in a story/overview/explainer/how-to cites a `raw/record/` source or a `code: [...]` front-matter
entry (path, optionally `:start-end`, `@commit`) — at most ~15 lines reproduced inline so the page reads
correctly after the code moves on (per the concept doc's own open question #4). The keeper's own `read-file` tool
is sandboxed to its `workspace` (`workers/src/tools.ts`'s `resolveInWorkspace`, which refuses any path outside
the vault by name) — unchanged by this row, since weakening that boundary would let a keeper conversation read
arbitrary repository files, far beyond what a digest-ingest should ever need. **The keeper therefore never reads
the repository itself.** Whatever code excerpts a page should cite are fetched BEFORE the keeper ever runs, by
the digest-assembly step (§ Automatic digest, step 3) using the new, read-only `code.ts` seam (research.md R9),
and baked directly into `raw/record/<gateId>.md`'s own text, each excerpt already labelled with its path, lines
and commit. The keeper's prompt instructs it to cite only what the digest already gives it — copying an excerpt
and its citation into a page, never fetching code of its own accord.
