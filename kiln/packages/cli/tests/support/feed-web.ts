// r54 T024, T029: the Feed screen's front door around a real factory, a stand-in keeper and the screens as they are served.
import { startWebServer } from "#server/http.ts";
import { benchRoutes } from "../../src/bench-routes.ts";
import { feedRoutes } from "../../src/feed-routes.ts";
import { staticFileRoutes } from "../../src/gate-commands.ts";
import { knowledgeRoutes } from "../../src/knowledge-routes.ts";
import { withActs, type ActRig } from "./acts.ts";

export const SECRET = "test-secret";
export interface Answer { status: number; body: any; headers: Headers; bytes: Buffer }
export interface FeedWeb extends ActRig { origin: string; get(path: string, secret?: string): Promise<Answer>; post(path: string, body: unknown, headers?: Record<string, string>): Promise<Answer>; /** Done, or it fails with the answer. */ did(command: string, fields?: object): Promise<any>; feedText(text: string, page?: string): Promise<string>; gate(feature?: string): Promise<string> }
export async function feedWeb(go: (x: FeedWeb) => Promise<void>, o: Parameters<typeof withActs>[1] = {}): Promise<void> {
  await withActs(async (r) => {
    const deps = { f: r.o.f, storeDir: r.w.storeDir, hostDir: r.w.host, configDir: r.w.config, repoPath: r.w.repo, vaults: { factory: r.wiki, workshop: r.shop } }, bench = benchRoutes(deps), feed = feedRoutes(deps);
    const needs = { path: "/needs", handle: async (_q: unknown, a: any) => { a.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(bench.needs(await r.o.f.needs()))); } };
    const gate = { path: "/gate", handle: async (q: any, a: any) => { a.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(await r.o.f.brief(new URL(q.url, "http://x").searchParams.get("id")!))); } };
    const s = await startWebServer({ secret: SECRET, routes: [...feed.routes, ...bench.routes, ...knowledgeRoutes(deps).routes, needs, gate, ...staticFileRoutes()] }), origin = `http://127.0.0.1:${s.port}`;
    const heard = async (a: Response): Promise<Answer> => { const bytes = Buffer.from(await a.arrayBuffer()); let body: any = bytes.toString("utf8"); try { body = JSON.parse(body); } catch { /* not JSON: as it is */ } return { status: a.status, body, headers: a.headers, bytes }; };
    const x: FeedWeb = Object.assign(r, {
      origin, get: async (path: string, secret = SECRET) => heard(await fetch(origin + path, { headers: secret ? { "x-kiln-secret": secret } : {} })),
      post: async (path: string, body: unknown, headers: Record<string, string> = { "x-kiln-secret": SECRET }) => heard(await fetch(origin + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) })),
      did: async (command: string, fields: object = {}) => { const a = await x.post("/feed/act", { command, ...fields }); if (a.status !== 200) throw new Error(`${command}: ${a.status} ${JSON.stringify(a.body)}`); return a.body.done; },
      feedText: async (text: string, page?: string) => (await x.post("/feed/capture", { text, ...(page ? { page } : {}) })).body.id as string,
      gate: async (feature = "fast") => { await r.o.f.walks.admit(`admit-${feature}`, feature, { flow: "v2" as const, facts: { paths: ["src/a.ts"], labels: [], journeys: [] } }); return (await r.o.f.walks.next(feature)).openGate!.gateId; },
    });
    try { await go(x); } finally { await feed.stop(); await bench.stop(); await s.stop(); }
  }, o);
}
