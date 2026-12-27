// `director/src/roadmap/rows.ts` (r22 US3, FR-020-022, contracts/roadmap-brief-and-rows.md): a direct, person-
// authored row edit — add/edit/pin/unpin, all the SAME primitive. Takes effect immediately, no check gates it
// (FR-020); its own resulting version is checked, atomically, in the SAME commit (research.md R3).
import { appendEvent } from "#durable/record/append.ts";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import { Refuse } from "#durable/commands.ts";
import { servesProblem } from "#durable/concept/coverage.ts";
import { readPrd } from "#durable/concept/documents.ts";
import type { Tx } from "#durable/store.ts";
import { refused, type CommandApi, type CommandOutcome } from "#durable/types.ts";
import type { RoadmapRowDocData, RowActCommand, RowActResult } from "#durable/types.ts";
import { withReader } from "#durable/record/tools.ts";
import { produceVersionEffect, rowsInOrder } from "./versions.ts";
import { runRetrying } from "../store.ts";

export interface EditRoadmapRowInput {
  short?: string;
  deps?: string[];
  pinned?: boolean;
  /** r38 (data-model.md §10, FR-036): `kiln team adopt`'s own one new field — set once, at the row's own
   * creation, never overwritten on a later edit (the SAME "set once" discipline `origin` below already
   * follows), so a later ordinary edit of an adopted row never has to repeat or can never accidentally
   * change where it came from. */
  teamSourceId?: string;
  /** r31 (BROWN-3, data-model.md §1): gitignore-style glob patterns naming the paths this factory may change —
   * the SAME direct-edit primitive as `short`/`deps`/`pinned` above, no second mechanism. */
  territory?: string[];
  /** r59 (FR-070): requirements of the approved PRD. An empty list takes them away. */
  serves?: string[];
}

const no = (detail: string): never => { throw new Refuse(refused("invalid-move", { detail })); };

export interface EditRoadmapRowResult {
  rowId: string;
  versionId: string;
  result: "pass" | "fail";
}

/** Remove/reorder/split/merge/rename are each this same primitive applied to one or more rows (the contract's
 * own words) — this row builds no separate command per verb. A brand-new `rowId` (not yet a document) is
 * created with `origin: "person"`; an existing one has its named fields applied directly. Either way,
 * `lastChangedBy` becomes `"person"` and a new, checked version is produced in the SAME transaction. */
export async function editRoadmapRow(commands: CommandApi, storeDir: string, rowId: string, patch: EditRoadmapRowInput, by: string, charterText: string | null = null): Promise<CommandOutcome<EditRoadmapRowResult>> {
  const all = await rowsInOrder(storeDir);
  const key = `roadmap-row-edit:${rowId}:${sha256Hex(canonicalJson(patch))}:${Date.now()}`;
  return runRetrying(commands, key, "roadmap.row.edit", { rowId, patch }, (tx: Tx) => rowEffect(tx, all, rowId, patch, { by, key, at: Date.now(), charterText, author: "person" }));
}
/** The change itself, inside a command. `all`: every row in its order, also this one as it was: a row that is changed keeps its place (r61). `author`: whose words these are — a planner's that a person accepted stay the planner's (r60). */
export async function rowEffect(tx: Tx, all: readonly RoadmapRowDocData[], rowId: string, patch: EditRoadmapRowInput, { by, key, at, charterText, author, candidate, place }: { by: string; key: string; at: number; charterText: string | null; author: "person" | "planner"; candidate?: string; /** Of a new row: how many stand before it. Otherwise it is the last one. */ place?: number }): Promise<EditRoadmapRowResult> {
  const row = await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", rowId, { id: rowId, short: "", deps: [], origin: author, pinned: false, lastChangedBy: author });
  if (row.dropped) no(`"${row.short || rowId}" was dropped from the roadmap: put it back first`);
  if (!row.origin) row.origin = author; // set once, at creation (data-model.md §1) — never overwritten on a later edit of the SAME row
  if (!row.teamSourceId && patch.teamSourceId !== undefined) row.teamSourceId = patch.teamSourceId; // r38: set once, at creation, same discipline as origin above
  if (!row.candidate && candidate !== undefined) row.candidate = candidate; // r35: the same
  if (patch.short !== undefined) row.short = patch.short;
  if (patch.deps !== undefined) row.deps = patch.deps;
  if (patch.pinned !== undefined) row.pinned = patch.pinned;
  if (patch.territory !== undefined) row.territory = patch.territory;
  if (patch.serves !== undefined) {
    const wrong = servesProblem(await readPrd((name, id) => tx.doc(name, id, {}) as never), patch.serves);
    if (wrong) throw new Refuse(refused("invalid-move", { detail: wrong }));
    if (patch.serves.length > 0) row.serves = [...new Set(patch.serves)]; else delete row.serves;
  }
  row.lastChangedBy = author;

  const content = canonicalJson({ short: row.short, deps: row.deps, pinned: row.pinned, origin: row.origin, ...(row.serves ? { serves: row.serves } : {}) });
  const target = await tx.doc<{ content: string | null }>("kiln.draft-target", `roadmap-row:${rowId}`, { content: null });
  target.content = content;
  const contentDigest = sha256Hex(content);

  await appendEvent(tx, { type: "roadmap.row-edited", subject: "factory", at, actor: by, cause: key, data: { rowId, by, pinned: !!row.pinned, contentRef: `roadmap-row:${rowId}`, contentDigest } });

  const allRows = all.some((r) => r.id === rowId) ? all.map((r) => (r.id === rowId ? row : r)) : [...all.slice(0, place ?? all.length), row, ...all.slice(place ?? all.length)];
  const version = await produceVersionEffect(tx, allRows, { kind: "direct-edit", by }, by, at, charterText);
  return { rowId, versionId: version.versionId, result: version.result };
}

