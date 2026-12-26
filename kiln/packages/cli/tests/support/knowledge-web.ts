// r56 T037, T043: the Knowledge screen's front door, around a running factory with a stand-in keeper that reads documents, checks and answers.
import { startWebServer } from "#server/http.ts";
import type { TurnInput } from "#durable/types.ts";
import { commitUnitWork } from "#knowledge/vault.ts";
import { put } from "../../../knowledge/tests/support/vaults.ts";
import { feedRoutes } from "../../src/feed-routes.ts";
import { quietEvents } from "./door.ts";
import { knowledgeRoutes } from "../../src/knowledge-routes.ts";
import { FactoryPlaces, PlaceService } from "../../src/place-service.ts";
import { keeper, withActs, type ActRig, type Script } from "./acts.ts";
import { reply } from "./research.ts";

export const SECRET = "test-secret";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export interface Answer { status: number; body: any; headers: Headers }
export interface Web extends ActRig { origin: string; get(path: string, secret?: string): Promise<Answer>; act(command: string, fields?: object, headers?: Record<string, string>): Promise<Answer>; asked: TurnInput[]; ended(id: string): Promise<Answer["body"]> }
export const PAGES: Record<string, string> = {
  "pages/leases.md": "---\norigin: factory-produced\n---\n# Leases\n\nA lease lasts **30 seconds**. See [[limits]] and [[nowhere]].\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```ts\nconst lease = 30;\n```\n",
  "pages/limits.md": "# Limits\n\nThree at once. See [[leases]].\n", "pages/price.md": "---\nrestricted: true\n---\n# Lease price\n\nA lease costs ZEPPELIN.\n",
  "pages/concept/notes.md": "# Notes\n\nA note is kept.\n", "index.md": "# Index\n\n- [[leases]]\n- [[limits]]\n- [[price]]\n- [[notes]]\n",
};
export const ANSWER = JSON.stringify({ operation: "query", answer: "It lasts thirty seconds.", citedPages: ["factory:leases", "factory:made-up"] });
export async function withWeb(run: (x: Web) => Promise<void>, o: { script?: Script; answer?: (i: TurnInput, n: number) => string | Promise<string>; remote?: boolean; roster?: string; pages?: Record<string, string>; /** r44: a stand-in for Zed. With it, places can be opened. */ zed?: string } = {}): Promise<void> {
  const asked: TurnInput[] = [];
  await withActs(async (r) => {
    put(r.wiki, o.pages ?? PAGES); await commitUnitWork(r.wiki, "u", ["pages", "index.md"], "pages");
    const places = o.zed ? new FactoryPlaces(new PlaceService({ hostDir: r.w.host, me: () => "human@ana", zed: () => o.zed! }), "shop", r.w.repo) : undefined;
    let made = knowledgeRoutes({ ...(places ? { places } : {}), f: r.o.f, storeDir: r.w.storeDir, hostDir: r.w.host, configDir: r.w.config, repoPath: r.w.repo, vaults: { factory: r.wiki, workshop: r.shop } });
    const s = await startWebServer({ secret: SECRET, routes: [...made.routes, ...(places ? places.service.routes() : []), ...feedRoutes({ f: r.o.f, storeDir: r.w.storeDir, hostDir: r.w.host, configDir: r.w.config, repoPath: r.w.repo, vaults: { factory: r.wiki, workshop: r.shop } }).routes, { path: "/needs", handle: (_q, a) => { a.writeHead(200, { "content-type": "application/json" }).end("[]"); } }, quietEvents] }), origin = `http://127.0.0.1:${s.port}`;
    r.acts = made.acts;
    const heard = async (a: Response): Promise<Answer> => { const t = await a.text(); let body: unknown = t; try { body = JSON.parse(t); } catch { /* not JSON: as it is */ } return { status: a.status, body, headers: a.headers }; };
    const x: Web = Object.assign(r, {
      origin, asked, get: async (path: string, secret = SECRET) => heard(await fetch(origin + path, { headers: secret ? { "x-kiln-secret": secret } : {} })),
      act: async (command: string, fields: object = {}, headers: Record<string, string> = { "x-kiln-secret": SECRET }) => heard(await fetch(`${origin}/knowledge/act`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ command, ...fields }) })),
      ended: async (id: string) => { for (const end = Date.now() + 15_000; ; await new Promise((w) => setTimeout(w, 25))) { const { body } = await x.get(`/knowledge/question?id=${id}`); if (!["planned", "waiting", "running"].includes(body.state)) return body; if (Date.now() > end) throw new Error(`timed out: ${JSON.stringify(body)}`); } },
    });
    try { await run(x); } finally { await s.stop(); }
  }, { ...(o.remote ? { remote: true } : {}), ...(o.roster ? { roster: o.roster } : {}), script: async (i, n) => { if (i.sources) { asked.push(i); return reply(i, [(await o.answer?.(i, asked.length)) ?? ANSWER]); } return (o.script ?? keeper)(i, n); } });
}
