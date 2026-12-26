// r36 T023 to T026 (FR-030 to FR-035, SC-004): a factory and its features after any entry are what was shown live at that entry, and an entry leads to what caused it.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { catalog } from "#contracts/events/catalog/index.ts";
import { openFactory } from "#durable/factory.ts";
import { openStore } from "#durable/library/open.ts";
import { appendEvent } from "#durable/record/append.ts";
import { entrySays } from "#server/entry-words.ts";
import { factoryAt, momentOf, NoMoment, whyOf } from "#server/past.ts";
import { entriesOf, featureRecord, featuresOf, headSeq } from "#server/records.ts";
import { drive, PLAIN } from "../../durable/tests/walk/support.ts";
import { ME, min, Story, T0, write, type Made } from "./support/made-record.ts";
import { BEN, big } from "./support/big-story.ts";

async function place(run: (store: string, dir: string) => Promise<void>): Promise<void> { const dir = mkdtempSync(join(tmpdir(), "k36-past-")); mkdirSync(join(dir, "host")); try { await run(join(dir, "s"), dir); } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); } }
/** Every kind of end, a stop, a failure, a hand-over and the lane, laid into the long feature. */
function stories(): Story[] {
  const gone = new Story("gone").gate(20, 30, "gate0").admit(30).gate(40, 50, "1-concept", "reject"); gone.put(50, "walk.left-lane", { from: "1-concept", round: 1, noteRef: "x", noteDigest: "a".repeat(64) });
  const no = new Story("no").gate(60, 70, "gate0", "reject"); no.put(70, "walk.not-admitted", { gate: "gate:no:gate0:1", round: 1, noteRef: "x", noteDigest: "a".repeat(64) });
  const s = new Story("late").gate(80, 90, "gate0", "approve", BEN).admit(90).put(91, "delegation.armed", { of: "g", by: ME, at: "x" }), u = s.begin(100, "author:1-concept:1", true); s.lane(101, u, true).lane(4440, u, false, "owner-restart").lane(4441, u, true).again(4441, u, "author:1-concept:1", true); s.lane(4450, u, false).put(4450, "unit.failed", { unit: u, label: "author:1-concept:1", owner: "task:1", reason: "no answer" }, { subject: `unit:${u}` }).put(4460, "delegation.ended", { reason: "disarmed", by: ME });
  s.again(4470, u, "author:1-concept:1", true); s.end(4480, u, "author:1-concept:1").open(4480, "1-concept"); return [big(), gone, no, s];
}

test("SC-004: after every entry of a made record, the factory and each feature are what they were live, and the last entry is now", () => place(async (store, dir) => {
  const all = stories(), rows: Made[] = all.flatMap((s) => s.all).map((e, i) => ({ e, i })).sort((a, b) => a.e.minute - b.e.minute || a.i - b.i).map((x) => x.e), live: { lines: unknown; records: Map<string, unknown> }[] = [], hostDir = join(dir, "host"), one = new Story("x"); assert.ok(rows.length > 70, String(rows.length));
  const read = (feature: string, then?: { entry: number; at: number }) => featureRecord({ store, feature, factory: "shop", hostDir, me: ME, running: true, ...(then ? { then } : {}) });
  mock.timers.enable({ apis: ["Date"], now: T0 });
  try {
    for (const r of rows) { one.all.length = 0; one.all.push(r); await write(store, one); mock.timers.setTime(T0 + r.minute * min); const records = new Map<string, unknown>(); for (const s of all) records.set(s.feature, await read(s.feature)); live.push({ lines: await featuresOf(store, ME), records }); }
    mock.timers.setTime(T0 + 90 * 1440 * min); assert.equal(await headSeq(store), rows.length);
    for (let n = 1; n <= rows.length; n++) {
      const m = (await momentOf(store, { entry: n }))!, was = live[n - 1]!; assert.equal(m.at, T0 + rows[n - 1]!.minute * min); assert.deepEqual(await featuresOf(store, ME, n), was.lines, `the features after entry ${n}`);
      const now = await factoryAt(store, { entry: n }, ME), lines = was.lines as { feature: string; now: string; outcome: string; ended: number | null }[], open = lines.filter((l) => l.ended === null || l.outcome === "stopped"); assert.deepEqual(now.features.map((f) => [f.feature, f.now]).sort(), open.map((l) => [l.feature, l.now]).sort()); assert.equal(now.finished, lines.length - open.length);
      for (const s of all) { const { today, ...then } = (await read(s.feature, { entry: n, at: m.at })) ?? { today: null }; if (was.records.get(s.feature) === null) assert.equal(today, null, `${s.feature} had not begun at ${n}`); else { assert.deepEqual(then, was.records.get(s.feature), `${s.feature} after entry ${n}`); assert.match(today![0]!, /today’s documents/); } }
    }
  } finally { mock.timers.reset(); }
}));

