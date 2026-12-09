// r23 (data-model.md §4): the factory wiki's own events. "unit" names the kiln.unit task that produced an
// ingest/query/lint; "commit" names the vault's own git commit hash, never a second, independently-tracked ref.
// `answer` and a finding's own `text` are never inlined (CONTENT_KEYS/FR-006 — found during drafting this
// catalog, same as roadmap.ts's own "planner-asked" turn text): each is a `contentPair`, resolved through
// `kiln.wiki-query`/`kiln.wiki-finding` (durable/src/record/refs.ts's `wiki-query`/`wiki-finding` ref kinds).
import { arrayOf, contentPair, entry, nonEmpty, obj, str, strOrNull, type CatalogEntry } from "./builder.ts";

export const knowledgeEntries: CatalogEntry[] = [
  entry("wiki.ingest-started", obj({ unit: nonEmpty, source: nonEmpty }, ["unit", "source"])),
  entry("wiki.ingest-completed", obj({ unit: nonEmpty, pagesWritten: arrayOf(str), commit: strOrNull }, ["unit", "pagesWritten"])),
  entry("wiki.page-edited", obj({ page: nonEmpty, by: nonEmpty, commit: nonEmpty }, ["page", "by", "commit"])),
  entry("wiki.reverted", obj({ ingest: nonEmpty, commit: nonEmpty }, ["ingest", "commit"])),
  entry("wiki.query-answered", obj({ unit: nonEmpty, question: nonEmpty, ...contentPair("answer"), citedPages: arrayOf(str), featureId: strOrNull }, ["unit", "question", "answerRef", "answerDigest", "citedPages"])),
  entry("wiki.answer-filed", obj({ unit: nonEmpty, page: nonEmpty, commit: nonEmpty }, ["unit", "page", "commit"])),
  entry("wiki.lint-finding", obj({ findingId: nonEmpty, page: strOrNull, ...contentPair("text") }, ["findingId", "textRef", "textDigest"])),
  entry("wiki.finding-resolved", obj({ findingId: nonEmpty, resolvedBy: nonEmpty }, ["findingId", "resolvedBy"])),
  entry("wiki.schema-changed", obj({ commit: nonEmpty }, ["commit"])),
];
