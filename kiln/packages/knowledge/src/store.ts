// `packages/knowledge/src/store.ts` (r23, data-model.md §4): commit helpers for the nine `wiki.*` events plus
// the `kiln.wiki-finding`/`kiln.wiki-query` documents — the SAME `CommandApi.run`/`appendEvent`/`tx.doc` shape
// `director/src/store.ts` already established for a planner's draft (`knowledge` is allowed to import `durable`
// directly, research.md R1 — never a raw `Services` object, only `durable`'s own exported `CommandApi`/`Tx`).
// Every effect below ends with an explicit `return null;` — `commands.ts`'s own `plain(result)` calls
// `JSON.stringify`/`JSON.parse` on whatever the effect returns, and `JSON.stringify(undefined)` is not valid
// JSON (found running T016's own test: an implicit `undefined` return refused every one of these with a
// "store-error", never surfaced by `director/src/store.ts`'s own effects, which always return a value).
import { appendEvent } from "#durable/record/append.ts";
import { pairOf } from "#durable/record/refs.ts";
import type { CommandApi, CommandOutcome } from "#durable/types.ts";
import type { Tx } from "#durable/store.ts";
import type { WikiFindingDocData, WikiQueryDocData } from "#durable/types.ts";

export async function commitIngestStarted(commands: CommandApi, unit: string, source: string, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-ingest-started:${unit}`;
  return commands.run(key, "wiki.ingest-started", { unit, source }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.ingest-started", subject: `wiki-unit:${unit}`, at: Date.now(), actor: by, cause: key, data: { unit, source } });
    return null;
  });
}

export async function commitIngestCompleted(commands: CommandApi, unit: string, pagesWritten: string[], commit: string | null, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-ingest-completed:${unit}`;
  return commands.run(key, "wiki.ingest-completed", { unit, pagesWritten, commit }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.ingest-completed", subject: `wiki-unit:${unit}`, at: Date.now(), actor: by, cause: key, data: { unit, pagesWritten, commit } });
    return null;
  });
}

export async function commitPageEdited(commands: CommandApi, page: string, by: string, commit: string): Promise<CommandOutcome<null>> {
  const key = `wiki-page-edited:${commit}:${page}`;
  return commands.run(key, "wiki.page-edited", { page, by, commit }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.page-edited", subject: `wiki-page:${page}`, at: Date.now(), actor: by, cause: key, data: { page, by, commit } });
    return null;
  });
}

export async function commitReverted(commands: CommandApi, ingestUnit: string, commit: string, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-reverted:${commit}`;
  return commands.run(key, "wiki.reverted", { ingest: ingestUnit, commit }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.reverted", subject: `wiki-unit:${ingestUnit}`, at: Date.now(), actor: by, cause: key, data: { ingest: ingestUnit, commit } });
    return null;
  });
}

/** `answer` is written into `kiln.wiki-query` (keyed by `unit`) in the SAME commit, never inlined on the event
 * (CONTENT_KEYS/FR-006 — research.md R5's own reasoning, mirroring `kiln.roadmap-session`'s turn text). */
export async function commitQueryAnswered(commands: CommandApi, unit: string, question: string, answer: string, citedPages: string[], featureId: string | null, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-query-answered:${unit}`;
  return commands.run(key, "wiki.query-answered", { unit, question, citedPages, featureId }, async (tx: Tx) => {
    await tx.doc<WikiQueryDocData>("kiln.wiki-query", unit, {}).then((doc) => { doc.answer = answer; });
    const pair = pairOf("answer", { kind: "wiki-query", unit }, answer);
    await appendEvent(tx, { type: "wiki.query-answered", subject: `wiki-unit:${unit}`, at: Date.now(), actor: by, cause: key, data: { unit, question, citedPages, featureId, ...pair } });
    return null;
  });
}

export async function commitAnswerFiled(commands: CommandApi, unit: string, page: string, commit: string, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-answer-filed:${unit}`;
  return commands.run(key, "wiki.answer-filed", { unit, page, commit }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.answer-filed", subject: `wiki-unit:${unit}`, at: Date.now(), actor: by, cause: key, data: { unit, page, commit } });
    return null;
  });
}

/** `text` is written into the `kiln.wiki-finding` document this ALSO creates, in the SAME commit — the one
 * place this row keeps lint's open/resolved state (research.md R5) and, via `textRef`, the only place
 * `wiki.lint-finding`'s own text lives (CONTENT_KEYS/FR-006). */
export async function commitLintFinding(commands: CommandApi, findingId: string, page: string | null, text: string, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-lint-finding:${findingId}`;
  return commands.run(key, "wiki.lint-finding", { findingId, page }, async (tx: Tx) => {
    await tx.doc<WikiFindingDocData>("kiln.wiki-finding", findingId, {}).then((doc) => {
      doc.id = findingId;
      doc.page = page;
      doc.text = text;
      doc.status = "open";
      doc.openedAt = Date.now();
    });
    const pair = pairOf("text", { kind: "wiki-finding", id: findingId }, text);
    await appendEvent(tx, { type: "wiki.lint-finding", subject: `wiki-finding:${findingId}`, at: Date.now(), actor: by, cause: key, data: { findingId, page, ...pair } });
    return null;
  });
}

export async function commitFindingResolved(commands: CommandApi, findingId: string, resolvedBy: string): Promise<CommandOutcome<null>> {
  const key = `wiki-finding-resolved:${findingId}`;
  return commands.run(key, "wiki.finding-resolved", { findingId, resolvedBy }, async (tx: Tx) => {
    await tx.doc<WikiFindingDocData>("kiln.wiki-finding", findingId, {}).then((doc) => {
      doc.status = "resolved";
      doc.resolvedAt = Date.now();
      doc.resolvedBy = resolvedBy;
    });
    await appendEvent(tx, { type: "wiki.finding-resolved", subject: `wiki-finding:${findingId}`, at: Date.now(), actor: resolvedBy, cause: key, data: { findingId, resolvedBy } });
    return null;
  });
}

export async function commitSchemaChanged(commands: CommandApi, commit: string, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-schema-changed:${commit}`;
  return commands.run(key, "wiki.schema-changed", { commit }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.schema-changed", subject: "wiki-schema", at: Date.now(), actor: by, cause: key, data: { commit } });
    return null;
  });
}
