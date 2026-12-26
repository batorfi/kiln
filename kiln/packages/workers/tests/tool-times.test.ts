// r36 T030 (FR-040, FR-042, FR-043): each use of a tool is told to the workshop: which one, when and how long. Never with what, and never at the cost of the step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AssistantMessage } from "@earendil-works/pi-ai";
import { createWorkers, type HealthApi, type TurnInput, type TurnResult } from "#workers/conversation.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { v2 } from "#contracts/flow/v2.ts";

loadConfigRoster(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), v2.roster);
const reply = (content: unknown[], stopReason = "toolUse"): AssistantMessage => ({ role: "assistant", content, api: "openai-completions", provider: "kiln-ollama", model: "fake-model", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason, timestamp: 1 } as never);
const uses = (id: string, name: string, args: object) => ({ type: "toolCall", id, name, arguments: args });
async function run(o: { calls: unknown[]; over?: Partial<TurnInput>; health?: Partial<HealthApi> }): Promise<{ told: Record<string, unknown>[]; end: TurnResult }> {
  const workspace = mkdtempSync(join(tmpdir(), "kiln-tool-times-")), told: Record<string, unknown>[] = [], replies = [reply(o.calls), reply([{ type: "text", text: "done" }], "stop")];
  try {
    writeFileSync(join(workspace, "a.txt"), "the secret plan");
    const w = createWorkers({ kilnProvider: { requestThroughLane: (r) => r.call() }, complete: async () => replies.shift()!, health: { shouldHold: () => null, reportBrokenGuarantee: () => {}, recordToolUse: (r) => { told.push(r); }, ...o.health } });
    let input: TurnInput = { unit: 7, role: "worker", model: "fake-model", workspace, inputs: [], checkpoint: { phase: "work", done: 0, results: [] }, signal: new AbortController().signal, factoryId: "billing", row: "r7", ...o.over }, end = await w.runTurn(input);
    while (end.kind === "continue") { input = { ...input, checkpoint: end.checkpoint }; end = await w.runTurn(input); }
    return { told, end };
  } finally { rmSync(workspace, { recursive: true, force: true }); }
}

test("each use of a tool is told once, with its step and its time, and without what it was asked or answered", async () => {
  const before = Date.now(), { told, end } = await run({ calls: [uses("1", "read-file", { path: "a.txt" }), uses("2", "read_file", { path: "gone.txt" }), uses("3", "write-file", { path: "b.txt", content: "the secret plan" })] });
  assert.equal(end.kind, "done"); assert.deepEqual(told.map((t) => [t.factory, t.row, t.unit, t.tool, t.failed]), [["billing", "r7", 7, "read-file", false], ["billing", "r7", 7, "read-file", true], ["billing", "r7", 7, "write-file", false]]);
  for (const t of told) { assert.deepEqual(Object.keys(t).sort(), ["at", "factory", "failed", "ms", "row", "tool", "unit"]); assert.ok(Number(t.at) >= before && Number(t.ms) >= 0 && Number(t.ms) < 5000); }
});
test("a path outside the workspace is a use that failed", async () => { assert.deepEqual((await run({ calls: [uses("1", "read-file", { path: "../../etc/hosts" })] })).told.map((t) => [t.tool, t.failed]), [["read-file", true]]); });
test("a tool that a person did not allow did not run, so it is not told", async () => {
  const asked = await run({ calls: [uses("1", "write-file", { path: "b.txt", content: "x" })], over: { isOutsideTerritory: () => true, decisionFor: async () => "refuse" as never } }); assert.equal(asked.end.kind, "done"); assert.deepEqual(asked.told, []);
});
test("a report that fails ends no step, and work that is for no feature is not told", async () => {
  assert.equal((await run({ calls: [uses("1", "read-file", { path: "a.txt" })], health: { recordToolUse: () => { throw new Error("ENOSPC"); } } })).end.kind, "done");
  assert.deepEqual((await run({ calls: [uses("1", "read-file", { path: "a.txt" })], over: { row: undefined } })).told, []);
});
