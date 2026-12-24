// r60 T091 (R20, FR-070, FR-073, SC-013): the factory's own set and the team's, kept apart in the record. Which one is read is a person's choice, and a feature stays with the one it began on.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openAdminWriter, type AdminWriter } from "#durable/admin.ts";
import { runConceptCommand, type ConceptCommand } from "#durable/concept/commands.ts";
import { missingParts, readConcept, readConcepts, readPrd, readProductBrief, readSource, setPolicy } from "#durable/concept/documents.ts";
import { markedRows, newerThan, pagesOf, pinFor, setNow, setOf, touchedBy, type Pin } from "#durable/concept/pin.ts";
import { pageOfConcept } from "#record/config/concept-paths.ts";

type Do = (c: ConceptCommand, at?: number) => ReturnType<typeof runConceptCommand>;
async function world(run: (w: AdminWriter, act: Do) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k60-sets-"));
  const w = await openAdminWriter(join(dir, "s"));
  let n = 0;
  try { await run(w, (c, at = 10) => runConceptCommand(w, `k${n++}`, c, "human@ana", () => at)); } finally { await w.close(); rmSync(dir, { recursive: true, force: true }); }
}
const ok = async (r: ReturnType<Do>) => { const x = await r; assert.notEqual(x.status, "refused", JSON.stringify(x)); return x; };
const ideas = { you: 1, research: 0, suggested: 0, imported: 0 };
const own = (conceptId: string, version = 1, over: object = {}): ConceptCommand => ({ kind: "approve", conceptId, digest: `own-${conceptId}-${version}`, commit: `c${version}`, openQuestions: 0, owner: "human@ana", baseVersion: version - 1, ideas, ...over }) as ConceptCommand;
const team = (conceptId: string, version = 1, over: object = {}): ConceptCommand => ({ kind: "team-version", conceptId, version, digest: `team-${conceptId}-${version}`, commit: `t${version}`, approvedBy: "human@ben", agreedAt: 3, owner: "human@ben", signedBy: ["ben"], openQuestions: 0, ...over }) as ConceptCommand;
const prd = (id: string, conceptId: string) => ({ prd: { requirements: [{ id, priority: "Must", conceptId }], changed: [] } });
const use = (source: "own" | "team"): ConceptCommand => ({ kind: "source", conceptId: "", source });

test("the team's versions change nothing until a person chooses them, and the factory's own set is as it was after leaving", () => world(async (w, act) => {
  await ok(act(own("vision")));
  await ok(act(own("prd", 1, prd("CAP-1", "capture"))));
  const before = JSON.stringify([await readConcepts(w.snapshot), await readPrd(w.snapshot), await setNow(w.snapshot)]);
  await ok(act(team("vision")));
  await ok(act(team("vision", 2)));
  await ok(act(team("prd", 1, prd("PAY-1", "payments"))));
  assert.equal(JSON.stringify([await readConcepts(w.snapshot), await readPrd(w.snapshot), await setNow(w.snapshot)]), before);

  await ok(act(use("team"), 20));
  assert.equal((await readSource(w.snapshot)).source, "team");
  const vision = (await readConcept(w.snapshot, "vision"))!;
  assert.deepEqual([vision.version, vision.owner, vision.source, vision.versions[0].approvedAt, vision.versions[0].agreedAt], [2, "human@ben", "team", 10, 3], "it counts here from when it was taken in");
  assert.deepEqual((await readPrd(w.snapshot)).requirements.map((r) => r.id), ["PAY-1"]);
  for (const c of [own("vision", 2), { kind: "owner", conceptId: "vision", to: "human@eve" }, { kind: "share", conceptId: "vision", digest: "x", commit: "c", openQuestions: 0, owner: "human@ana" }] as ConceptCommand[]) {
    const r = await act(c);
    assert.ok(r.status === "refused" && /agreed in the team/.test(r.detail ?? ""), c.kind);
  }
  // putting a requirement off is this factory's own, and a new version of the team's PRD keeps it
  await ok(act({ kind: "defer", conceptId: "prd", requirement: "PAY-1", reason: "later" }));
  await ok(act(team("prd", 2, prd("PAY-1", "payments"))));
  assert.equal((await readPrd(w.snapshot)).requirements[0].state, "deferred");

  await ok(act(use("own"), 30));
  const now = JSON.parse(JSON.stringify([await readConcepts(w.snapshot), await readPrd(w.snapshot)]));
  assert.deepEqual(now, JSON.parse(before).slice(0, 2));
}));

