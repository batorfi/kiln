// r56: a running factory with a stand-in keeper, and the acts of the screen beside the same acts in the terminal.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { Hooks } from "#durable/hooks.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { ensureVault } from "#knowledge/vault.ts";
import { KnowledgeActs, type Work } from "../../src/knowledge-acts.ts";
import { openKnowledge } from "../../src/knowledge-service.ts";
import { makeWikiPort } from "../../src/wiki-port.ts";
import { kiln, type Ran } from "./kiln.ts";
import { makeWorld, MODEL, openResearch, type World } from "./research.ts";

export const ROSTER = "name: w\nowner: human@ana\nroster:\n  - person: human@ana\n    roles: [Decider, Curator]\n  - person: human@ben\n    roles: [Observer]\n";
export interface Event { type: string; actor: string; subject: string; data: Record<string, unknown> }
export interface ActRig { w: World; wiki: string; shop: string; acts: KnowledgeActs; o: Awaited<ReturnType<typeof openResearch>>; sent: TurnInput[]; run(...a: string[]): Promise<Ran>; events(type?: string): Promise<Event[]>; done(id: string): Promise<Work>; again(): Promise<void> }
export type Script = (i: TurnInput, n: number) => TurnResult | Promise<TurnResult>;
export const said = (o: unknown): TurnResult => ({ kind: "done", result: { label: "x", results: [JSON.stringify(o)] } });
/** Writes one page about the source it was given, and a line in the index, as a keeper does. */
export const keeper: Script = (i) => {
  if (i.role !== "keeper") return said({ findings: [] });
  const source = /raw\/([\w/-]+)\.md/.exec(JSON.stringify(i))![1], name = `about-${source.replaceAll("/", "-")}`, p = join(i.workspace, "pages", `${name}.md`);
  mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, `# About ${source}\n\nWhat it says. [[${source.split("/").pop()}]]\n`);
  const index = join(i.workspace, "index.md"); if (!readFileSync(index, "utf8").includes(`[[${name}]]`)) writeFileSync(index, `${readFileSync(index, "utf8")}- [[${name}]]\n`);
  return said({ operation: "ingest", pagesWritten: [`pages/${name}.md`, "index.md"], summary: `ingest: ${source}`, contradictions: [] });
};
export async function withActs(run: (r: ActRig) => Promise<void>, o: { script?: Script; remote?: boolean; roster?: string; hooks?: Hooks } = {}): Promise<void> {
  const w = makeWorld(), wiki = join(w.root, "wiki"), shop = join(w.root, "shop"), sent: TurnInput[] = [];
  if (o.remote) writeFileSync(join(w.config, "providers", "local.yaml"), "id: local\nlocality: remote\nkind: openrouter\n");
  writeFileSync(join(w.config, "workshop.yaml"), o.roster ?? ROSTER); await ensureVault(wiki); await ensureVault(shop);
  const open = () => openResearch(w, async (i) => { sent.push(i); return (o.script ?? keeper)(i, sent.length); }, o.hooks, makeWikiPort(undefined, w.host));
  const acts = (x: Awaited<ReturnType<typeof open>>): KnowledgeActs => new KnowledgeActs({ f: x.f, store: w.storeDir, hostDir: w.host, vaults: { factory: wiki, workshop: shop }, ctx: () => openKnowledge({ store: w.storeDir, configDir: w.config, hostDir: w.host, vaultPath: wiki }), modelOf: () => ({ model: MODEL, locality: o.remote ? "remote" : "local" }) });
  let x = await open();
  const r: ActRig = {
    w, wiki, shop, sent, o: x, acts: acts(x), run: (...a) => kiln([...a]),
    events: async (type) => ((await withReader(w.storeDir, (s) => collect(readRecord(fromReader(s))))) as unknown as Event[]).filter((e) => type === undefined || e.type === type),
    done: async (id) => { for (const end = Date.now() + 15_000; ; await new Promise((s) => setTimeout(s, 25))) { const it = (await r.acts.work()).find((k) => k.id === id); if (it && (it.state === "done" || it.state === "failed")) return it; if (Date.now() > end) throw new Error(`timed out: ${JSON.stringify(it)}`); } },
    again: async () => { await x.close(); x = await open(); r.o = x; r.acts = acts(x); },
  };
  try { await run(r); } finally { await x.close(); w.remove(); }
}
export const git = (cwd: string, ...a: string[]): string => execFileSync("git", a, { cwd, encoding: "utf8" });
/** Every committed file with its text, and nothing that waits on disk. */
export const filesOf = (vault: string): Record<string, string> => { if (git(vault, "status", "--porcelain") !== "") throw new Error(`not committed: ${git(vault, "status", "--porcelain")}`); return Object.fromEntries(git(vault, "ls-files").trim().split("\n").map((p) => [p, git(vault, "show", `HEAD:${p}`)])); };
/** The record without what is another number on every run. */
export const shape = (events: Event[]): string[] => events.filter((e) => e.type.startsWith("wiki.")).map((e) => JSON.stringify([e.type, e.actor, Object.fromEntries(Object.entries(e.data).filter(([k]) => !["commit", "id", "findingId", "finding"].includes(k)))]).replace(/[0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{40}/g, "#"));
