// r60 T003–T005 (FR-001–FR-005, FR-080, FR-082, SC-002): which versions a feature is built from, by hand-made sets; and the commit that writes them down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runConceptCommand, type ConceptCommand } from "#durable/concept/commands.ts";
import { readConcept, type ConceptDocData, type Snapshot } from "#durable/concept/documents.ts";
import { markedRows, newerThan, partFor, pinOf, readPin, touchedBy, type SetNow } from "#durable/concept/pin.ts";
import type { Factory } from "#durable/factory.ts";
import { showRecord } from "#durable/record/tools.ts";
import type { Refusal } from "#durable/types.ts";
import { DECIDER, PLAIN, walkTo, withFactory } from "../walk/support.ts";

const c = (conceptId: string, at: number[], over: Partial<ConceptDocData> = {}): ConceptDocData => ({ conceptId, part: conceptId === "vision" || conceptId === "prd" || conceptId === "brief" ? conceptId : "doc", versions: at.map((approvedAt, i) => ({ version: i + 1, digest: `d${i}`, commit: `c${i}`, approvedBy: "human@ana", approvedAt })), ...over });
const req = (id: string, conceptId: string | null) => ({ id, priority: "Must", conceptId, state: "active" as const });
const set = (concepts: ConceptDocData[]): SetNow => ({ concepts, prd: { requirements: [req("CAP-1", "capture"), req("CAP-2", "capture"), req("SYNC-1", "sync"), req("PAY-1", "payments"), req("X-1", null)] } });

test("a pin has the vision, the PRD and the concepts behind the row's requirements, each as it was when the person decided", () => {
  const now = set([c("vision", [10]), c("prd", [20, 60]), c("capture", [30, 50, 51]), c("sync", [30]), c("calm", [40], { experience: true })]);
  assert.deepEqual(pinOf("f", ["CAP-1", "PAY-1", "X-1", "CAP-1"], now, 50), {
    feature: "f", serves: ["CAP-1", "PAY-1", "X-1"], versions: [{ id: "vision", version: 1 }, { id: "prd", version: 1 }, { id: "capture", version: 2 }, { id: "calm", version: 1 }], behind: ["capture"], missing: ["payments"], at: 50, adopted: [],
  });
  assert.equal(pinOf("f", [], set([c("brief", [1])]), 50), null, "a brief from before concept sets is no set");
  assert.equal(pinOf("f", ["CAP-1"], set([c("vision", [90])]), 50), null, "approved after the decision");
});

test("an as-is page comes with the concept that departs from it", () => {
  const now = set([c("vision", [1]), c("sync", [1], { departsFrom: "as-is-sync" }), c("as-is-sync", [1], { view: "as-is" }), c("as-is-other", [1], { view: "as-is" })]);
  const pin = pinOf("f", ["SYNC-1"], now, 5)!;
  assert.deepEqual(pin.versions.map((v) => v.id), ["vision", "sync", "as-is-sync"]);
  assert.deepEqual(partFor("2-architecture", pin, now.concepts), { ids: ["sync", "as-is-sync"], requirements: [] });
});

test("each gate gets its own part, and a gate the concept says nothing about gets none", () => {
  const now = set([c("vision", [1]), c("prd", [1]), c("map", [1]), c("capture", [1]), c("calm", [1], { experience: true })]);
  const pin = pinOf("f", ["CAP-1"], now, 5)!;
  const ids = (gate: string): string => partFor(gate, pin, now.concepts).ids.join(" ");
  assert.deepEqual(["1-concept", "2-architecture", "2a-experience", "3-spec", "8-docs", "4-plan", "6-review", "own-gate"].map(ids), ["prd capture vision", "map capture", "calm", "prd", "capture", "", "", ""]);
  assert.deepEqual(partFor("3-spec", pin, now.concepts).requirements, ["CAP-1"]);
});

test("newer versions name the feature's own requirements they are about; an unchanged set has none", () => {
  const before = set([c("vision", [1]), c("prd", [1]), c("capture", [1]), c("sync", [1])]);
  const pin = pinOf("f", ["CAP-1", "CAP-2"], before, 5)!;
  assert.deepEqual(newerThan(pin, before), []);
  const prd = c("prd", [1, 9]);
  prd.versions![1].requirements = { added: ["Z-1"], changed: ["CAP-2"], retired: [] };
  assert.deepEqual(newerThan(pin, set([c("vision", [1]), prd, c("capture", [1, 8, 9]), c("sync", [1, 9])])), [{ id: "prd", from: 1, to: 2, requirements: ["CAP-2"] }, { id: "capture", from: 1, to: 3, requirements: ["CAP-1", "CAP-2"] }]);
});