test("a version is taken in once, in order, and never in another's place", () => world(async (w, act) => {
  await ok(act(team("vision")));
  assert.deepEqual((await ok(act(team("vision")))).status, "applied");
  assert.equal((await readConcept(w.snapshot, "vision", "team"))!.versions.length, 1);
  assert.equal((await act(team("vision", 3))).status, "refused", "version 2 is missing");
  assert.equal((await act(team("vision", 1, { digest: "other" }))).status, "refused");
}));

test("what a new product needs is looked for in the set in use; a brief on the vision's page counts as one, and says whether there is an interface", () => world(async (w, act) => {
  await w.run("policy", "test.write", {}, async (tx) => { await setPolicy(tx, { required: true }); return null as never; });
  await ok(act(own("vision")));
  await ok(act(use("team")));
  assert.deepEqual(await missingParts(w.snapshot), ["vision", "brief", "prd"]);
  await ok(act(team("vision", 1, { brief: { hasInterface: true, pagePath: "team/concepts/vision.md", onPage: true } })));
  assert.deepEqual(await missingParts(w.snapshot), ["prd"]);
  assert.equal((await readProductBrief(w.snapshot))!.hasInterface, true);
  await ok(act(use("own")));
  assert.equal(await readProductBrief(w.snapshot), undefined);
}));

test("a feature keeps the set it began on: its text and what is newer come from there, whichever set is read now", () => world(async (w, act) => {
  await ok(act(own("vision")));
  await ok(act(own("capture")));
  await ok(act(own("prd", 1, prd("CAP-1", "capture"))));
  await w.run("row", "test.write", {}, async (tx) => { Object.assign(await tx.doc("kiln.roadmap-row", "f", {}), { id: "f", serves: ["CAP-1"] }); return null as never; });
  const pin = (await pinFor(w.snapshot, "f", 15))!;
  assert.ok(pin.versions.every((v) => v.source === undefined), "a factory without a team's set is recorded as before");
  for (const c of ["vision", "capture"]) await ok(act(team(c)));
  await ok(act(team("vision", 2)));
  await ok(act(team("prd", 1, prd("CAP-1", "capture"))));
  await ok(act(use("team"), 20));
  const pages = (p: Pin, set: Awaited<ReturnType<typeof setOf>>) => pagesOf(p.versions, set.concepts).map((x) => [pageOfConcept(x), x.commit]);
  const set = await setOf(w.snapshot, pin);
  assert.deepEqual(pages(pin, set).slice(0, 1), [["pages/concept/vision.md", "c1"]]);
  assert.deepEqual(newerThan(pin, set), [], "the team's version 2 is no newer version of this feature's vision");

  const next = (await pinFor(w.snapshot, "f", 25))!;
  assert.deepEqual([next.versions[0], pages(next, await setOf(w.snapshot, next))[0]], [{ id: "vision", version: 2, source: "team" }, ["team/concepts/vision.md", "t2"]]);
  const touched = touchedBy("capture", [], await setNow(w.snapshot), [], [{ feature: "f", status: "active", pin }, { feature: "g", status: "active", pin: { ...next, feature: "g" } }]);
  assert.deepEqual(touched.inProgress, ["g"], "a change of the team's page touches what was built from the team's page");
}));

test("choosing another set marks the waiting rows, as a change of the concept does", () => world(async (w, act) => {
  await ok(act(team("capture"), 5));
  await ok(act(team("prd", 1, prd("CAP-1", "capture")), 5));
  await ok(act(use("team"), 20));
  const rows = [{ id: "r1", serves: ["CAP-1"] }, { id: "r2", serves: [] }];
  assert.deepEqual(markedRows(rows, new Set(), await setNow(w.snapshot), 10).map((r) => r.rowId), ["r1"], "taken in before the last approval, chosen after it");
  assert.deepEqual(markedRows(rows, new Set(), await setNow(w.snapshot), 30), []);
}));
