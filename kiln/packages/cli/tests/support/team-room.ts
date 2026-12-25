// r61 T053: two people with a workshop each and one shared repository. Anna uses the browser, Ben the terminal or the browser. The keys go to a folder of this test and never to a person's own.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { workshopDoor } from "../../src/front-door.ts";
import type { Asked } from "./workshop-room.ts";
import { kiln } from "./kiln.ts";

export interface Side { name: string; hostDir: string; configDir: string; repo: string; /** The events of this workshop. */ log(): { type: string; actor: string; subject: string; data: any }[]; /** `kiln team …` as this person. */ team(...args: string[]): Promise<string>; no(...args: string[]): Promise<string>; roster(...args: string[]): Promise<{ code: number | null; stdout: string; stderr: string }>; web: Asked }
export interface Team { dir: string; env: Record<string, string>; remote: string; ann: Side; ben: Side }
const ENV = ["HOME", "GIT_AUTHOR_NAME", "GIT_AUTHOR_EMAIL", "GIT_COMMITTER_NAME", "GIT_COMMITTER_EMAIL", "GIT_CONFIG_GLOBAL"] as const;
/** `outside`: only programs that are started get the keys' folder and the name for git, so that a second room can stand beside it in this process. */
export async function teamRoom(run: (t: Team) => Promise<void>, o: { outside?: boolean } = {}): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k61-team-"))), was = Object.fromEntries(ENV.map((k) => [k, process.env[k]])), home = join(dir, "home"); mkdirSync(home); writeFileSync(join(home, ".gitconfig"), "");
  const mine: Record<string, string> = { HOME: home, GIT_AUTHOR_NAME: "T", GIT_AUTHOR_EMAIL: "t@test", GIT_COMMITTER_NAME: "T", GIT_COMMITTER_EMAIL: "t@test", GIT_CONFIG_GLOBAL: join(home, ".gitconfig") }; if (!o.outside) Object.assign(process.env, mine); const close: (() => Promise<void>)[] = [];
  const side = async (name: string): Promise<Side> => {
    const hostDir = join(dir, name, "host"), configDir = join(dir, name, "kiln.config"); mkdirSync(hostDir, { recursive: true }); mkdirSync(configDir, { recursive: true }); writeFileSync(join(configDir, "workshop.yaml"), `name: The workshop of ${name}\nowner: ${name}\nroles:\n  - decider\n`);
    const door = await workshopDoor(hostDir, configDir, 0); close.push(() => door.close()); const at = ["--host-dir", hostDir, "--config-dir", configDir];
    const call = async (path: string, init: object = {}): Promise<{ status: number; body: any }> => { const r = await fetch(`http://127.0.0.1:${door.port}/api${path}`, { ...init, headers: { "x-kiln-secret": door.secret, "content-type": "application/json" } }); return { status: r.status, body: await r.json() }; };
    const web: Asked = { door, get: (p) => call(p), post: (p, b) => call(p, { method: "POST", body: JSON.stringify(b) }), sure: async (p, b) => { const x = await web.post(p, b); assert.equal(x.status, 200, JSON.stringify(x.body)); assert.ok(x.body.seen && x.body.digest, `it is said first: ${JSON.stringify(x.body)}`); const y = await web.post(p, { ...b, confirmed: x.body.digest }); assert.equal(y.status, 200, JSON.stringify(y.body)); return { said: x.body.seen, body: y.body }; } };
    const by = (args: string[]): string[] => (args[0] === "trust" && args.length === 1 ? [] : ["--by", `human@${name}`]);
    return { name, hostDir, configDir, repo: join(hostDir, "team-space"), web, log: () => { try { return readFileSync(join(hostDir, "events.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } },
      team: async (...args) => { const r = await kiln(["team", ...args, ...by(args), ...at], mine); assert.equal(r.code, 0, `kiln team ${args.join(" ")}: ${r.stdout}${r.stderr}`); return r.stdout + r.stderr; }, no: async (...args) => { const r = await kiln(["team", ...args, ...by(args), ...at], mine); assert.notEqual(r.code, 0, r.stdout); return r.stdout + r.stderr; },
      roster: (...args) => kiln(["roster", ...args, ...(args[0] === "show" ? [] : ["--by", `human@${name}`]), "--config-dir", configDir, ...(args[0] === "show" ? [] : ["--host-dir", hostDir])], mine) };
  };
  try { const [ann, ben] = [await side("anna"), await side("ben")]; await run({ dir, env: mine, remote: join(dir, "shared.git"), ann, ben }); }
  finally { for (const c of close) await c(); if (!o.outside) for (const k of ENV) if (was[k] === undefined) delete process.env[k]; else process.env[k] = was[k]; rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
const act = "/team/act";
export const does = async (s: Side, body: object): Promise<any> => { const r = await s.web.post(act, body); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.ok(!("seen" in r.body), "it asks nothing"); return r.body; };
export const sure = async (s: Side, body: object): Promise<any> => { const r = await s.web.sure(act, body); return { ...r.body, said: r.said }; };
export const refused = async (s: Side, body: object, status: number, words: RegExp): Promise<any> => { const r = await s.web.post(act, body); assert.equal(r.status, status, JSON.stringify(r.body)); assert.match(r.body.error, words); return r.body; };
export const page = async (s: Side): Promise<any> => { const r = await s.web.get("/team"); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
/** Anna founds it, Ben joins, and Ben decides too: all in the browser. */
export async function both(t: Team): Promise<void> {
  await sure(t.ann, { act: "found", name: "anna", folder: t.remote }); await sure(t.ben, { act: "join", name: "ben", address: t.remote }); await does(t.ben, { act: "trust", code: (await page(t.ben)).says.code });
  await does(t.ann, { act: "fetch" }); await sure(t.ann, { act: "propose", what: "admit", member: "ben" }); await sure(t.ann, { act: "publish" }); await does(t.ben, { act: "fetch" });
}
