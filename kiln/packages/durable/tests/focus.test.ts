// r35 T045 (FR-066): what reaches a person who has focus on, what is held back, and that nothing leaves the list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { comesThrough, heldBack, rings } from "#durable/focus.ts";
import type { NeedsYouItem } from "#durable/types.ts";
import { openFactory } from "#durable/factory.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkMove, PLAIN, walkTo } from "./walk/support.ts";

const item = (headline: string, waitingSince: number, more: Partial<NeedsYouItem> = {}): NeedsYouItem => ({ section: "waiting-on-you", headline, blocks: null, stakes: 1, blockingOthers: false, waitingSince, ...more });

test("a judged gate and a policy stop come through; everything else since then is held back, the oldest first", () => {
  const all = [item("late", 30), item("judged", 20, { through: "judged" }), item("policy", 20, { through: "policy" }), item("early", 20), item("before", 9), item("at once", 10)];
  assert.deepEqual(all.filter(comesThrough).map((i) => i.headline), ["judged", "policy"]);
  assert.deepEqual(heldBack(all, { since: 10 }).map((i) => i.headline), ["at once", "early", "late"]);
  assert.deepEqual(heldBack(all, { since: 10, until: 30 }).map((i) => i.headline), ["at once", "early"], "what comes after focus ended is an ordinary notice"); assert.equal(all.length, 6);
});
test("the live mark: only kinds a person chose, and during focus only where a judge has looked", () => {
  const chosen = new Set(["2-architecture", "3-spec"]);
  assert.equal(rings({ key: "2-architecture", judged: true }, chosen, true), true); assert.equal(rings({ key: "3-spec", judged: false }, chosen, true), false);
  assert.equal(rings({ key: "3-spec", judged: false }, chosen, false), true); assert.equal(rings({ key: "6-review", judged: true }, chosen, true), false, "focus never adds a notice");
});
test("a gate that waits says whether a judge has looked at it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k35-focus-")), f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready; await f.walks.admit("a", "r1", PLAIN);
    const g = (await walkTo(f, "r1", "gate0" as never)).openGate!; assert.deepEqual((await f.needs()).filter((i) => i.gateId).map((i) => i.through), [undefined]);
    await f.gates.submit(g.gateId, "m", await mkMove(f, g, { admit: {} } as never)); const v = await walkTo(f, "r1", "2-architecture" as never);
    assert.deepEqual((await f.needs()).filter((i) => i.gateId === v.openGate!.gateId).map((i) => i.through), ["judged"]);
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
});
