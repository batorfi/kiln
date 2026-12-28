// r67 T011, T017: what a research may read of a factory, and what the running factory does by itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { withReader } from "#durable/record/tools.ts";
import { LENGTHS } from "#bench/deep/brief.ts";
import { reckoned } from "#bench/deep/plan.ts";
import type { ParsedConfig } from "#record/config/read.ts";
import { deepModel } from "../src/bench-port.ts";
import { moveResearches, triesAgain } from "../src/deep-moves.ts";
import { factoryPages, proposed } from "../src/deep-pages.ts";
import { GIVEN, withDeep, type D } from "./support/deep.ts";

const pagesOf = (x: D) => factoryPages(x.vault, (name, key) => withReader(x.c.w.storeDir, (r) => r.snapshot(name, key)) as never);
const silent = (): never => { throw Object.assign(new Error("no answer"), { name: "ModelUnavailableError" }); };

test("the approved concepts are offered, the vision and the PRD to begin with, and nothing that is restricted", { timeout: 60_000 }, () => withDeep(async (x) => {
  const all = await pagesOf(x); assert.deepEqual(all.map((p) => p.id).toSorted(), ["capture", "prd", "vision"]);
  assert.match(all.find((p) => p.id === "vision")!.text, /Inspections stop/); assert.ok(all.every((p) => !/\^i\d|<!--/.test(p.text)), "no marks of KILN are sent");
  assert.deepEqual(proposed(all).map((p) => [p.id, p.read]), [["vision", true], ["prd", true]]); assert.deepEqual(proposed(all, "vision").map((p) => p.id), ["prd"]);
  assert.deepEqual(proposed(all.map((p) => ({ ...p, restricted: p.id === "prd" }))).map((p) => p.id), ["vision"]);
  await assert.rejects(x.s.start({ ...GIVEN, pages: ["nowhere"] }), /no approved page/); await assert.rejects(x.s.start({ ...GIVEN, concept: "nowhere" }), /no approved concept/);
}));

test("a model that does not answer is asked again by the clock, with time between, and a research that a person stopped is not", { timeout: 60_000 }, () => {
  return withDeep(async (x) => {
    const { s, desk } = x, { id } = await s.start(GIVEN); await s.brief(id, {}, true); assert.equal(await x.ends(id), "stopped");
    const r = s.deep.must(id); assert.deepEqual([r.why, r.says], ["model", "the model does not answer"]); assert.equal(triesAgain(desk, r), true);
    assert.deepEqual(x.events("research.stopped").map((e) => [e.actor, e.data.why]), [["system", "model"]]);
    let now = Date.now(); const starts: string[] = [], d = { store: desk.store, now: () => now, model: () => ({ model: "test/model" }) } as never;
    const look = (again: boolean) => moveResearches(d, desk, "alpha", async (session) => { starts.push(session); return { started: true } as never; }, again);
    await look(false); assert.equal(s.deep.must(id).state, "stopped", "only the clock does it");
    await look(true); assert.notEqual(s.deep.must(id).state, "stopped"); assert.equal(starts.length, 1);
    s.deep.move(id, "stopped", { why: "model", says: "the model does not answer" }); await look(true); assert.equal(s.deep.must(id).state, "stopped", "not at once again");
    now += 6 * 60_000; await look(true); assert.notEqual(s.deep.must(id).state, "stopped");
    await s.stop(id); now += 60 * 60_000; await look(true); assert.equal(s.deep.must(id).why, "person");
  }, { answers: { ask: silent } });
});

test("the running factory looks what is next when it is asked over its channel, and says whether the key is set, never the key", { timeout: 60_000 }, () => withDeep(async (x) => {
  const client = await connect(channelSocketPath(x.c.w.storeDir));
  try {
    const about = await client.bench.about(); assert.ok(!("refused" in about)); assert.equal(about.searchKey, true); assert.ok(!JSON.stringify(about).includes("test-key"));
    assert.deepEqual(await client.bench.moveOn!(), {});
  } finally { client.close(); }
}));

test("the price and who runs the model are read as KILN's own settings write them: for one token, and under `providers`", () => {
  const parsed = (provider: string, more: object): ParsedConfig => ({ roles: new Map([["deep-researcher", {}]]), tiers: { "deep-researcher": "standard" }, factories: new Map(), providers: new Map([["openrouter", { type: "openrouter", locality: "remote" }], ["ollama-local", { type: "ollama", locality: "local" }]]), models: new Map([["m", { id: "m", tier: "standard", providers: [{ name: provider, modelId: "x/m" }], ...more }]]) }) as never;
  const { at, price } = deepModel(parsed("openrouter", { cost: { input: 0.000003, output: 0.000015 } }), "alpha"); assert.deepEqual([at, price], ["OpenRouter", { input: 3, output: 15 }]);
  assert.equal(reckoned(price, LENGTHS.short.sections, LENGTHS.short.sources, true)! > 0.2, true, "a plan does not say that it costs nothing");
  assert.equal(deepModel(parsed("openrouter", {}), "alpha").price, null);
});
