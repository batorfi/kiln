// r45 FR-020, FR-021 (repaired 2026-12-24): a real `kiln owner` keeps to the budget in its configuration. Nothing in it did before: only tests made the port that counts. No model is needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { WorkshopStore } from "#server/feed-store.ts";
import { createHealthApi } from "#server/health/pause-rules.ts";
import { drive } from "../../../tests/walk/drive.ts";
import { commitAll, gitIn, put } from "../../scan/tests/support/repo.ts";
import { json, kiln, startKilnOwner } from "./support/kiln.ts";

const fx = (name: string) => fileURLToPath(new URL(`../../../fixtures/${name}`, import.meta.url));

test("a used-up budget for judges stops a feature at once, is shown in Needs you, and raising it lets the feature go on without a restart", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k45-owner-")), [store, hostDir, config] = ["s", "host", "config"].map((x) => join(dir, x)) as [string, string, string];
  cpSync(fx("kiln.config-valid"), config, { recursive: true }); mkdirSync(hostDir);
  writeFileSync(join(config, "health.yaml"), "remote_judge_budget_usd: 1\n");
  const w = new WorkshopStore(hostDir), before = createHealthApi(hostDir, w, [], () => {}, 1);
  before.recordModelRequest!({ role: "code-reviewer", requestedModel: "m", servedModel: "m", provider: "p", locality: "remote", factory: "default", row: "old", tokens: { input: 1, output: 1 }, costUsd: 2, mismatch: false });
  before.reportRemoteJudgeRequest!({ role: "code-reviewer", requestedModel: "m", servedModel: "m", provider: "p", cost: 2, mismatch: false });
  w.close();
  const owner = startKilnOwner(store, {}, 30_000, config, ["--host-dir", hostDir]);
  t.after(async () => { owner.kill(); await owner.exited; rmSync(dir, { recursive: true, force: true }); });
  await owner.ready;
  assert.equal(json(await kiln(["feature", "admit", "--store", store, "--key", "k1", "--feature", "demo", "--walk", fx("walk-plain.json")])).status, "created");
  const gate = async () => (await kiln(["feature", "state", "--store", store, "--feature", "demo"])).stdout;
  await new Promise((r) => setTimeout(r, 3000));
  assert.doesNotMatch(await gate(), /gate:demo:gate0:1/);
  const needs = await kiln(["needs", "--store", store]);
  assert.match(needs.stdout, /remote-judge budget \(\$1\) has been reached/, needs.stderr);
  writeFileSync(join(config, "health.yaml"), "remote_judge_budget_usd: 10\n");
  const applied = await kiln(["check", "config", "--apply", "--store", store, "--config-dir", config]);
  assert.equal(applied.code, 0, applied.stdout + applied.stderr);
  const end = Date.now() + 30_000;
  while (!/gate:demo:gate0:1/.test(await gate())) { assert.ok(Date.now() < end, `the feature did not go on\n${owner.stdout()}${owner.stderr()}`); await new Promise((r) => setTimeout(r, 300)); }
});

test("the owner gives a judge its files and records what its request cost under the feature: with a stand-in for Ollama", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "k45-judge-")), [store, hostDir, config, ws] = ["s", "host", "config", "ws"].map((x) => join(dir, x)) as [string, string, string, string];
  const MODEL = "gemma4:12b", asked: string[] = [];
  const server = createServer((req, res) => {
    let text = ""; req.on("data", (d) => (text += d)); req.on("end", () => {
      const say = (o: unknown) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(o)), about = [{ name: MODEL, model: MODEL, size: 1000, size_vram: 1000, digest: "d" }];
      if (!req.url!.includes("chat/completions")) return say({ models: about, done: true, capabilities: ["completion", "tools"], model_info: {} });
      const probing = text.includes("probe_tool");
      if (!probing && !text.includes("Say OK.")) asked.push(text); // before a model is used it is tried out
      const usage = { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 }, call = { index: 0, id: "p", type: "function", function: { name: "probe_tool", arguments: '{"value":1}' } };
      if (!JSON.parse(text).stream) return say({ id: "c", object: "chat.completion", created: 1, model: MODEL, choices: [{ index: 0, message: probing ? { role: "assistant", content: null, tool_calls: [call] } : { role: "assistant", content: "OK" }, finish_reason: probing ? "tool_calls" : "stop" }], usage });
      const chunk = (choice: unknown, more = {}) => `data: ${JSON.stringify({ id: "c", object: "chat.completion.chunk", created: 1, model: MODEL, choices: [choice], ...more })}\n\n`;
      res.writeHead(200, { "content-type": "text/event-stream" }).end(chunk({ index: 0, delta: probing ? { role: "assistant", content: null, tool_calls: [call] } : { role: "assistant", content: "fine" }, finish_reason: null }) + chunk({ index: 0, delta: {}, finish_reason: probing ? "tool_calls" : "stop" }, { usage }) + "data: [DONE]\n\n");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r)); t.after(() => { server.closeAllConnections(); server.close(); });
  cpSync(fx("kiln.config-valid"), config, { recursive: true }); mkdirSync(ws);
  const provider = join(config, "providers", "ollama-local.yaml");
  writeFileSync(provider, readFileSync(provider, "utf8").replace("11434", String((server.address() as AddressInfo).port)));
  gitIn(ws, "init", "-q"); put(ws, { "a.ts": "export const a = 1;\n" }); commitAll(ws); put(ws, { "changed.ts": "export const b = 1;\n" });
  const walk = join(dir, "walk.json"), fixture = JSON.parse(readFileSync(fx("walk-real-worker.json"), "utf8"));
  fixture.script.real = { workspace: ws, roles: { judge: fixture.script.real.roles.judge } }; writeFileSync(walk, JSON.stringify(fixture));
  const owner = startKilnOwner(store, {}, 30_000, config, ["--host-dir", hostDir]);
  t.after(async () => { owner.kill(); await owner.exited; rmSync(dir, { recursive: true, force: true }); });
  await owner.ready;
  assert.equal(json(await kiln(["feature", "admit", "--store", store, "--key", "k1", "--feature", "demo", "--walk", walk])).status, "created");
  const driving = drive({ store, feature: "demo", script: { "*": { kind: "approve" }, gate0: { kind: "approve", admit: {} }, "4-ux-design": { kind: "approve", stop: true } }, patienceMs: 25_000 }).catch(() => {});
  const end = Date.now() + 25_000;
  while (asked.length === 0) { assert.ok(Date.now() < end, `no judge asked anything\n${owner.stdout()}${owner.stderr()}`); await new Promise((r) => setTimeout(r, 100)); }
  assert.match(asked[0]!, /You judge the feature/); assert.match(asked[0]!, /- changed\.ts/);
  const settled = () => (existsSync(join(hostDir, "events.jsonl")) ? readFileSync(join(hostDir, "events.jsonl"), "utf8") : "").split("\n").filter((l) => l.includes("model.request-settled")).map((l) => JSON.parse(l) as { data: { row: string; role: string } });
  while (settled().length === 0) { assert.ok(Date.now() < end, "the request was not recorded"); await new Promise((r) => setTimeout(r, 100)); }
  assert.equal(settled()[0]!.data.row, "demo"); assert.equal(settled()[0]!.data.role, "code-reviewer");
  owner.kill(); await driving;
});
