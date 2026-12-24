// r56 (FR-066): a Feed item as a document for the knowledge base: its whole text, not a line about it.
import { documentFault } from "#knowledge/document.ts";
import { readExtractedText, readRawContent, WorkshopStore } from "#server/feed-store.ts";

export type FeedDocument = { name: string; text: string; focus?: string } | { why: string; missing?: true };
export function feedDocument(hostDir: string, id: string): FeedDocument {
  const store = new WorkshopStore(hostDir);
  try {
    const it = store.getItem(id);
    if (!it) return { why: `there is no Feed item "${id.slice(0, 80)}"`, missing: true };
    const own = it.kind === "voice" || it.kind === "screenshot" ? null : readRawContent(hostDir, it.id)?.toString("utf8") ?? null, read = readExtractedText(hostDir, it.id);
    // a file that is not text itself may have text that was taken out of it
    const text = own !== null && documentFault("x", own)?.code !== "not-text" ? own : read;
    if (text === null || text.trim() === "") return { why: `this ${it.kind} has no text that KILN can read: write down what it says, and add that` };
    const name = `feed-${it.id}`, fault = documentFault(name, text), gist = store.getProposal(it.id)?.gist;
    return fault ? { why: fault.detail } : { name, text, ...(gist ? { focus: gist } : {}) };
  } finally { store.close(); }
}
