// r63 T016 (FR-010, FR-011, US2): KILN checks a document between its writer and the gate. The writer gets the faults and tries again, twice at most; then the feature stops, and no gate opens with half a document.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { GateDocumentDocData } from "#durable/walk/document-check.ts";
import { faultyFirst, GOOD, openPlayed, turnsIn } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, roadmapGate, withRows } from "./support-child/roadmap.ts";

type Opts = Parameters<typeof openPlayed>[1];
async function shop(run: (f: Factory, dir: string) => Promise<void>, o: Opts): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63d-")), f = await openPlayed(dir, o);
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); assert.equal((await approveRoadmap(f, "retry")).status, "committed"); await run(f, dir); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const looked = async (f: Factory) => (await f.inspect()).outbox.filter((e) => e.type === "document.checked").map((e) => { const d = e.data as any; return [d.files.join(), d.faults, d.again]; });
const kept = (dir: string): Promise<GateDocumentDocData | undefined> => withReader(join(dir, "s"), (r) => r.snapshot<GateDocumentDocData>("kiln.gate-document", "gate:retry:1-concept:1"));

test("the writer gets the faults with the form it has to keep, tries again, and only the version without a fault reaches the gate", () => shop(async (f, dir) => {
  assert.equal((await f.walks.next("retry")).openGate?.gateKey, "1-concept"); assert.deepEqual(await looked(f), [["known.md", 0, false], ["concept.md", 1, true], ["concept.md", 0, false]]);
  const [first, second] = turnsIn(dir).filter((t) => t.role === "concept-writer"); assert.match(first!.brief, /How KILN reads your document[\s\S]*→ suggested: 3 times \| 5 times/); assert.doesNotMatch(first!.brief, /What KILN found/); assert.match(second!.brief, /What KILN found in your document[\s\S]*<<< faults [0-9a-f]{12}\n1\. concept\.md: the premises is missing/);
  const d = (await kept(dir))!; assert.deepEqual(d.files!.map((x) => [x.name, x.text === GOOD[x.name]]), [["known.md", true], ["concept.md", true]]); assert.equal(d.tries, 1); assert.deepEqual(d.fine, ["concept.md: all needed parts are there"]);
}, { writes: faultyFirst(1) }));
test("after three tries the feature stands still with its faults and no gate opens; it goes on with a hint, with another model, or with what the person wrote; or it ends", () => shop(async (f, dir) => {
  const w = await f.walks.next("retry"), writers = () => turnsIn(dir).filter((t) => t.role === "concept-writer"); assert.equal(w.openGate, null); assert.equal(w.status, "active"); assert.equal(writers().length, 3); assert.deepEqual((await looked(f)).slice(1), [["concept.md", 1, true], ["concept.md", 1, true], ["concept.md", 1, false]]);
  assert.deepEqual([w.stop!.kind, w.stop!.what, w.stop!.ways], ["document", "Concept: writes the concept", ["again", "model", "self", "end"]]); assert.match(w.stop!.why!, /still has a fault after 3 tries: the premises is missing/); assert.equal((await kept(dir))!.faults!.length, 1); assert.ok(!(await f.inspect()).outbox.some((e) => e.type === "gate.opened" && e.subject.startsWith("gate:retry:")));
  await f.goOn("retry", "k1", "human@anna", 1, { kind: "again", hint: "Ask Ben what we assume." }); assert.equal((await f.walks.next("retry", "stop:1")).stop!.n, 2); assert.equal(writers().length, 6); assert.match(writers()[3]!.brief, /A hint of the person[\s\S]*Ask Ben what we assume/); assert.match(writers()[3]!.brief, /What KILN found in your document/);
  await f.goOn("retry", "k2", "human@anna", 2, { kind: "self" }); assert.equal((await f.walks.next("retry", "stop:2")).stop!.n, 3); assert.equal(writers().length, 6, "it was only looked at again");
  writeFileSync(join(dir, "copy/retry/specs/001-retry/concept.md"), GOOD["concept.md"]!); await f.goOn("retry", "k3", "human@anna", 3, { kind: "self" }); assert.equal((await f.walks.next("retry", "stop:3")).openGate?.gateKey, "1-concept"); assert.equal(writers().length, 6);
}, { writes: faultyFirst(9) }));
test("ended where it stands, the feature is over and the Roadmap gate waits again; the judge or writer that ends without a result is a stop too", () => shop(async (f, dir) => {
  const w = await f.walks.next("retry"); assert.equal(w.stop!.kind, "step"); assert.match(w.stop!.why!, /no words came/); assert.deepEqual(w.stop!.ways, ["again", "model", "end"]); assert.equal(turnsIn(dir).length, 1); assert.equal((await f.goOn("retry", "k0", "human@anna", 1, { kind: "self" })).status, "refused");
  assert.equal((await f.goOn("retry", "k1", "human@anna", 1, { kind: "end" })).status, "applied"); assert.equal((await f.walks.next("retry", "stop:1")).status, "failed"); assert.match(await roadmapGate(f), /^gate:shop:gate0:/);
}, { writes: faultyFirst(0), turn: () => { throw new Error("no words came"); } }));
test("a writer that wrote nothing is told so", () => shop(async (f, dir) => { await f.walks.next("retry"); assert.match(turnsIn(dir)[1]!.brief, /known\.md: known\.md was not written/); }, { writes: () => ({}) }));
test("killed between reading and writing it down, the document is looked at again, and no step is made twice", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63dk-"));
  try {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, "feature.document-read", "open", "writes"], { encoding: "utf8", timeout: 60_000 }); assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800));
    const f = await openPlayed(dir, { writes: faultyFirst(1) }); try { await f.ready; assert.equal((await f.walks.next("retry")).openGate?.gateKey, "1-concept"); assert.deepEqual(await looked(f), [["known.md", 0, false], ["concept.md", 1, true], ["concept.md", 0, false]]); assert.deepEqual(turnsIn(dir).map((t) => t.role), ["feature-researcher", "concept-writer", "concept-writer"]); } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("KILN is closed as usual while a feature stands still: after the start it still stands, nothing else begins, and it goes on (r63, found by the first paid walk)", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63d-")), o: Opts = { writes: faultyFirst(3) }; let f = await openPlayed(dir, o);
  try {
    await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); assert.equal((await f.walks.next("retry")).stop!.n, 1); await f.close();
    f = await openPlayed(dir, o); await f.ready; assert.ok((await f.tasks.list()).some((t) => t.kind === "kiln.row" && t.status !== "terminal"), "its task waits"); assert.equal((await f.walks.next("retry")).stop!.n, 1);
    await f.goOn("retry", "k1", "human@anna", 1, { kind: "again" }); assert.equal((await f.walks.next("retry", "stop:1")).openGate?.gateKey, "1-concept");
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});
