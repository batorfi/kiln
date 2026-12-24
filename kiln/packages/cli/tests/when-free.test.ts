import { test } from "node:test";
import assert from "node:assert/strict";
import { StoreOwned } from "#durable/types.ts";
import { whenFree } from "../src/when-free.ts";

const owned = (): StoreOwned => new StoreOwned("/s", 7, "h", "sock");

test("the second of two processes waits for the store, says so once, and gets it", async () => {
  let tries = 0;
  const told: number[] = [];
  assert.equal(await whenFree(async () => { if (++tries < 4) throw owned(); return "open"; }, { waitMs: 5000, everyMs: 1, waiting: (e) => told.push(e.pid) }), "open");
  assert.deepEqual([tries, told], [4, [7]]);
});
test("it does not wait for ever, nor for another kind of failure", async () => {
  await assert.rejects(whenFree(async () => { throw owned(); }, { waitMs: 20, everyMs: 1 }), StoreOwned);
  let tries = 0;
  await assert.rejects(whenFree(async () => { tries++; throw new Error("broken"); }, { waitMs: 5000, everyMs: 1 }), /broken/);
  assert.equal(tries, 1);
});
