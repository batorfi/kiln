// r67 T023, SC-005: a person reviews. Only what they asked for changes, their own words stay, and every version can be read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { briefOf } from "#bench/deep/brief.ts";
import { changes } from "#bench/deep/page.ts";
import type { Part } from "#bench/deep/records.ts";
import * as review from "#bench/deep/review.ts";
import { ANSWERS, approved, BRIEF, go, type GoOptions, type Run } from "../support/deep.ts";

type X = Parameters<Run>[0] & { id: string; deep: Parameters<Run>[0]["bed"]["bench"]["deep"]; now(): Part[]; part(id: string): Part };
const reviewed = (o: GoOptions & { usdMost?: number; sections?: number; brief?: Parameters<typeof briefOf>[0] }, check: (x: X) => Promise<void>): Promise<void> => go(o, async (x) => {
  const id = approved(x.bed, x.r, { sections: o.sections ?? 2, ...(o.usdMost ? { usd: o.usdMost } : {}), ...(o.brief ? { brief: briefOf(o.brief) } : {}) }), { deep } = x.bed.bench; await x.r.run(x.f, id);
  assert.equal(deep.must(id).state, "review", deep.must(id).says ?? "");
  const now = (): Part[] => deep.version(id)!.parts; await check({ ...x, id, deep, now, part: (p) => now().find((y) => y.id === p)! });
});

test("a revision changes the part that was commented on, answers the comment, and leaves every other part letter for letter", () => reviewed({}, async ({ r, f, id, deep, now }) => {
  const before = now(); review.comment(deep, id, { part: "chapter-1/1", words: "designs differ", text: "Is this still true?" });
  review.revise(deep, id); await r.run(f, id);
  assert.deepEqual([deep.must(id).state, deep.version(id)!.n], ["review", 2]);
  assert.deepEqual(changes(before, now()).map((c) => c.id), ["chapter-1/1"]);
  assert.deepEqual(deep.comments(id).map((c) => [c.state, c.answer]), [["answered", "Only in part: I changed the sentence."]]);
  assert.deepEqual(now().find((p) => p.id === "chapter-1/1")!.passages!.map((m) => m.for), ["insights/1"], "the insight still leads there");
  assert.deepEqual(deep.version(id, 1)!.parts, before);
}));

