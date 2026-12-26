// A front door with stand-in factories behind it: a real owner's socket is a file, so each has one of its own that names a port and a secret, as `web.door` does.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { request, type IncomingHttpHeaders } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startChannel, type ChannelHandlers } from "#durable/channel/server.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { STORE_FILE } from "#durable/library/open.ts";
import { openDoor, type Door, type DoorOptions } from "#server/door/door.ts";
import { FACTORY_PAGES, WORKSHOP_PAGES } from "#server/door/pages.ts";
import type { Known } from "#server/door/factories.ts";
import { startWebServer, type Route, type ServerResponse } from "#server/http.ts";

export interface Got { status: number; headers: IncomingHttpHeaders; text: string; json: any }
/** As it is on the wire: `fetch` would tidy up a path and refuse some headers. */
export function raw(port: number, path: string, o: { method?: string; headers?: Record<string, string>; body?: string | Buffer } = {}): Promise<Got> {
  return new Promise((resolve, reject) => {
    const r = request({ host: "127.0.0.1", port, path, method: o.method ?? "GET", headers: { ...(o.body !== undefined ? { "content-length": String(Buffer.byteLength(o.body)) } : {}), ...o.headers }, agent: false }, (a) => { let text = ""; a.setEncoding("utf8"); a.on("data", (c) => { text += c; }); a.on("end", () => { let json; try { json = JSON.parse(text); } catch { /* a page */ } resolve({ status: a.statusCode!, headers: a.headers, text, json }); }); a.on("error", reject); });
    r.on("error", reject); r.end(o.body);
  });
}
export interface Stand { store: string; secret: string; port: number; heard: { method: string; url: string; headers: IncomingHttpHeaders; body: string }[]; send(event: object): void; snapshot: any; needs: object[]; stop(): Promise<void> }
export async function stand(root: string, name: string, more: Route[] = []): Promise<Stand> {
  const store = join(root, name); mkdirSync(store, { recursive: true }); writeFileSync(join(store, STORE_FILE), "");
  const secret = `behind-${name}`, open = new Set<ServerResponse>(), heard: Stand["heard"] = [];
  const s: Stand = { store, secret, port: 0, heard, needs: [], snapshot: { workshop: {}, lastSeq: 0, factory: { openGates: [], running: [], liveGate: null, runningStep: null, upNext: [] } }, send: (e) => { for (const r of open) r.write(`id: 1\ndata: ${JSON.stringify(e)}\n\n`); }, stop: async () => {} };
  const note: Route["handle"] = (req, res) => { let body = ""; req.on("data", (c) => { body += c; }); req.on("end", () => { heard.push({ method: req.method!, url: req.url!, headers: req.headers, body }); res.writeHead(200, { "content-type": "application/json", "x-inner": "no", "set-cookie": "inner=1" }).end(JSON.stringify({ from: name })); }); };
  const web = await startWebServer({ secret, routes: [
    { path: "/events", handle: (_q, r) => { r.writeHead(200, { "content-type": "text/event-stream" }); open.add(r); r.on("close", () => open.delete(r)); r.write(`event: snapshot\ndata: ${JSON.stringify(s.snapshot)}\n\n`); } },
    { path: "/needs", handle: (_q, r) => { r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(s.needs)); } },
    { path: "/feed", handle: (_q, r) => { r.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ waiting: 3 })); } },
    { path: "/gate", handle: note }, { path: "/bench/act", method: "POST", handle: note }, { path: "/feed/act", method: "POST", handle: note }, { path: "/not-on-the-list", handle: note }, ...more,
  ] });
  const channel = await startChannel(channelSocketPath(store), { ready: () => true, webDoor: () => ({ factoryId: name, port: web.port, secret }) } as unknown as ChannelHandlers);
  s.port = web.port; s.stop = async () => { await Promise.all([channel.close(), web.stop()]); };
  return s;
}
export async function withDoor(run: (x: { root: string; door: Door; listed: Known[]; add(name: string, more?: Route[]): Promise<Stand>; get(path: string, headers?: Record<string, string>): Promise<Got>; post(path: string, body?: unknown, headers?: Record<string, string>): Promise<Got>; until(what: string, ok: () => unknown): Promise<void> }) => Promise<void>, o: Partial<DoorOptions> & { before?: string[] } = {}): Promise<void> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "k61-door-"))), listed: Known[] = [], stands: Stand[] = [];
  const add = async (name: string, more?: Route[]): Promise<Stand> => { const s = await stand(root, name, more); stands.push(s); listed.push({ id: name, name, store: s.store }); return s; };
  for (const n of o.before ?? []) await add(n);
  const page = { type: "text/html", body: "<!doctype html><title>page</title>" }, files = new Map([["index.html", page], ...[...Object.values(WORKSHOP_PAGES), ...Object.values(FACTORY_PAGES)].map((p): [string, typeof page] => [p.file, page]), ["shared.css", { type: "text/css", body: "body{}" }]]);
  const door = await openDoor({ dir: join(root, "host"), hostDir: join(root, "host"), me: () => "human@anna", alone: false, factories: () => listed, files, started: "kiln workshop start", memory: () => ({ used: 4, total: 16 }), ...o });
  const mine = { host: `127.0.0.1:${door.port}`, "x-kiln-secret": door.secret };
  try {
    await run({ root, door, listed, add, get: (p, h = {}) => raw(door.port, p, { headers: { ...mine, ...h } }), post: (p, b = {}, h = {}) => raw(door.port, p, { method: "POST", body: typeof b === "string" ? b : JSON.stringify(b), headers: { ...mine, "content-type": "application/json", ...h } }),
      until: async (what, ok) => { for (let i = 0; i < 300; i++) { if (await ok()) return; await new Promise((r) => setTimeout(r, 10)); } throw new Error(`it did not come: ${what}`); } });
  } finally { await door.close(); for (const s of stands) await s.stop().catch(() => {}); rmSync(root, { recursive: true, force: true }); }
}