/** Rows that a person took off the roadmap, the last one first. */
export const droppedRows = (storeDir: string): Promise<RoadmapRowDocData[]> => withReader(storeDir, async (r) => (await r.docs<RoadmapRowDocData>("kiln.roadmap-row")).map((d) => d.value).filter((x) => x.id && x.dropped).sort((a, b) => b.dropped!.when - a.dropped!.when));

/** Why a planned feature cannot go one place up or down. Null: it can. `planned`: those that have not begun, in their order. */
export function cannotMove(planned: readonly RoadmapRowDocData[], id: string, way: "up" | "down"): { why: "edge" | "needs" | "needed"; name?: string } | null {
  const i = planned.findIndex((r) => r.id === id), row = planned[i], other = planned[way === "up" ? i - 1 : i + 1]; if (!row || !other) return { why: "edge" };
  if (way === "up" ? row.deps?.includes(other.id!) : other.deps?.includes(id)) return { why: way === "up" ? "needs" : "needed", name: other.short || other.id! };
  return null;
}
/** A person moves a planned feature by one place, takes it off the roadmap, or puts it back. Each makes a new version, and nothing begins by it. `begun`: features that have begun; their rows stay where they are. */
export async function rowAct(commands: CommandApi, storeDir: string, c: RowActCommand, begun: ReadonlySet<string>, by: string, charterText: string | null = null): Promise<CommandOutcome<RowActResult>> {
  const all = await rowsInOrder(storeDir), at = Date.now(), key = `roadmap-row-${c.kind}:${c.row}:${crypto.randomUUID()}`, event = { subject: "factory", at, actor: by, cause: key };
  return runRetrying(commands, key, `roadmap.row.${c.kind}`, { ...c }, async (tx: Tx): Promise<RowActResult> => {
    if (begun.has(c.row)) no("this feature has begun already");
    const rows = [...all], i = rows.findIndex((r) => r.id === c.row), others: string[] = [];
    const change = async (id: string, deps: (now: string[]) => string[]): Promise<void> => { const doc = await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", id, {}); doc.deps = deps(doc.deps ?? []); rows[rows.findIndex((r) => r.id === id)] = doc; others.push(id); };
    if (c.kind === "move") {
      if (i < 0) no("there is no such planned feature"); if (c.way !== "up" && c.way !== "down") no("say up or down");
      const planned = rows.filter((r) => !begun.has(r.id ?? "")), from = planned.findIndex((r) => r.id === c.row), other = planned[c.way === "up" ? from - 1 : from + 1], not = cannotMove(planned, c.row, c.way);
      if (c.over !== undefined && other?.id !== c.over) no("the order was changed since it was read");
      if (not) no(not.why === "edge" ? `it is the ${c.way === "up" ? "first" : "last"} one already` : not.why === "needs" ? `it needs "${not.name}", so it cannot stand above it` : `"${not.name}" needs it, so it cannot stand below it`);
      const j = rows.indexOf(other!); [rows[i], rows[j]] = [rows[j]!, rows[i]!];
      await appendEvent(tx, { type: "roadmap.row-moved", ...event, data: { rowId: c.row, by, from: from + 1, to: from + (c.way === "up" ? 0 : 2) } });
    } else if (c.kind === "drop") {
      if (i < 0) no("there is no such planned feature"); const why = typeof c.why === "string" ? c.why.replace(/\s+/g, " ").trim().slice(0, 500) : "";
      const row = await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", c.row, {}); if (row.dropped) no("it was dropped already");
      for (const r of all) if (r.deps?.includes(c.row)) await change(r.id!, (now) => now.filter((d) => d !== c.row));
      row.dropped = { at: i, when: at, by, ...(why ? { why } : {}), neededBy: [...others] }; rows.splice(i, 1);
      await appendEvent(tx, { type: "roadmap.row-dropped", ...event, data: { rowId: c.row, by, neededBy: [...others] } });
    } else if (c.kind === "put-back") {
      const row = await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", c.row, {}); if (!row.id) no("there is no such feature"); if (!row.dropped) no("it is on the roadmap already");
      const was = JSON.parse(JSON.stringify(row.dropped)) as NonNullable<RoadmapRowDocData["dropped"]>; delete row.dropped; row.droppedBefore = [...(row.droppedBefore ?? []), was];
      row.deps = (row.deps ?? []).filter((d) => rows.some((r) => r.id === d)); // what it needed may be gone since
      const place = Math.max(Math.min(was.at, rows.length), ...row.deps.map((d) => rows.findIndex((r) => r.id === d) + 1)); rows.splice(place, 0, row);
      for (const id of was.neededBy) if (!begun.has(id) && rows.findIndex((r) => r.id === id) > place) await change(id, (now) => (now.includes(c.row) ? now : [...now, c.row])); // one that stands before it by now does not wait for it again
      await appendEvent(tx, { type: "roadmap.row-put-back", ...event, data: { rowId: c.row, by, neededBy: [...others] } });
    } else no("this is nothing that can be done with a planned feature");
    const v = await produceVersionEffect(tx, rows, { kind: "direct-edit", by }, by, at, charterText);
    return { rowId: c.row, versionId: v.versionId, result: v.result, others };
  });
}
