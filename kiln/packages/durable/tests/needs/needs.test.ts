// r20 US3 (DIR-6, data-model.md §6): "waiting on you" (needs/waiting.ts) and the shared ordering (needs/order.ts),
// against a REAL factory/store — never a synthetic model. `worth knowing` (the `NeedsApi` port) is exercised
// separately, over the full channel, by cli/tests/web-front-door.test.ts's own r20 US3 test (research.md R9:
// the browser and `kiln needs` must see the SAME, server-injected, object — proven end to end there, not here).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { GateSpec } from "#durable/types.ts";
import { orderNeeds } from "#durable/needs/order.ts";

async function withFactory(run: (f: Factory) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k20needs-"));
  const f = await openFactory({ store: join(dir, "s") });
  try {
    await f.ready;
    await run(f);
  } finally {
    await f.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

const spec = (gateId: string, gateKey: string): GateSpec => ({ gateId, gateKey: gateKey as never, flow: "v2" as never, brief: { kind: "roadmap" }, openedBy: "factory" });

test("waiting on you: one item per open gate, emphasis gates outrank ordinary ones, more than one open gate marks every one of them as blocking others", async () => {
  await withFactory(async (f) => {
    const noneOpen = await f.needs();
    assert.deepEqual(noneOpen, [], "no open gates, no suggestions, no injected worth-knowing port: an honest empty list");

    const opened1 = await f.gates.open("k1", spec("gate:fa:gate0:1", "gate0"));
    assert.equal(opened1.status, "opened");
    const oneOpen = await f.needs();
    assert.equal(oneOpen.length, 1);
    assert.equal(oneOpen[0]!.section, "waiting-on-you");
    assert.equal(oneOpen[0]!.gateId, "gate:fa:gate0:1");
    assert.equal(oneOpen[0]!.blocks, "fa");
    assert.equal(oneOpen[0]!.stakes, 3, "gate0 is one of BRIEF-4's own named-emphasis gates");
    assert.equal(oneOpen[0]!.blockingOthers, false, "the only open gate blocks nothing else");

    const opened2 = await f.gates.open("k2", spec("gate:fb:1-concept:1", "1-concept"));
    assert.equal(opened2.status, "opened");
    const twoOpen = await f.needs();
    assert.equal(twoOpen.length, 2);
    assert.ok(twoOpen.every((i) => i.blockingOthers), "with two gates open, each is blocking the other's attention");
    const ordinary = twoOpen.find((i) => i.gateId === "gate:fb:1-concept:1")!;
    assert.equal(ordinary.stakes, 1, "an ordinary gate carries the default stakes weight");

    // default order: stakes desc, then blockingOthers, then waitingSince — gate0 (stakes 3) must sort first
    assert.deepEqual(twoOpen.map((i) => i.gateId), ["gate:fa:gate0:1", "gate:fb:1-concept:1"]);

    // FR-005 by construction (NeedsYouItem, types.ts): no field here ever carries a move control — the ONLY
    // way to move a gate is through its full brief (BRIEF-2), never from a Needs you list item.
    for (const item of twoOpen) assert.deepEqual(Object.keys(item).sort(), ["blockingOthers", "blocks", "gateId", "headline", "section", "stakes", "waitingSince"]);
  });
});

test("ordering never filters — every accepted NeedsOrder re-sorts the SAME items; oldest-first/teammates-first still agree (teammates-first inert, DIR-6)", () => {
  const items = [
    { section: "waiting-on-you" as const, headline: "a", blocks: null, stakes: 1, blockingOthers: false, waitingSince: 200 },
    { section: "worth-knowing" as const, headline: "b", blocks: null, stakes: 3, blockingOthers: false, waitingSince: 100 },
  ];
  const byDefault = orderNeeds(items, "default");
  assert.deepEqual(byDefault.map((i) => i.headline), ["b", "a"], "default: stakes desc");
  for (const order of ["oldest-first", "teammates-first"] as const) {
    const sorted = orderNeeds(items, order);
    assert.equal(sorted.length, items.length, "never a filter — every item still present");
    assert.deepEqual(sorted.map((i) => i.headline), ["b", "a"], `${order}: oldest first`);
  }
});

test("by-factory (r25, HOST-1/DIR-6's cross-factory half): items group by factoryId, each group ordered the same way \"default\" orders everything, never a filter", () => {
  const items = [
    { section: "worth-knowing" as const, headline: "beta-low", blocks: null, stakes: 1, blockingOthers: false, waitingSince: 100, factoryId: "beta" },
    { section: "waiting-on-you" as const, headline: "alpha-high", blocks: null, stakes: 5, blockingOthers: false, waitingSince: 300, factoryId: "alpha" },
    { section: "worth-knowing" as const, headline: "alpha-low", blocks: null, stakes: 1, blockingOthers: false, waitingSince: 200, factoryId: "alpha" },
    { section: "worth-knowing" as const, headline: "no-factory", blocks: null, stakes: 1, blockingOthers: false, waitingSince: 50 },
  ];
  const sorted = orderNeeds(items, "by-factory");
  assert.equal(sorted.length, items.length, "never a filter — every item still present");
  // groups sort by factoryId ("" for absent, so it sorts first); within "alpha", stakes desc puts alpha-high before alpha-low.
  assert.deepEqual(sorted.map((i) => i.headline), ["no-factory", "alpha-high", "alpha-low", "beta-low"]);
});