test("a person's own words are theirs: no revision writes there, and a comment on them is still answered", () => reviewed({ answers: { revise: (b, n, i) => ({ ...(ANSWERS.revise!(b, n, i) as object), parts: [{ part: "answers/1", text: "Something else [F1]." }, { part: "summary", text: "Nobody asked for this." }] }) } }, async ({ r, f, id, deep, now, part }) => {
  review.edit(deep, id, { part: "answers/1", text: "For our records, one way is enough.", digest: deep.version(id)!.digest }, "human@mara");
  assert.deepEqual([part("answers/1").by, deep.version(id)!.by], ["person", "human@mara"]);
  const before = now(); review.comment(deep, id, { part: "answers/1", text: "Fine?" }); review.revise(deep, id); await r.run(f, id);
  assert.match(r.asked.at(-1)!.brief, /none, because the others are the person's own words/);
  assert.deepEqual(changes(before, now()), []); assert.equal(deep.comments(id)[0]!.state, "answered");
}));

test("a revision may search and read a little more, and only then answers", () => reviewed({ answers: { revise: (b, n, i) => (n === 1 ? { parts: [], answers: [], searches: ["news of section 4"] } : ANSWERS.revise!(b, n, i)) } }, async ({ bed, r, f, id, deep, part }) => {
  const had = new Set(deep.sessions(id).flatMap((s) => bed.bench.sources(s)).map((s) => s.ref)).size; deep.put(id, "sources", "x", {}); // short research: 8 sources, all used
  assert.equal(had, 8); review.comment(deep, id, { part: "chapter-1/1", text: "Newer?" }); review.revise(deep, id); await r.run(f, id);
  assert.equal(deep.must(id).state, "review"); assert.match(part("chapter-1/1").text, /and in how/);
  assert.ok(new Set(deep.sessions(id).flatMap((s) => bed.bench.sources(s)).map((s) => s.ref)).size <= 8, "never more than the plan allows");
}));

test("with sources left it reads them, and the new finding can carry the sentence", () => reviewed({ sections: 1, answers: { choice: () => ({ read: [1, 2] }), revise: (b, n, i) => (n === 1 ? { parts: [], answers: [], searches: ["news of section 4"] } : ANSWERS.revise!(b, n, i)) } }, async ({ r, f, id, deep, part }) => {
  const n = deep.findings(id).length; review.comment(deep, id, { part: "chapter-1/1", text: "Newer?" }); review.revise(deep, id); await r.run(f, id);
  const added = deep.findings(id).slice(n).filter((x) => !x.dropped);
  assert.equal(added.length, 2); assert.deepEqual(part("chapter-1/1").findings, [added.at(-1)!.n]);
}));

test("a sentence that no finding carries does not come in by a revision", () => reviewed({ answers: { revise: () => ({ parts: [{ part: "chapter-1/1", text: "It keeps 999 of them [F1]." }], answers: [{ comment: 1, text: "Done." }] }) } }, async ({ r, f, id, deep, now }) => {
  const before = now(); review.comment(deep, id, { part: "chapter-1/1", text: "More!" }); review.revise(deep, id); await r.run(f, id);
  assert.deepEqual(changes(before, now()), []); assert.match(r.asked.at(-1)!.brief, /number 999/);
}));

test("what is refused: a part or words that are not there, an old digest, a finding that does not exist, a key, a revision without a comment", () => reviewed({}, async ({ id, deep }) => {
  const { digest } = deep.version(id)!, key = `sk-or-${"v1abcdef".repeat(4)}`;
  assert.throws(() => review.comment(deep, id, { part: "chapter-9/1", text: "x" }), /no part/);
  assert.throws(() => review.comment(deep, id, { part: "summary", words: "not there", text: "x" }), /do not stand/);
  assert.throws(() => review.comment(deep, id, { part: "summary", text: key }), /password or a key/);
  assert.throws(() => review.edit(deep, id, { part: "summary", text: "x", digest: "0".repeat(64) }, "h"), /page has changed/);
  assert.throws(() => review.edit(deep, id, { part: "summary", text: "x [F99]", digest }, "h"), /no finding F99/);
  assert.throws(() => review.edit(deep, id, { part: "summary", text: "", digest }, "h"), /needs this part/);
  assert.throws(() => review.revise(deep, id), /no comment/);
}));

test("back to an earlier version is a new version, and a part can be taken out", () => reviewed({}, async ({ id, deep, now }) => {
  const first = now(); review.edit(deep, id, { part: "chapter-1/2", text: "", digest: deep.version(id)!.digest }, "human@mara");
  assert.ok(!now().some((p) => p.id === "chapter-1/2"));
  assert.equal(review.backTo(deep, id, 1, "human@mara").n, 3); assert.deepEqual(now(), first);
}));

test("stopped and gone on with: nothing is searched or read twice; or the page is written from what is there", () => go({ answers: { source: (b, n, i) => { if (n === 3) throw Object.assign(new Error("gone"), { name: "ModelUnavailableError" }); return ANSWERS.source!(b, n, i); } } }, async ({ bed, r, f, web }) => {
  const id = approved(bed, r), { deep } = bed.bench; await r.run(f, id);
  assert.deepEqual([deep.must(id).state, deep.must(id).why], ["stopped", "model"]);
  const asked = web.asked.length; review.writeNow(deep, id); await r.run(f, id);
  assert.equal(deep.must(id).state, "review", deep.must(id).says ?? ""); assert.equal(web.asked.length, asked, "nothing more was read");
  assert.match(deep.version(id)!.parts.filter((p) => p.id.startsWith("not-found")).map((p) => p.text).join(), /"Topic 2" was not researched/);
  assert.throws(() => review.goOn(deep, id), /name a higher one/);
  review.goOn(deep, id, 2); await r.run(f, id);
  assert.equal(deep.must(id).state, "review", deep.must(id).says ?? "");
  assert.ok(deep.version(id)!.parts.some((p) => p.id === "chapter-2/1")); assert.equal(deep.version(id)!.n, 2);
  assert.ok(!deep.version(id)!.parts.some((p) => /was not researched/.test(p.text)));
  assert.equal(new Set(web.asked.map((a) => a.host + a.path + a.body)).size, web.asked.length, "no request was made twice");
  assert.throws(() => review.goOn(deep, id, 3), /every section was researched/);
}));

test("what it means for the factory is written again from a newer page, and nothing else changes", () => {
  const pages = [{ id: "vision", title: "Vision", version: 2, text: "fitters work in cellars", restricted: false }];
  return reviewed({ pages, brief: { ...BRIEF, factory: "billing", pages: [{ id: "vision", title: "Vision", version: 2, read: true }] } }, async ({ r, f, id, deep, now, part }) => {
    review.edit(deep, id, { part: "summary", text: "My summary.", digest: deep.version(id)!.digest }, "human@mara");
    const before = now(); pages[0]!.version = 3; review.meaningAgain(deep, id); await r.run(f, id);
    assert.equal(part("meaning/1").rests!.version, 3); assert.deepEqual(changes(before, now()).map((c) => c.id), ["meaning/1"]);
  });
});

test("a revision can be stopped: the page is as it was, and the comment is still open", () => reviewed({}, async ({ id, deep }) => {
  review.comment(deep, id, { part: "summary", text: "x" }); review.revise(deep, id);
  assert.equal(review.stop(deep, id).state, "review"); assert.equal(deep.comments(id, "open").length, 1);
}));

test("FR-029: a research that read something restricted is revised without another search", () => reviewed({ sections: 1, answers: { revise: (b, n, i) => ({ ...(ANSWERS.revise!(b, n, i) as object), searches: ["news of section 4"] }) } }, async ({ bed, r, f, id, deep }) => {
  const words = (): number => deep.sessions(id).flatMap((s) => bed.bench.searched(s)).length, before = words(); assert.ok(new Set(deep.sessions(id).flatMap((s) => bed.bench.sources(s)).map((s) => s.ref)).size < 8, "the plan has sources left"); deep.set(id, { restricted: true });
  review.comment(deep, id, { part: "chapter-1/1", text: "Newer?" }); review.revise(deep, id); await r.run(f, id);
  assert.deepEqual([deep.must(id).state, words(), deep.comments(id)[0]!.state], ["review", before, "answered"]);
}));
