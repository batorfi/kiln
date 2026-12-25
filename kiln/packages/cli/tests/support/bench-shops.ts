// r35 T046: two workshops of one team, each with a running factory and a clone of the same product, whose server is a folder.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BenchStore } from "#bench/store.ts";
import { runGit } from "../../../bench/tests/support/spike.ts";
import { kiln, type Ran } from "./kiln.ts";
import { openResearch, reply } from "./research.ts";
import { withShops, type Shop } from "./shops.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
export interface Bench { s: Shop; repo: string; store: BenchStore; run(...a: string[]): Promise<Ran & { text: string }>; ok(...a: string[]): Promise<string>; no(why: RegExp, ...a: string[]): Promise<string>; data(...a: string[]): Promise<Any>; page(name: string, text: string): void; /** A note of theirs. */ note(text: string): Promise<string> }
export interface Two { ann: Bench; ben: Bench; /** The server of the product, a bare repository. */ product: string; /** The server of the team space. */ remote: string }

const FACTORY = new Set(["candidate", "ask", "start", "take", "conclude", "report"]);
export async function twoBenches(go: (t: Two) => Promise<void>): Promise<void> {
  await withShops(async (t) => {
    const product = join(t.ann.w.root, "product.git"), opened: { close(): Promise<void> }[] = [], stores: BenchStore[] = [];
    runGit(t.ann.w.root, "clone", "-q", "--bare", t.ann.w.repo, product);
    for (const s of [t.ann, t.ben]) { runGit(s.w.repo, "remote", "add", "origin", product); runGit(s.w.repo, "fetch", "-q", "origin"); runGit(s.w.repo, "reset", "-q", "origin/HEAD".replace("HEAD", runGit(s.w.repo, "branch", "--show-current"))); }
    const bench = async (s: Shop): Promise<Bench> => {
      opened.push(await openResearch(s.w, (i) => reply(i, ["no form"])));
      const store = new BenchStore(s.w.host); stores.push(store);
      const env = { HOME: join(s.w.root, "home"), GIT_AUTHOR_NAME: s.name, GIT_AUTHOR_EMAIL: `${s.name}@test`, GIT_COMMITTER_NAME: s.name, GIT_COMMITTER_EMAIL: `${s.name}@test` };
      const run: Bench["run"] = async (...a) => {
        const cut = a.indexOf("--"), more = ["--host-dir", s.w.host, "--config-dir", s.w.config, "--by", s.name, ...(FACTORY.has(a[0]!) || FACTORY.has(a[1]!) ? ["--store", s.w.storeDir] : [])];
        const r = await kiln(cut < 0 ? [...a, ...more] : [...a.slice(0, cut), ...more, ...a.slice(cut)], env);
        return { ...r, text: r.stdout + r.stderr };
      };
      const ok: Bench["ok"] = async (...a) => { const r = await run(...a); assert.equal(r.code, 0, `${s.name}: ${a.join(" ")}\n${r.text}`); return r.text; };
      const data: Bench["data"] = async (...a) => { const cut = a.indexOf("--"), all = cut < 0 ? [...a, "--json"] : [...a.slice(0, cut), "--json", ...a.slice(cut)]; return JSON.parse((await ok(...all)).trim().split("\n").at(-1)!); };
      return {
        s, repo: s.w.repo, store, run, ok, data,
        no: async (why, ...a) => { const r = await run(...a); assert.equal(r.code, 1, `${a.join(" ")}\n${r.text}`); assert.match(r.text, why); return r.text; },
        page: (name, text) => { const at = join(s.w.root, "wiki", "pages", `${name}.md`); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text); },
        note: async (text) => /n-[0-9a-f]{10}/.exec(await ok("note", "add", "--text", text))![0],
      };
    };
    try { await go({ ann: await bench(t.ann), ben: await bench(t.ben), product, remote: t.remote }); } finally { for (const s of stores) s.close(); for (const o of opened) await o.close(); }
  });
}
/** Every word that a repository ever held, in any commit, message, name or file. */
export const everSaid = (repo: string): string => runGit(repo, "log", "--all", "-p", "-m", "--text", "--format=%H%n%B");
