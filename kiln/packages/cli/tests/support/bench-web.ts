// r35 T038, T043: the Bench screen's front door around a real factory with real folders and commands of ours, and a played model.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { startWebServer } from "#server/http.ts";
import { benchRoutes } from "../../src/bench-routes.ts";
import { feedRoutes } from "../../src/feed-routes.ts";
import { staticFileRoutes } from "../../src/gate-commands.ts";
import { knowledgeRoutes } from "../../src/knowledge-routes.ts";
import { room, type Room } from "./spike-room.ts";

export const SECRET = "test-secret";
export interface Answer { status: number; body: any; headers: Headers }
export interface BenchWeb extends Room { origin: string; get(path: string, secret?: string): Promise<Answer>; act(command: string, fields?: object, headers?: Record<string, string>): Promise<Answer>; /** Done, or it fails with the answer. */ did(command: string, fields?: object): Promise<any>; until(path: string, ready: (body: any) => boolean): Promise<any>; page(name: string, text: string, vault?: string): void }
export async function benchWeb(go: (x: BenchWeb) => Promise<void>, o: Parameters<typeof room>[1] = {}): Promise<void> {
  await room(async (r) => {
    const deps = { f: r.f, storeDir: r.w.storeDir, hostDir: r.w.host, configDir: r.w.config, repoPath: r.w.repo, vaults: { factory: join(r.w.root, "wiki"), workshop: join(r.w.root, "shop") } }, bench = benchRoutes(deps);
    const needs = { path: "/needs", handle: async (_q: unknown, a: any) => { a.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(bench.needs(await r.f.needs()))); } };
    const s = await startWebServer({ secret: SECRET, routes: [...bench.routes, ...feedRoutes(deps).routes, ...knowledgeRoutes(deps).routes, needs, ...staticFileRoutes()] }), origin = `http://127.0.0.1:${s.port}`;
    const heard = async (a: Response): Promise<Answer> => { const t = await a.text(); let body: any = t; try { body = JSON.parse(t); } catch { /* not JSON: as it is */ } return { status: a.status, body, headers: a.headers }; };
    const x: BenchWeb = Object.assign(r, {
      origin, get: async (path: string, secret = SECRET) => heard(await fetch(origin + path, { headers: secret ? { "x-kiln-secret": secret } : {} })),
      act: async (command: string, fields: object = {}, headers: Record<string, string> = { "x-kiln-secret": SECRET }) => heard(await fetch(`${origin}/bench/act`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ command, ...fields }) })),
      did: async (command: string, fields: object = {}) => { const a = await x.act(command, fields); if (a.status !== 200) throw new Error(`${command}: ${a.status} ${JSON.stringify(a.body)}`); return a.body.done; },
      until: async (path: string, ready: (b: any) => boolean) => { for (const end = Date.now() + 20_000; ; await new Promise((w) => setTimeout(w, 40))) { const { body } = await x.get(path); if (ready(body)) return body; if (Date.now() > end) throw new Error(`timed out at ${path}: ${JSON.stringify(body).slice(0, 1500)}`); } },
      page: (name: string, text: string, vault = "wiki") => { const at = join(r.w.root, vault, "pages"); mkdirSync(at, { recursive: true }); writeFileSync(join(at, `${name}.md`), text); },
    });
    try { await go(x); } finally { await bench.stop(); await s.stop(); }
  }, o);
}
