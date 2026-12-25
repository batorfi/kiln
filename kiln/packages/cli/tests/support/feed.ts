// r54: a bench, a Feed and, where a test needs one, a running factory.
import { createHash } from "node:crypto";
import { openDesk, type Desk } from "#bench/desk.ts";
import { captureItem, WorkshopStore, writeRawContent, type CaptureItemInput } from "#server/feed-store.ts";
import { FeedService, type Reach } from "../../src/feed-service.ts";
import type { ActRig } from "./acts.ts";

export const ANA = "human@ana";
export function feedOne(host: string, what: string | Buffer, more: Partial<CaptureItemInput> = {}): string {
  const bytes = Buffer.from(what), s = new WorkshopStore(host);
  try { const i = captureItem(host, s, { kind: "text", contentHash: createHash("sha256").update(bytes).digest("hex"), source: "test", secretFlagged: false, way: "terminal", by: ANA, ...more }, Date.now()); writeRawContent(host, i.id, bytes); return i.id; } finally { s.close(); }
}
export function bench(w: { host: string; config: string }): { desk: Desk; feed: FeedService; close(): void } {
  const desk = openDesk({ hostDir: w.host, configDir: w.config, by: "ana", vaults: {} }), feed = new FeedService({ hostDir: w.host, configDir: w.config, owner: desk.owner, desk });
  return { desk, feed, close: () => { feed.close(); desk.store.close(); } };
}
export const reachOf = (r: ActRig): Reach => ({ store: r.w.storeDir, factoryId: r.o.f.factoryId, act: (k, c, by) => r.o.f.feedAct(k, c, by), candidate: (c, by) => r.o.f.candidate(c, by), ingest: (n, t, f, by) => r.o.f.wikiIngest(n, t, f, by) as never });
/** As if KILN had been ended after the thing was made and before that was written down. */
export const halfDone = (feed: FeedService, choice: string): void => { (feed.store as unknown as { db: { prepare(q: string): { run(...a: string[]): void } } }).db.prepare("UPDATE feed_routing SET state = 'sending', made = NULL, digest = NULL, sender = NULL WHERE id = ?").run(choice); };
