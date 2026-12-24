// r60 T038 (FR-032–FR-034, SC-005, SC-015): what is known of a difference, and that only a person ends one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runConceptCommand, type ConceptCommand } from "#durable/concept/commands.ts";
import { differenceId, mergedFeatures, openDifferences, readDifference, readDifferences, recordComparison, type Compared, type NewDifference } from "#durable/concept/differences.ts";
import type { Snapshot } from "#durable/concept/documents.ts";
import type { ConceptPinDocData } from "#durable/concept/pin.ts";
import { runCommand } from "#durable/commands.ts";
import { openFactory, type Factory as Plain } from "#durable/factory.ts";
import type { Services } from "#durable/services.ts";
import { showRecord } from "#durable/record/tools.ts";
import type { Refusal, RowProposalDocData } from "#durable/types.ts";
import { approveAll, DECIDER, drive, PLAIN, walkTo } from "../walk/support.ts";
import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

type Factory = Plain & { services: Services };
async function opened(o: Omit<Parameters<typeof openFactory>[0], "tasks">): Promise<Factory> {
  let services!: Services;
  const f = await openFactory({ ...o, tasks: (s) => { services = s; return []; } });
  await f.ready;
  return Object.assign(Object.create(f) as Plain, { services });
}
async function withFactory(run: (f: Factory, store: string) => Promise<void>): Promise<void> {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k60diff-"))), store = join(root, "store"), f = await opened({ store });
  try { await run(f, store); } finally { await f.close().catch(() => {}); rmSync(root, { recursive: true, force: true }); }
}
const reader = (f: Factory): Snapshot => (n, k) => f.services.store.snapshot(n, k);
const pinned = (f: Factory, feature = "one", extra: Partial<ConceptPinDocData> = {}) => f.services.store.commit(async (tx) => { Object.assign(await tx.doc<ConceptPinDocData>("kiln.concept-pin", feature, {}), { feature, serves: ["CAP-1"], versions: [{ id: "capture", version: 1 }], behind: ["capture"], missing: [], at: 1, adopted: [], ...extra }); });
const diff = (idea = "i1", digest = "s1", place = "p1", concept = "capture"): NewDifference => ({ concepts: [{ id: concept, version: 1, ideas: [{ id: idea, digest }] }], place: { file: "src/a.ts", from: 3, to: 4, digest: place } });
let n = 0;
const compared = (f: Factory, found: NewDifference[], o: Partial<Compared> = {}, key = `cmp-${++n}`) => runCommand(f.services, key, "concept.compare", { found } as never, async (tx) => ({ made: await recordComparison(tx, { feature: "one", commit: "c".repeat(40), concepts: 1, found, dropped: 2, ...o }, { at: 1000 + n, actor: "factory", cause: key }) }), "factory");
const resolve = (f: Factory, c: object, by = DECIDER) => runConceptCommand(f.commands, `res-${++n}`, { kind: "resolve", conceptId: "", ...c } as ConceptCommand, by, () => 5000);
const events = async (store: string, type: string) => (await showRecord(store)).filter((e) => e.type === type).map((e) => e.data);

test("a pair of sentence and passage is one difference, however often it is found, in whatever state it is", () => withFactory(async (f, store) => {
  await pinned(f);
  await compared(f, [diff(), diff(), diff("i2", "s2")]);
  assert.equal((await openDifferences(reader(f))).length, 2);
  await compared(f, [diff()]);
  await compared(f, [diff("i9", "s1")]); // the same words under another number are the same sentence
  assert.equal((await readDifferences(reader(f))).length, 2);
  assert.equal((await resolve(f, { difference: differenceId(diff()), how: "accept" })).status, "applied");
  await compared(f, [diff()]);
  assert.deepEqual((await openDifferences(reader(f))).map((d) => d.concepts[0].ideas[0].id), ["i2"], "an accepted one does not come back");
  await compared(f, [diff("i1", "s1-changed")]);
  await compared(f, [diff("i1", "s1", "p1-changed")]);
  assert.equal((await openDifferences(reader(f))).length, 3, "until the sentence, or the code, says something else");
  assert.equal((await events(store, "concept.drift-found")).length, 4);
  assert.deepEqual((await events(store, "concept.compared"))[0], { feature: "one", commit: "c".repeat(40), concepts: 1, found: 2, dropped: 2 });
}));

