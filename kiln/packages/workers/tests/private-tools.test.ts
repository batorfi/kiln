// r56 (R3): the keeper has tools to write with, for an ingest. In a private session it is offered the reading ones only, and a call to another one does nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { v2 } from "#contracts/flow/v2.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { createWorkers } from "#workers/conversation.ts";

test("with something to read from, only the reading tools; without, only the others", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k56-tools-")), role = join(dir, "config", "agents", "worker.md");
  try {
    cpSync(fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), join(dir, "config"), { recursive: true });
    writeFileSync(role, readFileSync(role, "utf8").replace(/^tools:.*$/m, "tools: [read-file, write-file, list-sources, search-sources, read-source]"));
    loadConfigRoster(join(dir, "config"), v2.roster);
    const offered: string[][] = []; let call: string | undefined;
    const say = (content: unknown[], stopReason: string) => ({ role: "assistant", content, api: "openai-completions", provider: "kiln-ollama", model: "m", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0, totalTokens: 2, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } }, stopReason, timestamp: 0 }) as never;
    const workers = createWorkers({ kilnProvider: { requestThroughLane: (r) => r.call() }, complete: async (_m, c) => { offered.push((c.tools ?? []).map((t) => t.name).sort()); return call ? say([{ type: "toolCall", id: "c", name: call, arguments: { path: "x.md", content: "written" } }], "toolUse") : say([{ type: "text", text: "done" }], "stop"); } });
    const input = { unit: 1, role: "worker", model: "m", workspace: dir, inputs: [], checkpoint: { phase: "work" as const, done: 0, results: [] }, signal: new AbortController().signal }, sources = { call: async () => ({ content: "", isError: false }) };
    await workers.runTurn({ ...input, sources }); await workers.runTurn(input);
    assert.deepEqual(offered, [["list-sources", "read-source", "search-sources"], ["read-file", "write-file"]]);
    call = "write-file";
    const turn = await workers.runTurn({ ...input, sources }); assert.equal(turn.kind, "continue"); assert.match(JSON.stringify(turn), /there is no tool \\"write-file\\"/); assert.ok(!existsSync(join(dir, "x.md")));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
