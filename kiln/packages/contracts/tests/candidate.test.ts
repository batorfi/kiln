// r35 T026 (FR-043, R10, SC-009): how well founded a candidate is, for every case, by a fixed rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import { answerIn, readiness, similarTo, workDone, type Assumption, type ReadinessWord, type Standing } from "../src/candidate.ts";

const page = (o: Partial<Standing> = {}): Standing => ({ ref: "factory/a", found: true, origins: ["spike-measured"], maturity: "exploratory", drifted: "no", contradicted: "no", ...o });
const read = { origins: ["research step"] }, open: Assumption[] = [{ text: "It fits" }], proven: Assumption[] = [{ text: "It fits", proof: "factory/a" }];

test("readiness, case by case", () => {
  const cases: [string, Assumption[], Standing[], ReadinessWord, RegExp][] = [
    ["nothing", [], [], "unknown", /no evidence yet/],
    ["assumptions only", open, [], "unknown", /no evidence yet/],
    ["measured, nothing assumed", [], [page()], "ready", /measured in a spike\. It names no assumption/],
    ["measured, and proven", proven, [page()], "ready", /none of its assumptions is unproven/],
    ["validated", [], [page({ ...read, maturity: "validated" })], "ready", /was validated/],
    ["decided", [], [page({ ...read, maturity: "decided" })], "ready", /was decided/],
    ["partly", [], [page({ answer: "partly" })], "ready", /measured/],
    ["measured, one unproven", open, [page()], "thin", /one assumption is unproven/],
    ["two unproven", [...open, { text: "b" }], [page()], "thin", /2 assumptions are unproven/],
    ["only read about", [], [page(read)], "thin", /nothing was measured or validated/],
    ["not labelled", [], [page({ origins: [], maturity: null })], "thin", /nothing was measured/],
    ["a no", [], [page({ answer: "no" })], "thin", /answered no/],
    ["a no beside a yes", [], [page({ answer: "yes" }), page({ ref: "factory/b", answer: "no" })], "thin", /answered no/],
    ["drifted", [], [page({ drifted: "yes" })], "thin", /only evidence does not count: the code it describes has changed/],
    ["contradicted", [], [page({ contradicted: "yes" })], "thin", /contradicts it/],
    ["gone", [], [page({ found: false })], "thin", /not there any more/],
    ["cannot be told", [], [page({ drifted: "unknown" })], "thin", /cannot be told/],
    ["findings cannot be read", [], [page({ contradicted: "unknown" })], "thin", /cannot be told/],
    ["the strong one drifted, a weak one stands", [], [page({ drifted: "yes" }), page({ ...read, ref: "factory/b" })], "thin", /nothing was measured/],
    ["one drifted, a strong one stands", [], [page({ drifted: "yes" }), page({ ref: "factory/b" })], "ready", /measured/],
    ["the proof drifted, another stands", proven, [page({ drifted: "yes" }), page({ ref: "factory/b" })], "thin", /one assumption is unproven/],
  ];
  for (const [name, a, e, word, because] of cases) { const r = readiness(a, e); assert.equal(r.word, word, name); assert.match(r.because, because, name); assert.match(r.because, new RegExp(`^${word}`, "i"), name); }
  assert.deepEqual(readiness(proven, [page({ drifted: "yes" })]), { word: "thin", because: "Thin, because its only evidence does not count: the code it describes has changed.", unproven: ["It fits"], discounted: [{ ref: "factory/a", why: "the code it describes has changed" }] });
});

test("the answer of a report is read where KILN writes it, and nowhere else", () => {
  const report = (a: string) => `---\norigins: ["spike-measured"]\n---\n# Can it?\n\n**${a}.** It took 41 ms [M1].\n\nJudged by: under a second\n\n## Measured\n`;
  assert.deepEqual(["Yes", "No", "Partly", "Perhaps"].map((a) => answerIn(report(a))), ["yes", "no", "partly", undefined]);
  assert.equal(answerIn(report("No").replaceAll("\n", "\r\n")), "no");
  assert.equal(answerIn("# Leases\n\nSome say **No.** and mean it.\n"), undefined);
});

test("what may be the same is found by its words", () => {
  const closed = [{ name: "Export as a service", sentence: "Another team runs it." }, { name: "Dark mode", sentence: "The screen is dark at night." }, { name: "Hurry", sentence: "Customers get their orders exported in seconds." }];
  assert.deepEqual(similarTo({ name: "Fast exports", sentence: "Customers export all their orders in seconds." }, closed).map((c) => c.name), ["Export as a service", "Hurry"]);
  assert.deepEqual(similarTo({ name: "Two currencies", sentence: "An invoice in two of them." }, closed), []);
  assert.deepEqual(similarTo({ name: "The", sentence: "" }, [{ name: "The", sentence: "" }]), [], "words that say nothing");
});

test("work is added up", () => {
  assert.deepEqual(workDone({ a: { kind: "research", minutes: 6.4, usd: 0.1 }, b: { kind: "spike", minutes: 84, usd: 0.104 } }), { research: 1, spikes: 1, minutes: 90, usd: 0.2 });
  assert.deepEqual(workDone({}), { research: 0, spikes: 0, minutes: 0, usd: 0 });
});
