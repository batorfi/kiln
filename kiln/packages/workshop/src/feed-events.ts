// r53 (data-model.md §4, research.md R2): the event-committing half of the Feed's own store API — `store.ts` is SQLite only; every lifecycle transition ALSO commits the matching `feed.*` event, mirroring
// `health-telemetry.ts`'s own wrapper pattern — these are free functions, never `WorkshopStore` methods, so `store.ts` itself never needs to know a log path exists.
//
// r54 (FR-060): an event says what was done with which item, and by whom. No word of an item is in one, nor the name of its file.
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import type { SortFailure } from "#contracts/feed.ts";
import { EVENTS_LOG_NAME } from "./registry.ts";
import { beginFolder, endFolder } from "./feed-folder.ts";
import type { CaptureItemInput, FeedDestination, FeedDetail, FeedItem, FeedProposal, FeedProposalDestination, FeedRouting, WorkshopStore } from "./store.ts";

type Clock = () => number;
/** How it came here. */
export type FeedWay = "terminal" | "screen" | "editor" | "folder";
export type SortingSetting = "local" | "elsewhere" | "off";

function commit(hostDir: string, e: { type: string; subject: string; actor: string; data: unknown }, clock: Clock): void {
  appendEvent(join(hostDir, EVENTS_LOG_NAME), e, clock);
}

/** FR-004: a repeat feed of the same `contentHash` adds a `feed_capture` row to the existing item instead of a new one. */
export function captureItem(hostDir: string, store: WorkshopStore, input: CaptureItemInput & { way: FeedWay; by: string }, now: number, clock: Clock = Date.now): FeedItem {
  const [item, duplicate] = store.alone((): [FeedItem, boolean] => {
    const existing = store.findItemByHash(input.contentHash);
    if (!existing) return [store.captureItem(input, now), false];
    store.recordCapture(existing.id, input.source, now);
    return [existing, true];
  });
  commit(hostDir, { type: "feed.captured", subject: `feed:${item.id}`, actor: input.by, data: { itemId: item.id, kind: item.kind, way: input.way, secretFlagged: item.secretFlagged, duplicate } }, clock);
  return item;
}

export function recordSorted(hostDir: string, store: WorkshopStore, itemId: string, gist: string, findings: unknown, destinations: FeedProposalDestination[], model: string, locality: string, now: number, clock: Clock = Date.now): FeedProposal {
  const proposal = store.writeProposal(itemId, gist, findings, destinations, model, now, locality);
  commit(hostDir, { type: "feed.sorted", subject: `feed:${itemId}`, actor: "system", data: { itemId, drafts: destinations.length, model, locality } }, clock);
  return proposal;
}
export function recordSortFailed(hostDir: string, store: WorkshopStore, itemId: string, reason: SortFailure, clock: Clock = Date.now): void {
  store.rejectProposal(itemId, reason);
  commit(hostDir, { type: "feed.sort-failed", subject: `feed:${itemId}`, actor: "system", data: { itemId, reason } }, clock);
}

/** r54 (R5): saved first, so nothing is lost when KILN ends before it is there. What is on its way is no event yet. */
export function beginRouting(store: WorkshopStore, itemId: string, destination: FeedDestination, target: string | null, actor: string, now: number, more: { detail?: FeedDetail; sender?: number } = {}): FeedRouting {
  return store.beginRouting(itemId, destination, target, actor, now, more);
}
/** It is there: one event, whoever carried it on. The item is not put aside any more, if it was. */
export function finishRouting(hostDir: string, store: WorkshopStore, routingId: string, made: string | null = null, digest: string | null = null, clock: Clock = Date.now): FeedRouting {
  const first = store.finishRouting(routingId, made, digest), r = store.getRouting(routingId)!;
  if (first) {
    store.putAside(r.itemId, null);
    commit(hostDir, { type: "feed.routed", subject: `feed:${r.itemId}`, actor: r.routedBy, data: { itemId: r.itemId, destination: r.destination, choice: r.id } }, clock);
  }
  return r;
}
export function unrouteItem(hostDir: string, store: WorkshopStore, routingId: string, actor: string, now: number, /** What stays there all the same. */ why?: string, clock: Clock = Date.now): FeedRouting | null {
  const routing = store.unrouteItem(routingId, now, why);
  if (routing) commit(hostDir, { type: "feed.unrouted", subject: `feed:${routing.itemId}`, actor: actor, data: { itemId: routing.itemId, destination: routing.destination, choice: routing.id } }, clock);
  return routing;
}
/** FR-033: a system act (the routing's own target disappeared), never a person's own take-back. */
export function withdrawRouting(hostDir: string, store: WorkshopStore, routingId: string, now: number, clock: Clock = Date.now): FeedRouting | null {
  const routing = store.withdrawRouting(routingId, now);
  if (routing) commit(hostDir, { type: "feed.unrouted", subject: `feed:${routing.itemId}`, actor: "system", data: { itemId: routing.itemId, destination: routing.destination, choice: routing.id } }, clock);
  return routing;
}

/** FR-009: *not now* creates nothing. The item only stops waiting. */
export function putAside(hostDir: string, store: WorkshopStore, itemId: string, actor: string, now: number, clock: Clock = Date.now): boolean {
  const done = store.putAside(itemId, now);
  if (done) commit(hostDir, { type: "feed.put-aside", subject: `feed:${itemId}`, actor: actor, data: { itemId } }, clock);
  return done;
}
export function clearSecret(hostDir: string, store: WorkshopStore, itemId: string, actor: string, now: number, clock: Clock = Date.now): boolean {
  const done = store.clearSecret(itemId, now);
  if (done) commit(hostDir, { type: "feed.cleared", subject: `feed:${itemId}`, actor: actor, data: { itemId } }, clock);
  return done;
}
export const sortingSetting = (store: WorkshopStore): SortingSetting => (store.feedSetting("sorting")?.value as SortingSetting | undefined) ?? "local";
export function setSorting(hostDir: string, store: WorkshopStore, to: SortingSetting, actor: string, now: number, clock: Clock = Date.now): boolean {
  if (sortingSetting(store) === to) return false;
  store.setFeedSetting("sorting", to, actor, now);
  commit(hostDir, { type: "feed.sorting-changed", subject: "feed", actor: actor, data: { to } }, clock);
  return true;
}
/** FR-050: on for one folder, or off (null). The event says which of the two, and never the folder: others read it under *Changes*. */
export function setFolder(hostDir: string, store: WorkshopStore, to: string | null, actor: string, now: number, clock: Clock = Date.now): boolean {
  const done = to === null ? endFolder(store, actor, now) : beginFolder(store, to, actor, now);
  if (done) commit(hostDir, { type: "feed.folder-changed", subject: "feed", actor, data: { to: to === null ? "off" : "on" } }, clock);
  return done;
}
/** FR-060: that it left, and in which version; not what it says. */
export const recordShared = (hostDir: string, store: WorkshopStore, itemId: string, version: number, actor: string, now: number, clock: Clock = Date.now): void => {
  store.setShared(itemId, version, now);
  commit(hostDir, { type: "feed.shared", subject: `feed:${itemId}`, actor, data: { itemId, version } }, clock);
};
