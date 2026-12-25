// r61 T006, T008 (contracts/front-door.md): one address for all factories, a frame that is true, and every address that says what it is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { request } from "node:http";
import { FACTORY_PAGES, WORKSHOP_PAGES } from "#server/door/pages.ts";
import { memoryNow } from "#server/door/frame.ts";
import { inWords } from "#server/in-words.ts";
import { withDoor } from "./support.ts";

const at = "2026-12-25T10:00:00.000Z", event = (seq: number, type: string, subject: string, data: object) => ({ seq, type, subject, time: at, correlation: "run:billing", data });
test("the frame says of each factory what it does, follows it without being asked, and notices its end and its return", () => withDoor(async ({ door, get, until, add, listed }) => {
  const a = await add("orders"); listed.push({ id: "gone", name: "Gone", store: join(a.store, "nowhere") }); await door.factories.up({ id: "x", name: "x", store: a.store });
  const frames: any[] = [], r = request({ host: "127.0.0.1", port: door.port, path: "/api/frame/events", headers: { "x-kiln-secret": door.secret } }, (s) => { let t = ""; s.setEncoding("utf8"); s.on("data", (c) => { t += c; for (let i; (i = t.indexOf("\n\n")) >= 0; t = t.slice(i + 2)) frames.push(JSON.parse(t.slice(6, i))); }); }); r.end();
  const now = () => frames.at(-1)?.factories.find((f: any) => f.id === "orders");
  await until("the first frame", () => now()?.state === "idle"); assert.equal(frames[0].factories.find((f: any) => f.id === "gone").state, "cannot be read"); assert.deepEqual(frames[0].memory, { used: 4, total: 16 });
  a.send(event(1, "unit.started", "unit:1", { unit: 1, label: "author:3-spec:1", owner: "task:1" })); await until("work", () => now()?.state === "working"); assert.equal(now().doing, "writes: Specification, for billing");
  a.needs = [{ section: "waiting-on-you" }, { section: "waiting-on-you", held: true }, { section: "worth-knowing" }]; a.send(event(2, "gate.opened", "gate:billing:3-spec:1", { gateKey: "3-spec" })); await until("the gate", () => now()?.state === "waiting" && frames.at(-1).waits === 1);
  assert.deepEqual(now().gates.map((g: any) => [g.gateId, g.name, g.feature]), [["gate:billing:3-spec:1", "Specification", "billing"]]);
  await a.stop(); await until("its end", () => now()?.state === "not running"); assert.deepEqual([now().gates, now().waits], [[], null]);
  listed.splice(listed.findIndex((l) => l.id === "orders"), 1); const again = await add("orders"); await door.factories.up({ id: "orders", name: "orders", store: again.store }); await until("its return", () => now()?.state === "idle"); r.destroy();
  assert.equal(new Set(frames.map((f) => JSON.stringify(f))).size >= frames.length - 1, true, "nothing is said that says nothing new"); assert.equal((await get("/api/frame")).json.fed, 3);
}));
test("a door that starts later than its owners finds them", () => withDoor(async ({ door, get }) => {
  assert.deepEqual(door.factories.now().map((f) => [f.id, f.state]), [["a", "idle"], ["b", "idle"]]); assert.equal((await get("/f/b/api/gate")).json.from, "b"); assert.equal((await get("/f/a/api/gate")).json.from, "a");
}, { before: ["a", "b"] }));
test("two factories with one name have two addresses, and one that nobody registered is there while it runs", () => withDoor(async ({ door, add, listed, until }) => {
  const a = await add("shop"), other = await (await import("./support.ts")).stand(join(a.store, ".."), "elsewhere"); await door.factories.up({ id: "shop", name: "shop", store: a.store }); await door.factories.up({ id: "shop", name: "shop", store: other.store });
  assert.deepEqual(door.factories.now().map((f) => f.id), ["shop", "shop-2"]); assert.equal(listed.length, 1); await other.stop(); await until("it is gone", () => door.factories.now().length === 1);
}));
test("every address answers: a page, or that it is not built and where it can be done until then; an unknown one says so", () => withDoor(async ({ get, post }) => {
  for (const [path, p] of [...Object.entries(WORKSHOP_PAGES), ...Object.entries(FACTORY_PAGES).map(([k, v]) => [`/f/a/${k}`, v] as const)]) { const r = await get(path); assert.equal(r.status, 200, path); assert.match(String(r.headers["content-security-policy"]), /default-src 'none'.*frame-ancestors 'none'/); assert.doesNotMatch(String(r.headers["content-security-policy"]), /unsafe|\*|https?:/); if (!p.file) { assert.match(r.text, /This page is not built yet\. It comes with part \d/, path); assert.ok(p.part && p.until, path); } }
  for (const p of ["/nothing", "/f/a/nothing", "/f/a/__proto__", "/f/nobody/", "/f/nobody/bench", "/f/%E0%A4%A/", "/constructor", "/f/a/s17-bench.html", "/factories.html", "/front-door.json"]) { const r = await get(p); assert.equal(r.status, 404, p); assert.match(r.text, /There is no such page/); assert.ok(!r.text.includes("nobody") && !r.text.includes("nothing"), "what was typed is not said back"); }
  for (const p of ["/api/nothing", "/f/nobody/api/gate", "/api/bench"]) assert.equal((await get(p)).json?.error !== undefined, true, p); assert.equal((await post("/f/a/bench")).status, 404); assert.equal((await post("/api/frame")).status, 404);
}, { before: ["a"] }));
test("the addresses of before lead on to the new ones, and a page without a factory means the one used last", () => withDoor(async ({ get, door }) => {
  const to = async (p: string) => (await get(p)).headers.location; assert.equal(await to("/s17-bench.html?secret=1"), "/f/a/bench?secret=1"); await get("/f/b/bench"); assert.equal(await to("/s8-knowledge.html"), "/f/b/knowledge"); assert.equal(await to("/concepts"), "/f/b/concepts"); assert.equal(await to("/s9-models-and-policy.html"), "/policy"); assert.equal(await to("/s1-workshop-overview.html"), "/"); assert.equal(await to("/f/a"), "/f/a/");
  assert.equal((await get("/api/frame")).json.usual, "b"); assert.equal((await get("/api/feed/item")).status, 404, "the Feed is answered by a factory"); assert.ok(door.url.startsWith(`http://127.0.0.1:${door.port}/?secret=`));
}, { before: ["a", "b"] }));
test("the menu holds built pages only", () => withDoor(async ({ get }) => { const m = (await get("/api/frame")).json.menu; assert.deepEqual(m.map((x: any) => x.name), ["Needs you", "Feed", "Factories", "Concepts", "Knowledge", "Bench", "Records", "Team space", "Models & policy", "Health"]); }));
test("an owner that runs alone opens on its factory", () => withDoor(async ({ get }) => { assert.equal((await get("/")).headers.location, "/f/a/"); assert.equal((await get("/api/frame")).json.alone, true); }, { before: ["a"], alone: true }));
test("the memory is measured or unknown, and a step is said in words", () => { const m = memoryNow(); assert.ok(m === null || (m.used >= 0 && m.used <= m.total && m.total > 0)); assert.equal(inWords("author:3-spec:1"), "writes: Specification"); assert.equal(inWords("wiki-ingest"), "works on: wiki-ingest"); });
