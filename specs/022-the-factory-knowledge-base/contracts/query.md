# Contract: query (KNOW-2, FR-020-022) and gate-brief citation (BRIEF-5, FR-050-052)

## `kiln wiki query --question <text> [--feature <id>] [--file-as <page-slug>]`

1. `wiki.query` over the owner channel. The owner calls `scheduleKeeperUnit("query", ...)`, role `keeper`,
   `workspace: knowledge/factory/`, `tools: [read-file]` only for THIS operation (a query never writes unless it
   files back — see below; the role file's own `tools: [read-file, write-file]` is the same keeper role used for
   ingest, but a query's own system-prompt tells it not to write unless asked to file).
2. The keeper reads `index.md` and whatever pages it needs, ends with a plain JSON `QueryOutput` (research.md R3):
   `{ operation: "query", answer, citedPages, filedAsPage? }`.
3. **Every answer names which pages it drew from** (FR-020): `citedPages` MUST be non-empty, or the answer is
   refused and reported as "no page supports this" rather than returned uncited (Edge Case: an uncited answer is
   a refusal, never a guess) — Principle X, "every knowledge claim is traceable to a source."
4. If `--file-as <page-slug>` was given, the keeper writes `pages/<page-slug>.md` (citing the same sources),
   and finalize (research.md R4) commits it (`git add pages/<page-slug>.md ... `), then `commitAnswerFiled`.
   **Name-collision refusal** (Edge Case): if `<page-slug>` already names a page, the file-back is refused with
   that page's existing path shown, never silently overwritten.
5. The owner always commits `wiki.query_answered { unit, question, answer, citedPages, featureId? }` — whether or
   not the answer was filed back. `--feature <id>` is the ONLY way a query is tagged to a feature; nothing in
   this row makes a query automatic (research.md R9) — a person (or a later row's own automated step) decides
   when a question is "about" a feature.

## Gate-brief citation

`durable/src/walk/full-brief.ts`'s existing per-feature brief assembly gains one new, purely additive branch
(mirroring r20's/r22's own existing gate0 branches): read every `wiki.query_answered`/`wiki.answer_filed` event
whose `featureId` equals the brief's own feature, render each as one "Context from the wiki" entry naming the
page(s) cited (FR-050). **The citation is read-only context, never a gate input** (FR-051/052, Principle X): the
brief's existing move/decision logic (`gate/move.ts`) is untouched by this row — a wiki citation can appear on a
brief with a pending gate exactly as any other context does, and nothing about settling that gate reads it.
