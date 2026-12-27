// r54 T010 (research.md R2, R3): fed items are sorted without anybody asking: one at a time in the whole workshop, whichever factories run, and after all feature work. The running factory looks once a
// minute, and at once when a draft is done. An item is claimed before it is sorted. A claim that nobody renewed for some minutes is anybody's again.
import { randomUUID } from "node:crypto";
import { beginSorting, feedSortHandler, sortTaskOf, type SortTask } from "#bench/feed-session.ts";
import type { ModelChoice } from "#bench/promote.ts";
import type { SessionHandler } from "#bench/session-task.ts";
import type { BenchStore } from "#bench/store.ts";
import type { SortFailure } from "#contracts/feed.ts";
import type { FeedPlaces } from "#durable/feed.ts";
import { checkDraft, mayHoldSecret, recordSorted, recordSortFailed, sortingSetting, STANDS, WorkshopStore, type FeedItem, type SortingSetting } from "#server/feed-store.ts";
import { textOf } from "./feed-document.ts";
import { wordsOfRestricted } from "./restricted-words.ts";

const LEFT_AFTER = 5 * 60_000; // renewed each minute
const ACTIVE = ["planned", "waiting", "running", "asking"];
/** FR-002: on this machine always; anywhere else only when the person turned that on, and never what may hold a secret. */
export const maySort = (setting: SortingSetting, locality: string): boolean => setting !== "off" && (locality === "local" || setting === "elsewhere");

export interface FeedSortingDeps {
  hostDir: string;
  factoryId: string;
  store: BenchStore;
  model(): ModelChoice;
  contextOf(model: string): number;
  places(): Promise<FeedPlaces>;
  steps: readonly string[];
  capReached(): boolean;
  /** The knowledge bases whose restricted pages stay on this machine. */
  vaults: readonly string[];
  start(session: string): Promise<{ refused?: string }>;
  cancel(session: string): Promise<unknown>;
  now?: () => number;
}
export interface FeedSorting { handler: SessionHandler; look(): Promise<void>; close(): void }

export function makeFeedSorting(d: FeedSortingDeps): FeedSorting {
  const now = d.now ?? Date.now, { hostDir } = d;
  let open: WorkshopStore | undefined, closed = false, looking: Promise<void> | undefined;
  /** The claims whose item was compared with the restricted pages. Another model may be set up after the claim, so it is asked for again where the text is handed out. */
  const mayLeave = new Set<string>();
  const feed = (): WorkshopStore => (open ??= new WorkshopStore(hostDir));
  const mine = (t: SortTask): FeedItem | null => { const i = feed().getItem(t.item); return i && i.sortingBy === t.claim ? i : null; };
  const soon = (): void => { setTimeout(() => void look().catch(() => { /* the next minute looks again */ }), 50).unref(); };

  const draftOf = (t: SortTask, answer: string, given: string): ReturnType<typeof checkDraft> => checkDraft(answer, given, { gates: new Map(t.gates.map((g) => [g.code, g.id])) });
  const handler = feedSortHandler({
    store: d.store, model: d.model, contextOf: d.contextOf, steps: d.steps,
    item(t, locality) {
      const i = mine(t);
      if (!i || i.aside !== null || !maySort(sortingSetting(feed()), locality) || (locality !== "local" && (mayHoldSecret(i) || !mayLeave.has(t.claim))) || feed().listRoutings(i.id).some((r) => STANDS.includes(r.state))) return null;
      const text = textOf(hostDir, i);
      return text === null ? null : { kind: i.kind, text };
    },
    sorted(t, answer, given, by) {
      const draft = draftOf(t, answer, given);
      if ("why" in draft) return draft.why;
      recordSorted(hostDir, feed(), t.item, draft.gist, { findings: draft.findings }, draft.destinations, by.model, by.locality, now());
      soon();
      return null;
    },
    half(t, answer, given) { const draft = draftOf(t, answer, given); return !("why" in draft) && draft.destinations.some((x) => x.destination === "candidate" && (!x.name || !x.sentence)); },
    failed(t, why) {
      if (!mine(t)) return;
      if (why === "stopped") feed().releaseSorting(t.item, t.claim, null, now());
      else if (why === "model-unavailable") feed().releaseSorting(t.item, t.claim, why, now());
      else { recordSortFailed(hostDir, feed(), t.item, why as SortFailure); soon(); }
    },
  });

  async function once(): Promise<void> {
    const f = feed(), active = d.store.sessions({ factoryId: d.factoryId, kind: "feed" }).filter((s) => ACTIVE.includes(s.state)), setting = sortingSetting(f);
    let busy = false;
    for (const s of active) {
      const t = sortTaskOf(s);
      if (setting === "off" || !f.renewSorting(t.item, t.claim, now())) { await d.cancel(s.id); continue; }
      busy = true;
      if (s.state === "planned") await d.start(s.id); // ended between the two steps below
    }
    if (busy || setting === "off" || d.capReached()) return;
    let by: ModelChoice;
    try { by = d.model(); } catch { return; } // no model for it: the item's page says so
    if (!maySort(setting, by.locality) || f.sortingPaused(now())) return;
    for (;;) {
      const item = f.alone(() => {
        for (const i of f.beingSorted()) { if ((i.sortingSince ?? 0) >= now() - LEFT_AFTER) return null; f.releaseSorting(i.id, i.sortingBy!, null, now()); }
        const next = f.nextToSort(now(), by.locality === "local");
        return next && f.claimSorting(next.id, claim, now()) ? next : null;
      });
      if (!item) return;
      const text = textOf(hostDir, item);
      if (text === null || text.trim() === "") { recordSortFailed(hostDir, f, item.id, "no-text"); continue; }
      if (by.locality !== "local") {
        const page = item.origin && "page" in item.origin ? item.origin.page : null;
        if (await wordsOfRestricted(d.vaults, text, page).catch(() => "a page that could not be read") !== null) { recordSortFailed(hostDir, f, item.id, "egress-blocked"); continue; }
        mayLeave.add(claim);
      }
      try {
        const session = beginSorting(d.store, d.factoryId, { item: item.id, claim, gates: (await d.places()).gates.slice(0, 20).map((g, n) => ({ code: `g${n + 1}`, id: g.id, title: g.title.replace(/\s+/g, " ").slice(0, 120) })) });
        if ((await d.start(session.id)).refused !== undefined) { await d.cancel(session.id); f.releaseSorting(item.id, claim, null, now()); }
      } catch (e) { f.releaseSorting(item.id, claim, null, now()); throw e; }
      return;
    }
  }
  let claim = "";
  const look = (): Promise<void> => {
    if (closed) return Promise.resolve();
    return (looking ??= (async () => { claim = randomUUID(); try { await once(); } finally { looking = undefined; } })());
  };
  return { handler, look, close: () => { closed = true; open?.close(); open = undefined; } };
}
