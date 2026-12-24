// r60 T014, T018 (FR-006, FR-033): what a real planner answers — words — becomes proposals a person decides, or nothing at all.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runConceptCommand } from "#durable/concept/commands.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { showRecord } from "#durable/record/tools.ts";
import type { LaneApi, Refusal } from "#durable/types.ts";
import { decideRowProposal, proposeRows, readReshape, rowProposals, type RowProposal } from "#director/roadmap/reshape.ts";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { requestAlternative, runRoadmapShapeUnit } from "#director/roadmap/session.ts";
import { allRoadmapRows } from "#director/roadmap/versions.ts";

const ANA = "human@ana";
const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
async function world(run: (f: Factory, store: string, say: (text: string) => void, seen: string[]) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k60-reshape-"));
  const [store, configDir] = [join(dir, "s"), join(dir, "kiln.config")];
  mkdirSync(configDir, { recursive: true });
  let words = ""; const seen: string[] = [];
  const f = await openFactory({ store, configDir, lane: lane(), workers: { runTurn: async (i) => { seen.push(...i.inputs.map((x) => x.ref)); return { kind: "done", result: { label: "planner", results: [words] } }; } } });
  try {
    await f.ready;
    const requirements = ["CAP-1", "CAP-2"].map((id) => ({ id, priority: "Must", conceptId: null }));
    await runConceptCommand(f.commands, "prd", { kind: "approve", conceptId: "prd", digest: "d".repeat(16), commit: "c0ffee", openQuestions: 0, owner: ANA, baseVersion: 0, ideas: { you: 1, research: 0, suggested: 0, imported: 0 }, prd: { requirements, changed: [] } }, ANA);
    await editRoadmapRow(f.commands, store, "r1", { short: "Capture", deps: [], serves: ["CAP-1"] }, ANA);
    await editRoadmapRow(f.commands, store, "r2", { short: "Pinned one", deps: [], pinned: true }, ANA);
    await run(f, store, (t) => { words = t; }, seen);
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const SET = { text: "# PRD\n\nThings.", leftOut: [], requirements: ["CAP-1", "CAP-2"] };
const ADD = { op: "add", title: "Photos", reason: "Nothing serves CAP-2.", serves: ["CAP-2"] };
const EDIT = { op: "edit", row: "r1", title: "Capture offline", reason: "The concept says offline.", serves: ["CAP-1"] };
let n = 0;
const shape = (f: Factory, store: string) => runRoadmapShapeUnit(f, store, "/nowhere", `u${++n}`, "m", "/tmp", "strongest", "s1", SET);

test("a planner's words become proposals that name requirements, and only a person's accept changes a row", () => world(async (f, store, say, seen) => {
  say("Here you are:\n```json\n" + JSON.stringify({ rows: [ADD, EDIT] }) + "\n```");
  const out = await shape(f, store) as { kind: string; proposals: RowProposal[] };
  assert.equal(out.kind, "proposals", JSON.stringify(out));
  assert.match(seen.join("\n"), /- r1: Capture \[serves CAP-1\]\n- r2: Pinned one \(pinned by a person: leave it\)[\s\S]*Only these ids exist: CAP-1, CAP-2/);
  assert.deepEqual((await allRoadmapRows(store)).map((r) => r.short).sort(), ["Capture", "Pinned one"], "nothing changed yet");
  await shape(f, store);
  assert.match(seen.at(-1)!, /Do not propose these again:\n(- Photos\n- r1: Capture offline|- r1: Capture offline\n- Photos)/);
  const [add, edit] = (await rowProposals(store)).filter((p) => out.proposals.some((q) => q.id === p.id)).sort((x) => (x.op === "add" ? -1 : 1));
  const accept = (p: RowProposal, d: "accept" | "decline" = "accept") => decideRowProposal(f.commands, store, p.id, d, ANA);
  const [a, b] = [await accept(add), await accept(edit)];
  assert.deepEqual([a.status, b.status], ["applied", "applied"]);
  const rows = await allRoadmapRows(store);
  assert.deepEqual(rows.find((r) => r.id === "r1")!.short, "Capture offline");
  const made = rows.find((r) => r.short === "Photos")!;
  assert.deepEqual([made.origin, made.lastChangedBy, made.serves], ["planner", "planner", ["CAP-2"]]);
  assert.match(((await accept(add, "decline")) as Refusal).detail!, /was accepted already/);
  const events = (await showRecord(store)).filter((e) => e.type.startsWith("roadmap.row-prop"));
  assert.deepEqual(events.map((e) => e.type), ["roadmap.row-proposed", "roadmap.row-proposed", "roadmap.row-proposed", "roadmap.row-proposed", "roadmap.row-proposal-decided", "roadmap.row-proposal-decided"]);
  assert.doesNotMatch(JSON.stringify(events), /Photos|offline/);
  assert.equal((await showRecord(store)).filter((e) => e.type === "walk.admitted").length, 0, "nothing is admitted");
}));

test("what does not fit is refused whole, and leaves nothing behind", () => world(async (f, store, say) => {
  const wrong: [string, RegExp][] = [
    ["I would add photos.", /not the JSON/], [JSON.stringify({ rows: [] }), /1 to 8 changes/], [JSON.stringify({ rows: [ADD, { ...ADD, serves: ["CAP-9"] }] }), /does not have: CAP-9/],
    [JSON.stringify({ rows: [{ ...EDIT, row: "r2" }] }), /"r2", which is no row it may change/], [JSON.stringify({ rows: [{ ...EDIT, row: "r7" }] }), /r7/], [JSON.stringify({ rows: [{ ...ADD, op: "drop" }] }), /neither/], [JSON.stringify({ rows: [{ op: "add", title: "x" }] }), /no reason/], [JSON.stringify({ rows: [null] }), /no title/],
  ];
  for (const [text, why] of wrong) { say(text); assert.match(((await shape(f, store)) as { detail: string }).detail, why, text); }
  assert.deepEqual(await rowProposals(store), []);
}));

test("a question is kept as one, and an alternative gives proposals too", () => world(async (f, store, say, seen) => {
  say('{"question":"Is a photo a note?"}');
  assert.deepEqual(await shape(f, store), { kind: "question", sessionId: "s1" });
  const alternative = () => requestAlternative(f, store, "s1", "photos first", ANA, "m", "/tmp", "strongest", null, SET);
  assert.match(((await alternative()) as { detail: string }).detail, /asked a question/);
  say(JSON.stringify({ rows: [ADD] }));
  assert.equal(((await alternative()) as { kind: string }).kind, "proposals");
  assert.match(seen.at(-1)!, /asks for this alternative: photos first/);
}));

test("a row that changed meanwhile, was pinned or lost its requirement is not overwritten", () => world(async (f, store) => {
  const propose = async (key: string, serves = ["CAP-1"]) => { const o = await proposeRows(f.commands, store, key, [{ op: "edit", rowId: "r1", short: `By ${key}`, serves, reason: "x" }], { kind: "planner", unit: 1 }); assert.notEqual(o.status, "refused"); return (o as { result: { proposals: RowProposal[] } }).result.proposals[0]; };
  const why = async (p: RowProposal) => ((await decideRowProposal(f.commands, store, p.id, "accept", ANA)) as Refusal).detail;
  const a = await propose("a");
  assert.equal((await propose("a")).id, a.id, "the same key is the same proposal");
  assert.equal((await rowProposals(store)).length, 1);
  await editRoadmapRow(f.commands, store, "r1", { short: "Mine" }, ANA);
  assert.match((await why(a))!, /changed since this was proposed/);
  assert.equal((await decideRowProposal(f.commands, store, a.id, "decline", ANA)).status, "applied");
  const b = await propose("b");
  await editRoadmapRow(f.commands, store, "r1", { pinned: true }, ANA);
  assert.match((await why(b))!, /pinned/);
  await editRoadmapRow(f.commands, store, "r1", { pinned: false }, ANA);
  assert.equal((await decideRowProposal(f.commands, store, b.id, "accept", ANA)).status, "applied", "refused once, and free again");
  assert.match((await why({ id: "row-nothing" } as RowProposal))!, /there is no proposal/);
}));

test("without an approved PRD a change serves nothing", () => {
  assert.deepEqual(readReshape(JSON.stringify({ rows: [{ op: "add", title: " A  b ", reason: "c" }] }), [], new Set(), []), { rows: [{ op: "add", short: "A b", serves: [], reason: "c" }] });
  assert.ok("wrong" in readReshape(JSON.stringify({ rows: [EDIT] }), [{ id: "r1" }], new Set(["r1"]), ["CAP-1"]), "a feature in progress is left alone");
});
