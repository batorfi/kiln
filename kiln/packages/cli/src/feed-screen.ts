// r53 (FR-040, contracts/data-source-module.md): the web front door's `/feed` route reads real data in
// exactly `data/s19-feed.js`'s own fixture shape — built here, workshop-direct (`WorkshopStore` at
// `hostDir`), never through any one factory's own durable store.
import { STANDS, WorkshopStore, type FeedItem } from "#server/feed-store.ts";

const ICON_OF: Record<string, string> = { text: "NOTE", link: "LINK", screenshot: "IMG", file: "FILE", voice: "REC", ticket: "NOTE", folder: "FILE" };

function metaOf(item: FeedItem): string {
  return `${item.kind} · ${new Date(item.capturedAt).toISOString()}`;
}

export function feedScreenData(hostDir: string): unknown {
  const store = new WorkshopStore(hostDir);
  try {
    const all = store.listItems();
    const items = all.map((item) => {
      const proposal = store.getProposal(item.id);
      const trail = store.listRoutings(item.id);
      const activeRouting = trail.find((r) => STANDS.includes(r.state));
      const proposals = (proposal?.destinations ?? []).map((d) => ({ text: d.wording, muted: true }));
      const waits = item.state === "waiting" && !activeRouting && item.aside === null, statusKind = waits ? "wait" : activeRouting || item.aside !== null ? "ok" : "neutral";
      const statusWord = waits ? "Waiting for you" : activeRouting ? `Routed · ${activeRouting.destination}` : item.aside !== null ? "Not now" : item.state === "could-not-be-sorted" ? "Could not be sorted" : "Sorting soon";
      return {
        id: item.id,
        icon: ICON_OF[item.kind] ?? "FILE",
        title: proposal?.gist ?? `${item.kind} item`,
        meta: metaOf(item),
        proposals: proposals.length > 0 ? proposals : [{ text: "not sorted yet", muted: true }],
        statusKind, statusGlyph: "●", statusWord,
        openHref: "#",
      };
    });
    const waiting = items.filter((i) => i.statusKind === "wait").length;
    const done = items.filter((i) => i.statusKind === "ok").length;
    return {
      headline: all.length === 0 ? "Nothing fed yet" : `${waiting} thing${waiting === 1 ? "" : "s"} you fed ${waiting === 1 ? "is" : "are"} sorted and waiting for your say`,
      filters: [
        { label: "All", count: all.length, pressed: true },
        { label: "Waiting for you", count: waiting, pressed: false },
        { label: "Done", count: done, pressed: false },
      ],
      items,
    };
  } finally {
    store.close();
  }
}
