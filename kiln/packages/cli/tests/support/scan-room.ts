// r61 T061, T062: a real factory with a small repository, and a model whose descriptions are written by the test. The page *Code* reads and starts its scan.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult } from "#durable/types.ts";
import { scanKind } from "#scan/task.ts";
import { CODEBASE_UNDERSTANDING_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import { commitAll, gitIn, put, type Files } from "../../../scan/tests/support/repo.ts";
import { ScanService, type Stops } from "../../src/scan-service.ts";

export const ME = "human@anna";
const CONFIG = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url));
const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
export const SHOP: Files = {
  "package.json": JSON.stringify({ name: "library", scripts: { test: "node --test", build: "node build.js" } }), "README.md": "# Library\n\nBooks are lent and come back. Members are reminded.\n",
  "src/loans/index.js": 'import { find } from "../members/index.js";\nexport const lend = (book, id) => ({ book, to: find(id) });\n', "src/members/index.js": "export const find = (id) => ({ id });\n", "src/mail/index.js": 'import { find } from "../members/index.js";\nexport const remind = (id) => find(id);\n',
};
export const described = (module: string): string => `# ${module}\n\nIt keeps the ${module}.\n\n## Open questions\n\n- Who looks after the ${module}?\n`;
export interface ScanRoom { f: Factory; s: ScanService; store: string; repo: string; vault: string; configDir: string; asked: TurnInput[]; stops: Stops; answer: (i: TurnInput, module: string) => string | Promise<string>; page(): Promise<any>; act(name: string, a?: object): Promise<any>; sure(name: string, a?: object): Promise<any>; settled(): Promise<any>; change(files: Files): string }
export async function scanRoom(run: (x: ScanRoom) => Promise<void>, files: Files = SHOP): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k61-scan-")), store = join(dir, "s"), repo = join(dir, "library"), vault = join(dir, "vault"), configDir = join(dir, "kiln.config"), stops: Stops = { now: false };
  mkdirSync(repo); gitIn(repo, "init", "-q"); put(repo, files); commitAll(repo, "init"); cpSync(CONFIG, configDir, { recursive: true }); writeFileSync(join(configDir, "agents", "codebase-understanding.md"), CODEBASE_UNDERSTANDING_ROLE_TEMPLATE); { const p = join(configDir, "tiers.yaml"); writeFileSync(p, `codebase-understanding: standard\n${readFileSync(p, "utf8")}`); }
  const x = { store, repo, vault, configDir, stops, asked: [] as TurnInput[], answer: (_i: TurnInput, m: string) => described(m) } as unknown as ScanRoom;
  x.f = await openFactory({ store, configDir, factoryId: "library", vaultPath: vault, lane: lane(), tasks: (s) => [scanKind(s, () => stops.now)], policy: { resolveModelFor: () => "gemma4:4b" } as never, workers: { async runTurn(i): Promise<TurnResult> { x.asked.push(i); const m = /module: (\S+)/.exec((i.inputs ?? []).map((r) => r.ref).join("\n"))?.[1] ?? "?"; return { kind: "done", result: { label: i.role!, results: [await x.answer(i, m)] } }; } } }); await x.f.ready;
  x.s = new ScanService({ f: x.f, storeDir: store, configDir, repoPath: repo, vaultPath: vault, me: () => ME, stops });
  x.page = () => x.s.page(); x.act = (name, a = {}) => x.s.act({ act: name, ...a }); x.sure = async (name, a = {}) => { const first = await x.act(name, a); return { said: first.seen, ...(await x.act(name, { ...a, confirmed: first.digest })) }; };
  x.settled = async () => { for (let i = 0; i < 800; i++) { const p = await x.page(); if (!p.running) return p; await new Promise((r) => setTimeout(r, 25)); } throw new Error("the scan did not end"); }; x.change = (f) => { put(repo, f); return commitAll(repo); };
  try { await run(x); } finally { await x.f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
