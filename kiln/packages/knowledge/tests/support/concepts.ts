// r59: a vault and a factory's record in a temporary folder, and small drafts to approve in them.
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openConceptWriter } from "#durable/concept/commands.ts";
import { approveConcept, reviewDraft, type Approved, type Draft, type SetDeps } from "#knowledge/concepts/approve.ts";
import { parseBlocks } from "#knowledge/concepts/blocks.ts";
import type { IdeaRow } from "#knowledge/concepts/page.ts";

export const ANA = { by: "human@ana", decider: false };
export interface Place { root: string; store: string; vault: string; writer: Awaited<ReturnType<typeof openConceptWriter>>; d: SetDeps }
export async function withVault(run: (p: Place) => Promise<void>): Promise<void> {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k59set-")));
  const [store, vault] = [join(root, "store"), join(root, "vault")];
  const writer = await openConceptWriter(store);
  try { await run({ root, store, vault, writer, d: { vault, writer } }); } finally { await writer.close(); rmSync(root, { recursive: true, force: true }); }
}
/** Gives every block that is an idea a number and a person. */
export function draft(conceptId: string, markdown: string, over: Partial<Draft> & { row?: Partial<IdeaRow> } = {}): Draft {
  let n = 0;
  const lines = markdown.split("\n");
  const ideas: IdeaRow[] = [];
  for (const b of parseBlocks(markdown).blocks) if (b.idea) { const id = `i${++n}`; if (b.picture?.sentence !== "") lines[b.to] += ` ^${id}`; ideas.push({ id, origins: [{ kind: "you", by: "ana" }], assumption: false, wording: { by: "ana" }, citations: [], ...over.row }); }
  const { row: _row, ...rest } = over;
  return { conceptId, markdown: lines.join("\n"), ideas, lastIdea: n, baseVersion: 0, suggestions: [], ...rest };
}
export const doc = (title: string, text: string): string => `# ${title}\n\n${text}\n\n**In one sentence:** ${title} in one line.\n`;
export async function approve(p: Place, dr: Draft, who = ANA): Promise<Approved> { return approveConcept(p.d, dr, who, (await reviewDraft(p.d, dr, who.by)).digest); }
export const VISION = `# Vision\n\n## Why it exists\n\nInspections stop where there is no signal.\n\n## Who it is for\n\nBuilding inspectors.\n\n## What we believe\n\nAn inspection never waits.\n\n## What it is not\n\nIt is no archive.\n\n**In one sentence:** Inspections go on anywhere.\n`;
