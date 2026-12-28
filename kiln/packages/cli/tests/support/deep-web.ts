// r67 T032, T036: the browser's side of a deep research: the routes of a running factory with played sites and a played model, and KILN's own pages.
import { startWebServer } from "#server/http.ts";
import { benchRoutes } from "../../src/bench-routes.ts";
import { conceptRoutes } from "../../src/concept-routes.ts";
import { knowledgeRoutes } from "../../src/knowledge-routes.ts";
import { quietEvents } from "./door.ts";
import { withDeep, type D } from "./deep.ts";

export const SECRET = "test-secret";
export interface Answer { status: number; body: any }
export interface DeepWeb extends D { origin: string; get(path: string, secret?: string): Promise<Answer>; act(act: string, fields?: object, o?: { at?: string; headers?: Record<string, string> }): Promise<Answer>; /** Done, or it fails with the answer. */ did(act: string, fields?: object): Promise<any> }
export const withDeepWeb = (run: (x: DeepWeb) => Promise<void>, o: Parameters<typeof withDeep>[1] = {}): Promise<void> => withDeep(async (d) => {
  const { w, live } = d.c, deps = { f: live.f, storeDir: w.storeDir, hostDir: w.host, configDir: w.config, repoPath: w.repo, vaults: { factory: d.vault, workshop: d.shop } }, bench = benchRoutes(deps);
  const needs = { path: "/needs", handle: async (_q: unknown, a: any) => { a.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(bench.needs(await live.f.needs()))); } };
  const s = await startWebServer({ secret: SECRET, routes: [...bench.routes, ...knowledgeRoutes(deps).routes, ...conceptRoutes(deps), needs, quietEvents] }), origin = `http://127.0.0.1:${s.port}`;
  const heard = async (a: Response): Promise<Answer> => { const t = await a.text(); try { return { status: a.status, body: JSON.parse(t) }; } catch { return { status: a.status, body: t }; } };
  const x: DeepWeb = Object.assign(d, {
    origin, get: async (path: string, secret = SECRET) => heard(await fetch(origin + path, { headers: secret ? { "x-kiln-secret": secret } : {} })),
    act: async (act: string, fields: object = {}, to: { at?: string; headers?: Record<string, string> } = {}) => heard(await fetch(origin + (to.at ?? "/bench/deep/act"), { method: "POST", headers: { "content-type": "application/json", ...(to.headers ?? { "x-kiln-secret": SECRET }) }, body: JSON.stringify({ act, ...fields }) })),
    did: async (act: string, fields: object = {}) => { const a = await x.act(act, fields); if (a.status !== 200) throw new Error(`${act}: ${a.status} ${JSON.stringify(a.body)}`); return a.body.done; },
  });
  try { await run(x); } finally { await bench.stop(); await s.stop(); }
}, o);
