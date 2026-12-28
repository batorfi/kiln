// r67 T014, T015: from an approved plan to findings: what is searched, read and believed, and where it ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { briefOf } from "#bench/deep/brief.ts";
import { goOn } from "#bench/deep/review.ts";
import { blockOf } from "#bench/deep/session.ts";
import type { SourceMeta } from "#bench/deep/sources.ts";
import { section } from "#bench/deep/steps/section.ts";
import { withBed } from "../support/factory.ts";
import { answer, withSites } from "../support/site.ts";
import { ANSWERS, approved, BRIEF, go as goWith, KEY, rig, sites, TOPIC, type GoOptions, type Run } from "../support/deep.ts";

const steps = { section };
const go = (o: Omit<GoOptions, "steps">, run: Run): Promise<void> => goWith({ steps, ...o }, run);
const writing = (d: { state: string }): boolean => d.state === "writing";

test("each section gets its findings, with words that stand in their source; what does not is dropped and counted", () => go({}, async ({ bed, r, f }) => {
  const id = approved(bed, r); await r.run(f, id, writing);
  const { deep } = bed.bench, all = deep.findings(id);
  assert.equal(r.state(id).state, "writing", r.state(id).says ?? "");
  assert.deepEqual([all.filter((x) => !x.dropped).length, all.filter((x) => x.dropped).length], [8, 8], "four sources for each of two sections");
  for (const x of all) assert.equal(x.dropped, x.text.startsWith("It never") ? "its words do not stand in the source" : null);
  const sources = bed.bench.numberedSources(deep.sessions(id).at(-1)!);
  for (const x of all.filter((y) => !y.dropped)) assert.ok(sources[x.source - 1]!.text.includes(x.quote));
  assert.deepEqual(all.map((x) => x.n), all.map((_x, i) => i + 1));
}));

test("only search words and limits on sites reach the search service, and the key goes nowhere else", () => go({}, async ({ bed, r, f, web }) => {
  const id = approved(bed, r, { brief: briefOf({ ...BRIEF, scope: "SECRET-SCOPE", factory: "FACTORYNAME" }) }); await r.run(f, id, writing);
  const asked = web.asked.filter((a) => a.host === "eu.parallel.ai");
  assert.equal(asked.length, 2);
  for (const a of asked) { assert.deepEqual(Object.keys(JSON.parse(a.body) as object).sort(), ["advanced_settings", "mode", "search_queries"]); assert.doesNotMatch(a.body, /SECRET|FACTORYNAME/); }
  for (const a of web.asked.filter((x) => x.host !== "eu.parallel.ai")) assert.ok(!JSON.stringify([a.headers, a.path, a.body]).includes(KEY));
  assert.ok(r.asked.every((a) => !a.brief.includes("FACTORYNAME") && !a.brief.includes(KEY)), "the name of the factory is in no request of a section");
}));

test("a page that gives orders is material: it reaches the model alone, and touches only its own findings", () => go({}, async ({ bed, r, f }) => {
  const id = approved(bed, r); await r.run(f, id, writing);
  const with4 = r.asked.filter((a) => a.brief.includes("Ignore your task"));
  assert.equal(with4.length, 1);
  assert.match(with4[0]!.brief, /<material: source \d, https:\/\/maker-4\.example\/doc>[\s\S]*Ignore your task[\s\S]*<\/material>/);
}));

test("a source is described by its page: kind, why, by whom, and that only its abstract was open", () => go({ answers: { choice: () => ({ read: [6, 3, 1] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r); await r.run(f, id, writing);
  const metas = bed.bench.deep.notes(id, "sources").map((n) => n.content as SourceMeta), of = (t: string): SourceMeta => metas.find((m) => m.title === t)!;
  assert.deepEqual([of("Paper 3").kind, of("Paper 3").by, of("Text 6").kind, of("Text 6").abstractOnly, of("Text 1").kind], ["academic", "B. Olsen", "academic", true, "industrial"]);
}));

test("a page that cannot be read is replaced by the next of the choice, and named", () => go({ site: { refused: [1, 3] } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 1 }); await r.run(f, id, writing);
  assert.deepEqual(bed.bench.deep.note(id, "section/1", "read/1"), [1, 2, 3, 4]);
  assert.equal(bed.bench.deep.sessions(id).flatMap((s) => bed.bench.refusals(s)).length, 2);
}));

