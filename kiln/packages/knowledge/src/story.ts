// The story of a feature: one page, `pages/<feature>-story.md`, with one entry for each decided gate. KILN writes it from the record, without a model. In the first paid walk a model wrote it, did not know that the
// page was there already, and replaced it at each gate: at the end it held one gate of nine.
import type { Event } from "#contracts/events/types.ts";
import { v2 } from "#contracts/flow/v2.ts";
import type { Factory } from "#durable/factory.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { collect, fromReader, headOf, readRecord, readRun } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import type { GateAnswersDocData } from "#durable/gate/answers.ts";
import type { MoveDocData } from "#durable/gate/documents.ts";
import type { RoadmapRowDocData } from "#durable/types.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { routeLabels, stampPages } from "./labels.ts";
import { relatedPart, withoutRelated, withRelated } from "./related/section.ts";
import { nameInIndex } from "./index-lines.ts";
import { commitStoryTold } from "./store.ts";
import { commitUnitWork, ensureVault, findCommitForUnit, readVaultFile, writeVaultFile, inTurn } from "./vault.ts";

export const storyPage = (feature: string): string => `pages/${feature}-story.md`;
const GATE = /^gate:([A-Za-z0-9][A-Za-z0-9._-]*):([^:]+):(\d+)$/, HIDDEN = "(What was said is not copied here, because it seems to hold a key.)";
const DECIDED: Record<string, string> = { approve: "approved", revise: "sent back for changes", reject: "rejected", restart: "sent back to be built again" };

/** What the person said when they decided: their note, and each comment with the place it is about. Empty: nothing, or the feature is archived and only its digest is left. */
export async function saidAt(storeDir: string, gateId: string): Promise<string> {
  return withReader(storeDir, async (r) => {
    const note = (await r.snapshot<MoveDocData>("kiln.move", gateId))?.record?.move.note?.trim() ?? "", about = ((await r.snapshot<GateAnswersDocData>("kiln.gate-answers", gateId))?.comments ?? []).map((c) => `${c.file}, ${c.title}: ${c.text.trim()}`);
    const said = [note, ...about].filter(Boolean).join("\n\n"); return said && findSecretLike(said) ? HIDDEN : said;
  });
}
/** One entry. The person's words are a quotation, so that none of them can be taken for a heading or a field of the page. */
export function storyEntry(e: Event, said: string): string {
  const [, , key, round] = GATE.exec(e.subject)!, d = e.data as { move?: string; decidedBy?: string }, name = v2.gates.find((g) => g.key === key)?.name ?? key;
  return `## ${name}, round ${round}: ${DECIDED[d.move ?? ""] ?? d.move}\n\n${e.time.slice(0, 10)}, decided by ${d.decidedBy}.\n${said ? `\n${said.split(/\r?\n/).map((l) => `> ${l}`.trimEnd()).join("\n")}\n` : ""}`;
}
/** Adds what is not told yet, up to this gate. What stands on the page stays, also what a person changed; an entry they took out does not come back, because the record says it was told. */
async function tell(f: Factory, storeDir: string, vault: string, gateId: string): Promise<void> {
  const [, feature, key] = GATE.exec(gateId) ?? []; if (!feature || key === "gate0") return; // the Roadmap gate is the factory's, and no feature's
  const events = await withReader(storeDir, (r) => collect(readRun(fromReader(r), feature))), all = await withReader(storeDir, (r) => collect(readRecord(fromReader(r))));
  const told = new Set(all.filter((e) => e.type === "wiki.digest-added" && String((e.data as { unit?: unknown }).unit).startsWith("story:")).map((e) => String((e.data as { gateId?: unknown }).gateId)));
  const settled = events.filter((e) => e.type === "gate.settled" && GATE.test(e.subject)), last = settled.findIndex((e) => e.subject === gateId), page = storyPage(feature);
  await ensureVault(vault);
  for (const e of settled.slice(0, last + 1).filter((e) => !told.has(e.subject))) {
    const unit = `story:${e.subject}`, commit = await inTurn(vault, async () => {
      const there = await findCommitForUnit(vault, unit); if (there) return there;
      const entry = storyEntry(e, await saidAt(storeDir, e.subject)), title = (await withReader(storeDir, (r) => r.snapshot<RoadmapRowDocData>("kiln.roadmap-row", feature)))?.short?.replace(/\s+/g, " ").trim() || feature;
      const now = (await readVaultFile(vault, page)) ?? `# ${title}\n\nHow this feature went, gate by gate. KILN adds one entry for each decision.\n`;
      if (!now.includes(entry)) await writeVaultFile(vault, page, withRelated(`${withoutRelated(now).replace(/\n*$/, "\n")}\n${entry}`, relatedPart(now))); // it is there after a kill between the file and the commit
      await nameInIndex(vault, page); await stampPages(vault, [page], { labels: routeLabels((e.data as { move?: string }).move === "approve" ? "approved" : "factory") });
      return commitUnitWork(vault, unit, [page, "index.md"], `story: ${feature}, ${e.subject}`);
    });
    await commitStoryTold(f.commands, e.subject, feature, unit, page, commit);
  }
}
/** `from`: features that ended before this was there keep the page they have. */
export function makeStoryConsumer(f: Factory, storeDir: string, vaultPath: string, from = 1): Consumer {
  return { name: "knowledge-story", version: 1, from, mode: "effect", async deliver(batch) { for (const e of batch) if (e.type === "gate.settled") await tell(f, storeDir, vaultPath, e.subject); } };
}
/** The number of the next event. */
export const nextEvent = (storeDir: string): Promise<number> => withReader(storeDir, async (r) => (await headOf(fromReader(r))).next);