test("a real factory at work: what was shown at an entry is shown for it later, also when the feature is in its archive", () => place(async (store, dir) => {
  const f = await openFactory({ store }), seen = new Map<number, { lines: unknown; r: any }>(), hostDir = join(dir, "host"), read = (then?: { entry: number; at: number }): Promise<any> => featureRecord({ store, feature: "billing", factory: "shop", hostDir, me: ME, running: true, ...(then ? { then } : {}) }), plain = (r: any): any => { const { journey, today, ...rest } = r; void today; return { ...rest, stops: journey?.stops.map((s: any) => [s.key, s.state === "works" || s.state === "waits", s.rounds.length]) }; };
  try {
    await f.ready; await f.walks.admit("a1", "billing", PLAIN); let sent = false;
    const look = async (): Promise<void> => { for (let i = 0; i < 20; i++) { const a = await headSeq(store), lines = await featuresOf(store, ME), r = await read(); if (a === await headSeq(store)) { seen.set(a, { lines, r }); return; } } };
    for (let ended = false; !ended;) ended = !(await drive(f, "billing", (g, n) => { if (n > 0) return undefined; if (g.gateKey === "3-spec" && !sent) { sent = true; return { kind: "reject", decidedBy: ME, target: "1-concept", note: "the limit is missing" } as never; } return { kind: "approve", decidedBy: ME }; }).then(async (x) => { await look(); return x; })).last.openGate;
    for (let i = 0; i < 400 && !(await featuresOf(store))[0]?.archived; i++) await new Promise((r) => setTimeout(r, 25)); assert.equal((await featuresOf(store))[0]!.archived, true); await look();
  } finally { await f.close(); }
  assert.ok(seen.size > 8, String(seen.size)); let noted = 0;
  for (const [entry, was] of seen) { const m = (await momentOf(store, { entry }))!; assert.deepEqual(await featuresOf(store, ME, entry), was.lines); const then = await read({ entry, at: m.at }); assert.deepEqual(plain(then), plain(was.r), `after entry ${entry}`); noted += then.gates.some((g: any) => g.note === "the limit is missing") ? 1 : 0; }
  assert.ok(noted > 3, "the words of a decision come from the archive, also for a moment before there was one");
  // FR-032: what cannot be known any more is said, and the rest stands
  const [entry, was] = [...seen][seen.size - 2]!, m = (await momentOf(store, { entry }))!; rmSync(join(store, "archive"), { recursive: true }); const less = await read({ entry, at: m.at }); assert.deepEqual(less.today.length, 2); assert.match(less.today[1], /cannot be read any more, so its notes and models are not known/); assert.equal(less.gates.length, was.r.gates.length); assert.ok(less.gates.every((g: any) => g.note === undefined)); assert.equal(less.archive, was.r.archive);
}));

test("a moment by its entry or by a time; before the first entry there is none; a number that the record does not have is refused", () => place(async (store) => {
  await write(store, ...stories()); const last = await headSeq(store), at = async (minute: number) => await momentOf(store, { time: T0 + minute * min });
  assert.equal(await at(-1), null); assert.equal((await at(1e6))!.entry, last); const m = (await at(65))!, { entries } = await entriesOf(store, { before: m.entry + 2 }); assert.ok(entries[1]!.at <= T0 + 65 * min && entries[0]!.at > T0 + 65 * min); assert.equal((await at(70))!.written, T0 + 70 * min, "all entries of one time belong to it");
  for (const q of [{ entry: 0 }, { entry: last + 1 }, { entry: 1.5 }, { time: NaN }, {}]) await assert.rejects(momentOf(store, q), NoMoment); const before = await factoryAt(store, { time: T0 - min }); assert.equal(before.moment, null); assert.deepEqual(before.features, []); assert.equal(before.first!.at, T0);
}));

