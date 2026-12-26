// r36 T033, T034 (FR-050 to FR-052, SC-005, SC-008): what a program on this machine is sent, against the form of OTLP 1.12.0 and against the trace itself; and what happens when it is slow, gone, refuses, or points elsewhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addressOf, addressSaid, Exporter, send, sendingOf } from "#server/insight/export.ts";
import { toolsOf } from "#server/insight/tools-file.ts";
import { setTraces } from "#server/insight/trace-settings.ts";
import { partsOf, traceOf } from "#server/insight/trace.ts";
import { featureRecord, headSeq } from "#server/records.ts";
import { collector, TAKEN, type Collector } from "./support/collector.ts";
import { ME, min, Story, T0, write } from "./support/made-record.ts";
import { ask, use } from "./support/traced.ts";

interface Room { host: string; store: string; c: Collector; x: Exporter; now: { at: number }; on(more?: object): void; send(): Promise<void>; far(): ReturnType<typeof sendingOf> }
const place = (store: string) => ({ own: "shop", store }), NOW = T0 + 10_000 * min;
async function room(run: (r: Room) => Promise<void>, wait = 2000): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k36-export-")), host = join(dir, "host"), store = join(dir, "shop"), c = await collector(), now = { at: NOW }; mkdirSync(host); const x = new Exporter({ hostDir: host, factories: () => [place(store)], now: () => now.at, wait });
  try { await run({ host, store, c, x, now, on: (more = {}) => { setTraces(host, "shop", { on: true, port: c.port, from: 0, ...more }, ME, now.at); }, send: () => x.sendNow(place(store)), far: () => sendingOf(host, "shop") }); } finally { x.stop(); await c.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
/** Built from 1 to 41, judged to 51, sent back at 60, built again, approved at 100, merged at 110. */
function whole(feature = "retry", n = 0): { s: Story; unit: number } {
  const s = new Story(feature), at = (m: number): number => n + m; s.gate(at(0), at(1), "gate0").admit(at(1)); const unit = s.begin(at(1), "build:1"); s.end(at(41), unit, "build:1").step(at(41), at(51), "judge:6-review:1").gate(at(51), at(60), "6-review", "revise").back(at(60), "6-review", "@build", ["6-review"], "revise").step(at(60), at(70), "build:2").gate(at(70), at(100), "6-review").gate(at(100), at(110), "9-pr").put(at(110), "walk.completed", { approved: [] }); return { s, unit };
}
const fill = (host: string, unit: number): void => { ask(host, "shop", "retry", { at: 11, unit, took: 6, tokens: [18_400, 5120], usd: 0.25, place: "remote" }); ask(host, "shop", "retry", { at: 20, unit }); use(host, "shop", "retry", { at: 12, unit, tool: "read-file", ms: 130 }); use(host, "shop", "retry", { at: 13, unit, tool: "write-file", failed: true }); };
const attr = (s: any, key: string): unknown => { const v = s.attributes.find((a: any) => a.key === key)?.value; return v && Object.values(v)[0]; };

test("the form: a whole feature as the specification of OTLP asks for it, and every part of the trace exactly once", () => room(async (r) => {
  const { s, unit } = whole(); await write(r.store, s); fill(r.host, unit); r.on(); await r.send();
  assert.equal(r.c.got.length, 1); const g = r.c.got[0]!; assert.deepEqual([g.path, g.method, g.type], ["/v1/traces", "POST", "application/json"]); const res = g.body.resourceSpans[0]; assert.deepEqual(res.resource.attributes, [{ key: "service.name", value: { stringValue: "kiln" } }, { key: "kiln.factory", value: { stringValue: "shop" } }]);
  const spans = r.c.spans(), t = traceOf((await featureRecord({ store: r.store, feature: "retry", factory: "shop", hostDir: r.host, now: NOW }))!, toolsOf(r.host, "shop", "retry", NOW), "shop", NOW), parts = partsOf(t); assert.deepEqual(spans.map((x) => x.spanId).sort(), parts.map((p) => p.id).sort());
  for (const x of spans) {
    assert.match(x.traceId, /^(?!0+$)[0-9a-f]{32}$/); assert.match(x.spanId, /^(?!0+$)[0-9a-f]{16}$/); assert.equal(x.traceId, t.number); assert.ok(x.name.length > 0); assert.ok(x.kind === 1 || x.kind === 3); for (const k of ["startTimeUnixNano", "endTimeUnixNano"]) assert.match(x[k], /^\d{19}$/); assert.ok(BigInt(x.endTimeUnixNano) >= BigInt(x.startTimeUnixNano));
    assert.equal("parentSpanId" in x, attr(x, "kiln.kind") !== "feature"); if (x.parentSpanId) assert.ok(spans.some((y) => y.spanId === x.parentSpanId)); assert.equal(new Set(x.attributes.map((a: any) => a.key)).size, x.attributes.length); assert.ok(Object.keys(x).every((k) => ["traceId", "spanId", "parentSpanId", "name", "kind", "startTimeUnixNano", "endTimeUnixNano", "attributes", "status"].includes(k)));
  }
  const q = spans.find((x) => attr(x, "gen_ai.usage.input_tokens") === "18400"); assert.deepEqual([q.kind, q.name, q.startTimeUnixNano, q.endTimeUnixNano, attr(q, "gen_ai.usage.output_tokens"), attr(q, "kiln.cost_usd"), attr(q, "kiln.place")], [3, "worker, small", `${T0 + 5 * min}000000`, `${T0 + 11 * min}000000`, "5120", 0.25, "elsewhere"]);
  assert.deepEqual(spans.filter((x) => attr(x, "kiln.kind") === "gate").map((x) => x.name), ["Roadmap gate, round 1", "Code review, round 1", "Code review, round 2", "Merge, round 1"]); assert.deepEqual(spans.filter((x) => x.status).map((x) => [x.name, x.status]), [["write-file", { code: 2 }]]);
  await r.send(); assert.equal(r.c.got.length, 1, "nothing new, nothing sent"); assert.deepEqual([r.far().to, r.far().failing], [await headSeq(r.store), null]);
}));
test("off is off: nothing is sent, and what was before it was turned on is not sent either", () => room(async (r) => {
  await write(r.store, whole().s); await r.x.tick(); assert.equal(r.c.got.length, 0); r.on({ from: await headSeq(r.store) }); await r.x.tick(); assert.equal(r.c.got.length, 0);
  await write(r.store, whole("limits", 200).s); await r.x.tick(); assert.deepEqual([...new Set(r.c.spans().map((x) => x.traceId))].length, 1); assert.equal(r.c.spans().find((x) => attr(x, "kiln.kind") === "feature").name, "limits");
  setTraces(r.host, "shop", { on: false }, ME, NOW + 1); await write(r.store, whole("third", 400).s); const n = r.c.got.length; await r.x.tick(); assert.equal(r.c.got.length, n); setTraces(r.host, "shop", { on: true, from: await headSeq(r.store) }, ME, NOW + 2); await r.x.tick(); assert.equal(r.c.got.length, n, "what happened while it was off stays here");
}));
test("under way: a part goes when its gate is over, each once, and never before what it stands under is certain", () => room(async (r) => {
  const s = new Story(), u = s.gate(0, 1, "gate0").admit(1).begin(1, "build:1"); s.end(41, u, "build:1").open(41, "6-review"); await write(r.store, s); r.on(); await r.send(); assert.deepEqual(r.c.spans().map((x) => attr(x, "kiln.kind")), ["gate"]);
  const n = s.all.length; s.settle(60, "6-review").gate(60, 70, "9-pr").put(70, "walk.completed", { approved: [] }); const rest = new Story(); rest.all.push(...s.all.slice(n)); await write(r.store, rest); await r.send(); const all = r.c.spans(); assert.equal(all.length, 5); assert.equal(new Set(all.map((x) => x.spanId)).size, 5); assert.ok(all.every((x) => !x.parentSpanId || all.some((y) => y.spanId === x.parentSpanId)));
}));
test("nothing answers: it is told since when, asked again later and later, and all that is missing comes when it is back", () => room(async (r) => {
  const { s, unit } = whole(); await write(r.store, s); fill(r.host, unit); const port = r.c.port; await r.c.close(); r.on({ port }); await r.x.tick(); assert.deepEqual(r.far().failing, { since: NOW, why: "nothing answers" }); assert.equal(r.far().to, 0);
  r.now.at += 1000; await r.x.tick(); assert.equal(r.far().failing!.since, NOW); await write(r.store, whole("limits", 200).s); const back = await collector(port); try { await r.x.tick(); assert.equal(back.got.length, 0, "not at each look"); r.now.at += 400_000; await r.x.tick(); assert.equal(new Set(back.spans().map((x) => x.traceId)).size, 2); assert.equal(new Set(back.spans().map((x) => x.spanId)).size, back.spans().length); assert.equal(r.far().failing, null); assert.equal(r.far().last, r.now.at); } finally { await back.close(); }
}));
test("busy, it is asked again; refused for good, it is not; refused in part, the rest counts as arrived", () => room(async (r) => {
  await write(r.store, whole().s); r.on(); const n = 1 + 4 + 3;
  for (const code of [408, 429, 502, 503, 504]) { r.c.answer = (_q, res) => { res.writeHead(code, { "retry-after": "60" }).end(); }; await r.send(); assert.deepEqual([r.far().to, r.far().failing?.why, r.far().refused], [0, `it answers with ${code}`, 0]); } const got = r.c.got.length; await r.x.tick(); r.now.at += 59_000; await r.x.tick(); assert.equal(r.c.got.length, got, "it asked for a minute"); r.now.at += 2000; await r.x.tick(); assert.equal(r.c.got.length, got + 1);
  r.c.answer = (_q, res) => { res.writeHead(200).end(JSON.stringify({ partialSuccess: { rejectedSpans: "2", errorMessage: "human@anna /Users/anna" } })); }; await r.send(); assert.deepEqual([r.far().refused, r.far().failing, r.far().why], [2, null, "it did not take all of them"]); const m = r.c.got.length; await r.send(); assert.equal(r.c.got.length, m);
  await write(r.store, whole("limits", 200).s); r.c.answer = (_q, res) => { res.writeHead(400).end("no"); }; await r.send(); await r.send(); assert.equal(r.c.got.length, m + 1); assert.deepEqual([r.far().refused, r.far().why], [2 + n, "it answers with 400"]);
}));
test("an answer that points elsewhere is not followed, and one without an end is not waited for", () => room(async (r) => {
  const other = await collector(); try {
    await write(r.store, whole().s); r.on(); r.c.answer = (_q, res) => { res.writeHead(307, { location: `http://127.0.0.1:${other.port}/v1/traces` }).end(); }; await r.send(); assert.equal(other.got.length, 0); assert.match(r.far().why!, /does not follow/);
    r.c.answer = (_q, res) => { res.writeHead(200); const t = setInterval(() => res.write("x".repeat(40_000)), 5); res.on("close", () => clearInterval(t)); }; const began = Date.now(); assert.deepEqual(await send("127.0.0.1", r.c.port, "{}", 1500), { ok: true, refused: 0 }); assert.ok(Date.now() - began < 1400);
    r.c.answer = () => {}; const slow = Date.now(); assert.deepEqual(await send("127.0.0.1", r.c.port, "{}", 200), { ok: false, again: true, why: "it does not answer in time" }); assert.ok(Date.now() - slow < 1000);
  } finally { await other.close(); }
}));
test("a factory whose program does not answer holds up no other, and no look overlaps another", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k36-two-")), host = join(dir, "host"), a = await collector(), b = await collector(); mkdirSync(host); a.answer = () => {}; const list = [{ own: "a", store: join(dir, "a") }, { own: "b", store: join(dir, "b") }], x = new Exporter({ hostDir: host, factories: () => list, wait: 700 });
  try { for (const f of list) { await write(f.store, whole().s); setTraces(host, f.own, { on: true, port: f.own === "a" ? a.port : b.port, from: 0 }, ME); } const t = x.tick(); void x.tick(); while (b.got.length === 0) await new Promise((y) => setTimeout(y, 5)); assert.equal(sendingOf(host, "a").failing, null, "the other one still waits"); await t; assert.deepEqual([a.got.length, b.got.length, sendingOf(host, "a").failing?.why], [1, 1, "it does not answer in time"]); } finally { x.stop(); await a.close(); await b.close(); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
});
test("turned off while it is being sent: nothing more goes, and it stays off", () => room(async (r) => {
  const { s, unit } = whole(); await write(r.store, s); for (let i = 0; i < 1200; i++) use(r.host, "shop", "retry", { at: 2 + i / 100, unit, tool: "read-file" }); r.on(); r.c.answer = (q, res) => { setTraces(r.host, "shop", { on: false }, ME, NOW + 5); TAKEN(q, res); }; await r.send(); assert.equal(r.c.got.length, 1); assert.equal(r.c.spans().length, 500); r.c.answer = TAKEN; await r.send(); assert.equal(r.c.got.length, 1);
  r.on(); await r.send(); assert.equal(new Set(r.c.spans().map((x) => x.spanId)).size, 1200 + 8, "from the beginning again, with the same numbers");
}));
test("only this machine: an address by number, and nothing that only looks like one", async () => {
  const ok = { host: "127.0.0.1", port: 4318 }; for (const x of ["127.0.0.1:4318", "4318", " localhost:4318 ", "http://localhost:4318/", "http://127.0.0.1:4318/v1/traces"]) assert.deepEqual(addressSaid(x), ok, x); assert.deepEqual(addressSaid("[::1]:4318"), { host: "::1", port: 4318 }); assert.equal(addressOf({ host: "::1", port: 1 }), "[::1]:1");
  for (const x of ["", "traces.example.com:4318", "127.0.0.1.example.com:4318", "127.0.0.1@example.com:4318", "http://a:b@127.0.0.1:4318", "localhost.example.com:4318", "10.0.0.7:4318", "0.0.0.0:4318", "127.0.0.1", "127.0.0.1:0", "127.0.0.1:99999", "https://127.0.0.1:4318", "127.0.0.1:4318/other", "127.0.0.1:4318#x", "2130706433:4318", "127.1:4318", "[::ffff:10.0.0.7]:4318"]) assert.equal(addressSaid(x), null, x);
  assert.deepEqual(await send("10.0.0.7" as never, 4318, "{}"), { ok: false, again: false, why: "it is not on this machine" });
});
