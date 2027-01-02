// r61 T056 to T058: setup on an empty home of its own, behind the real front door. The machine, the list of models, the download and the try of a model are played. Everything else is what `kiln init` does: the settings, the key, the factory and its worktree.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSetupState, writeSetupState } from "#record/config/read.ts";
import type { Route } from "#server/http.ts";
import { openDoor, type Door } from "#server/door/door.ts";
import type { Known } from "#server/door/factories.ts";
import type { Check, MachineReport } from "#server/setup/machine.ts";
import { ensureOllamaProvider, registerRemoteProvider, writeModelBindings, type Binding, type CheckedModel, type Installed } from "#server/setup/models.ts";
import { commitAll, gitIn, put } from "../../../scan/tests/support/repo.ts";
import { pageFiles } from "../../src/front-door.ts";
import { Machine } from "../../src/machine-look.ts";
import type { OwnerState, Runs } from "../../src/setup-owner.ts";
import { SetupService } from "../../src/setup-service.ts";
import { runStep } from "../../src/setup-steps.ts";

const check = (name: Check["name"], status: Check["status"], detail: string): Check => ({ name, status, detail }) as Check;
export const REPORT: MachineReport = { checks: [check("hardware", "pass", "64.0 GB, 16 cores"), check("ollama", "pass", "ollama version is 0.31.2"), check("git", "pass", "git version 2.52.0"), check("node", "pass", "v26.4.0"), check("specify", "pass", "specify 0.12.11"), check("network", "pass", "reachable"), check("gh", "info", "gh is not installed"), check("ollama-cloud-off", "pass", "none")], recommendation: { memoryBudgetGB: 48, perStoreDiskGB: 20 } as MachineReport["recommendation"] };
export const FILES = { "README.md": "# Library\n\nLends books to its members.\n", "docs/adr/0001-files.md": "# Loans are kept in files\n\nNobody runs a database here.\n", "package.json": '{"name":"library"}\n', "src/lend.js": "export const lend = (book) => book;\n", ".specify/memory/constitution.md": "# Constitution\n\n### Principle 1\nA loan is never lost.\n", ".specify/init-options.json": '{"speckit_version":"0.12.11","integration":"pi"}\n' };
const tried = (id: string, more: Partial<CheckedModel> = {}): CheckedModel => ({ id, provider: "ollama-local", family: id.split(":")[0]!, version: "1", capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 32768, checkedAt: "2026-12-26T00:00:00Z", checkedVersion: "1" } as unknown as CheckedModel["capabilities"], ...more });
/** Notes what it is asked for, and runs nothing. */
export class NotedOwner implements Runs { state: OwnerState = { state: "none" }; readonly done: string[] = []; now(): OwnerState { return this.state; } start(store: string): void { this.done.push(`start ${store}`); this.state = { state: "runs" }; } async stop(): Promise<void> { this.done.push("stop"); this.state = { state: "none" }; } }
export interface SetupRoom {
  root: string; home: string; hostDir: string; configDir: string; repo: string; s: SetupService; door: Door; owner: NotedOwner; report: MachineReport; installed: Installed[]; env: Record<string, string | undefined>; factories: Known[]; behind: { port: number; secret: string } | null; pulls: { id: string; part(n: number): void; end(fault: string | null): void; stopped: boolean }[];
  /** Which models do not answer, and why. */ bad: Record<string, string>;
  page(): Promise<any>; act(name: string, a?: object): Promise<any>; sure(name: string, a?: object): Promise<any>; no(name: string, a: object, says: RegExp, status?: number): Promise<void>; settled(): Promise<any>; setup(): any; file(rel: string): string | undefined; to(step: "models" | "storage" | "factory" | "knowledge"): Promise<void>;
}
export async function setupRoom(run: (x: SetupRoom) => Promise<void>, o: { owner?: (x: SetupRoom) => Runs; /** What the door answers besides setup. */ more?: (x: SetupRoom) => Route[]; files?: Record<string, string> } = {}): Promise<void> {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "k61-setup-"))), home = join(root, "home"), was = process.env.HOME, hostDir = join(root, "host"), configDir = join(root, "kiln.config"), repo = join(root, "library"); for (const d of [home, hostDir, repo]) mkdirSync(d);
  writeFileSync(join(home, ".gitconfig"), "[user]\n\tname = Test\n\temail = test@example.com\n"); process.env.HOME = home; gitIn(repo, "init", "-q"); put(repo, o.files ?? FILES); commitAll(repo, "first");
  const x = { root, home, hostDir, configDir, repo, owner: new NotedOwner(), report: REPORT, installed: [{ id: "gemma4:12b", bytes: 7.6e9 }, { id: "gemma4:31b", bytes: 19.9e9 }], env: {}, factories: [], behind: null, pulls: [], bad: {} } as unknown as SetupRoom;
  const door = await openDoor({ dir: hostDir, hostDir, me: () => "human@anna", alone: false, factories: () => x.factories, files: pageFiles(), started: "kiln init", memory: () => ({ used: 4, total: 64 }), workshop: ({ look }) => {
    const machine = new Machine(look, async () => x.report);
    x.s = new SetupService({ hostDir, configDir, me: () => "human@anna", changed: look, machine, owner: o.owner ? o.owner(x) : x.owner, factories: () => x.factories.map((f) => ({ id: f.id, store: f.store, behind: x.behind ?? door?.factories.behind(f.id) ?? null })), tools: {
      installed: async () => x.installed, credit: async () => ({ account: 12.5, key: null, left: 12.5 }), free: () => 412e9, get env() { return x.env; },
      download: (id, on) => { const p = { id, part: on.part, end: on.end, stopped: false }; x.pulls.push(p); return { stop: () => { p.stopped = true; } }; },
      step: async (dir, name, state, flags = {}, more = {}) => { // only the try of a model is played
        if (name !== "models") return runStep(dir, name, state, flags, more); const away = flags["remote-model-id"], judge = away ?? more.chosen!.judge!, worker = more.chosen!.worker!; for (const id of [judge, worker]) if (x.bad[id]) throw new Error(`${id} cannot be used: ${x.bad[id]}`);
        ensureOllamaProvider(dir); if (away) registerRemoteProvider(dir, { name: flags["remote-provider-name"]!, type: "openrouter", credentials: flags["remote-credentials"]!, dataHandling: { training: false, retentionDays: Number(flags["remote-data-retention-days"]), region: flags["remote-data-region"]! } });
        const checked = [away ? tried(judge, { provider: "openrouter", pinning: { providers: [{ name: "openrouter", modelId: away, only: flags["remote-hosts"]!.split(",") }], allowFallbacks: false, dataCollection: "deny", zdr: true, requireParameters: true, cost: { input: 1, output: 2, cached: 0 } } as never }) : tried(judge), ...(worker === judge ? [] : [tried(worker)])], bindings: Binding[] = [{ role: "judge", modelId: judge, tier: "strongest" }, { role: "worker", modelId: worker, tier: worker === judge ? "strongest" : "standard" }];
        writeModelBindings(dir, checked, bindings); state.steps.models = { status: "done", choices: { bindings, checked, refused: [] } }; writeSetupState(dir, state);
      },
    } }); return [...x.s.routes(), ...(o.more?.(x) ?? [])];
  } }); x.door = door;
  const call = async (path: string, init: object = {}): Promise<{ status: number; body: any }> => { const r = await fetch(`http://127.0.0.1:${door.port}/api${path}`, { ...init, headers: { "x-kiln-secret": door.secret, "content-type": "application/json" } }); return { status: r.status, body: await r.json() }; }, post = (name: string, a: object) => call("/setup/act", { method: "POST", body: JSON.stringify({ act: name, ...a }) });
  x.page = async () => { const r = await call("/setup"); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; }; x.act = async (name, a = {}) => { const r = await post(name, a); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
  x.sure = async (name, a = {}) => { const first = await x.act(name, a); assert.ok(first.seen && first.digest, `it is said first: ${JSON.stringify(first)}`); return { said: first.seen, ...(await x.act(name, { ...a, confirmed: first.digest })) }; };
  x.no = async (name, a, says, status) => { const r = await post(name, a); assert.ok(r.status >= 400, `refused: ${JSON.stringify(r.body)}`); if (status) assert.equal(r.status, status, JSON.stringify(r.body)); assert.match(r.body.error, says); };
  x.settled = async () => { for (let i = 0; i < 1200; i++) { const p = await x.page(); if (p.work?.state !== "working" && p.machine.checks) return p; await new Promise((r) => setTimeout(r, 25)); } throw new Error("it did not end"); };
  x.setup = () => readSetupState(configDir); x.file = (rel) => (existsSync(join(configDir, rel)) ? readFileSync(join(configDir, rel), "utf8") : undefined);
  x.to = async (step) => { await x.settled(); await x.act("machine"); if (step === "models") return; await x.act("models", { judge: "gemma4:31b", worker: "gemma4:12b" }); assert.equal((await x.settled()).work.state, "done"); if (step === "storage") return; await x.act("storage", { name: "Anna's workshop", owner: "Anna" }); if (step === "factory") return; await x.sure("factory", { from: "here", where: repo, name: "" }); const p = await x.settled(); assert.equal(p.work.state, "done", p.work.say); };
  try { await run(x); } finally { x.s.end(); await door.close(); process.env.HOME = was; rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}
