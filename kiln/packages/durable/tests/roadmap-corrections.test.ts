// r35 T031, T034, T035 (FR-054, FR-056, research R11): a correction is shown and stops nothing, and what is known at a Roadmap gate can never hold the gate up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { MoveDocData } from "#durable/gate/documents.ts";
import { inTime } from "#durable/gate/known.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import type { CorrectionCommand } from "#durable/roadmap/corrections.ts";
import type { EvidenceApi, JSON as Json, Refusal, RoadmapRowDocData } from "#durable/types.ts";
import { mkMove, PLAIN, walkTo } from "./walk/support.ts";

const ANA = "human@ana";
async function world(run: (f: Factory, store: string) => Promise<void>, evidence?: EvidenceApi): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k35-rc-")), store = join(dir, "s");
  const f = await openFactory({ store, ...(evidence ? { evidence } : {}) });
  try { await f.ready; await run(f, store); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const row = (f: Factory, id: string, short: string) => f.commands.run(`row:${id}:${short}`, "test.row", {}, async (tx) => { Object.assign(await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", id, {}), { id, short, deps: [], serves: [], origin: "person" }); return null; });
const does = async (f: Factory, c: CorrectionCommand, by = ANA): Promise<string> => { const r = await f.correction(c, by); assert.notEqual(r.status, "refused", JSON.stringify(r)); return (r as { result: { id: string } }).result.id; };
const no = async (f: Factory, c: CorrectionCommand, why: RegExp): Promise<void> => { const r = await f.correction(c, ANA); assert.equal(r.status, "refused"); assert.match((r as Refusal).detail ?? "", why); };
const lines = async (f: Factory) => (await f.needs()).filter((n) => /Speaks against/.test(n.headline));
const FLAG = { kind: "flag", row: "r1", ref: "factory/limits", why: "The provider allows ten calls a minute." } as const;

test("marked, it is one line under Worth knowing that blocks nothing; settled with a reason, it is gone; the row stays as it was", () => world(async (f, store) => {
  await row(f, "r1", "Fast exports");
  const id = await does(f, FLAG), [line, ...more] = await lines(f);
  assert.deepEqual([more.length, line!.section, line!.blocks, line!.blockingOthers], [0, "worth-knowing", null, false]);
  assert.match(line!.headline, /"Fast exports": The provider allows ten calls a minute\. Marked by ana\. The roadmap has not changed/);
  await no(f, FLAG, /ana marked that already/);
  await no(f, { kind: "settle", id, because: " " }, /the reason is missing/);
  await does(f, { kind: "settle", id, because: "We have a higher limit now." });
  assert.deepEqual(await lines(f), []);
  await no(f, { kind: "settle", id, because: "again" }, /settled that already/);
  await does(f, FLAG); assert.equal((await lines(f)).length, 1, "it can be marked again");
  assert.deepEqual((await withReader(store, (r) => r.snapshot<RoadmapRowDocData>("kiln.roadmap-row", "r1")))!.short, "Fast exports");
  const events = (await showRecord(store)).filter((e) => e.type.startsWith("roadmap.correction"));
  assert.deepEqual(events.map((e) => e.type), ["roadmap.correction-flagged", "roadmap.correction-settled", "roadmap.correction-flagged"]);
  assert.doesNotMatch(JSON.stringify(events), /ten calls|higher limit/, "its words are not in the events");
}));

test("a row that says something else by now has taken it in", () => world(async (f) => {
  await row(f, "r1", "Fast exports"); await does(f, FLAG);
  await row(f, "r1", "Exports in small parts"); assert.deepEqual(await lines(f), []);
  await does(f, { ...FLAG, why: "Small parts do not help." }); assert.match((await lines(f))[0]!.headline, /Small parts do not help/);
}));

test("only for a row that is planned, with a page and words", () => world(async (f) => {
  await row(f, "r1", "Fast exports");
  await no(f, { ...FLAG, row: "r9" }, /no row "r9"/); await no(f, { ...FLAG, why: "" }, /is missing/); await no(f, { ...FLAG, ref: "limits" }, /factory\/<page>/); await no(f, { ...FLAG, why: "a\u202Eb" }, /cannot be seen/);
  await no(f, { kind: "settle", id: "rc-0", because: "x" }, /no correction "rc-0"/); await no(f, { kind: "drop" } as never, /nothing that can be done/);
  await f.walks.admit("a", "r1", PLAIN); await walkTo(f, "r1", "3-spec" as never);
  await no(f, FLAG, /is not planned any more/);
}));

const port = (forRoadmap: EvidenceApi["forRoadmap"], beginningOf: EvidenceApi["beginningOf"] = async () => null): EvidenceApi => ({ forRoadmap, beginningOf });
const saved = async (store: string, gate: string) => (await withReader(store, (r) => r.snapshot<MoveDocData>("kiln.move", gate)))!;

test("what was known is saved in the same document as the decision, as it was then, and is no part of the state version", () => {
  let said = "thin"; const asked: (string | undefined)[] = [];
  return world(async (f, store) => {
    await f.walks.admit("a", "r1", PLAIN);
    const g = (await walkTo(f, "r1", "gate0" as never)).openGate!, brief = await f.brief(g.gateId);
    assert.deepEqual((brief!.evidence as Record<string, unknown>).features, { word: "thin" });
    said = "ready";
    const r = await f.gates.submit(g.gateId, "m", { kind: "approve", decidedBy: "human@ana", briefRef: g.briefRef, stateVersion: brief!.stateVersion, admit: {} } as never);
    assert.equal(r.status, "committed", "evidence that changed does not make a move stale");
    assert.deepEqual((await saved(store, g.gateId)).known, { word: "ready" }); assert.ok(asked.every((x) => x === "r1"));
    said = "unknown"; assert.deepEqual((await saved(store, g.gateId)).known, { word: "ready" });
  }, port(async (x) => { asked.push(x); return { word: said }; }));
});

test("evidence that cannot be read is said, and every move is still possible", async () => {
  for (const kind of ["approve", "reject", "revise"] as const) await world(async (f, store) => {
    await f.walks.admit("a", "r1", PLAIN);
    const g = (await walkTo(f, "r1", "gate0" as never)).openGate!, brief = (await f.brief(g.gateId))!;
    assert.deepEqual((brief.evidence as Record<string, unknown>).features, { problem: "the evidence could not be read: no disk" });
    if (!brief.options.available.some((a) => a.kind === kind)) return;
    const r = await f.gates.submit(g.gateId, "m", await mkMove(f, g, { kind, note: "x", ...(kind === "approve" ? { admit: {} } : {}) } as never));
    assert.equal(r.status, "committed", JSON.stringify(r)); assert.match(JSON.stringify((await saved(store, g.gateId)).known), /no disk/);
  }, port(async () => { throw new Error("no disk"); }));
  assert.deepEqual(await inTime(new Promise<Json>(() => {}), 20), { problem: "the evidence could not be read in time" });
});

test("the first gate begins with the spike, and a feature that did not begin with one says nothing", () => world(async (f) => {
  await f.walks.admit("a", "r1", PLAIN); await f.walks.admit("b", "r2", PLAIN);
  const at = async (x: string) => { let v = await f.walks.next(x); await f.gates.submit(v.openGate!.gateId, `m:${x}`, await mkMove(f, v.openGate!, { admit: {} } as never)); v = await f.walks.next(x, v.openGate!.gateId); return v; };
  const one = await at("r1"), two = await at("r2"), of = async (id: string) => ((await f.brief(id))!.evidence as Record<string, unknown>).beganWith;
  assert.deepEqual(await of(one.openGate!.gateId), { said: "r1" }); assert.equal(await of(two.openGate!.gateId), undefined);
  const late = await walkTo(f, "r1", "7-verification" as never); assert.equal(await of(late.openGate!.gateId), undefined);
}, port(async () => ({}), async (x) => (x === "r1" ? { said: x } : null))));