const rows = [{ id: "r1", serves: ["CAP-1"] }, { id: "r2", serves: ["CAP-2", "SYNC-1"] }, { id: "r3", serves: ["SYNC-1"] }, { id: "r4" }, { id: "r5", serves: ["CAP-1"] }, { id: "r6", serves: ["X-1"] }];
test("marked rows, against lists made by hand: none missing, none too many", () => {
  const marks = (now: SetNow, since: number | null) => markedRows(rows, new Set(["r5"]), now, since).map((m) => `${m.rowId}:${m.because.map((b) => `${b.concept}@${b.version}`).join("+")}`);
  const base = [c("vision", [1]), c("prd", [1]), c("sync", [1])];
  assert.deepEqual(marks(set([...base, c("capture", [1, 20])]), 10), ["r1:capture@2", "r2:capture@2"], "the admitted r5 is not marked");
  assert.deepEqual(marks(set([...base, c("capture", [1, 20])]), 20), [], "approved with it on the table");
  assert.deepEqual(marks(set([...base, c("capture", [1, 20])]), null), [], "no Roadmap gate was approved yet");
  assert.deepEqual(marks(set([c("vision", [1, 20]), c("prd", [1]), c("capture", [1])]), 10), [], "no requirement links to the vision");
  const prd = c("prd", [1, 20]);
  prd.versions![1].requirements = { added: ["CAP-2"], changed: ["X-1"], retired: ["SYNC-1"] };
  assert.deepEqual(marks(set([c("vision", [1]), prd, c("capture", [1])]), 10), ["r2:prd@2", "r3:prd@2", "r6:prd@2"], "changed and retired count, added does not");
  assert.deepEqual(marks(set([c("prd", [1, 20])]), 10), ["r1:prd@2", "r2:prd@2", "r3:prd@2", "r6:prd@2"], "an amendment made with r59 did not say what changed");
});

test("what a change touches comes from links and pins alone", () => {
  const now = set([c("vision", [1]), c("prd", [1]), c("capture", [1]), c("sync", [1])]);
  const f = (feature: string, status: string, serves: string[]) => ({ feature, status, pin: pinOf(feature, serves, now, 5) });
  const features = [f("r1", "active", ["CAP-1"]), f("old", "done", ["CAP-2"]), f("gone", "left-lane", ["CAP-1"]), f("r3", "active", ["SYNC-1"]), { feature: "r2", status: "admitting", pin: null }];
  assert.deepEqual(touchedBy("capture", [], now, rows, features), { requirements: ["CAP-1", "CAP-2"], waiting: ["r2", "r5"], inProgress: ["r1"], merged: ["old"] });
  assert.deepEqual(touchedBy("prd", ["SYNC-1"], now, rows, features), { requirements: ["SYNC-1"], waiting: ["r2"], inProgress: ["r3"], merged: [] });
});

// ── in a factory ──
let clock = 0;
const run = (f: Factory, command: ConceptCommand, key = `k${++clock}`) => runConceptCommand(f.commands, key, command, DECIDER);
const digest = (id: string, v: number): string => `${id}-${v}-digest`;
export const approve = (f: Factory, conceptId: string, baseVersion = 0, over: object = {}) => run(f, { kind: "approve", conceptId, digest: digest(conceptId, baseVersion + 1), commit: `commit-${conceptId}-${baseVersion + 1}`, openQuestions: 0, owner: DECIDER, baseVersion, ideas: { you: 1, research: 0, suggested: 0, imported: 0 }, ...over } as ConceptCommand);
const requirements = [{ id: "CAP-1", priority: "Must", conceptId: "capture" }];
const reader = (f: Factory): Snapshot => async (name, key) => ((await f.commands.run(`read-${++clock}`, "test.read", {}, async (tx) => JSON.parse(JSON.stringify(await tx.doc(name, key, {}))))) as { result: never }).result;
const serve = (f: Factory, id: string) => f.commands.run(`row-${id}`, "test.row", {}, async (tx) => { Object.assign(await tx.doc("kiln.roadmap-row", id, {}), { id, short: id, serves: ["CAP-1"] }); return {}; });
const events = async (store: string, type: string) => (await showRecord(store)).filter((e) => e.type === type).map((e) => e.data);

