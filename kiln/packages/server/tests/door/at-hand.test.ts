// r61 T019 to T022, T026, T027 (FR-020, FR-025, FR-026, SC-005): what the front door answers by itself, over real records.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { AtHand } from "#server/door/at-hand.ts";
import { Factories, type Known } from "#server/door/factories.ts";
import { drive, PLAIN } from "../../../durable/tests/walk/support.ts";
import { withDoor } from "./support.ts";

const ME = "human@anna", H = 3_600_000;
async function shop(run: (x: { hostDir: string; add(name: string): Promise<Factory>; at: AtHand; clock: { now: number }; list: Known[] }) => Promise<void>): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k61-hand-"))), hostDir = join(dir, "host"), open: Factory[] = [], list: Known[] = [], clock = { now: Date.now() }; mkdirSync(hostDir);
  const factories = new Factories({ list: () => list, changed: () => {} }), at = new AtHand({ hostDir, me: () => ME, factories: () => factories, now: () => clock.now });
  try { await run({ hostDir, at, clock, list, add: async (name) => { const store = join(dir, name), f = await openFactory({ store }); open.push(f); await f.ready; list.push({ id: name, name, store }); factories.refresh(); return f; } }); }
  finally { factories.close(); for (const f of open) await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const upTo = (key: string) => (g: { gateKey: string }) => (g.gateKey === key ? undefined : { decidedBy: ME });

test("the account begins at the first visit, goes on over pages that are only opened, and begins again when it is closed", () => shop(async ({ add, at, clock }) => {
  const f = await add("billing"), back = async (): Promise<any> => at.comingBack();
  assert.equal((await back()).factories[0].decided.length, 0);
  await f.walks.admit("a", "retries", PLAIN); await drive(f, "retries", upTo("3-spec"));
  clock.now += 90 * 60_000; let b = await back(); assert.equal(b.awaySince, null); assert.deepEqual(b.factories[0].decided.map((d: any) => [d.gate, d.by, d.delegated]), [["Roadmap gate", "you", false], ["Concept", "you", false], ["Architecture", "you", false]]); assert.deepEqual(b.delegated, []);
  assert.equal(b.factories[0].came.at(-1).gate, "Specification"); assert.ok(b.factories[0].steps > 0);
  clock.now += 60 * H; b = await back(); assert.equal(b.awaySince, clock.now - 60 * H, "since when they were last here"); assert.equal(b.factories[0].decided.length, 3); assert.equal((await at.today() as any).away.delegated, 0);
  await drive(f, "retries", upTo("4-plan")); await at.seen({ at: b.at, seen: b.seen }); b = await back(); assert.equal(b.awaySince, null); assert.deepEqual(b.factories[0].decided.map((d: any) => d.gate), ["Specification"], "what came while it was read is not passed over");
  await at.seen(); b = await back(); assert.equal(b.factories[0].decided.length, 0);
}));
test("a step that went on after a stop is told as that, also when it began before the account", () => shop(async ({ add, at }) => {
  const f = await add("billing"); await f.walks.admit("a", "retries", PLAIN); await drive(f, "retries", upTo("3-spec")); const { eventsSince, startedBefore } = await import("#server/records.ts");
  const store = (at as any).o.factories().places()[0].store, { events } = await eventsSince(store, { seq: 0 }), i = events.findIndex((e) => e.type === "unit.started"), again = { ...events[i]!, seq: events.at(-1)!.seq + 1 };
  assert.deepEqual([...(await startedBefore(store, [again]))].includes(Number((again.data as any).unit)), true); assert.equal((await startedBefore(store, events)).size, 0);
}));
test("Records: every factory, by name, outcome and factory, in parts, and one that cannot be read is named", () => shop(async ({ add, at, list, hostDir }) => {
  const a = await add("billing"), b = await add("orders"); await a.walks.admit("a", "retries", PLAIN); await drive(a, "retries"); await b.walks.admit("b", "export", PLAIN); await drive(b, "export", upTo("2-architecture"));
  const all: any = await at.records({}); assert.deepEqual(all.features.map((l: any) => [l.name, l.factoryName, l.outcome]), [["export", "orders", "waits"], ["retries", "billing", "merged"]]);
  assert.deepEqual((await at.records({ outcome: "merged" }) as any).features.map((l: any) => l.name), ["retries"]); assert.equal((await at.records({ text: "EXP" }) as any).found, 1); assert.equal((await at.records({ factory: "billing" }) as any).found, 1);
  await assert.rejects(at.records({ factory: "nobody" }), /no such factory/); await assert.rejects(at.feature("billing", "nothing"), /no such feature/); assert.equal((await at.feature("orders", "export") as any).line.outcome, "waits");
  list.push({ id: "gone", name: "gone", store: join(hostDir, "gone") }); (at as any).o.factories().refresh(); assert.deepEqual((await at.records({}) as any).trouble, [{ id: "gone", name: "gone" }]); assert.equal((await at.comingBack() as any).factories.at(-1).trouble, "its record cannot be read now");
}));
test("Needs you: from every factory, with the page of each thing, no terminal command, the workshop's own things once, and the silent ones named", () => withDoor(async ({ add, door, get, listed, root, until }) => {
  const gate = { section: "waiting-on-you", headline: "Code review — retries", blocks: "retries", stakes: 1, blockingOthers: false, waitingSince: 5, gateId: "gate:retries:6-review:2", through: "judged" };
  const feed = { section: "worth-knowing", headline: "From your feed: Add a limit (kiln feed item --id f1)", blocks: null, stakes: 1, blockingOthers: false, waitingSince: 9, about: { kind: "feed", itemId: "f1" } };
  const a = await add("billing"), b = await add("orders"); a.needs = [gate, feed, { ...gate, section: "worth-knowing", headline: "Concept — retries: approve", gateId: "gate:retries:1-concept:1", decidedBy: ME }]; b.needs = [feed, { section: "waiting-on-you", headline: "A step wants to use shell: builds the code", blocks: null, stakes: 2, blockingOthers: false, waitingSince: 7, about: { kind: "risky", unit: 4, tool: "shell" } }];
  listed.push({ id: "mobile", name: "mobile", store: join(root, "mobile") }); door.look(); for (const x of [a, b]) await door.factories.up({ id: x.store.split("/").at(-1)!, name: x.store.split("/").at(-1)!, store: x.store }); await until("both", async () => (await get("/api/needs")).json.silent.length === 1);
  const n = (await get("/api/needs")).json; assert.deepEqual(n.items.map((i: any) => [i.section, i.kind, i.from, i.to]), [["waiting", "command", "orders", "/f/orders/"], ["waiting", "gate", "billing", "/f/billing/gate#/gate%3Aretries%3A6-review%3A2"], ["worth-knowing", "decided", "billing", "/f/billing/feature#/retries"], ["suggestion", "feed", "Workshop", "/feed#/item/f1"]]);
  assert.deepEqual(n.silent.map((s: any) => s.name), ["mobile"]); assert.doesNotMatch(JSON.stringify(n.items.map((i: any) => i.text)), /kiln |human@|6-review/); assert.equal(n.items[2].text, "Concept of retries: you approved");
}));
test("the Roadmap gate asks about the roadmap when the factory opened it, and about the feature otherwise", () => withDoor(async ({ add, door, get, until }) => {
  const gate = (subject: string): object => ({ section: "waiting-on-you", headline: `Roadmap — ${subject}`, blocks: subject, stakes: 1, blockingOthers: false, waitingSince: 5, gateId: `gate:${subject}:gate0:82` }), a = await add("billing"); a.needs = [gate("billing"), gate("retries")];
  door.look(); await door.factories.up({ id: "billing", name: "billing", store: a.store }); await until("both", async () => (await get("/api/needs")).json.items.length === 2);
  assert.deepEqual((await get("/api/needs")).json.items.map((i: any) => i.text).sort(), ["Is the roadmap of billing right?", "May retries begin?"]);
}));
test("the door answers them with the secret only, says what is wrong in words, and closes the account only up to what was read", () => withDoor(async ({ get, post, door, add, listed, root }) => {
  const { raw } = await import("./support.ts"); await add("billing"); door.look();
  for (const p of ["/api/today", "/api/needs", "/api/records", "/api/coming-back", "/f/billing/api/record/whole"]) assert.equal((await raw(door.port, p, { headers: { host: `127.0.0.1:${door.port}`, cookie: `kiln_secret=${door.secret}` } })).status, 403, p);
  assert.equal((await get("/api/records?from=x")).status, 400); assert.equal((await get(`/api/records?text=${"x".repeat(300)}`)).status, 400); assert.equal((await get("/api/records?factory=zz")).status, 404);
  assert.equal((await get("/f/billing/api/record/feature?name=x")).status, 404); listed.push({ id: "gone", name: "gone", store: join(root, "gone") }); door.look(); const bad = await get("/f/gone/api/record/feature?name=x"); assert.equal(bad.status, 500); assert.equal(existsSync(join(root, "gone")), false, "looking begins no record"); assert.doesNotMatch(bad.text, /\/|sqlite/i);
  for (const b of [{}, { at: 1 }, { at: 1, seen: { billing: -1 } }, { at: 1, seen: {}, person: "mara" }]) assert.equal((await post("/api/coming-back/close", b)).status, 400); assert.equal((await post("/api/coming-back/close", { at: Date.now(), seen: { billing: 1 } })).status, 200); assert.equal((await get("/api/coming-back/close")).status, 404);
}));
