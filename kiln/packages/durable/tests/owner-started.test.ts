// r36 T005 (research R5): the record says when KILN began to run for a factory, so that a journey can tell the time in which it did not.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { startOwner } from "#durable/owner.ts";
import { showRecord, verifyRecord } from "#durable/record/tools.ts";
import { catalog } from "#contracts/events/catalog/index.ts";
import { PLAIN } from "./walk/support.ts";

test("each start of an owner is one entry, before anything else that it does; opening the record for something else writes none", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k36-start-")), store = join(dir, "s");
  try {
    const a = await startOwner({ store, factoryId: "shop" }); await a.ready; await a.factory.walks.admit("a1", "billing", PLAIN); await a.factory.walks.next("billing"); await a.stop();
    const before = (await showRecord(store)).length;
    const f = await openFactory({ store, factoryId: "shop" }); await f.ready; await f.close(); assert.equal((await showRecord(store)).length, before, "no owner, no entry");
    const b = await startOwner({ store, factoryId: "shop" }); await b.ready; await b.stop();
    const all = await showRecord(store), starts = all.filter((e) => e.type === "server.started"); assert.deepEqual(starts.map((e) => e.seq), [1, before + 1]);
    assert.deepEqual(starts.map((e) => [e.subject, e.correlation, e.actor]), [["factory", null, "system"], ["factory", null, "system"]]);
    assert.deepEqual(Object.keys(starts[0]!.data as object).sort(), ["contract", "libraryVersion"]); assert.equal((await verifyRecord(store)).ok, true); assert.equal(catalog.get("server.started")!.emitted, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