test("only a person's revise, propose or accept resolves one; another decision about it is refused, and the same one again changes nothing", () => withFactory(async (f, store) => {
  await pinned(f);
  await compared(f, [diff()]);
  const id = differenceId(diff()), why = async (c: object, by?: string) => ((await resolve(f, c, by)) as Refusal).detail!;
  for (const how of ["resolved", "expire", "", "constructor"]) assert.match(await why({ difference: id, how }), /revise, propose or accept/);
  assert.match(await why({ difference: "d-0000", how: "accept" }), /there is no difference/);
  assert.match(await why({ difference: "_index", how: "accept" }), /name the difference/);
  assert.match(await why({ difference: id, how: "propose" }), /what the feature is to do/);
  assert.equal((await readDifference(reader(f), id))!.state, "open");
  assert.equal((await resolve(f, { difference: id, how: "revise", ref: "capture" })).status, "applied");
  assert.equal((await resolve(f, { difference: id, how: "revise", ref: "capture" })).status, "applied");
  assert.match(await why({ difference: id, how: "accept" }), /resolved already: revise/);
  assert.deepEqual((await readDifference(reader(f), id))!.resolution, { how: "revise", by: DECIDER, at: 5000, ref: "capture" });
  assert.deepEqual(await events(store, "concept.drift-resolved"), [{ differenceId: id, how: "revise", by: DECIDER }]);
}));

test("propose puts one row down for the Roadmap gate, with the difference as its reason, and admits nothing", () => withFactory(async (f, store) => {
  await pinned(f);
  await f.services.store.commit(async (tx) => { Object.assign(await tx.doc<object>("kiln.prd", "prd", {}), { requirements: [{ id: "CAP-1", priority: "Must", conceptId: "capture", state: "active" }, { id: "CAP-7", priority: "Must", conceptId: "capture", state: "active" }] }); });
  await compared(f, [diff()]);
  const id = differenceId(diff()), out = await resolve(f, { difference: id, how: "propose", row: { short: "Keep notes for 30 days", reason: "the concept says so" } });
  assert.equal(out.status, "applied", JSON.stringify(out));
  const ref = (out as { result: { ref: string } }).result.ref, row = (await f.services.store.snapshot<RowProposalDocData>("kiln.row-proposal", ref))!;
  assert.deepEqual([row.op, row.short, row.from, row.state], ["add", "Keep notes for 30 days", { kind: "difference", id, by: DECIDER }, "open"]);
  assert.ok(row.serves!.includes("CAP-1") && !row.serves!.includes("CAP-7"), JSON.stringify(row.serves));
  assert.deepEqual(await events(store, "roadmap.row-proposed"), [{ proposalId: ref, op: "add", from: "difference" }]);
  assert.equal((await f.services.store.docs("kiln.walk")).length, 0);
}));

test("an approved Merge gate writes down the commit and its base; a restart and time leave an open difference open", async () => {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k60diff-"))), store = join(root, "store");
  let head = { head: "a".repeat(40), base: "b".repeat(40) as string | null };
  const open = () => opened({ store, rebase: { rebase: async () => ({ status: "clean" }), head: async () => head } as never });
  try {
    let f = await open();
    await pinned(f); await pinned(f, "two");
    await f.walks.admit("a", "one", PLAIN);
    await walkTo(f, "one", "9-pr" as never);
    assert.equal((await reader(f)("kiln.concept-pin", "one") as ConceptPinDocData).merged, undefined, "not before the gate is approved");
    head = { head: "d".repeat(40), base: null };
    await drive(f, "one", approveAll);
    const pins = await f.services.store.docs<ConceptPinDocData>("kiln.concept-pin"), due = mergedFeatures(pins);
    assert.deepEqual(due.map((m) => [m.feature, m.done, m.pin.merged!.head, m.pin.merged!.base]), [["one", false, "d".repeat(40), null]]);
    await compared(f, [diff()], { commit: "d".repeat(40) });
    assert.equal(mergedFeatures(await f.services.store.docs("kiln.concept-pin"))[0].done, true);
    await f.close();
    f = await open();
    assert.equal((await openDifferences(reader(f))).length, 1);
    await f.close();
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a comparison repeated after a kill is the same comparison: one difference, one event", () => withFactory(async (f, store) => {
  await pinned(f);
  await compared(f, [diff()], {}, "concept-compared:x");
  await compared(f, [diff()], {}, "concept-compared:x");
  assert.equal((await readDifferences(reader(f))).length, 1);
  assert.equal((await events(store, "concept.compared")).length, 1);
}));

test("without a concept set nothing is compared: a feature without versions is refused, and is not listed as merged", () => withFactory(async (f) => {
  const out = await compared(f, [diff()], { feature: "nowhere" });
  assert.match((out as Refusal).detail!, /no concept versions/);
  await f.walks.admit("a", "f", PLAIN);
  await drive(f, "f");
  assert.deepEqual(mergedFeatures(await f.services.store.docs("kiln.concept-pin")), []);
}));