test("admitting pins once, in the record; a newer version is adopted by a person's reason, for that feature alone", () => withFactory(async (f, store) => {
  await approve(f, "vision"); await approve(f, "capture");
  await approve(f, "prd", 0, { prd: { requirements, changed: [] } });
  for (const id of ["one", "two"]) { await serve(f, id); await f.walks.admit(`a-${id}`, id, PLAIN); await walkTo(f, id, "1-concept" as never); }
  assert.deepEqual((await readPin(reader(f), "one"))!.versions, [{ id: "vision", version: 1 }, { id: "prd", version: 1 }, { id: "capture", version: 1 }]);
  assert.equal((await events(store, "concept.pinned")).length, 2);
  await approve(f, "capture", 1);
  assert.equal((await readPin(reader(f), "one"))!.versions[2].version, 1, "approving changes no feature");
  const why = async (command: object) => ((await run(f, { kind: "adopt", conceptId: "", feature: "one", ids: [], reason: "it is better", ...command } as ConceptCommand)) as Refusal).detail!;
  assert.match(await why({ reason: " " }), /say why/);
  assert.match(await why({ ids: ["vision"] }), /no newer version of vision/);
  assert.match(await why({ feature: "nowhere" }), /without a concept set/);
  const out = await run(f, { kind: "adopt", conceptId: "", feature: "one", ids: [], reason: "it is better" });
  assert.deepEqual(out.status === "applied" && out.result.adopted, [{ id: "capture", from: 1, to: 2 }]);
  const pin = (await readPin(reader(f), "one"))!;
  assert.deepEqual([pin.versions[2], pin.adopted.length, pin.adopted[0].reason], [{ id: "capture", version: 2 }, 1, "it is better"]);
  assert.equal((await readPin(reader(f), "two"))!.versions[2].version, 1);
  assert.deepEqual(await events(store, "concept.version-adopted"), [{ feature: "one", conceptId: "capture", from: 1, to: 2, by: DECIDER }]);
  assert.match(await why({}), /newest versions already/);
}));

test("a factory without a concept set admits as before: no pin, no event", () => withFactory(async (f, store) => {
  await f.walks.admit("a", "f", PLAIN);
  await walkTo(f, "f", "1-concept" as never);
  assert.equal(await readPin(reader(f), "f"), null);
  assert.deepEqual(await events(store, "concept.pinned"), []);
}));

test("the record keeps what an amendment changed, and whether a page is as it is", () => withFactory(async (f) => {
  await approve(f, "prd", 0, { prd: { requirements, changed: [] } });
  await approve(f, "prd", 1, { prd: { requirements: [{ id: "NEW-1", priority: "Must", conceptId: null }], changed: [] } });
  assert.deepEqual((await readConcept(reader(f), "prd"))!.versions[1].requirements, { added: ["NEW-1"], changed: [], retired: ["CAP-1"] });
  await approve(f, "as-is-sync", 0, { view: "as-is" });
  await approve(f, "sync", 0, { departsFrom: "as-is-sync", experience: true });
  const [a, b] = [await readConcept(reader(f), "as-is-sync"), await readConcept(reader(f), "sync")];
  assert.deepEqual([a!.view, a!.departsFrom, b!.view, b!.departsFrom, b!.experience], ["as-is", undefined, undefined, "as-is-sync", true]);
}));

test("r67: a version that only leads to a research offers nothing, marks no row, and is taken with the next one that says something", () => {
  const only = (id: string, at: number[], links: number[]) => { const x = c(id, at); links.forEach((i) => { x.versions![i]!.linkOnly = true; }); return x; };
  const before = set([c("vision", [1]), c("prd", [1]), c("capture", [1])]), pin = pinOf("f", ["CAP-1"], before, 5)!;
  const linked = set([only("vision", [1, 9], [1]), only("prd", [1, 9], [1]), only("capture", [1, 9], [1])]);
  assert.deepEqual(newerThan(pin, linked), []); assert.deepEqual(markedRows(rows, new Set(), linked, 5), []);
  const later = set([c("vision", [1]), only("prd", [1, 9], [1]), only("capture", [1, 9, 10, 11], [1, 3])]);
  assert.deepEqual(newerThan(pin, later), [{ id: "capture", from: 1, to: 4, requirements: ["CAP-1"] }]);
  assert.deepEqual(newerThan({ ...pin, versions: [{ id: "vision", version: 1 }, { id: "prd", version: 1 }, { id: "capture", version: 3 }] }, later), []);
  assert.ok(markedRows(rows, new Set(), later, 5).some((r) => r.rowId === "r1"));
});