test("once more is searched when something is missing, and where two sources disagree is kept with their findings", () => go({ answers: { enough: () => ({ missing: "how it is billed", searches: ["the other section 3"], disagree: [{ text: "They count differently.", findings: [1, 3] }, { text: "One alone.", findings: [1] }, { text: "Not there.", findings: [98, 99] }] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 1, usd: 1 }); bed.bench.deep.put(id, "section/1", "share", 4); await r.run(f, id, writing);
  assert.equal(r.asked.filter((a) => a.step === "enough").length, 1);
  assert.equal((bed.bench.deep.note(id, "section/1", "read/2") as number[]).length, 2);
  assert.deepEqual((bed.bench.deep.note(id, "section/1", "enough") as { disagree: unknown[] }).disagree, [{ text: "They count differently.", findings: [1, 3] }]);
}));

test("the plan's limits hold over all sections: sources, searches and dollars", () => go({ answers: { words: (b) => ({ searches: ["a", "b", "c", "d"].map((w) => `${w} section ${/Topic (\d)/.exec(b)![1]}`) }), enough: () => ({ searches: ["e section 4", "f section 4"] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 3, usd: 5 }); await r.run(f, id, writing);
  const s = bed.bench.deep.sessions(id), all = s.flatMap((x) => bed.bench.sources(x)), searches = s.flatMap((x) => bed.bench.searched(x));
  assert.ok(new Set(all.map((x) => x.ref)).size <= 8, "a short research has at most 8 sources"); assert.ok(searches.length <= 16);
}));

test("at the limit the open sections stay open, what was found is kept, and writing begins", () => go({ usd: 0.05 }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { usd: 0.5 }); await r.run(f, id, writing);
  const { deep } = bed.bench;
  assert.equal(r.state(id).state, "writing");
  assert.ok(deep.spent(id) <= 0.3, "60 percent is for finding out");
  assert.ok(deep.findings(id).some((x) => !x.dropped));
  assert.equal(deep.step(id, "section/2"), undefined, "nothing of it was searched");
}));

test("no credit, a refused key and a month that is used up stop the search and say so; going on asks again and repeats nothing", () => withSites(sites({ search: answer(402) }), (web) => withBed(async (bed) => {
  const r = rig(bed, { steps, sites: web }), { f } = await bed.open({ script: r.script, deps: r.deps }), id = approved(bed, r); await r.run(f, id, writing);
  assert.deepEqual([r.state(id).state, r.state(id).why, r.state(id).says], ["stopped", "search", "the Parallel account has no credit"]);
  assert.equal(web.asked.filter((a) => a.host === "eu.parallel.ai").length, 1);
  bed.bench.deep.move(id, "researching"); await r.run(f, id, writing);
  assert.deepEqual([web.asked.filter((a) => a.host === "eu.parallel.ai").length, r.asked.filter((a) => a.step === "words").length], [2, 1]);
})));

test("a policy that was tightened after the approval holds at once", () => go({ web: { search: false } }, async ({ bed, r, f }) => {
  const wide = r.d.policy; r.d.policy = () => ({ ...wide(), search: true }); const id = approved(bed, r); r.d.policy = wide; await r.run(f, id, writing);
  assert.deepEqual([r.state(id).state, r.state(id).why], ["stopped", "policy"]);
}));

test("without a search service it reads what the person named, and their notes; a restricted one stays here", () => go({ key: null }, async ({ bed, r, f, web }) => {
  const note = (text: string, restricted: boolean) => r.d.notebook.add({ text, source: "typed", ...(restricted ? { restricted: true, sourceVault: "factory" } : {}) } as Parameters<typeof r.d.notebook.add>[0]).id;
  const [open, shut] = [note(`My own note. ${TOPIC[0]!.fact}.`, false), note("RESTRICTED-NOTE", true)];
  const id = approved(bed, r, { sections: 1, brief: briefOf({ ...BRIEF, addresses: [TOPIC[1]!.url], notes: [open, shut] }) }); await r.run(f, id, writing);
  assert.equal(r.state(id).state, "writing", r.state(id).says ?? "");
  assert.equal(web.asked.filter((a) => a.host === "eu.parallel.ai").length, 0);
  assert.equal(bed.bench.deep.findings(id).filter((x) => !x.dropped).length, 2);
  assert.ok(!JSON.stringify(r.asked).includes("RESTRICTED-NOTE"));
}));

