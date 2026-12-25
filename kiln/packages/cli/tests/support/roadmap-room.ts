// r61 T032, T036: a real factory with a planner whose answers are written by the test, and the roadmap of it as the page reads and changes it.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { newDraft } from "#contracts/director/draft.ts";
import { commitDraftChecked, commitDraftCreated, seedDraftTarget, writeProposedContent } from "#director/store.ts";
import { sha256Hex } from "#durable/canonical.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult } from "#durable/types.ts";
import { knowledgeAt } from "../../src/knowledge-service.ts";
import { makeRealRoadmapPort } from "../../src/roadmap-port.ts";
import { RoadmapService } from "../../src/roadmap-service.ts";

export const ME = "human@anna";
const CONFIG = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url));
const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
export interface Room { f: Factory; s: RoadmapService; store: string; configDir: string; wiki: string; asked: TurnInput[]; answer: string | (() => string | Promise<string>); page(): Promise<any>; act(name: string, a?: object): Promise<any>; sure(name: string, a?: object): Promise<any>; settled(): Promise<any>; row(name: string, more?: object): Promise<string> }
export async function room(run: (x: Room) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k61-road-")), store = join(dir, "s"), hostDir = join(dir, "host"), configDir = join(dir, "kiln.config"), wiki = join(dir, "wiki"); let k = 0;
  mkdirSync(hostDir); mkdirSync(join(wiki, "pages"), { recursive: true }); mkdirSync(join(dir, "shop", "pages"), { recursive: true }); cpSync(CONFIG, configDir, { recursive: true }); { const p = join(configDir, "tiers.yaml"); writeFileSync(p, readFileSync(p, "utf8").replace("worker: standard\n", "worker: standard\nplanner: standard\n")); }
  const x = { store, configDir, wiki, asked: [] as TurnInput[], answer: "" } as unknown as Room;
  x.f = await openFactory({ store, configDir, factoryId: "billing", lane: lane(), roadmap: makeRealRoadmapPort(), policy: { resolveModelFor: () => "gemma4:4b" } as never, workers: { async runTurn(i): Promise<TurnResult> { if (i.role !== "planner") return { kind: "done", result: { label: i.role!, results: ["fine"] } }; x.asked.push(i); return { kind: "done", result: { label: "planner", results: [typeof x.answer === "string" ? x.answer : await x.answer()] } }; } } }); await x.f.ready;
  x.s = new RoadmapService({ f: x.f, storeDir: store, configDir, repoPath: "/the/repo", me: () => ME, pages: () => knowledgeAt({ vaults: { factory: wiki, workshop: join(dir, "shop") }, hostDir, configDir, repoPath: dir }, store) });
  x.page = () => x.s.page(); x.act = (name, a = {}) => x.s.act({ act: name, ...(["add", "plan", "alternative", "ask", "draft"].includes(name) ? { key: `key-number-${++k}` } : {}), ...a });
  x.sure = async (name, a = {}) => { const key = `key-number-${++k}`, first = await x.act(name, { key, ...a }); assert.ok(first.seen && first.digest, "it is said first"); return { said: first.seen, ...(await x.act(name, { key, ...a, confirmed: first.digest })) }; };
  x.settled = async () => { for (let i = 0; i < 400; i++) { const p = await x.page(); if (p.work?.state !== "working") return p; await new Promise((r) => setTimeout(r, 25)); } throw new Error("the planner was not done"); };
  x.row = async (name, more = {}) => (await x.act("add", { name, ...more })).id;
  try { await run(x); } finally { await x.f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
/** Drafts of the planner for one planned feature, checked and without a problem, as a shaping session leaves them. */
export async function drafts(x: Room, rowId: string, many: number): Promise<string[]> {
  const target = `roadmap-row:${rowId}`, was = JSON.stringify({ short: "Card payments", deps: [], pinned: false, origin: "person" }), out: string[] = []; await seedDraftTarget(x.f.commands, target, was); const { ref, digest } = await writeProposedContent(x.f.commands, JSON.stringify({ short: "Pay by card", deps: [] }));
  for (let n = 1; n <= many; n++) { const d = newDraft({ kind: "roadmap-proposal", unit: String(n), tier: "strongest", choices: [{ reason: "Shorter names are read." }], proposals: [{ proposalId: "p", targetRef: target, originalDigest: sha256Hex(was), proposedRef: ref, proposedDigest: digest, reason: "Say what the customer does.", decision: "pending" }] }); d.proposals[0]!.proposalId = `${d.draftId}:0`; await commitDraftCreated(x.f.commands, d); await commitDraftChecked(x.f.commands, d, { result: "pass", faults: [] }); out.push(d.draftId); }
  return out;
}
