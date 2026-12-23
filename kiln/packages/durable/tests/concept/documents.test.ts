// r59 T006 (data-model.md §4, FR-030, FR-033, FR-065): one approval is one version, an earlier brief counts, and the record holds no text.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openAdminWriter, type AdminWriter } from "#durable/admin.ts";
import { inForce, missingParts, partOf, readConcept, readConcepts, recordApproval, recordOwner, recordShared, setPolicy, type Approval } from "#durable/concept/documents.ts";
import type { Tx } from "#durable/store.ts";

async function world(run: (w: AdminWriter, act: (fn: (tx: Tx) => Promise<unknown>) => ReturnType<AdminWriter["run"]>) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k59docs-"));
  const w = await openAdminWriter(join(dir, "s"));
  let n = 0;
  try { await run(w, (fn) => w.run(`k${n++}`, "test.write", {}, async (tx) => ((await fn(tx)) ?? null) as never)); } finally { await w.close(); rmSync(dir, { recursive: true, force: true }); }
}
const approval = (over: Partial<Approval> = {}): Approval => ({ conceptId: "vision", digest: "d1", commit: "c1", by: "human@ana", at: 1, openQuestions: 0, baseVersion: 0, ...over });

test("an approval makes one version, the same text again makes none, and text from an older version is refused", () => world(async (w, act) => {
  assert.deepEqual((await act((tx) => recordApproval(tx, approval())) as { result: unknown }).result, { version: 1, repeated: false });
  assert.deepEqual((await act((tx) => recordApproval(tx, approval())) as { result: unknown }).result, { version: 1, repeated: true });
  const stale = await act((tx) => recordApproval(tx, approval({ digest: "d2" })));
  assert.equal((stale as { reason: string }).reason, "stale");
  await act((tx) => recordApproval(tx, approval({ digest: "d2", commit: "c2", baseVersion: 1, by: "human@ben" })));
  const c = (await readConcept(w.snapshot, "vision"))!;
  assert.deepEqual([c.owner, c.version, c.versions.map((v) => v.commit), inForce(c)!.approvedBy], ["human@ana", 2, ["c1", "c2"], "human@ben"], "whoever made it stays its owner");
}));

test("a shared draft is no version; its approval ends it; the owner can be changed", () => world(async (w, act) => {
  await act((tx) => recordShared(tx, { conceptId: "offline-capture", digest: "d", commit: "c", by: "human@ana", at: 1, openQuestions: 2 }));
  let c = (await readConcept(w.snapshot, "offline-capture"))!;
  assert.deepEqual([c.part, c.version, inForce(c), c.sharedDraft?.digest, c.openQuestions], ["doc", 0, undefined, "d", 2]);
  assert.equal((await act((tx) => recordOwner(tx, "offline-capture", "human@ben")) as { result: unknown }).result, "human@ana");
  await act((tx) => recordApproval(tx, approval({ conceptId: "offline-capture" })));
  c = (await readConcept(w.snapshot, "offline-capture"))!;
  assert.deepEqual([c.owner, c.sharedDraft], ["human@ben", null]);
  assert.equal((await act((tx) => recordOwner(tx, "nothing", "human@ben"))).status, "refused");
  assert.equal((await act((tx) => recordApproval(tx, approval({ conceptId: "../x" })))).status, "refused");
}));

test("nothing is missing where the step is not required; a brief approved before counts as version 1", () => world(async (w, act) => {
  assert.deepEqual(await missingParts(w.snapshot), []);
  await act((tx) => setPolicy(tx, { required: true }));
  assert.deepEqual(await missingParts(w.snapshot), ["vision", "brief", "prd"]);
  await act(async (tx) => { Object.assign(await tx.doc("kiln.product-brief", "brief", {}), { digest: "b", approvedBy: "human@ana", approvedAt: 5, pagePath: "pages/product-brief.md" }); });
  assert.deepEqual(await missingParts(w.snapshot), ["vision", "prd"]);
  assert.deepEqual((await readConcepts(w.snapshot)).map((c) => [c.conceptId, c.version]), [["brief", 1]]);
  await act((tx) => recordApproval(tx, approval({ conceptId: "brief", digest: "b2", baseVersion: 1 })));
  assert.deepEqual((await readConcept(w.snapshot, "brief"))!.versions.map((v) => v.digest), ["b", "b2"]);
}));

test("the named parts are concepts of their own; every other name is a concept doc", () => {
  assert.deepEqual(["vision", "prd", "map", "doc", "offline-capture"].map(partOf), ["vision", "prd", "map", "doc", "doc"]);
});