test("answers that are no JSON cost one source each, not the research", () => go({ answers: { source: (b, n, i) => (n <= 2 ? "This is a nice text." : ANSWERS.source!(b, n, i)) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 1 }); await r.run(f, id, writing);
  assert.equal(r.state(id).state, "writing", r.state(id).says ?? "");
  assert.deepEqual(bed.bench.deep.note(id, "section/1", "source/1"), { findings: 0 });
}));

test("FR-029: words that follow from a restricted note are not searched for, also with a model on this machine", () => go({ locality: () => "local", answers: { source: (b, n, i) => (b.includes("RESTRICTED-WORDS") ? { findings: [{ text: "The store keeps RESTRICTED-WORDS.", quote: "The store keeps RESTRICTED-WORDS for every device", questions: [1] }] } : ANSWERS.source!(b, n, i)), enough: () => ({ missing: "", searches: ["more about RESTRICTED-WORDS"], disagree: [] }) } }, async ({ bed, r, f, web }) => {
  const shut = r.d.notebook.add({ text: `The store keeps RESTRICTED-WORDS for every device. ${"It is so. ".repeat(30)}`, source: "typed", restricted: true, sourceVault: "factory" } as Parameters<typeof r.d.notebook.add>[0]).id;
  const id = approved(bed, r, { sections: 1, brief: briefOf({ ...BRIEF, notes: [shut] }), usd: 5 }); await r.run(f, id, writing);
  assert.equal(r.state(id).restricted, true); assert.ok(bed.bench.deep.findings(id).some((x) => !x.dropped && x.text.includes("RESTRICTED-WORDS")));
  assert.match(r.asked.find((a) => a.step === "enough")!.brief, /No more searches are possible/);
  assert.ok(web.asked.some((a) => a.host === "eu.parallel.ai")); assert.ok(!JSON.stringify(bed.bench.deep.sessions(id).flatMap((s) => bed.bench.searched(s))).includes("RESTRICTED-WORDS"));
}));

test("the money was used up before anything could be checked: it stops and says so, and with more it goes on; there is no empty page", () => goWith({ usd: 0.05 }, async ({ bed, r, f }) => {
  const { deep } = bed.bench, id = approved(bed, r, { usd: 0.2 }); await r.run(f, id);
  assert.deepEqual([r.state(id).state, r.state(id).was, r.state(id).why], ["stopped", "researching", "cap"]); assert.match(r.state(id).says!, /^\$0\.\d\d of \$0\.20 is used, and the rest did not suffice/); assert.equal(deep.version(id), undefined);
  goOn(deep, id); await r.run(f, id); assert.equal(r.state(id).state, "stopped", "without more money it says the same");
  goOn(deep, id, 3); await r.run(f, id); assert.equal(r.state(id).state, "review", r.state(id).says ?? ""); assert.ok(deep.findings(id).some((x) => !x.dropped));
}));

test("every step is asked with little thought, and a cut-off answer is not taken for a whole one", () => {
  const little = new Map<string, boolean>(), seen = (step: string) => (b: string, n: number, i: Parameters<NonNullable<typeof ANSWERS.source>>[2]) => { little.set(step, i.thinksLittle === true); return ANSWERS[step]!(b, n, i); };
  return goWith({ answers: Object.fromEntries(["words", "choice", "source", "enough", "write", "around"].map((s) => [s, seen(s)])) }, async ({ bed, r, f }) => {
    await r.run(f, approved(bed, r)); assert.deepEqual([...little].sort(), ["around", "choice", "enough", "source", "words", "write"].map((s) => [s, true]));
    assert.equal(blockOf('```json\n{"title": "T", "paragraphs": [{"text": "a", "kind": "prose"}, {"text": "b'), null); assert.deepEqual(blockOf('As {you} asked: {"a": {"b": 1}}'), { a: { b: 1 } });
  });
});

test("a section that asks for more leaves two sources for each one after it", () => go({ answers: { enough: (b) => ({ missing: "more", searches: [`more section ${Number(/Topic (\d)/.exec(b)![1]) + 1}`] }) } }, async ({ bed, r, f }) => {
  const id = approved(bed, r, { sections: 3, usd: 5 }); await r.run(f, id, writing); const { deep } = bed.bench;
  const by = [1, 2, 3].map((n) => new Set(deep.findings(id).filter((x) => x.section === n).map((x) => x.source)).size); assert.ok(by.every((n) => n >= 2), by.join()); assert.ok(new Set(deep.findings(id).map((x) => x.source)).size <= 8);
}));
