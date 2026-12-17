// r53 (data-model.md §4, research.md R2): the event-committing half of the Feed's own store API — `store.ts`'s
// `captureItem`/`writeProposal`/`rejectProposal`/`routeItem`/`unrouteItem`/`withdrawRouting` are SQLite only;
// every lifecycle transition ALSO commits the matching `feed.*` event, mirroring `health-telemetry.ts`'s own
// wrapper pattern exactly — these are free functions, never `WorkshopStore` methods, so `store.ts` itself never
// needs to know a log path exists.
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import { EVENTS_LOG_NAME } from "./registry.ts";
import type {
  CaptureItemInput, FeedDestination, FeedItem, FeedProposal, FeedProposalDestination, FeedRouting, WorkshopStore,
} from "./store.ts";

function commit(hostDir: string, event: { type: string; subject: string; actor: string; data: unknown }, clock: () => number): void {
  appendEvent(join(hostDir, EVENTS_LOG_NAME), event, clock);
}

/** FR-004: a repeat feed of the same `contentHash` adds a `feed_capture` row to the existing item instead of a
 * new one — resolved here, before calling the store, the same before-then-after shape `health-telemetry.ts`'s
 * own `raiseSignal` wrapper uses to tell a fresh occurrence apart from a repeat. */
export function captureItem(hostDir: string, store: WorkshopStore, input: CaptureItemInput, now: number, clock: () => number = Date.now): FeedItem {
  const existing = store.findItemByHash(input.contentHash);
  if (existing) {
    store.recordCapture(existing.id, input.source, now);
    commit(hostDir, { type: "feed.captured", subject: `feed:${existing.id}`, actor: "system", data: { itemId: existing.id, kind: existing.kind, contentHash: existing.contentHash, source: input.source, secretFlagged: existing.secretFlagged, duplicate: true } }, clock);
    return existing;
  }
  const item = store.captureItem(input, now);
  commit(hostDir, { type: "feed.captured", subject: `feed:${item.id}`, actor: "system", data: { itemId: item.id, kind: item.kind, contentHash: item.contentHash, source: item.source, secretFlagged: item.secretFlagged, duplicate: false } }, clock);
  return item;
}

export function recordSorted(hostDir: string, store: WorkshopStore, itemId: string, gist: string, findings: unknown, destinations: FeedProposalDestination[], model: string, now: number, clock: () => number = Date.now): FeedProposal {
  const proposal = store.writeProposal(itemId, gist, findings, destinations, model, now);
  commit(hostDir, { type: "feed.sorted", subject: `feed:${itemId}`, actor: "system", data: { itemId, gist, destinations } }, clock);
  return proposal;
}

export function recordSortFailed(hostDir: string, store: WorkshopStore, itemId: string, reason: string, clock: () => number = Date.now): void {
  store.rejectProposal(itemId, reason);
  commit(hostDir, { type: "feed.sort-failed", subject: `feed:${itemId}`, actor: "system", data: { itemId, reason } }, clock);
}

export function routeItem(hostDir: string, store: WorkshopStore, itemId: string, destination: FeedDestination, target: string | null, actor: string, now: number, clock: () => number = Date.now): FeedRouting {
  const routing = store.routeItem(itemId, destination, target, actor, now);
  commit(hostDir, { type: "feed.routed", subject: `feed:${itemId}`, actor, data: { itemId, destination, target, actor } }, clock);
  return routing;
}

export function unrouteItem(hostDir: string, store: WorkshopStore, routingId: string, actor: string, now: number, clock: () => number = Date.now): FeedRouting | null {
  const routing = store.unrouteItem(routingId, now);
  if (!routing) return null;
  commit(hostDir, { type: "feed.unrouted", subject: `feed:${routing.itemId}`, actor, data: { itemId: routing.itemId, destination: routing.destination, actor } }, clock);
  return routing;
}

/** FR-033: a system act (the routing's own target disappeared), never a person's own take-back — kept as its
 * own `withdrawRouting` call/event so the trail (FR-031) never confuses the two (data-model.md §3). */
export function withdrawRouting(hostDir: string, store: WorkshopStore, routingId: string, now: number, clock: () => number = Date.now): FeedRouting | null {
  const routing = store.withdrawRouting(routingId, now);
  if (!routing) return null;
  commit(hostDir, { type: "feed.unrouted", subject: `feed:${routing.itemId}`, actor: "system", data: { itemId: routing.itemId, destination: routing.destination, actor: "system" } }, clock);
  return routing;
}
