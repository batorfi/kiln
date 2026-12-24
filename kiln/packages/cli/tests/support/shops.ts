// r60 stage 3: two workshops with a factory each, one team repository between them, and nothing else shared.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { startWebServer } from "#server/http.ts";
import { conceptRoutes } from "../../src/concept-routes.ts";
import { staticFileRoutes } from "../../src/gate-commands.ts";
import { json, kiln, type Ran } from "./kiln.ts";
import { makeWorld, openResearch, reply, type World } from "./research.ts";

export interface Shop { w: World; name: string; vault: string; space: string; team(...a: string[]): Promise<string>; run(...a: string[]): Promise<Ran>; ok(...a: string[]): Promise<string>; data(...a: string[]): Promise<any>; approve(name: string, text: string, ...more: string[]): Promise<Ran>; revise(name: string, change: (t: string) => string): Promise<Ran>; close(): void }
export function shop(name: string): Shop {
  const w = makeWorld(), vault = join(w.root, "wiki");
  writeFileSync(join(w.config, "workshop.yaml"), `name: ${name}\nowner: ${name}\nroles: [operator, decider, curator]\n`);
  const env = { HOME: join(w.root, "home"), GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: `${name}@test`, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: `${name}@test` };
  const said = (r: Ran, a: string[]): string => { assert.equal(r.code, 0, `${name}: ${a.join(" ")}\n${r.stdout}${r.stderr}`); return r.stdout + r.stderr; };
  const run = (...a: string[]) => kiln(["concept", ...a, "--store", w.storeDir, "--vault-path", vault, "--host-dir", w.host, "--config-dir", w.config, "--by", name], env);
  const data = async (...a: string[]) => { const r = await run(...a, "--json"); assert.ok(r.stdout.trim() !== "", `${a.join(" ")}\n${r.stderr}`); return json(r); };
  const approve = async (c: string, ...more: string[]) => run("approve", c, "--digest", (await data("check", c)).digest, ...more);
  return {
    w, name, vault, space: join(w.host, "team-space"), run, data, close: () => w.remove(),
    ok: async (...a) => said(await run(...a), a),
    team: async (...a) => said(await kiln(["team", ...a, "--host-dir", w.host, "--config-dir", w.config, "--by", `human@${name}`], env), a),
    approve: async (c, text, ...more) => { const file = join(w.root, `${c}.md`); writeFileSync(file, text); await data("start", c, "--from", file); return approve(c, ...more); },
    revise: async (c, change) => { const { path } = await data("start", c); writeFileSync(path, change(readFileSync(path, "utf8"))); return approve(c); },
  };
}
export const page = (title: string, text: string): string => `# ${title}\n\n## What it is\n\n${text}\n\n**In one sentence:** ${title}.\n`;
export const codeIn = (text: string): string => /kiln team trust confirm (\S+)/.exec(text)![1];
export async function withShops(run: (t: { ann: Shop; ben: Shop; remote: string }) => Promise<void>): Promise<void> {
  const [ann, ben] = [shop("ann"), shop("ben")];
  try {
    await ann.team("init", "--member", "ann");
    const remote = join(ann.w.host, "team-space.git");
    await ben.team("trust", "confirm", codeIn(await ben.team("join", remote, "--member", "ben")));
    await ann.team("subscribe"); await ann.team("members", "admit", "ben"); await ann.team("publish"); await ben.team("subscribe");
    const done = await ann.approve("capture", page("Capture", "A note is kept for thirty days."));
    assert.equal(done.code, 0, done.stdout + done.stderr);
    await run({ ann, ben, remote });
  } finally { ann.close(); ben.close(); }
}
export const shared = async (t: { ann: Shop; ben: Shop }): Promise<void> => { await t.ann.ok("team", "share", "capture", "--yes"); await t.ann.ok("team", "use"); await t.ben.ok("team", "use"); };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
export interface Web { origin: string; get(path: string): Promise<{ status: number; body: Any }>; act(command: string, name?: string, more?: { words?: string[]; options?: Any; read?: string }): Promise<{ status: number; body: Any }>; team(words: string[], options?: Any): Promise<{ status: number; body: Any }> }
/** The Concepts screen of one workshop, in this process as its owner has it, with a played model. */
export async function withScreen(s: Shop, run: (x: Web) => Promise<void>, script: (i: TurnInput) => Promise<TurnResult> = (i) => reply(i, ['{"say": "Good."}'])): Promise<void> {
  for (const k of ["AUTHOR", "COMMITTER"]) { process.env[`GIT_${k}_NAME`] = s.name; process.env[`GIT_${k}_EMAIL`] = `${s.name}@test`; }
  const home = process.env.HOME; process.env.HOME = join(s.w.root, "home"); // its member key is there
  const o = await openResearch(s.w, script), web = await startWebServer({ secret: "test-secret", routes: [...conceptRoutes({ storeDir: s.w.storeDir, hostDir: s.w.host, configDir: s.w.config }), { path: "/needs", handle: (_q, r) => { r.writeHead(200, { "content-type": "application/json" }).end("[]"); } }, ...staticFileRoutes()] });
  const origin = `http://127.0.0.1:${web.port}`, told = async (r: Response) => ({ status: r.status, body: await r.json() });
  const act: Web["act"] = async (command, name, more = {}) => told(await fetch(`${origin}/concepts/act`, { method: "POST", headers: { "x-kiln-secret": "test-secret", "content-type": "application/json" }, body: JSON.stringify({ command, name, ...more }) }));
  try { await run({ origin, act, team: (words, options = {}) => act("team", "", { words, options }), get: async (path) => told(await fetch(`${origin}${path}`, { headers: { cookie: "kiln_secret=test-secret" } })) }); } finally { process.env.HOME = home; await web.stop(); await o.close(); }
}