test("the lane, whose turn it is, what came next, the next decision and the next stop", () => place(async (store) => {
  const s = new Story("one").gate(0, 1, "gate0").admit(1), a = s.begin(2, "author:1-concept:1", true); s.lane(3, a, true); const b = s.begin(4, "judge:3-spec:1", true); s.start(100).lane(100, a, false, "owner-restart").lane(101, a, true); s.lane(110, a, false).end(110, a, "author:1-concept:1").lane(111, b, true); s.gate(120, 130, "1-concept"); await write(store, s);
  const p = await factoryAt(store, { time: T0 + 50 * min }, ME); assert.deepEqual(p.lane, { model: "m", does: "writes: Concept", feature: "one" }); assert.deepEqual(p.turn, [{ does: "judges: Specification", feature: "one" }]); assert.equal(p.again, T0 + 100 * min); assert.equal(p.written, T0 + 4 * min); assert.equal(p.moment!.at, T0 + 50 * min);
  assert.match(p.next[0]!.says, /^KILN started\. It had not run since entry \d+\.$/); assert.ok(p.next.every((x) => !/lane/i.test(x.says) || /started/.test(x.says))); const [d] = (await entriesOf(store, { before: p.decision! + 1 })).entries; assert.equal(d!.type, "gate.settled"); assert.equal(d!.at, T0 + 130 * min);
  const first = await factoryAt(store, { entry: 1 }, ME); assert.equal(first.stop, p.moment!.entry); assert.equal(p.stop, null); const end = await factoryAt(store, { entry: p.last!.seq }, ME); assert.deepEqual([end.next, end.more, end.decision, end.stop, end.lane!.does], [[], false, null, null, "judges: Specification"]);
}));

test("FR-034: what led to an entry: what it names, a step's plan, and where nothing is named the decision before it", () => place(async (store) => {
  const s = new Story("one").gate(0, 1, "gate0").admit(1), u = s.begin(2, "author:1-concept:1", true); s.lane(3, u, true).end(4, u, "author:1-concept:1"); s.put(5, "lane.swapped", { from: null, to: "m", swaps: 1 }, { subject: "lane", run: null }); await write(store, s, new Story("two").gate(0, 3, "gate0"));
  const st = await openStore({ dir: store, now: Date.now, kinds: [] } as never), done = (await entriesOf(store)).entries.find((e) => e.type === "unit.settled")!; await st.commit(async (tx) => { await appendEvent(tx, { type: "gate.opened", subject: "gate:one:1-concept:1", at: T0 + 6 * min, actor: "factory", cause: "", causeEvent: done.seq, correlation: "run:one", data: { briefRef: "a".repeat(64), gateKey: "1-concept", flow: "v2", round: 1 } }); }); await st.close();
  const w = await whyOf(store, await headSeq(store), ME); assert.deepEqual(w.links.map((l) => [l.says, l.how]), [["You approved Roadmap gate.", "before"], ["The step “writes: Concept” was planned.", "step"], ["The step “writes: Concept” is done.", "named"], ["Concept opened.", null]]); assert.equal(w.more, false);
  assert.ok(w.links.every((l) => l.feature === "one"), "never a decision of another feature"); const alone = (await entriesOf(store)).entries.find((e) => e.type === "lane.swapped")!; assert.deepEqual((await whyOf(store, alone.seq, ME)).links.map((l) => l.how), [null]); await assert.rejects(whyOf(store, 9999, ME), NoMoment);
}));

test("every kind of entry can be said; and reading writes nothing", () => place(async (store, dir) => {
  for (const type of catalog.keys()) { const says = entrySays({ type, subject: "x", actor: "factory", data: {}, seq: 1, time: "", causation: "", correlation: null } as never); assert.match(says, /^[^a-z].*[.]$/s, type); }
  await write(store, ...stories()); const files = (): string[] => readdirSync(dir, { recursive: true }).map(String).filter((f) => !/-(?:wal|shm)$/.test(f)).sort(), had = files(), db = (): string => readFileSync(join(store, readdirSync(store).find((f) => /\.(?:db|sqlite)/.test(f) && !/-(?:wal|shm)$/.test(f))!)).toString("base64"), was = db();
  await factoryAt(store, { entry: 30 }, ME); await whyOf(store, 30, ME); await featuresOf(store, ME, 30); assert.deepEqual(files(), had); assert.equal(db(), was);
}));
