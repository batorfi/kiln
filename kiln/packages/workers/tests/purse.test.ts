// r63 T010 (FR-050): what is reserved before a request to a model elsewhere, what is settled after it, and what is never sent. The connection is played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers, mostUsd, priceKnown, PriceUnknownError, SpendStoppedError } from "#workers/conversation.ts";

const root = mkdtempSync(join(tmpdir(), "k63-purse-")), config = join(root, "config"), FAR = "judge-remote-strongest", HERE = "gemma4:4b";
cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid-remote-judge", import.meta.url)), config, { recursive: true });
writeFileSync(join(config, "agents/keeper.md"), "---\nrole: keeper\nkind: keeper\ntools: [read-file]\njudges_gate: null\nversion: 1\n---\nYou keep.\n");
writeFileSync(join(config, "tiers.yaml"), `${readFileSync(join(config, "tiers.yaml"), "utf8")}keeper: standard\n`);
writeFileSync(join(config, "factories/f.yaml"), `profile: hybrid\negress:\n  rules:\n${["diff", "spec", "design", "source"].map((c) => `    - { category: ${c}, locality: remote, allow: true }\n`).join("")}`);
const ROUTED = "routed";
writeFileSync(join(config, "providers/openrouter.yaml"), "type: openrouter\nresidency: managed-by-kiln\nlocality: remote\ncredentials: env:NO_KEY\ndata_handling: { training: false, retention_days: 30, region: eu }\n");
writeFileSync(join(config, "models.yaml"), `${readFileSync(join(config, "models.yaml"), "utf8")}- id: ${ROUTED}\n  providers:\n    - { name: openrouter, modelId: a/b, only: [c] }\n  family: other\n  version: "1"\n  tier: standard\n  allowFallbacks: false\n  dataCollection: deny\n  zdr: true\n  requireParameters: true\n  cost: { input: 0.000003, output: 0.000015, cached: 0 }\n  capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 200000, checkedAt: "2026-12-01T10:00:00.000Z", checkedVersion: "1" }\n`);
loadConfigRoster(config, v2.roster);
process.on("exit", () => rmSync(root, { recursive: true, force: true }));

type Reply = { stopReason?: string; errorMessage?: string; total?: number } | Error;
async function ask(model: string, reply: Reply, allow = true): Promise<{ error?: Error; reserved: number[]; settled: number[]; sent: (number | undefined)[]; cost?: { input: number; output: number } }> {
  const out = { reserved: [] as number[], settled: [] as number[], sent: [] as (number | undefined)[] } as Awaited<ReturnType<typeof ask>>;
  const w = createWorkers({ kilnProvider: { requestThroughLane: (r: any) => r.call() }, complete: async (m: any, _c: any, o: any) => {
    out.sent.push(o.maxTokens); out.cost = m.cost; if (reply instanceof Error) throw reply;
    return { role: "assistant", content: [{ type: "text", text: "ok" }], api: m.api, provider: m.provider, model: m.id, usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: reply.total ?? 0 } }, stopReason: reply.stopReason ?? "stop", ...(reply.errorMessage ? { errorMessage: reply.errorMessage } : {}), timestamp: 1 };
  } } as never);
  try { await w.runTurn({ unit: 1, role: "keeper", model, workspace: root, inputs: [], checkpoint: { phase: "work", done: 0, results: [] }, signal: new AbortController().signal, factoryId: "f", purse: { reserve: async (n: number) => { out.reserved.push(n); return allow ? "r1" : null; }, settle: async (_id: string, n: number) => { out.settled.push(n); } } } as never); } catch (e) { out.error = e as Error; }
  return out;
}

test("the most it can cost is reserved, the reply is held to that length, and the real cost is settled", async () => {
  const r = await ask(FAR, { total: 0.03 }); assert.equal(r.error, undefined); assert.equal(r.reserved.length, 1); assert.deepEqual(r.settled, [0.03]); assert.ok(r.sent[0]! > 0 && r.sent[0]! <= 32_000); assert.ok(r.reserved[0]! >= (r.sent[0]! * r.cost!.output) / 1e6);
});
test("without room nothing is sent", async () => { const r = await ask(FAR, {}, false); assert.ok(r.error instanceof SpendStoppedError, String(r.error)); assert.deepEqual([r.sent, r.settled], [[], []]); });
test("refused by its number it cost nothing; after any other fault the reservation stays", async () => {
  assert.deepEqual((await ask(FAR, { stopReason: "error", errorMessage: "401 no such key" })).settled, [0]);
  for (const x of [{ stopReason: "error", errorMessage: "the connection ended" }, { stopReason: "error", errorMessage: "502 bad gateway" }, new Error("gone")]) { const r = await ask(FAR, x); assert.ok(r.error); assert.deepEqual([r.reserved.length, r.settled], [1, []]); }
});
test("a model on this machine costs nothing and asks for nothing", async () => { const r = await ask(HERE, {}); assert.equal(r.error, undefined); assert.deepEqual([r.reserved, r.settled, r.sent], [[], [], [undefined]]); });
test("a price that nobody wrote down is unknown, and 0 written down is a price", () => {
  const cost = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  assert.equal(priceKnown(FAR, { provider: "anthropic", cost } as never), false); assert.equal(priceKnown(FAR, { provider: "anthropic", cost: { ...cost, input: 1, output: 2 } } as never), true); assert.equal(priceKnown("nobody", { provider: "openrouter", cost } as never), false);
  assert.equal(new PriceUnknownError("x").name, "PriceUnknownError");
});
test("the text counts with its tools, two bytes for a token", () => { const c = { systemPrompt: "x".repeat(2_000_000), messages: [], tools: [] }; const n = mostUsd({ cost: { input: 4, output: 20, cacheRead: 0, cacheWrite: 5 } }, c as never, 10_000); assert.ok(n > 5.2 && n < 5.21, String(n)); });
test("a small job goes to a model behind OpenRouter with little thought; where no host takes that, it is asked without, and paid once", async () => {
  const run = async (little: boolean, model = ROUTED, refuse = false) => {
    const bodies: unknown[] = [], settled: number[] = [];
    const w = createWorkers({ kilnProvider: { requestThroughLane: (r: any) => r.call() }, complete: async (m: any, _c: any, o: any) => {
      bodies.push(o.onPayload?.({ model: "m" })); const no = refuse && bodies.length === 1;
      return { role: "assistant", content: [{ type: "text", text: "ok" }], api: m.api, provider: m.provider, model: m.id, usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: no ? 0 : 0.02 } }, stopReason: no ? "error" : "stop", ...(no ? { errorMessage: "404 No endpoints found that can handle the requested parameters" } : {}), timestamp: 1 };
    } } as never);
    await w.runTurn({ unit: 1, role: "keeper", model, workspace: root, inputs: [], checkpoint: { phase: "work", done: 0, results: [] }, signal: new AbortController().signal, factoryId: "f", ...(little ? { thinksLittle: true } : {}), purse: { reserve: async () => "r1", settle: async (_id: string, n: number) => { settled.push(n); } } } as never);
    return { bodies, settled };
  };
  const low = { model: "m", reasoning: { effort: "low" } };
  assert.deepEqual(await run(true), { bodies: [low], settled: [0.02] }); assert.deepEqual((await run(false)).bodies, [undefined]); assert.deepEqual((await run(true, FAR)).bodies, [undefined], "another provider has another word for it");
  assert.deepEqual(await run(true, ROUTED, true), { bodies: [low, undefined], settled: [0.02] });
});
