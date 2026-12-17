// `cli/src/feed-port.ts` (r53): the REAL `FeedPort` (`durable/src/factory.ts`'s own port type) — `cli` is
// allowed to import both `durable` and `server` (checks/boundaries.json), and `server/src/feed-store.ts`
// re-exports everything this needs from `workshop` (`durable` itself cannot import `workshop`). Injected
// into `startOwner({ feed: makeRealFeedPort(hostDir) })` wherever `kiln owner` actually starts, exactly like
// `wiki-port.ts`'s own `realWikiPort`.
import type { FeedPort } from "#durable/factory.ts";
import {
  WorkshopStore, recordSorted, recordSortFailed, readRawContent, readExtractedText,
  scheduleFeedSortUnit, awaitFeedSortOutput, validateSorterOutput,
} from "#server/feed-store.ts";

function contentOf(hostDir: string, itemId: string, kind: string): string {
  if (kind === "text" || kind === "ticket" || kind === "link") {
    const raw = readRawContent(hostDir, itemId);
    if (raw) return raw.toString("utf8");
  }
  const extracted = readExtractedText(hostDir, itemId);
  if (extracted) return extracted;
  return "(no text-layer content is available for this kind yet)";
}

export function makeRealFeedPort(hostDir: string): FeedPort {
  return {
    sortPending: async (f, model, workspace) => {
      const store = new WorkshopStore(hostDir);
      try {
        const pending = store.listItems({ state: "sorting-soon" });
        if (pending.length === 0) return { sorted: false };
        const item = pending[pending.length - 1]; // oldest: listItems orders captured_at DESC
        const inputs = [`kind: ${item.kind}`, `source: ${item.source}`, contentOf(hostDir, item.id, item.kind)];
        try {
          const created = await scheduleFeedSortUnit(f, `feed-sort-${item.id}`, model ?? "", workspace, inputs);
          const output = await awaitFeedSortOutput(f, created);
          const valid = await validateSorterOutput(f, output);
          if (!valid.ok) {
            recordSortFailed(hostDir, store, item.id, valid.reason);
            return { sorted: false, itemId: item.id, reason: valid.reason };
          }
          recordSorted(hostDir, store, item.id, output.gist, { findings: output.findings }, valid.destinations, model ?? "", Date.now());
          return { sorted: true, itemId: item.id };
        } catch (e) {
          recordSortFailed(hostDir, store, item.id, (e as Error).message);
          return { sorted: false, itemId: item.id, reason: (e as Error).message };
        }
      } finally {
        store.close();
      }
    },
  };
}
