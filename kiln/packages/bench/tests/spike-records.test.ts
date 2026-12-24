// r35 T005, T015 (data-model.md, research.md R8): what the private store keeps of a spike, which moves it allows, and the clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { BenchStore } from "#bench/store.ts";
import { secondsLeft, type Command } from "#bench/spike/records.ts";
import { withLab, type Lab } from "./support/spike.ts";

const MIN = 60_000;
const ran = { state: "done" as const, because: null, ms: 12.4, exit: 0, output: "41", outputCut: false, secretFlag: null, busy: false, moved: [], left: [] };
async function asked(l: Lab, spikeId: string, text: string, round = 0, session?: string): Promise<{ c: Command; session: string }> {
  const id = session ?? l.store.spikes.addSession(spikeId, "make it fast", "m", "local").id;
  return { session: id, c: l.store.spikes.ask({ spikeId, sessionId: id, round, text, purpose: "to see", commit: null, changed: 0, minutes: 10 }) };
}

test("a bench that existed before gets the new tables and loses nothing", () => withLab(async (l) => {
  l.store.setSetting("suggestions", "off");
  const s = l.store.createSession({ kind: "ask", factoryId: "alpha", question: "q" }), db = new DatabaseSync(join(l.store.dir, "bench.db"));
  for (const t of ["spike_command", "spike_measurement", "spike_said", "spike_session", "spike"]) db.exec(`DROP TABLE ${t}`);
  db.close();
  const again = new BenchStore(l.home);
  try { assert.equal(again.session(s.id)!.question, "q"); assert.equal(again.setting("suggestions"), "off"); assert.deepEqual(again.spikes.spikes(), []); } finally { again.close(); }
}));
test("a request is one request, however often its round is done; a yes needs the words that were shown and the plain confirmation before the first one", () => withLab(async (l) => {
  const s = await l.begin(), r = l.store.spikes, { c, session } = await asked(l, s.id, "node a.mjs");
  assert.equal((await asked(l, s.id, "node a.mjs", 0, session)).c.id, c.id);
  assert.throws(() => r.allow(c.id, "node a.mjs", false), /read each command/);
  r.setWarned(s.id);
  assert.throws(() => r.allow(c.id, "node a.mjs ", false), /not the one you were shown/);
  assert.equal(r.allow(c.id, "node a.mjs", false).state, "allowed");
  assert.throws(() => r.allow(c.id, "node a.mjs", false), /already allowed/);
  assert.equal((await asked(l, s.id, "node a.mjs", 1, session)).c.state, "asked", "a yes covers one run");
}));
test("a standing yes covers the same words and nothing else, in this spike only; a no counts once and ends it", () => withLab(async (l) => {
  const [s, other] = [await l.begin(), await l.begin()], r = l.store.spikes;
  r.setWarned(s.id); r.setWarned(other.id);
  const { c, session } = await asked(l, s.id, "npm test");
  r.allow(c.id, "npm test", true);
  const again = (await asked(l, s.id, "npm test", 1, session)).c;
  assert.deepEqual([again.state, again.byStanding], ["allowed", true]);
  for (const [i, text] of ["npm test ", "npm  test", "npm test\n", "npm Test"].entries()) assert.equal((await asked(l, s.id, text, 2 + i, session)).c.state, "asked", JSON.stringify(text));
  assert.equal((await asked(l, other.id, "npm test")).c.state, "asked");
  const no = (await asked(l, s.id, "rm x", 9, session)).c;
  assert.equal(r.refuse(no.id, "not that one").because, "not that one");
  const later = (await asked(l, s.id, "rm x", 10, session)).c;
  assert.equal(later.state, "asked", "the same words may be asked again");
  assert.equal(r.earlierNo(later)!.because, "not that one"); assert.equal(r.earlierNo(no), undefined);
}));
test("a command that was begun is never begun again; interrupted, it needs a new yes; one runs at a time", () => withLab(async (l) => {
  const s = await l.begin(), r = l.store.spikes, { c, session } = await asked(l, s.id, "x");
  r.setWarned(s.id); r.allow(c.id, "x", true); r.begin(c.id, "abc", false);
  assert.throws(() => r.begin(c.id, "abc", false)); const own = r.addOwn({ spikeId: s.id, text: "y", commit: null, minutes: 1 });
  assert.throws(() => r.begin(own.id, "abc", false), /still runs/); assert.throws(() => r.end(s.id, "abandoned"), /still runs/);
  r.interrupt(c.id);
  assert.equal((await asked(l, s.id, "x", 1, session)).c.state, "asked", "and the standing yes is gone");
  r.allow(c.id, "x", false); r.begin(c.id, "abc", false); const done = r.finish(c.id, ran);
  assert.deepEqual([done.state, done.ms, done.output], ["done", 12, "41"]); assert.throws(() => r.finish(c.id, ran));
}));
test("ended, a spike takes nothing more, and what still waited is withdrawn", () => withLab(async (l) => {
  const s = await l.begin(), r = l.store.spikes, { c } = await asked(l, s.id, "x");
  assert.deepEqual(r.waiting().map((w) => w.id), [c.id]);
  assert.equal(r.end(s.id, "abandoned", { because: "too slow" }).because, "too slow");
  assert.equal(r.command(c.id)!.state, "refused"); assert.deepEqual(r.waiting(), []);
  for (const act of [() => r.extend(s.id, 5), () => r.pause(s.id, true), () => r.addSession(s.id, "t", "m", "local"), () => r.addOwn({ spikeId: s.id, text: "x", commit: null, minutes: 1 }), () => r.end(s.id, "concluded", { answer: "yes" })]) assert.throws(act, /is abandoned/);
}));
test("the clock counts minutes in use: not a pause, not sleep, not what came before the spike, and once for two factories", () => withLab(async (l) => {
  const s = await l.begin({ minutes: 3 }), r = l.store.spikes, used = (): number => r.spike(s.id)!.usedSeconds, go = (ms: number): string[] => { l.clock.at += ms; return r.tick().map((x) => x.id); };
  go(0); go(MIN); assert.equal(used(), 60);
  go(8 * 60 * MIN); assert.equal(used(), 60, "it slept");
  r.pause(s.id, true); go(MIN); assert.equal(used(), 60); r.pause(s.id, false);
  go(400); go(400); go(400); assert.equal(used(), 61, "short looks add up");
  l.clock.at += MIN; const second = new BenchStore(l.home, { now: () => l.clock.at }); try { second.spikes.tick(); r.tick(); } finally { second.close(); }
  assert.equal(used(), 121);
  const late = await l.begin(); go(0); assert.equal(r.spike(late.id)!.usedSeconds, 0);
  assert.deepEqual(go(MIN), [s.id]); assert.equal(r.spike(s.id)!.state, "time-up"); assert.equal(secondsLeft(r.spike(s.id)!), 0);
  go(MIN); assert.equal(used(), 181, "it stands still");
  assert.equal(r.extend(s.id, 30).state, "open"); assert.equal(Math.round(secondsLeft(r.spike(s.id)!) / 60), 30);
}));
test("time up: no yes and no command until the person gave more time", () => withLab(async (l) => {
  const s = await l.begin({ minutes: 1 }), r = l.store.spikes, { c } = await asked(l, s.id, "x");
  r.setWarned(s.id); r.tick(); l.clock.at += MIN; r.tick();
  assert.throws(() => r.allow(c.id, "x", false), /time of .* is up/);
  assert.throws(() => r.begin(r.addOwn({ spikeId: s.id, text: "y", commit: null, minutes: 1 }).id, "abc", false), /is up/);
  r.extend(s.id, 5); assert.equal(r.allow(c.id, "x", false).state, "allowed");
}));
test("what the person says is heard once, and again when the same round is done again", () => withLab(async (l) => {
  const s = await l.begin(), r = l.store.spikes, session = r.addSession(s.id, "t", "m", "local").id;
  r.say(s.id, session, "use a cursor");
  assert.deepEqual(r.hear(session, 3).map((x) => x.text), ["use a cursor"]); assert.deepEqual(r.hear(session, 3).length, 1); assert.deepEqual(r.hear(session, 4), []);
}));
