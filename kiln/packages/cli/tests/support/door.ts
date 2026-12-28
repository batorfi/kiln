// r61 T011: the front door before a test's own server, as it stands before a real owner. The pages come from the door, and the test's server answers for the factory `shop`.
import type { Factory } from "#durable/factory.ts";
import { makeReadModelConsumer, newReadModel } from "#server/read-model.ts";
import { makeSseHub } from "#server/sse.ts";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startChannel, type ChannelHandlers } from "#durable/channel/server.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { STORE_FILE } from "#durable/library/open.ts";
import { openDoor } from "#server/door/door.ts";
import type { Route } from "#server/http.ts";
import { pageFiles } from "../../src/front-door.ts";
import { withChrome, type Page } from "./chrome.ts";

/** What an owner tells of itself: nothing happens in this one. */
export const quietEvents: Route = { path: "/events", handle: (_q, r) => { r.writeHead(200, { "content-type": "text/event-stream" }); r.write(`event: snapshot\ndata: ${JSON.stringify({ workshop: { needsAttention: false }, lastSeq: 0, metrics: {}, factory: { openGates: [], running: [], liveGate: null, runningStep: null, upNext: [] } })}\n\n`); } };
/** What a real factory tells of itself, as `kiln owner` sends it: for a test in which the page has to move on by itself. */
export function realEvents(f: Factory, store: string): Route { const model = newReadModel(), hub = makeSseHub(model, store); f.backbone.register(makeReadModelConsumer(model, (b) => hub.broadcast(b))); return { path: "/events", handle: (q, r) => hub.handle(q, r) }; }
export interface Pages { /** Where the browser is, and nowhere else. */ origin: string; /** The address of a page, with the secret: `f/shop/bench`, `feed`. */ at(page: string): string; stop(): Promise<void> }
export async function pagesOf(server: { port: number }, secret: string, /** Other factories of the same workshop, with records. */ more: { id: string; name: string; store: string }[] = [], /** What the door answers for the workshop. */ workshop?: () => Route[]): Promise<Pages> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k61-pages-"))), store = join(dir, "shop"); mkdirSync(store); writeFileSync(join(store, STORE_FILE), "");
  const channel = await startChannel(channelSocketPath(store), { ready: () => true, webDoor: () => ({ factoryId: "shop", port: server.port, secret }) } as unknown as ChannelHandlers);
  const door = await openDoor({ dir: join(dir, "host"), hostDir: join(dir, "host"), me: () => "human@anna", alone: false, factories: () => [{ id: "shop", name: "shop", store }, ...more], files: pageFiles(), started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }), ...(workshop ? { workshop } : {}) }), origin = `http://127.0.0.1:${door.port}`;
  return { origin, at: (page) => { const [path, hash] = page.split("#"); return `${origin}/${path}?secret=${door.secret}${hash === undefined ? "" : `#${hash}`}`; }, stop: async () => { await door.close(); await channel.close(); rmSync(dir, { recursive: true, force: true }); } };
}
/** A browser at `page` of the front door before the server at `origin`. `at` is the door's own address. */
export async function onPage(origin: string, secret: string, page: string, run: (p: Page, at: string) => Promise<void>, more: { id: string; name: string; store: string }[] = []): Promise<void> {
  const door = await pagesOf({ port: Number(new URL(origin).port) }, secret, more);
  try { await withChrome(door.at(page), (p) => run(Object.assign(p, { place: door.origin }), door.origin)); } finally { await door.stop(); }
}
