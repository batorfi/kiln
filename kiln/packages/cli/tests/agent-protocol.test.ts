// r44 T019 (research R6): the protocol with played input, in both forms of it, and with what is broken.
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { NEW, serveTools, type Tools } from "../src/agent-protocol.ts";

const META = { "io.modelcontextprotocol/protocolVersion": NEW, "io.modelcontextprotocol/clientCapabilities": {} };
interface Room { send(m: unknown): void; raw(s: string): void; next(): Promise<any>; end(): Promise<void>; none(ms?: number): Promise<void>; stopped: string[] }
async function room(run: (r: Room) => Promise<void>): Promise<void> {
  const input = new PassThrough(), output = new PassThrough(), got: any[] = [], waits: ((m: any) => void)[] = [], stopped: string[] = []; let rest = "";
  output.on("data", (d) => { rest += d; const lines = rest.split("\n"); rest = lines.pop()!; for (const l of lines) { const m = JSON.parse(l); const w = waits.shift(); if (w) w(m); else got.push(m); } });
  const tools: Tools = { name: "kiln", version: "1", instructions: "It only reads.", list: ["quick", "slow", "breaks"].map((name) => ({ name, title: name, description: name, inputSchema: { type: "object", properties: {}, additionalProperties: false } })),
    call: async (tool, args, signal) => { if (tool === "breaks") throw new Error("SECRET /Users/anna/x"); if (tool === "slow") await new Promise((r) => signal.addEventListener("abort", () => { stopped.push("slow"); r(null); })); return args.wrong ? { text: "a field is wrong", failed: true } : { text: "two\nlines", data: { ok: true } }; } };
  const over = serveTools(tools, input, output), r: Room = { stopped, send: (m) => r.raw(JSON.stringify(m)), raw: (s) => { input.write(`${s}\n`); }, next: () => (got.length > 0 ? Promise.resolve(got.shift()) : new Promise((ok) => waits.push(ok))), none: async (ms = 40) => { await new Promise((x) => setTimeout(x, ms)); assert.deepEqual(got, []); }, end: async () => { input.end(); await over; } };
  try { await run(r); } finally { await r.end(); }
}
const ask = (id: unknown, method: string, params: object = {}): object => ({ jsonrpc: "2.0", id, method, params: { _meta: META, ...params } });

test("the new version: each request stands for itself; discover, list and call are answered as it says", () => room(async (r) => {
  r.send(ask(1, "server/discover")); const d = (await r.next()).result; assert.deepEqual([d.resultType, d.supportedVersions, d.capabilities, d.cacheScope, typeof d.ttlMs], ["complete", [NEW], { tools: {} }, "public", "number"]);
  r.send(ask("two", "tools/list")); const l = await r.next(); assert.equal(l.id, "two"); assert.equal(l.result.tools.length, 3); assert.equal(l.result.tools[0].annotations.readOnlyHint, true); assert.equal(l.result.resultType, "complete");
  r.send(ask(3, "tools/call", { name: "quick" })); const c = (await r.next()).result; assert.deepEqual(c.content, [{ type: "text", text: "two\nlines" }]); assert.deepEqual(c.structuredContent, { ok: true }); assert.equal(c.isError, undefined);
  r.send(ask(4, "tools/call", { name: "quick", arguments: { wrong: 1 } })); assert.equal((await r.next()).result.isError, true, "a wrong field is an answer that the agent's model can read");
}));
test("an older client begins with initialize, and gets answers in its form", () => room(async (r) => {
  r.send({ jsonrpc: "2.0", id: 0, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "x", version: "1" } } }); const i = (await r.next()).result; assert.deepEqual([i.protocolVersion, i.capabilities, i.serverInfo.name], ["2025-06-18", { tools: {} }, "kiln"]);
  r.send({ jsonrpc: "2.0", method: "notifications/initialized" }); await r.none(); r.send({ jsonrpc: "2.0", id: 1, method: "tools/list" }); const l = (await r.next()).result; assert.equal(l.tools.length, 3); assert.equal(l.resultType, undefined); r.send({ jsonrpc: "2.0", id: 2, method: "ping" }); assert.deepEqual((await r.next()).result, {});
  r.send({ jsonrpc: "2.0", id: 3, method: "initialize", params: { protocolVersion: "1999-01-01" } }); assert.equal((await r.next()).result.protocolVersion, "2025-11-25", "one that KILN knows, when it does not know the one asked for");
}));
test("what is broken is refused with its code, and the next request is answered", () => room(async (r) => {
  const code = async (m: unknown, raw = false): Promise<number> => { if (raw) r.raw(m as string); else r.send(m); return (await r.next()).error.code; };
  assert.equal(await code("{not json", true), -32700); assert.equal(await code([1]), -32600); assert.equal(await code({ id: 1, method: "tools/list" }), -32600); assert.equal(await code({ jsonrpc: "2.0", id: {}, method: "x" }), -32600);
  assert.equal(await code({ jsonrpc: "2.0", id: 1, method: "tools/list" }), -32602, "nothing says which version it speaks"); r.send(ask(2, "tools/list", { _meta: { ...META, "io.modelcontextprotocol/protocolVersion": "2030-01-01" } })); assert.deepEqual((await r.next()).error, { code: -32022, message: "Unsupported protocol version", data: { supported: [NEW], requested: "2030-01-01" } });
  assert.equal(await code(ask(3, "resources/list")), -32601); assert.equal(await code(ask(4, "tools/call", { name: "write_file" })), -32602); assert.equal(await code(ask(5, "tools/call", { name: "quick", arguments: [1] })), -32602); assert.equal(await code("x".repeat(1_000_001), true), -32600);
  r.send(ask(6, "tools/call", { name: "breaks" })); assert.deepEqual((await r.next()).error, { code: -32603, message: "KILN could not do this" }, "what went wrong inside is not told"); r.raw(""); r.send(ask(7, "tools/call", { name: "quick" })); assert.ok((await r.next()).result);
}));
test("a lookup is answered while a question waits; what is cancelled is stopped and not answered", () => room(async (r) => {
  r.send(ask(1, "tools/call", { name: "slow" })); r.send(ask(2, "tools/call", { name: "quick" })); assert.equal((await r.next()).id, 2); r.send(ask(1, "tools/list")); assert.equal((await r.next()).error.code, -32600, "one id, one request");
  r.send({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 9 } }); r.send({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1 } }); await r.none(); assert.deepEqual(r.stopped, ["slow"]);
}));
test("when the input ends, what is quick is still answered, and what waits is stopped", async () => { let stopped: string[] = []; await room(async (r) => { stopped = r.stopped; r.send(ask(1, "tools/call", { name: "slow" })); r.send(ask(2, "tools/call", { name: "quick" })); const last = r.next(); await r.end(); assert.equal((await last).id, 2); }); assert.deepEqual(stopped, ["slow"]); });
