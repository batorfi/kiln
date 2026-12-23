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

/** r34 (data-model.md §7): keyed by the vault commit that made the change. A path is no valid subject, so the subject is the page's name; `page` holds the path. */
export async function commitMaturityChanged(commands: CommandApi, page: string, from: string | null, to: string, checkedAgainst: string | null, commit: string, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-maturity-changed:${commit}`;
  return commands.run(key, "wiki.maturity-changed", { page, from, to, checkedAgainst }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.maturity-changed", subject: `wiki-page:${page.replace(/^pages\//, "").replace(/\.md$/, "").replace(/[^A-Za-z0-9._-]+/g, "-")}`, at: Date.now(), actor: by, cause: key, data: { page, from, to, checkedAgainst } });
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

// ── r24 (data-model.md §7): a gate's own digest, the two new lint checks' findings, a learning, and a
// workshop-vault op. `wiki.digest-added` and `wiki.workshop-updated` deliberately mirror `wiki.ingest-
// completed`'s own shape (research.md R4/R2) rather than inventing a second ingest-result schema. ──────────

export async function commitDigestProposed(commands: CommandApi, gateId: string, featureId: string | null, source: string): Promise<CommandOutcome<null>> {
  const key = `wiki-digest-proposed:${gateId}`;
  return commands.run(key, "wiki.digest-proposed", { gateId, featureId, source }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.digest-proposed", subject: `wiki-gate:${gateId}`, at: Date.now(), actor: "factory", cause: key, data: { gateId, featureId, source } });
    return null;
  });
}

export async function commitDigestAdded(commands: CommandApi, gateId: string, featureId: string | null, unit: string, pagesWritten: string[], commit: string | null): Promise<CommandOutcome<null>> {
  const key = `wiki-digest-added:${gateId}`;
  return commands.run(key, "wiki.digest-added", { gateId, featureId, unit, pagesWritten, commit }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.digest-added", subject: `wiki-gate:${gateId}`, at: Date.now(), actor: "factory", cause: key, data: { gateId, featureId, unit, pagesWritten, commit } });
    return null;
  });
}

export async function commitPageDrifted(commands: CommandApi, page: string, citedCommit: string, currentCommit: string, findingId: string): Promise<CommandOutcome<null>> {
  const key = `wiki-page-drifted:${findingId}`;
  return commands.run(key, "wiki.page-drifted", { page, citedCommit, currentCommit, findingId }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.page-drifted", subject: `wiki-page:${page}`, at: Date.now(), actor: "factory", cause: key, data: { page, citedCommit, currentCommit, findingId } });
    return null;
  });
}

export async function commitConformanceFailed(commands: CommandApi, check: "code-grounded-claims" | "workshop-copy-edited", page: string, findingId: string): Promise<CommandOutcome<null>> {
  const key = `wiki-conformance-failed:${findingId}`;
  return commands.run(key, "wiki.conformance-failed", { check, page, findingId }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.conformance-failed", subject: `wiki-page:${page}`, at: Date.now(), actor: "factory", cause: key, data: { check, page, findingId } });
    return null;
  });
}

export async function commitLearningRecorded(commands: CommandApi, id: string, factoryPage: string, eventRef: string): Promise<CommandOutcome<null>> {
  const key = `wiki-learning-recorded:${id}`;
  return commands.run(key, "wiki.learning-recorded", { id, factoryPage, eventRef }, async (tx: Tx) => {
    await tx.doc<import("#durable/types.ts").WikiLearningDocData>("kiln.wiki-learning", id, {}).then((doc) => {
      doc.id = id;
      doc.factoryPage = factoryPage;
      doc.eventRef = eventRef;
      doc.status = "recorded";
      doc.recordedAt = Date.now();
    });
    await appendEvent(tx, { type: "wiki.learning-recorded", subject: `wiki-learning:${id}`, at: Date.now(), actor: "factory", cause: key, data: { id, factoryPage, eventRef } });
    return null;
  });
}

/** `by` is whoever actually ran the workshop-vault op (FR-041: attribution, no Curator permission) — unlike
 * `commitDigestProposed`/`Added` above, this is a person's own action, never the factory's. Keyed by
 * `unit:commit` rather than `unit` alone: an ingest and a LATER revert of that SAME unit each produce their
 * own, different commit, so this key never collides between the two — while a genuine retry (same unit, same
 * resulting commit) still dedupes exactly like every other command key. */
export async function commitWorkshopUpdated(commands: CommandApi, unit: string, pagesWritten: string[], commit: string | null, by: string): Promise<CommandOutcome<null>> {
  const key = `wiki-workshop-updated:${unit}:${commit ?? "none"}`;
  return commands.run(key, "wiki.workshop-updated", { unit, pagesWritten, commit, vault: "workshop" }, async (tx: Tx) => {
    await appendEvent(tx, { type: "wiki.workshop-updated", subject: `wiki-unit:${unit}`, at: Date.now(), actor: by, cause: key, data: { unit, pagesWritten, commit, vault: "workshop" } });
    return null;
  });
}

/** r24 T044-T046 (contracts/drift-and-learnings.md §Learnings.4): a `kiln.wiki-learning` doc's own three
 * possible outcomes once `kiln wiki propose --learning` is called — each a PURE doc-status transition, no
 * catalog event of its own (unlike `wiki.learning-recorded` above): the row's own closed set of six new event
 * types names no "learning-proposed"/"-accepted"/"-refused" event, and `"accepted"` is already witnessed by
 * the REAL `wiki.workshop-updated` event the ingest into `knowledge/workshop/` commits on its own (reused,
 * never duplicated). `CommandApi.run`'s own `kind` string is free-form — it need not name a catalog event at
 * all when `effect` never calls `appendEvent` — so this stays transactional and idempotent without inventing
 * an unauthorized seventh event type. */
export async function commitLearningProposed(commands: CommandApi, id: string): Promise<CommandOutcome<null>> {
  const key = `wiki-learning-proposed:${id}`;
  return commands.run(key, "wiki-learning-proposed", { id }, async (tx: Tx) => {
    await tx.doc<import("#durable/types.ts").WikiLearningDocData>("kiln.wiki-learning", id, {}).then((doc) => {
      doc.status = "proposed";
      doc.proposedAt = Date.now();
    });
    return null;
  });
}

export async function commitLearningAccepted(commands: CommandApi, id: string, decidedBy: string): Promise<CommandOutcome<null>> {
  const key = `wiki-learning-accepted:${id}`;
  return commands.run(key, "wiki-learning-accepted", { id }, async (tx: Tx) => {
    await tx.doc<import("#durable/types.ts").WikiLearningDocData>("kiln.wiki-learning", id, {}).then((doc) => {
      doc.status = "accepted";
      doc.decidedAt = Date.now();
      doc.decidedBy = decidedBy;
    });
    return null;
  });
}

export async function commitLearningRefusedRestricted(commands: CommandApi, id: string, decidedBy: string): Promise<CommandOutcome<null>> {
  const key = `wiki-learning-refused-restricted:${id}`;
  return commands.run(key, "wiki-learning-refused-restricted", { id }, async (tx: Tx) => {
    await tx.doc<import("#durable/types.ts").WikiLearningDocData>("kiln.wiki-learning", id, {}).then((doc) => {
      doc.status = "refused-restricted";
      doc.decidedAt = Date.now();
      doc.decidedBy = decidedBy;
    });
    return null;
  });
}
