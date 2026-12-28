// r67 T022: what a research means for a factory: only from its pages, with words of both, and nowhere else.
import { test } from "node:test";
import assert from "node:assert/strict";
import { briefOf } from "#bench/deep/brief.ts";
import { ANSWERS, approved, BRIEF, go, type GoOptions } from "../support/deep.ts";

const VISION = { id: "vision", title: "Vision", version: 2, text: "PAGE-WORDS: our fitters work in cellars and need 12 forms.", restricted: false };
const brief = briefOf({ ...BRIEF, factory: "billing", pages: [{ id: "vision", title: "Vision", version: 2, read: true }] });
const point = (over: object) => (b: string) => ({ points: [{ ...((ANSWERS.meaning!(b, 1, null as never) as { points: object[] }).points[0]), ...over }] });
const run = (o: GoOptions, check: Parameters<typeof go>[1]) => go({ pages: [VISION], ...o }, check);

test("a point names a passage of the research and words of the factory's page at its version; the page of the factory is read in this step only", () => run({}, async ({ bed, r, f }) => {
  const id = approved(bed, r, { brief }); await r.run(f, id);
  assert.equal(r.state(id).state, "review", r.state(id).says ?? "");
  const parts = bed.bench.deep.version(id)!.parts, m = parts.find((p) => p.id === "meaning/1")!;
  assert.deepEqual(m.rests, { part: "chapter-1/1", page: "vision", title: "Vision", version: 2, words: "fitters work in cellars", against: false });
  assert.equal(m.conclusion, true); assert.ok(m.findings.length > 0);
  assert.deepEqual(r.asked.filter((a) => a.brief.includes("PAGE-WORDS")).map((a) => a.step), ["meaning"]);
  assert.ok(!r.asked.some((a) => a.step !== "meaning" && a.brief.includes("billing")));
  assert.doesNotMatch(JSON.stringify(parts.filter((p) => p.id !== "meaning/1").map((p) => p.text)), /billing|cellars/);
}));
test("words that do not stand in the page, or a number that neither has, are said once more and then left out", () => run({ answers: { meaning: point({ words: "our fitters love their work" }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { brief, sections: 1 }); await r.run(f, id);
  assert.match(r.asked.filter((a) => a.step === "meaning")[1]!.brief, /point 1: its words do not stand in the page/);
  assert.ok(!bed.bench.deep.version(id)!.parts.some((p) => p.id.startsWith("meaning")));
}));
test("a number may be the factory's own; one that speaks against a decision is marked", () => run({ answers: { meaning: point({ text: "Your 12 forms fit.", against: true }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { brief, sections: 1 }); await r.run(f, id);
  assert.equal(bed.bench.deep.version(id)!.parts.find((p) => p.id === "meaning/1")!.rests!.against, true);
}));
test("nothing bears on the factory: an empty list is an answer", () => run({ answers: { meaning: () => ({ points: [] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { brief, sections: 1 }); await r.run(f, id);
  assert.deepEqual([r.state(id).state, bed.bench.deep.note(id, "meaning", "parts"), r.asked.filter((a) => a.step === "meaning").length], ["review", [], 1]);
}));
test("a restricted page is not read by a model elsewhere", () => run({ pages: [{ ...VISION, restricted: true }] }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { brief, sections: 1 }); await r.run(f, id);
  assert.equal(r.state(id).state, "review"); assert.ok(!JSON.stringify(r.asked).includes("PAGE-WORDS"));
}));
