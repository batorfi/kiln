// r61 T059, T060: a real factory for a new product, whose brief is approved and whose planner answers what the test writes. The page *Foundations* reads and changes it.
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BRIEF_HEADINGS, CHARTER_HEADINGS } from "#director/framing-checks.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { showRecord } from "#durable/record/tools.ts";
import type { CleanCloneApi, LaneApi, TurnInput, TurnResult } from "#durable/types.ts";
import { writeWorkshopConfig } from "#record/config/read.ts";
import { commitAll, gitIn, put } from "../../../scan/tests/support/repo.ts";
import { briefCommand } from "../../src/brief-commands.ts";
import { FoundationService } from "../../src/foundation-service.ts";
import { makeRealRoadmapPort } from "../../src/roadmap-port.ts";

export const ME = "human@anna";
const CONFIG = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url));
const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
export const PRINCIPLES = "### Principle 1\nA loan is never lost.\n*Cited from:* Product brief\n\n### Principle 2\nEvery reminder names its book.\n*Cited from:* Product brief\n", CHARTER = CHARTER_HEADINGS.map((h) => `## ${h}\n\nWhat ${h.toLowerCase()} means here.\n`).join("\n"), DESIGN = "## Foundations\n\nQuiet.\n\n## Tokens\n\nPrimitive, semantic and component.\n\n## Core components\n\nA button.\n\n## Specimen page\n\nAll of them.\n";
export const CHOICES = "## store: Where loans are kept\n- SQLite\n- Files\n\n## screens: What the screens are made with\n- Plain pages\n- A framework\n";
export const ROADMAP = JSON.stringify({ features: [{ title: "Lend a book", readinessNote: "ready", answeredInputs: ["goal"] }, { title: "Remind a member", readinessNote: "ready", answeredInputs: ["goal"] }] });
/** What a played planner answers to what it is asked for. */
export const played = (asked: string): string => (/framing:constitution/.test(asked) ? PRINCIPLES : /framing:charter/.test(asked) ? CHARTER : /framing:design-system/.test(asked) ? DESIGN : /framing:open-choices/.test(asked) ? CHOICES : ROADMAP);
export interface FoundationRoom { f: Factory; s: FoundationService; store: string; repo: string; vault: string; configDir: string; hostDir: string; asked: string[]; answer: (asked: string) => string | Promise<string>; clone: CleanCloneApi; page(): Promise<any>; doc(kind: string): Promise<any>; act(name: string, a?: object): Promise<any>; sure(name: string, a?: object): Promise<any>; settled(): Promise<any>; events(type: string): Promise<any[]>; file(rel: string): string | undefined }
/** `brief`: what the approved brief says about screens, or none is approved. */
export async function foundationRoom(run: (x: FoundationRoom) => Promise<void>, o: { brief?: "true" | "false" | null; files?: Record<string, string>; setup?: object } = {}): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k61-found-")), store = join(dir, "s"), repo = join(dir, "library"), vault = join(dir, "vault"), configDir = join(dir, "kiln.config"), hostDir = join(dir, "host"); for (const d of [repo, vault, hostDir]) mkdirSync(d);
  gitIn(repo, "init", "-q"); put(repo, { "package.json": JSON.stringify({ name: "library", scripts: { build: "node build.js", test: "node --test" } }), "build.js": "", ...o.files }); commitAll(repo, "init"); cpSync(CONFIG, configDir, { recursive: true }); { const p = join(configDir, "tiers.yaml"); writeFileSync(p, readFileSync(p, "utf8").replace("worker: standard\n", "worker: standard\nplanner: standard\n")); }
  writeWorkshopConfig(configDir, { name: "library", owner: "anna", roles: ["operator", "decider", "curator"], keyId: "anna", publicKey: "p", privateKeyPath: "/k.pem" }); if (o.setup) writeFileSync(join(configDir, "setup.yaml"), JSON.stringify(o.setup));
  { const f = await openFactory({ store }); await f.ready; await f.close(); }
  if (o.brief !== null) { const at = join(dir, "brief.md"), log = console.log; writeFileSync(at, BRIEF_HEADINGS.map((h) => `## ${h}\n- ${h} of the library\n`).join("\n")); console.log = () => {}; try { assert.equal(await briefCommand("approve", ["--file", at, "--interface", o.brief ?? "true", "--store", store, "--vault-path", vault, "--config-dir", configDir, "--by", "anna"]), 0); } finally { console.log = log; } }
  const x = { store, repo, vault, configDir, hostDir, asked: [] as string[], answer: played, clone: { async head() { return "none"; }, async run() { return { commit: "none", steps: [] }; } } } as unknown as FoundationRoom;
  x.f = await openFactory({ store, configDir, factoryId: "library", vaultPath: vault, lane: lane(), roadmap: makeRealRoadmapPort(), policy: { resolveModelFor: () => "gemma4:4b" } as never, workers: { async runTurn(i: TurnInput): Promise<TurnResult> { const asked = i.inputs.map((r) => r.ref).join("\n"); x.asked.push(asked); return { kind: "done", result: { label: "planner", results: [await x.answer(asked)] } }; } } }); await x.f.ready;
  x.s = new FoundationService({ f: x.f, storeDir: store, configDir, repoPath: repo, vaultPath: vault, me: () => ME, cleanClone: { head: () => x.clone.head(), run: (n) => x.clone.run(n) } });
  x.page = () => x.s.page(); x.doc = async (kind) => (await x.page()).documents.find((d: any) => d.kind === kind); x.act = (name, a = {}) => x.s.act({ act: name, ...a }); x.sure = async (name, a = {}) => { const first = await x.act(name, a); assert.ok(first.seen && first.digest, "it is said first"); return { said: first.seen, ...(await x.act(name, { ...a, confirmed: first.digest })) }; };
  x.settled = async () => { for (let i = 0; i < 800; i++) { const p = await x.page(); if (p.work?.state !== "working") return p; await new Promise((r) => setTimeout(r, 25)); } throw new Error("it did not end"); };
  x.events = async (type) => (await showRecord(store)).filter((e) => e.type === type); x.file = (rel) => (existsSync(join(repo, rel)) ? readFileSync(join(repo, rel), "utf8") : undefined);
  try { await run(x); } finally { await x.f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
export const write = (at: string, text: string): void => { mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text); };
