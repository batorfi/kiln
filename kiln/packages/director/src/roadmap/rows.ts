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
import type { RoadmapRowDocData } from "#durable/types.ts";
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
