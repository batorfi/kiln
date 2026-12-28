// r67 T020, T021: from findings to a page that a person can review.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bracketed, factFaults, oneForm, styleFaults } from "#bench/deep/prose.ts";
import { inOrder } from "#bench/deep/page.ts";
import type { Part } from "#bench/deep/records.ts";
import { ANSWERS, approved, findingsIn, go } from "../support/deep.ts";

const partsOf = (bed: Parameters<Parameters<typeof go>[1]>[0]["bed"], id: string): Map<string, Part> => new Map(bed.bench.deep.version(id)!.parts.map((p) => [p.id, p]));

test("a whole research: after the approval nothing asks the person until there is a page", () => go({}, async ({ bed, r, f }) => {
  const id = approved(bed, r); await r.run(f, id);
  assert.equal(r.state(id).state, "review", r.state(id).says ?? "");
  const v = bed.bench.deep.version(id)!;
  assert.deepEqual(v.parts.map((p) => p.id), ["summary", "insights/1", "insights/2", "answers/1", "answers/2", "chapter-1/title", "chapter-1/1", "chapter-1/2", "chapter-2/title", "chapter-2/1", "chapter-2/2"]);
  assert.deepEqual([v.n, inOrder(v.parts).length], [1, v.parts.length]);
  assert.deepEqual(v.parts.find((p) => p.id === "chapter-1/1")!.passages, [{ words: "The designs differ in what they keep", for: "insights/1" }]);
  assert.equal(v.parts.find((p) => p.id === "chapter-1/2")!.conclusion, true);
  assert.ok(!r.asked.some((a) => a.step === "meaning"), "it is for no factory");
  assert.deepEqual(Object.keys(bed.bench.deep.note(id, "around", "took") as object), ["usd", "minutes"]);
}));

test("a chapter that names no finding or strings lines together is written again once, and told why; what still fails stays out", () => go({ answers: { write: (b) => { const f = findingsIn(b); return { title: "T", paragraphs: [{ text: `Good and sound. It holds [F${f[0]!.n}].` }, { text: "Nobody knows where this is from. It is new." }, { text: `It keeps 999 things. That is a lot [F${f[0]!.n}].` }] }; } } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 1 }); await r.run(f, id);
  const asked = r.asked.filter((a) => a.step === "write");
  assert.equal(asked.length, 2); assert.match(asked[1]!.brief, /paragraph 2: it names no finding; paragraph 3: the number 999/);
  assert.deepEqual([...partsOf(bed, id).keys()].filter((k) => k.startsWith("chapter")), ["chapter-1/title", "chapter-1/1"]);
}));

test("without a chapter its findings stand there, and the part says so", () => go({ answers: { write: () => "Once upon a time" } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 1 }); await r.run(f, id);
  const p = partsOf(bed, id).get("chapter-1/1")!;
  assert.equal(p.kind, "list"); assert.match(p.weak!, /could not write/); assert.equal(p.findings.length, 6, "one of each page that was read");
}));

test("the second reading: a sentence that says more than its findings is written again, or taken out", () => go({ answers: {
  write: (b) => { const n = findingsIn(b)[0]!.n; return { title: "T", paragraphs: [{ text: `One design keeps changes [F${n}]. It is the best of all [F${n}]. It is always fast [F${n}].` }] }; },
  "read-again": () => ({ notCarried: [{ part: "chapter-1/1", sentence: "It is the best of all.", why: "nobody compared" }, { part: "chapter-1/1", sentence: "It is always fast.", why: "not measured" }, { part: "chapter-1/1", sentence: "This does not stand there.", why: "x" }] }),
  mend: (b) => ({ sentences: [{ n: 1, text: `It was reported once ${/\[F\d+\]/.exec(b)?.[0] ?? ""}.` }, { n: 2, text: "It is 77 times as fast [F1]." }] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 1 }); await r.run(f, id);
  const text = partsOf(bed, id).get("chapter-1/1")!.text;
  assert.match(text, /^One design keeps changes \[F1\]\. It was reported once ?\[F1\]\.$/);
}));

test("insights lead to a passage that stands there, and an answer says how sure it is; otherwise once more", () => go({ answers: { around: (b, n, i) => { const good = ANSWERS.around!(b, n, i) as { insights: object[]; answers: object[] }; return n === 1 ? { ...good, insights: [{ text: "x", part: "chapter-1/1", passage: "words that are nowhere" }], answers: [{ question: 1, text: "Yes.", sure: "very" }] } : { ...good, answers: good.answers.slice(0, 1) }; } } }, async ({ bed, r, f }) => {
  const id = approved(bed, r); await r.run(f, id);
  const again = r.asked.filter((a) => a.step === "around")[1]!.brief, parts = partsOf(bed, id);
  assert.match(again, /insight 1: its passage does not stand/); assert.match(again, /question 2: there is no answer/);
  assert.deepEqual([parts.get("answers/1")!.sure, parts.get("answers/2")!.sure, parts.get("answers/2")!.text], ["less sure", "unsure", "This research does not answer it."]);
  assert.match(parts.get("not-found/1")!.text, /An answer to: What goes wrong\?/);
}));

test("where sources disagree and what was not found stand in the page without a request", () => go({ answers: { enough: () => ({ missing: "What it costs.", searches: [], disagree: [{ text: "They count in two ways.", findings: [1, 3] }] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 1 }); await r.run(f, id);
  const parts = partsOf(bed, id);
  assert.equal(parts.get("disagree/1")!.text, "They count in two ways [F1][F3]."); assert.equal(parts.get("not-found/1")!.text, "What it costs.");
}));

test("at the limit there is a page of what was found, and it names what was not researched", () => go({ usd: 0.03 }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { usd: 0.4 }); await r.run(f, id);
  assert.equal(r.state(id).state, "review", r.state(id).says ?? "");
  assert.ok(bed.bench.deep.spent(id) <= 0.4);
  assert.match([...partsOf(bed, id).values()].filter((p) => p.id.startsWith("not-found")).map((p) => p.text).join(), /"Topic 2" was not researched/);
}));

