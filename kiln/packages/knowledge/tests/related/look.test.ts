// r64 T015 to T018 (FR-012 to FR-018, SC-004, SC-005, SC-007): a look through a whole base with a played model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { TurnInput } from "#durable/types.ts";
import { showRecord } from "#durable/record/tools.ts";
import type { Linking } from "#knowledge/related/after-adding.ts";
import { decideRelated, standOf } from "#knowledge/related/decide.ts";
import { decideLook, drive, lookNow, offerFor, resumeLooks, type LookNow, type Offer } from "#knowledge/related/look.ts";
import { askedPage, plays } from "../support/look-play.ts";
import { PLANTED, relatedBase } from "../support/related-base.ts";
import { room, type Room } from "../support/related-room.ts";
import { commit, page } from "../support/vaults.ts";

const ALL = relatedBase(), M = "ollama:played", BY = "human@anna";
const SOME = Object.fromEntries(["payment-retries", "bank-rules", "card-rules-2024", "refunds", "returns", "canteen"].map((n) => [`pages/${n}.md`, ALL[`pages/${n}.md`]]));
const d = (r: Room, model: () => string | null = () => M): Linking => ({ f: r.f, vaults: r.vaults, storeDir: r.store, model });
const offer = async (r: Room, all = false): Promise<Offer> => { const o = await offerFor(d(r), "factory", all); assert.ok(!("why" in o), JSON.stringify(o)); return o; };
const good = (x: LookNow | { refused: string; detail: string }): LookNow => { assert.ok(!("refused" in x), JSON.stringify(x)); return x; };
const why = (x: unknown): string => (x as { detail?: string }).detail ?? "it was not refused";
const start = async (r: Room, o: { key?: string; all?: boolean; mostUsd?: number } = {}): Promise<LookNow> => good(await decideLook(d(r), "factory", o.key ?? "s1", BY, { do: "look", model: M, mostUsd: o.mostUsd ?? 1, ...(o.all ? { all: true } : {}) }));
async function till(r: Room, ok: (l: LookNow) => boolean): Promise<LookNow> { for (let i = 0; i < 1200; i++) { const l = await lookNow(r.store, "factory"); if (l && ok(l)) return l; await new Promise((x) => setTimeout(x, 25)); } throw new Error(`it did not come to that: ${JSON.stringify(await lookNow(r.store, "factory"))}`); }
const over = (r: Room): Promise<LookNow> => till(r, (l) => l.state !== "running");
const events = async (r: Room, type: string): Promise<Record<string, unknown>[]> => (await showRecord(r.store)).filter((e) => e.type === type).map((e) => e.data as Record<string, unknown>);
const judged = (r: Room): string[] => r.asked.filter((i) => i.brief!.startsWith("Step 2")).map((i) => askedPage(i.brief!));
const place = (r: Room) => ({ f: r.f, vaults: r.vaults, scope: "factory" as const, storeDir: r.store });

