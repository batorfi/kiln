// What really goes to OpenRouter: the pinning of `models.yaml` was checked by the configuration check and never sent (found 2026-12-24). A server on this machine stands in for the router.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { openRouterModelFor, openRouterRouting, probeRemoteModel, RemotePinningError } from "#workers/provider.ts";

const PINNED = { providers: [{ name: "openrouter", modelId: "x", only: ["anthropic"] }], zdr: false, requireParameters: true, cost: { input: 0.000004, output: 0.00002, cached: 0.0000002 } };
async function router(status: number, run: (url: string, seen: { path: string; body: Record<string, any> }[]) => Promise<void>): Promise<void> {
  const seen: { path: string; body: Record<string, any> }[] = [];
  const server = createServer((req, res) => { let t = ""; req.on("data", (d) => (t += d)); req.on("end", () => {
    seen.push({ path: req.url!, body: JSON.parse(t) });
    if (status !== 200) { res.writeHead(status, { "content-type": "application/json" }).end('{"error":{"message":"no such key","code":401}}'); return; }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const part = (x: object): void => { res.write(`data: ${JSON.stringify({ id: "g", object: "chat.completion.chunk", created: 1, model: seen.at(-1)!.body.model, ...x })}\n\n`); };
    part({ choices: [{ index: 0, delta: { role: "assistant", tool_calls: [{ index: 0, id: "c1", type: "function", function: { name: "probe_tool", arguments: '{"value":1}' } }] }, finish_reason: null }] });
    part({ choices: [{ index: 0, delta: {}, finish_reason: "tool_calls" }], usage: { prompt_tokens: 1000, completion_tokens: 100, total_tokens: 1100 } });
    res.end("data: [DONE]\n\n");
  }); });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const had = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = "not-a-real-one";
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`, seen); } finally { if (had === undefined) delete process.env.OPENROUTER_API_KEY; else process.env.OPENROUTER_API_KEY = had; server.close(); }
}

test("every request carries the hosts, no host beside them and no data collection, for Claude too", () => router(200, async (url, seen) => {
  for (const [id, zdr] of [["anthropic/claude-opus-5.6", false], ["google/gemini-4-neon", true]] as const) {
    const caps = await probeRemoteModel({ providerType: "openrouter", vendorModelId: id, model: openRouterModelFor(id, { ...PINNED, zdr }, 1_000_000, url) });
    assert.deepEqual(caps, { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 1_000_000 });
    const { path, body } = seen.at(-1)!;
    assert.equal(path, "/v1/chat/completions");
    assert.equal(body.model, id);
    assert.equal(body.max_tokens ?? body.max_completion_tokens, 2000, "a check holds back little credit");
    assert.deepEqual(body.provider, { only: ["anthropic"], order: ["anthropic"], allow_fallbacks: false, data_collection: "deny", require_parameters: true, ...(zdr ? { zdr: true } : {}) });
    assert.ok(!("models" in body) && !("route" in body), "and no list of other models");
  }
}));

test("a refused request is an error and not a model without tools", () => router(401, async (url) => {
  await assert.rejects(probeRemoteModel({ providerType: "openrouter", vendorModelId: "a/b", model: openRouterModelFor("a/b", PINNED, 1000, url) }), /no such key|401/);
}));

test("without named hosts there is no model to send to; prices are for a million tokens", () => {
  for (const providers of [undefined, [], [{ name: "openrouter" }], [{ only: [] }], [{ only: [""] }]]) assert.throws(() => openRouterModelFor("a/b", { ...PINNED, providers }, 1000), RemotePinningError);
  const { cost } = openRouterModelFor("a/b", PINNED, 1000);
  assert.deepEqual([cost.input, cost.output].map((x) => Math.round(x * 1000) / 1000), [4, 20]);
});

test("when a host does not answer, the next one that is allowed is asked, in the order of the list, and nobody else", () => {
  const hosts = ["fireworks", "together", "baseten"], r = openRouterRouting({ providers: [{ only: hosts }] });
  assert.deepEqual([r.only, r.order, r.allow_fallbacks], [hosts, hosts, false]);
});
