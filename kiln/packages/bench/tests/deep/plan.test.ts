// r67 T007: the plan: what it may take, what leaves the machine, and a question that nothing answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { briefOf } from "#bench/deep/brief.ts";
import { planFrom, sectionsOf, unserved, webPlan, type PlanDeps } from "#bench/deep/plan.ts";

const BRIEF = briefOf({ scope: "x", questions: ["a?", "b?"], audience: "e", factory: "billing", concept: { id: "offline", title: "Offline", version: 3, read: true }, pages: [{ id: "vision", title: "Vision", version: 2, read: true }, { id: "prd", title: "PRD", version: 9, read: false }] });
const deps = (over: Partial<PlanDeps> = {}): PlanDeps => ({
  records: { all: () => [] } as unknown as PlanDeps["records"], model: { model: "gem", locality: "remote", at: "OpenRouter", price: { input: 3, output: 15 } },
  web: { allow: true, hosts: ["*"], search: true, policy: "p" }, research: { limits: { maxPages: 10, linkDepth: 1 }, search: { provider: "parallel", credentialEnv: "K" } }, hasKey: true, ...over,
});
const sections = sectionsOf([{ title: "One", looksInto: "how", questions: [1, 7], sources: ["academic", "gossip"] }, { title: "Two" }, { nothing: 1 }], BRIEF, "kiln")!;

test("sections are read as they were given, and what does not fit is left out", () => {
  assert.deepEqual(sections.map((s) => [s.title, s.questions, s.sources]), [["One", [1], ["academic"]], ["Two", [], ["industrial", "academic"]]]);
  assert.deepEqual(unserved(BRIEF, sections), [2]);
  assert.equal(sectionsOf("no", BRIEF, "kiln"), null);
});
test("the plan says the most it takes, and everything that leaves the machine", () => {
  const p = planFrom(deps(), BRIEF, "T", sections);
  assert.deepEqual(p.limits, { sections: 2, searches: 40, sources: 20, usd: 2.5 });
  assert.ok(p.likely.usd! > 0.2 && p.likely.usd! <= 2.5, String(p.likely.usd));
  assert.equal(p.likely.minutes, undefined, "nobody knows yet how long it takes");
  assert.deepEqual(p.leaves.map((l) => l.split(":")[0]), ["To Parallel", "To OpenRouter", "To the sites it finds"]);
  assert.match(p.leaves[1]!, /the concept, 1 page of billing, what is read/);
});
test("without a key it reads only what was named; with nothing to read there is no plan", () => {
  const none = deps({ hasKey: false });
  assert.throws(() => planFrom(none, BRIEF, "T", sections), /nothing to research with: the key of the search service is not set/);
  const p = planFrom(none, { ...BRIEF, addresses: ["https://a.example/x"] }, "T", sections);
  assert.deepEqual([p.web.searchHost, p.web.hosts, p.limits.searches], [undefined, ["a.example"], 0]);
  assert.match(p.without!, /key/);
});
test("a local-only factory with a model of its own sends nothing", () => {
  const p = planFrom(deps({ web: { allow: false, hosts: [], search: false, policy: "profile: local-only" }, model: { model: "q", locality: "local", price: null } }), { ...BRIEF, notes: ["n-1"] }, "T", sections);
  assert.deepEqual([p.leaves, p.web.allowed, p.likely.usd], [[], false, 0]);
  assert.match(p.without!, /local-only/);
});
test("a plan has as many sections as its length allows", () => {
  assert.throws(() => planFrom(deps(), BRIEF, "T", []), /at least one/);
  assert.throws(() => planFrom(deps(), { ...BRIEF, length: "short" }, "T", Array.from({ length: 4 }, () => sections[0]!)), /at most 3 sections/);
});
test("a step reads and searches with what is left of the plan, by the researcher's permission", () => {
  const w = webPlan(planFrom(deps(), BRIEF, "T", sections), BRIEF, { pages: 3, searches: -1 });
  assert.deepEqual([w.web.maxPages, w.web.search!.max, w.askedBy, w.vaults, w.codePaths], [3, 0, "researcher", [], []]);
});