test("the offer: what is read, by which model, and what it costs, without asking a model", () => room({ factory: SOME }, async (r) => {
  const o = await offer(r); assert.deepEqual([o.total, o.pages, o.leftOut.restricted, o.model, o.where, o.likelyUsd, o.mostUsd, o.minutes, o.last], [6, 6, 0, M, "local", 0, 0, null, null]); assert.equal(r.asked.length, 0);
  assert.match((await offerFor(d(r, () => null), "factory") as { why: string }).why, /page-linker/);
}));
test("a whole base: every page is read once, the planted relations are found, and no page is changed", () => room({ factory: ALL }, async (r) => {
  const commits = r.log().length; await start(r); const l = await over(r); assert.equal(l.state, "done"); assert.deepEqual([l.pages, l.read, l.found], [40, 40, PLANTED.length]); assert.equal(new Set(judged(r)).size, judged(r).length);
  for (const [path, text] of Object.entries(ALL)) if (path.startsWith("pages/")) assert.equal(r.page(path.slice(6, -3)), text); assert.equal(r.log().length, commits);
  const docs = [...(await r.view()).docs.values()]; assert.equal(docs.length, PLANTED.length); assert.ok(docs.every((x) => standOf(x).state === "open" && standOf(x).lines.length === 0));
  assert.deepEqual((await events(r, "wiki.related-look-completed"))[0], { look: l.id, read: 40, found: PLANTED.length, dropped: 0, by: null }); assert.equal((await events(r, "wiki.related-look-started")).length, 1);
  const o = await offer(r); assert.equal(o.pages, 0); assert.equal(o.total, 40); assert.equal(o.last!.read, 40); assert.match(why(await decideLook(d(r), "factory", "s2", BY, { do: "look", model: M, mostUsd: 1 })), /no page is new or changed/);
}, plays));
test("stopped by a person, and gone on with: nothing is read twice, and what it had stays", () => { let n = 0, here: Room; return room({ factory: SOME }, async (r) => {
  here = r; const { id } = await start(r); const s = await till(r, (l) => l.state === "stopped"); await drive(d(r), "factory", id); const had = (await lookNow(r.store, "factory"))!.read; assert.ok(had < 6 && had >= 1); assert.match(s.why!, /stopped by anna/);
  assert.match(why(await decideLook(d(r), "factory", "other", BY, { do: "look", model: M, mostUsd: 1 })), /go on with it, or leave it/); assert.match(why(await decideLook(d(r), "factory", "x2", BY, { do: "stop", look: id })), /stopped already/);
  good(await decideLook(d(r), "factory", "g1", BY, { do: "go-on", look: id })); const l = await over(r); assert.deepEqual([l.state, l.read, l.found], ["done", 6, 3]); assert.equal(new Set(judged(r)).size, judged(r).length); assert.equal((await events(r, "wiki.related-look-stopped"))[0].why, "person");
}, async (told) => { if (++n === 4) good(await decideLook(d(here), "factory", "x1", BY, { do: "stop", look: (await lookNow(here.store, "factory"))!.id })); return plays(told); }); });
test("left at that: it is over with what it has", () => { let n = 0, here: Room; return room({ factory: SOME }, async (r) => {
  here = r; const { id } = await start(r); await till(r, (l) => l.state === "stopped"); await drive(d(r), "factory", id); const l = good(await decideLook(d(r), "factory", "l1", "human@ben", { do: "leave", look: id })); assert.equal(l.state, "done"); assert.ok(l.read < 6); assert.equal((await events(r, "wiki.related-look-completed"))[0].by, "human@ben");
  assert.equal((await offer(r)).pages, 6 - l.read, "the next look reads only the rest");
}, async (told) => { if (++n === 3) good(await decideLook(d(here), "factory", "x1", BY, { do: "stop", look: (await lookNow(here.store, "factory"))!.id })); return plays(told); }); });
const paying = async (told: string, i: TurnInput): Promise<string> => { const id = await i.purse!.reserve(0.02); if (id === null) throw new Error("not sent"); await i.purse!.settle(id, 0.01); return plays(told); };
test("the limit: it stops before it would go over it, says so, and goes on with a higher one", () => room({ factory: SOME }, async (r) => {
  const { id } = await start(r, { mostUsd: 0.05 }), s = await over(r); assert.equal(s.state, "limit"); assert.ok(s.spentUsd <= 0.05, String(s.spentUsd)); assert.ok(s.read < 6); assert.equal((await events(r, "wiki.related-look-stopped"))[0].why, "limit"); await drive(d(r), "factory", id);
  assert.match(why(await decideLook(d(r), "factory", "g1", BY, { do: "go-on", look: id })), /name a higher amount/); good(await decideLook(d(r), "factory", "g2", BY, { do: "go-on", look: id, mostUsd: 1 }));
  const l = await over(r); assert.deepEqual([l.state, l.read, l.found, l.mostUsd], ["done", 6, 3, 1]); assert.ok(Math.abs(l.spentUsd - 0.01 * r.asked.filter((x) => x.role === "page-linker").length) < 0.02);
}, paying));
test("the model fails once: it is asked again. Twice: the look stops there and goes on later", () => { let n = 0, broken = 1; return room({ factory: SOME }, async (r) => {
  await start(r); assert.equal((await over(r)).state, "done"); broken = 1000; n = 0;
  const { id } = await start(r, { key: "s2", all: true }), s = await over(r); assert.equal(s.state, "failed"); assert.match(s.why!, /did not answer: .*overloaded/); assert.equal(s.read, 0); await drive(d(r), "factory", id);
  broken = 0; good(await decideLook(d(r), "factory", "g1", BY, { do: "go-on", look: id })); assert.deepEqual([(await over(r)).state, (await lookNow(r.store, "factory"))!.read], ["done", 6]);
}, (told) => { if (n++ < broken) throw new Error("503 overloaded"); return plays(told); }); });
test("an answer that cannot be read is asked for once more, and then counted", () => room({ factory: SOME }, async (r) => { await start(r); const l = await over(r); assert.equal(l.state, "done"); assert.equal(l.dropped.unreadable, 6); assert.equal(l.found, 0); assert.equal(judged(r).length, 12); }, (told) => (told.startsWith("Step 1") ? '{"pages": []}' : "Nothing to say.")));
test("the settings name another model: the start is refused; a look that runs waits for a person", () => { let model = M; let n = 0; return room({ factory: SOME }, async (r) => {
  const at = d(r, () => model); assert.match(why(await decideLook(at, "factory", "s0", BY, { do: "look", model: "ollama:other", mostUsd: 1 })), /the settings name ollama:played now/);
  const { id } = good(await decideLook(at, "factory", "s1", BY, { do: "look", model: M, mostUsd: 1 })), s = await over(r); assert.equal(s.state, "stopped"); assert.match(s.why!, /ollama:other/); assert.equal((await events(r, "wiki.related-look-stopped"))[0].why, "settings"); await drive(at, "factory", id);
  assert.match(why(await decideLook(at, "factory", "g1", BY, { do: "go-on", look: id })), /say that it may go on with that one/); good(await decideLook(at, "factory", "g2", BY, { do: "go-on", look: id, model: "ollama:other" })); const l = await over(r); assert.deepEqual([l.state, l.model, l.read], ["done", "ollama:other", 6]);
}, (told) => { if (++n === 4) model = "ollama:other"; return plays(told); }); });
test("two starts at once: one look; the same key again is the same one", () => room({ factory: SOME }, async (r) => {
  const two = await Promise.all(["a", "b"].map((key) => decideLook(d(r), "factory", key, BY, { do: "look", model: M, mostUsd: 1 }))); assert.equal(two.filter((x) => "refused" in x).length, 1); const l = await over(r); const key = "refused" in two[0] ? "b" : "a";
  assert.equal(good(await decideLook(d(r), "factory", key, BY, { do: "look", model: M, mostUsd: 1 })).id, l.id); assert.equal((await events(r, "wiki.related-look-started")).length, 1);
}, plays));
test("a feature gets its turn in between: the lane is free after each request", () => { let here: Room, made = false; const order: string[] = []; return room({ factory: SOME }, async (r) => {
  here = r; await start(r); assert.equal((await over(r)).state, "done"); const at = order.indexOf("worker"); assert.ok(at > 0 && at < order.length - 1, order.join());
}, async (told, i) => { order.push(i.role!); if (i.role === "worker") return "done"; if (!made) { made = true; await here.f.tasks.create("feat", "kiln.unit", { label: "feature", steps: 1, needsLane: true, model: M, role: "worker", workspace: here.dir }, { kind: "factory" }); } return plays(told); }); });
test("a later look reads what is new or changed, against all; what was turned down does not come back, also not in a full one", () => room({ factory: SOME }, async (r) => {
  await start(r); await over(r); const v = await r.view(), keys = [...v.docs.keys()]; assert.equal(keys.length, 3);
  const no = await decideRelated(place(r), "t1", BY, { do: "turn-down", relations: keys.map((key) => ({ key })) }); assert.ok(!("refused" in no) && no.done.length === 3); const before = r.asked.length;
  const root = r.vaults.factory; writeFileSync(join(root, "pages/new-one.md"), page("A new one", "The bank and refunds are named here.")); writeFileSync(join(root, "pages/canteen.md"), `${r.page("canteen")}\nOn Fridays there is fish.\n`); commit(root);
  assert.equal((await offer(r)).pages, 2); await start(r, { key: "s2" }); assert.equal((await over(r)).read, 2); assert.deepEqual([...new Set(r.asked.slice(before).map((i) => askedPage(i.brief!)))].sort(), ["canteen", "new-one"]);
  for (const key of ["s3", "s4"]) { await start(r, { key, all: true }); const l = await over(r); assert.deepEqual([l.state, l.read, l.found], ["done", 7, 0]); } assert.ok([...(await r.view()).docs.values()].every((x) => standOf(x).state === "turned-down"));
}, plays));
test("accepting a suggestion makes no page one that has changed", () => room({ factory: SOME }, async (r) => { await start(r); await over(r); const keys = [...(await r.view()).docs.keys()]; await decideRelated(place(r), "t1", BY, { do: "accept", relations: keys.map((key) => ({ key })) }); assert.match(r.page("payment-retries"), /## Related/); assert.equal((await offer(r)).pages, 0); }, plays));
test("the factory ends and starts again: the look goes on by itself, and a stopped one does not", () => { let slow = true; return room({ factory: SOME }, async (r) => {
  await start(r); await till(r, (l) => l.read >= 2); await r.again(); slow = false; assert.equal((await resumeLooks(d(r))).length, 1); const l = await over(r); assert.deepEqual([l.state, l.read, l.found], ["done", 6, 3]); assert.deepEqual(await resumeLooks(d(r)), []);
}, async (told) => { if (slow) await new Promise((x) => setTimeout(x, 60)); return plays(told); }); });
