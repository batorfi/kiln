// r23 (data-model.md §4): the factory wiki's own events. "unit" names the kiln.unit task that produced an
// ingest/query/lint; "commit" names the vault's own git commit hash, never a second, independently-tracked ref.
// `answer` and a finding's own `text` are never inlined (CONTENT_KEYS/FR-006 — found during drafting this
// catalog, same as roadmap.ts's own "planner-asked" turn text): each is a `contentPair`, resolved through
// `kiln.wiki-query`/`kiln.wiki-finding` (durable/src/record/refs.ts's `wiki-query`/`wiki-finding` ref kinds).
//
// r24 (data-model.md §7) adds six more: a gate's own digest (`wiki.digest-proposed`/`wiki.digest-added`,
// mirroring `wiki.ingest-started`/`wiki.ingest-completed`'s own shape, tagged by `gateId`/`featureId`), the two
// new lint checks' findings (`wiki.page-drifted`, `wiki.conformance-failed` — the latter shared by the
// code-grounded-claims check and the workshop-copy-edited check, distinguished by `check`), a learning
// (`wiki.learning-recorded`), and a workshop-vault op (`wiki.workshop-updated`, mirroring `wiki.ingest-
// completed` again, tagged `vault: "workshop"`). None of these needed a new `contentPair` — every new field is
// either an id, a commit hash, or a list of paths, never free text.
import { arrayOf, bool, contentPair, entry, int, nonEmpty, obj, oneOfStr, str, strOrNull, type CatalogEntry } from "./builder.ts";

export const knowledgeEntries: CatalogEntry[] = [
  entry("wiki.ingest-started", obj({ unit: nonEmpty, source: nonEmpty, scope: oneOfStr("factory", "workshop"), model: nonEmpty, where: oneOfStr("local", "private", "remote"), kind: oneOfStr("document"), commit: strOrNull }, ["unit", "source"])), // r56 (FR-065): whose knowledge, by which model and where; `document`: a person gave it
  entry("wiki.lint-started", obj({ unit: nonEmpty, scope: oneOfStr("factory", "workshop"), model: nonEmpty, where: oneOfStr("local", "private", "remote"), commit: strOrNull }, ["unit", "scope"])), // r56: so that a check that was interrupted is found again, and seen
  entry("wiki.lint-completed", obj({ unit: nonEmpty, findings: int }, ["unit", "findings"])),
  entry("wiki.ingest-completed", obj({ unit: nonEmpty, pagesWritten: arrayOf(str), commit: strOrNull }, ["unit", "pagesWritten"])),
  entry("wiki.page-edited", obj({ page: nonEmpty, by: nonEmpty, commit: nonEmpty }, ["page", "by", "commit"])),
  entry("wiki.reverted", obj({ ingest: nonEmpty, commit: nonEmpty }, ["ingest", "commit"])),
  entry("wiki.query-answered", obj({ unit: nonEmpty, question: nonEmpty, ...contentPair("answer"), citedPages: arrayOf(str), featureId: strOrNull }, ["unit", "question", "answerRef", "answerDigest", "citedPages"]), false), // r56 (FR-025): no longer written, because a question is its author's alone; what was recorded before is still read
  entry("wiki.answer-filed", obj({ unit: nonEmpty, page: nonEmpty, commit: nonEmpty, feature: nonEmpty, by: nonEmpty, digest: nonEmpty, scope: oneOfStr("factory", "workshop") }, ["unit", "page", "commit"])),
  entry("wiki.lint-finding", obj({ findingId: nonEmpty, page: strOrNull, ...contentPair("text") }, ["findingId", "textRef", "textDigest"])),
  entry("wiki.finding-resolved", obj({ findingId: nonEmpty, resolvedBy: nonEmpty }, ["findingId", "resolvedBy"])),
  entry("wiki.schema-changed", obj({ commit: nonEmpty }, ["commit"])),
  entry("wiki.digest-proposed", obj({ gateId: nonEmpty, featureId: strOrNull, source: nonEmpty }, ["gateId", "source"])),
  entry("wiki.digest-added", obj({ gateId: nonEmpty, featureId: strOrNull, unit: nonEmpty, pagesWritten: arrayOf(str), commit: strOrNull }, ["gateId", "unit", "pagesWritten"])),
  entry("wiki.page-drifted", obj({ page: nonEmpty, citedCommit: nonEmpty, currentCommit: nonEmpty, findingId: nonEmpty }, ["page", "citedCommit", "currentCommit", "findingId"])),
  entry("wiki.conformance-failed", obj({ check: oneOfStr("code-grounded-claims", "workshop-copy-edited"), page: nonEmpty, findingId: nonEmpty }, ["check", "page", "findingId"])),
  entry("wiki.learning-recorded", obj({ id: nonEmpty, factoryPage: nonEmpty, eventRef: nonEmpty }, ["id", "factoryPage", "eventRef"])),
  entry("wiki.workshop-updated", obj({ unit: nonEmpty, pagesWritten: arrayOf(str), commit: strOrNull, vault: oneOfStr("workshop") }, ["unit", "pagesWritten", "vault"])),
  // r34 (BENCH-7, data-model.md §7): a person raised or lowered a page's maturity; `checkedAgainst` is a reference (code, measurement or source), required to reach "validated"
  entry("wiki.maturity-changed", obj({ page: nonEmpty, from: strOrNull, to: oneOfStr("exploratory", "validated", "decided"), checkedAgainst: strOrNull }, ["page", "from", "to"])),
  // r64 (KNOW-7, data-model.md): relations between pages, found by a model and checked by KILN. A relation is named by its key, a digest. No text of a page and no reason is here (FR-020); what a model cost is in the events of its unit.
  entry("wiki.related-found", obj({ from: nonEmpty, scope: oneOfStr("factory", "workshop"), set: int, suggested: int, dropped: int, model: nonEmpty, usd: { type: "number", minimum: 0 }, failed: bool }, ["from", "scope", "set", "suggested", "dropped"])),
  entry("wiki.related-decided", obj({ relation: nonEmpty, scope: oneOfStr("factory", "workshop"), what: oneOfStr("accepted", "turned-down", "brought-back", "removed", "undone"), by: nonEmpty, commit: strOrNull }, ["relation", "scope", "what", "by", "commit"])),
  entry("wiki.related-look-started", obj({ look: nonEmpty, scope: oneOfStr("factory", "workshop"), pages: int, leftOut: int, model: nonEmpty, where: oneOfStr("local", "private", "remote"), mostUsd: { type: "number", minimum: 0 }, by: nonEmpty }, ["look", "scope", "pages", "leftOut", "model", "where", "mostUsd", "by"])),
  entry("wiki.related-look-stopped", obj({ look: nonEmpty, why: oneOfStr("person", "limit", "model", "settings"), read: int, by: strOrNull }, ["look", "why", "read", "by"])),
  entry("wiki.related-look-completed", obj({ look: nonEmpty, read: int, found: int, dropped: int, by: strOrNull }, ["look", "read", "found", "dropped", "by"])),
  // r66 (KNOW-6): pages that KILN had written and that its list did not name
  entry("wiki.index-completed", obj({ scope: oneOfStr("factory", "workshop"), added: int, commit: strOrNull }, ["scope", "added", "commit"])),
];
