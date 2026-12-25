// r61 T030 (SC-010): the lists of the front door with 1,000 features and 100,000 events, made by repeating the events of one real walk.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import { openStore } from "#durable/library/open.ts";
import { appendEvent } from "#durable/record/append.ts";
import { showRecord } from "#durable/record/tools.ts";
import { drive, INTERFACE } from "../../../durable/tests/walk/support.ts";
import { withDoor } from "./support.ts";

const FEATURES = 1000, EACH = 100, LIMIT = 2000;
test("with 1,000 features and 100,000 events, every list and one feature are there within two seconds", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k61-many-")), one = join(dir, "one"), big = join(dir, "big"), alive = setInterval(() => {}, 1000);
  try {
    const f = await openFactory({ store: one }); await f.ready; assert.equal((await f.walks.admit("a", "zzfeat", INTERFACE)).status, "created"); await drive(f, "zzfeat"); await f.close();
    const events = (await showRecord(one)).filter((e) => e.correlation === "run:zzfeat" && e.type !== "feature.archived"), store = await openStore({ dir: big, kinds: [] }), base = Date.now() - 1e9; let n = 0;
    for (let i = 0; i < FEATURES; i += 20) await store.commit(async (tx) => {
      for (let j = i; j < i + 20; j++) for (let k = 0; k < EACH; k++) {
        const e = events[k % events.length]!, name = (x: string): string => x.replaceAll("zzfeat", `feature-${j}`).replace(/(unit|task):(\d+)/g, (_all, what, id) => `${what}:${j * 1000 + Number(id)}`), data = JSON.parse(name(JSON.stringify(e.data)));
        if (typeof data.unit === "number") data.unit += j * 1000;
        await appendEvent(tx, { type: e.type, subject: name(e.subject), at: base + n++, actor: e.actor, cause: "c", correlation: `run:feature-${j}`, data });
      }
    });
    await store.close(); assert.equal(n, FEATURES * EACH);
    await withDoor(async ({ door, listed, get }) => {
      listed.push({ id: "big", name: "big", store: big }); door.look();
      const read = async (path: string): Promise<any> => { const from = performance.now(), a = await get(path), took = performance.now() - from; assert.equal(a.status, 200, path); assert.ok(took < LIMIT, `${path} took ${Math.round(took)} ms`); return a.json; };
      const first = await read("/api/records"); assert.equal(first.all, FEATURES); assert.ok(first.features.length < FEATURES, "a part of them, and the older ones on demand"); assert.ok(first.older);
      assert.equal((await read("/api/records?text=feature-77")).found, 11); await read("/api/records?from=950"); await read("/api/today"); await read("/api/coming-back"); await read("/api/needs");
      assert.ok((await read("/f/big/api/record/feature?name=feature-500")).gates.length > 5); await read("/f/big/api/record/entries"); await read("/f/big/api/record/entries?feature=feature-3"); await read("/f/big/api/record/whole");
    });
  } finally { clearInterval(alive); rmSync(dir, { recursive: true, force: true }); }
});
