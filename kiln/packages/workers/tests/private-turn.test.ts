// r34 T010 (research.md R4, R8.2): the turn options private work depends on — its own brief, no fallback, no provider text in a failure, and usage for every reply.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AssistantMessage, Context, Model } from "@earendil-works/pi-ai";
import { v2 } from "#contracts/flow/v2.ts";
import { GenerationTimeoutError } from "#lane/timeout.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers, ModelUnavailableError, type HealthApi, type TurnInput, type TurnUsage } from "#workers/conversation.ts";

const kilnProvider = { requestThroughLane: <T>(req: { call: () => Promise<T> }) => req.call() } as never;
const reply = (over: Partial<AssistantMessage> = {}): AssistantMessage => ({ role: "assistant", content: [{ type: "text", text: "done" }], api: "openai-completions", provider: "p", model: "served", usage: { input: 7, output: 3, cacheRead: 0, cacheWrite: 0, totalTokens: 10, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0.25 } }, stopReason: "stop", timestamp: 0, ...over });
const turn = (over: Partial<TurnInput> = {}): TurnInput => ({ unit: 1, role: "worker", model: "team-vllm-70b", factoryId: "billing", workspace: "/tmp", inputs: [], checkpoint: { phase: "work", done: 0, results: [] }, signal: new AbortController().signal, ...over });

/** The hybrid fixture: `worker` runs on a private model and HAS a fallback configured. */
async function withFallbackConfigured(run: () => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k34turn-"));
  try {
    cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid-hybrid-factory", import.meta.url)), dir, { recursive: true });
    const tiers = join(dir, "tiers.yaml");
    writeFileSync(tiers, readFileSync(tiers, "utf8").replace("worker: standard", "worker: worker-private"));
    loadConfigRoster(dir, v2.roster);
    await run();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
function watched(complete: (model: Model<never>, context: Context) => Promise<AssistantMessage>, extra: { timeoutMsOverride?: number } = {}) {
  const asked: string[] = [];
  const reports: string[] = [];
  const health = new Proxy({}, { get: (_t, name) => (...args: unknown[]) => { reports.push(`${String(name)} ${JSON.stringify(args)}`); return null; } }) as HealthApi;
  const workers = createWorkers({ kilnProvider, health, ...extra, complete: async (m, c) => { asked.push(m.id); return complete(m as never, c); } });
  return { workers, asked, reports };
}

test("noFallback: a failing model is asked once, and neither the error nor a report repeats the provider's text", () => withFallbackConfigured(async () => {
  const fails = async (): Promise<AssistantMessage> => { throw new Error("rejected: PRIVATE-QUESTION"); };
  const usual = watched(fails);
  await assert.rejects(usual.workers.runTurn(turn()));
  assert.equal(usual.asked.length, 2, "without the option this role does fall back — otherwise this test would prove nothing");
  const strict = watched(fails);
  await assert.rejects(strict.workers.runTurn(turn({ noFallback: true })), (e: Error) => e instanceof ModelUnavailableError && !e.message.includes("PRIVATE"));
  assert.equal(strict.asked.length, 1);
  assert.deepEqual(strict.reports, []);
}));

test("noFallback: a failure the library reports as a reply is a failure, not an empty answer", () => withFallbackConfigured(async () => {
  const usage: TurnUsage[] = [];
  const { workers } = watched(async () => reply({ content: [], stopReason: "error", errorMessage: "PRIVATE-QUESTION" }));
  await assert.rejects(workers.runTurn(turn({ noFallback: true, onUsage: (u) => usage.push(u) })), (e: Error) => e instanceof ModelUnavailableError && !e.message.includes("PRIVATE"));
  assert.equal(usage.length, 1, "what it cost is still counted");
}));

test("noFallback: a timeout stays a timeout", () => withFallbackConfigured(async () => {
  const { workers, asked } = watched(() => new Promise(() => {}), { timeoutMsOverride: 30 });
  await assert.rejects(workers.runTurn(turn({ noFallback: true })), GenerationTimeoutError);
  assert.equal(asked.length, 1);
}));

test("usage is reported for every reply, tool calls included, and a local model costs nothing", () => withFallbackConfigured(async () => {
  const usage: TurnUsage[] = [];
  const { workers } = watched(async () => reply({ content: [{ type: "toolCall", id: "c", name: "read-file", arguments: { path: "missing.txt" } }], stopReason: "toolUse" }));
  await workers.runTurn(turn({ onUsage: (u) => usage.push(u) }));
  await workers.runTurn(turn({ model: "gemma4:4b", onUsage: (u) => usage.push(u) }));
  assert.deepEqual(usage.map((u) => [u.requestedModel, u.servedModel, u.locality, u.tokens, u.costUsd]), [["team-vllm-70b", "served", "private", { input: 7, output: 3 }, 0.25], ["gemma4:4b", "served", "local", { input: 7, output: 3 }, 0]]);
  assert.ok(usage.every((u) => u.ms >= 0 && u.ms < 5000));
}));

test("brief replaces the default instruction", () => withFallbackConfigured(async () => {
  const seen: string[] = [];
  const { workers } = watched(async (_m, c) => { seen.push(String(c.messages[0].content)); return reply(); });
  await workers.runTurn(turn({ brief: "Answer: why do leases expire?" }));
  await workers.runTurn(turn());
  assert.deepEqual(seen, ["Answer: why do leases expire?", "Complete this step."]);
}));

// r56 T045: found with a real provider, which refused a question of some cents for want of a dollar
test("a provider without credit is told apart, in KILN's own words", () => withFallbackConfigured(async () => {
  const { workers } = watched(async () => reply({ content: [], stopReason: "error", errorMessage: '402: {"message":"PRIVATE-QUESTION exceeds your credits"}' }));
  await assert.rejects(workers.runTurn(turn({ noFallback: true })), (e: Error) => e instanceof ModelUnavailableError && /not enough credit/.test(e.message) && !e.message.includes("PRIVATE"));
}));
