// r63 T016 (FR-010, FR-011, US2): KILN checks a document between its writer and the gate. The writer gets the faults and tries again, twice at most; then the feature stops, and no gate opens with half a document.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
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
test("after three tries the feature stops with its faults, no gate opens, and the Roadmap gate waits again", () => shop(async (f, dir) => {
  const w = await f.walks.next("retry"); assert.equal(w.openGate, null); assert.equal(turnsIn(dir).filter((t) => t.role === "concept-writer").length, 3); assert.deepEqual((await looked(f)).slice(1), [["concept.md", 1, true], ["concept.md", 1, true], ["concept.md", 1, false]]);
  assert.match(JSON.stringify((await f.tasks.list()).find((t) => t.kind === "kiln.row")), /still has a fault after 3 tries: the premises is missing/); assert.equal((await kept(dir))!.faults!.length, 1); assert.match(await roadmapGate(f), /^gate:shop:gate0:/); assert.ok(!(await f.inspect()).outbox.some((e) => e.type === "gate.opened" && e.subject.startsWith("gate:retry:")));
}, { writes: faultyFirst(9) }));
test("a writer that wrote nothing is told so", () => shop(async (f, dir) => { await f.walks.next("retry"); assert.match(turnsIn(dir)[1]!.brief, /known\.md: known\.md was not written/); }, { writes: () => ({}) }));
test("killed between reading and writing it down, the document is looked at again, and no step is made twice", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63dk-"));
  try {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, "feature.document-read", "open", "writes"], { encoding: "utf8", timeout: 60_000 }); assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800));
    const f = await openPlayed(dir, { writes: faultyFirst(1) }); try { await f.ready; assert.equal((await f.walks.next("retry")).openGate?.gateKey, "1-concept"); assert.deepEqual(await looked(f), [["known.md", 0, false], ["concept.md", 1, true], ["concept.md", 0, false]]); assert.deepEqual(turnsIn(dir).map((t) => t.role), ["researcher", "concept-writer", "concept-writer"]); } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