test("nothing was found: the page says so, and invents nothing", () => go({ answers: { source: () => ({ findings: [] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r); await r.run(f, id);
  const parts = partsOf(bed, id);
  assert.equal(r.state(id).state, "review"); assert.match(parts.get("summary")!.text, /Nothing was found/);
  assert.ok(!r.asked.some((a) => ["write", "around", "read-again"].includes(a.step)));
}));

test("KILN's own name of a paragraph is no part of a text", () => {
  assert.equal(oneForm("Keep both. [chapter-2/1] They go together [chapter-1/2, chapter-3/4][F4, 9]."), "Keep both. They go together[F4][F9].");
  assert.equal(oneForm("A list [1/2] and `[chapter]` stay."), "A list [1/2] and `[chapter]` stay.");
});

test("what was open before the last search is said by the one who has read the chapters", () => go({ answers: {
  enough: () => ({ missing: "What it costs is not covered, and F1 is all there is.", searches: ["costs"], disagree: [{ text: "F1 counts devices and F3 counts changes", findings: [1, 3] }] }),
  around: (b, n, i) => ({ ...(ANSWERS.around!(b, n, i) as object), open: [{ point: 1, text: "What it costs over a year is still open." }, { point: 2, text: "" }] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r); await r.run(f, id); const parts = partsOf(bed, id), told = r.asked.find((a) => a.step === "around")!.brief;
  assert.match(told, /open before the last search>\n1\. What it costs/);
  assert.equal(parts.get("not-found/1")!.text, "What it costs over a year is still open."); assert.equal(parts.has("not-found/2"), false, "the chapters tell all of it");
  assert.equal(parts.get("disagree/1")!.text, "[F1] counts devices and [F3] counts changes.");
}));
test("a point stays open when nothing is said about it, or a number that no finding has", () => go({ answers: {
  enough: () => ({ missing: "What it costs.", searches: [], disagree: [] }), around: (b, n, i) => ({ ...(ANSWERS.around!(b, n, i) as object), open: [{ point: 2, text: "It costs 987654 a year." }] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r); await r.run(f, id); const parts = partsOf(bed, id); assert.deepEqual([1, 2].map((n) => parts.get(`not-found/${n}`)!.text), ["What it costs.", "What it costs."]);
}));
test("a finding named without brackets gets them, a number may be written as a word, and the verbs of the web need no words behind them", () => {
  const known = new Set([1, 5, 33]);
  assert.equal(bracketed("F5 and F1 say so (F33), F99 does not, [F5] stays; CF5 and F5x too.", known), "[F5] and [F1] say so [F33], F99 does not, [F5] stays; CF5 and F5x too.");
  const g = new Map([[1, { text: "It is deleted after seven days.", quote: "", source: "" }]]);
  assert.deepEqual(factFaults("It goes after 7 days [F1].", g), []); assert.equal(factFaults("It goes after 8 days [F1].", g).length, 1);
  assert.deepEqual(styleFaults([{ kind: "prose", text: "Send it with PUT, PATCH or DELETE. The server answers." }]), []);
});
