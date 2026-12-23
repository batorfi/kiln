// r59 T029 (FR-060, FR-061, FR-065, SC-002, SC-010): a new product's first feature waits for what the product is; nobody else's gate changes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runConceptCommand } from "#durable/concept/commands.ts";
import { setPolicy } from "#durable/concept/documents.ts";
import type { Factory } from "#durable/factory.ts";
import type { Refusal } from "#durable/types.ts";
import { DECIDER, PLAIN, walkTo, withFactory } from "../walk/support.ts";

const require = (f: Factory, required = true) => f.commands.run(`policy-${required}`, "factory.create", {}, async (tx) => { await setPolicy(tx, { required }); return {}; });
let n = 0;
async function move(f: Factory, kind: string, extra: object = {}) {
  const g = (await walkTo(f, "f", "gate0" as never, 1)).openGate!;
  return f.gates.submit(g.gateId, `m${++n}`, { kind, decidedBy: DECIDER, briefRef: g.briefRef, stateVersion: (await f.brief(g.gateId))!.stateVersion, ...extra } as never);
}
const approvePart = (f: Factory, conceptId: string) => runConceptCommand(f.commands, `c-${conceptId}`, {
  kind: "approve", conceptId, digest: "d".repeat(16), commit: "c0ffee", openQuestions: 0, owner: DECIDER, baseVersion: 0, ideas: { you: 1, research: 0, suggested: 0, imported: 0 },
  ...(conceptId === "brief" ? { brief: { pagePath: "pages/product-brief.md", origin: "written", hasInterface: false } } : {}), ...(conceptId === "prd" ? { prd: { requirements: [{ id: "CAP-1", priority: "Must", conceptId: null }], changed: [] } } : {}),
}, DECIDER);

test("an approval names every missing part and how to make it, until the last one is there", () => withFactory(async (f) => {
  await require(f);
  await f.walks.admit("k1", "f", PLAIN);
  const refused = async () => { const r = (await move(f, "approve", { admit: {} })) as Refusal; assert.deepEqual([r.status, r.reason], ["refused", "invalid-move"]); return r.detail; };
  assert.equal(await refused(), "This new product has no approved vision, product brief and PRD yet. Make them with: kiln concept start vision, kiln concept start brief, kiln concept start prd");
  for (const p of ["vision", "brief"]) assert.equal((await approvePart(f, p)).status, "applied");
  assert.equal(await refused(), "This new product has no approved PRD yet. Make it with: kiln concept start prd");
  assert.equal((await approvePart(f, "prd")).status, "applied");
  assert.equal((await move(f, "approve", { admit: {} })).status, "committed");
}));

test("only the approval waits: the gate can still be answered with another move", () => withFactory(async (f) => {
  await require(f);
  await f.walks.admit("k1", "f", PLAIN);
  assert.equal((await move(f, "reject", { note: "not now" })).status, "committed");
}));

test("a factory without the policy, or one that need not, approves as before", async () => {
  await withFactory(async (f) => { await f.walks.admit("k1", "f", PLAIN); assert.equal((await move(f, "approve", { admit: {} })).status, "committed"); });
  await withFactory(async (f) => { await require(f, false); await f.walks.admit("k1", "f", PLAIN); assert.equal((await move(f, "approve", { admit: {} })).status, "committed"); });
});

test("the offer can be declined where it is an offer, and not where it is needed", async () => {
  const decline = (f: Factory) => runConceptCommand(f.commands, "decline", { kind: "decline", conceptId: "" }, DECIDER);
  await withFactory(async (f) => { assert.equal((await decline(f)).status, "applied"); });
  await withFactory(async (f) => { await require(f); assert.match((await decline(f) as Refusal).detail!, /cannot be declined/); });
});
