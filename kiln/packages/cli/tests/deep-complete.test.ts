// r67 T025, T026: from a brief to a page of the workshop, through a real factory with a played model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DeepChanged } from "../src/deep-service.ts";
import { GIVEN, withDeep, type D } from "./support/deep.ts";
import { until } from "./support/concept.ts";

const files = (vault: string): string => (existsSync(vault) ? readdirSync(vault, { recursive: true, withFileTypes: true }).filter((e) => e.isFile() && !e.parentPath.includes(".git")).map((e) => `${e.name}\n${readFileSync(join(e.parentPath, e.name), "utf8")}`).join("\n") : "");
const complete = async (x: D, id: string) => { const c = await x.s.completing(id); return { c, kept: await x.s.complete(id, c.digest) }; };

test("a brief, a plan, a page and its place in two knowledge bases; the workshop's page says nothing about the factory", { timeout: 60_000 }, () => withDeep(async (x) => {
  const { s, web } = x, offer = await s.offer("capture");
  assert.deepEqual([offer.pages.map((p) => p.id), offer.begins?.id, offer.without], [["vision", "prd"], "capture", null]);
  const { id } = await s.start({ ...GIVEN, concept: "capture", pages: ["vision"] });
  assert.equal(x.events("research.started").length, 0, "a brief alone tells nobody"); assert.equal(x.asked.length, 0);
  await s.brief(id, {}, true); await x.ends(id); assert.equal(s.deep.questions(id).length, 1);
  await s.answer(id, 1, { say: "Both. The browser matters more." }); assert.equal(await x.ends(id), "plan");
  const plan = s.planOf(id)!; assert.equal(web.asked.length, 0, "nothing was searched before the yes"); assert.equal(plan.limits.sources, 8);
  s.changePlan(id, [...plan.sections, { title: "Mine", looksInto: "", questions: [], sources: ["industrial"] }]);
  await assert.rejects(s.approve(id, plan.digest), DeepChanged); assert.equal(web.asked.length, 0);
  assert.deepEqual(s.planOf(id)!.sections.map((p) => p.by), ["kiln", "kiln", "person"]);
  await s.approve(id, s.planOf(id)!.digest); assert.equal(await x.ends(id), "review", s.deep.must(id).says ?? "");
  assert.equal(files(x.shop).includes("Without") || files(x.shop).includes("without a connection"), false, "it is in no knowledge base before it is completed");
  const { c, kept } = await complete(x, id);
  assert.deepEqual([c.name, c.taken, c.names], ["how-apps-work-without-a-connection", false, []]);
  const page = readFileSync(join(x.shop, "pages/research/how-apps-work-without-a-connection.md"), "utf8"), own = readFileSync(join(x.vault, "pages/research/how-apps-work-without-a-connection-for-this-factory.md"), "utf8");
  assert.match(page, /research: "r-1"/); assert.match(page, /## Key insights/); assert.match(page, /maturity: validated/);
  assert.match(own, /what it means for alpha/); assert.match(own, /Your vision names no size/);
  assert.doesNotMatch(files(x.shop), /names no size|alpha|for-this-factory|Your vision/, "not in the page, the index or the source");
  assert.equal(s.deep.must(id).state, "completed"); assert.equal(kept.meaning?.page, "research/how-apps-work-without-a-connection-for-this-factory");
  assert.deepEqual(x.events().filter((e) => e.type.startsWith("research.")).map((e) => e.type), ["research.started", "research.plan-approved", "research.completed"]);
  const log = JSON.stringify(x.events()); for (const word of ["without a connection", "browser matters", "designs differ"]) assert.ok(!log.includes(word), `the record holds "${word}"`);
  assert.deepEqual(new Set(x.events("model.request-settled").map((e) => e.data.role)), new Set(["deep-researcher"]));
  assert.deepEqual(await s.complete(id, c.digest), kept, "asked again, it is what it was");
}));

test("taking it back takes both pages, and it can be completed again with other words", { timeout: 60_000 }, () => withDeep(async (x) => {
  const id = await x.reviewed(), { s } = x; await complete(x, id); await s.takeBack(id);
  assert.ok(!existsSync(join(x.shop, "pages/research/how-apps-work-without-a-connection.md"))); assert.ok(!existsSync(join(x.vault, "pages/research/how-apps-work-without-a-connection-for-this-factory.md")));
  assert.equal(s.deep.must(id).state, "review");
  s.edit(id, { part: "summary", text: "My own summary.", digest: s.deep.version(id)!.digest }); await complete(x, id);
  assert.match(readFileSync(join(x.shop, "pages/research/how-apps-work-without-a-connection.md"), "utf8"), /My own summary/);
}));

test("refused or said before: an old digest, a name that is taken, a name of the factory, and who may not write", { timeout: 60_000 }, () => withDeep(async (x) => {
  const id = await x.reviewed(), { s } = x, old = (await s.completing(id)).digest;
  s.edit(id, { part: "summary", text: "As alpha does it.", digest: s.deep.version(id)!.digest });
  await assert.rejects(s.complete(id, old), DeepChanged);
  const c = await s.completing(id); assert.deepEqual(c.names, [{ word: "alpha", part: "the summary" }]); await s.complete(id, c.digest);
  const second = await x.reviewed(), d = await s.completing(second); assert.equal(d.taken, true); await assert.rejects(s.complete(second, d.digest), /choose another name/);
  const other = await s.completing(second, "another-name"); await s.complete(second, other.digest, "another-name"); assert.ok(existsSync(join(x.shop, "pages/research/another-name.md")));
  await assert.rejects(s.completing(second, "../x"), /completed/); await assert.rejects(s.drop(second), /take it back first/);
}));

test("ended between the two pages, it comes to the same two; changed in between, the first is taken back", { timeout: 90_000 }, async () => {
  let fail: "workshop" | "factory" | null = "factory";
  await withDeep(async (x) => {
    const id = await x.reviewed(), { s } = x, page = join(x.shop, "pages/research/how-apps-work-without-a-connection.md"), c = await s.completing(id);
    await assert.rejects(s.complete(id, c.digest), /ended here/); assert.ok(existsSync(page)); assert.equal(s.deep.must(id).state, "review");
    await assert.rejects(s.drop(id), /being completed/);
    s.edit(id, { part: "summary", text: "Changed since.", digest: s.deep.version(id)!.digest }); fail = null;
    const { kept } = await complete(x, id); assert.ok(kept.meaning); assert.match(readFileSync(page, "utf8"), /Changed since/);
    await s.takeBack(id); assert.ok(!existsSync(page), "nothing of the first try is left");
  }, { host: (h) => ({ ...h, ingest: async (...a) => { if (a[4] === fail) throw new Error("ended here"); return h.ingest(...a); } }) });
});

test("a research for no factory has no second page, and a page that it read can be named as newer", { timeout: 60_000 }, () => withDeep(async (x) => {
  const id = await x.reviewed({ ...GIVEN, factory: false }), { c, kept } = await complete(x, id);
  assert.equal(c.meaning, null); assert.equal(kept.meaning, undefined); assert.deepEqual(await x.s.newer(id), []);
}));

test("a person's stop, going on, a comment and its revision through the factory", { timeout: 60_000 }, () => withDeep(async (x) => {
  const id = await x.reviewed(), { s } = x; s.comment(id, { part: "chapter-1/1", text: "Still true?" });
  await s.revise(id); await until(async () => s.deep.must(id).state === "review"); assert.equal(s.changes(id)!.changes.length, 1); assert.equal(s.deep.comments(id)[0]!.state, "answered");
  assert.equal(x.events("research.revised")[0]!.data.parts, 1);
  const next = await s.start(GIVEN); await s.brief(next.id, {}, true); await x.ends(next.id); await s.stop(next.id); assert.equal(s.deep.must(next.id).why, "person");
  await s.goOn(next.id); assert.equal(await x.ends(next.id), "asking"); await s.drop(next.id); assert.deepEqual(s.list().map((r) => r.id), [id]);
  assert.deepEqual(x.events().filter((e) => e.type.startsWith("research.")).slice(-4).map((e) => e.type), ["research.started", "research.stopped", "research.went-on", "research.dropped"]);
}));

test("who is no Curator completes the workshop's page alone, is told so, and can take it back", { timeout: 60_000 }, () => withDeep(async (x) => {
  const id = await x.reviewed(), { c, kept } = await complete(x, id); assert.ok(c.meaning); assert.match(String(c.may.factory), /Curator/); assert.equal(kept.meaning, undefined);
  await x.s.takeBack(id); assert.equal(x.s.deep.must(id).state, "review");
}, { curator: false }));

test("after completing, KILN links the page to another one of the workshop by meaning, and never to one of the factory", { timeout: 60_000 }, () => withDeep(async (x) => {
  const first = await x.reviewed(); await complete(x, first);
  const second = await x.reviewed(), c = await x.s.completing(second, "second-one"); await x.s.complete(second, c.digest, "second-one");
  const page = join(x.shop, "pages/research/second-one.md"); await until(async () => /^## Related$/m.test(readFileSync(page, "utf8")));
  assert.match(readFileSync(page, "utf8"), /Rests on \[\[how-apps-work-without-a-connection/); assert.doesNotMatch(files(x.shop), /for-this-factory/);
}, { linker: (told) => (told.startsWith("Step 1") ? '{"pages": ["research/how-apps-work-without-a-connection"]}' : JSON.stringify({ related: [{ page: "research/how-apps-work-without-a-connection", kind: "rests on", reason: "It goes into more depth.", here: "The designs differ in what they keep", there: "The designs differ in what they keep" }] })) }));

test("what may give the factory away is said: a question and a section that was not researched; and a page of the factory is never written over", { timeout: 60_000 }, () => withDeep(async (x) => {
  const id = await x.reviewed({ ...GIVEN, questions: ["Which ways does alpha have?", "What goes wrong?"] }), { s } = x;
  assert.deepEqual((await s.completing(id)).names, [{ word: "alpha", part: "a question" }]);
  const own = join(x.vault, "pages/research/mine-for-this-factory.md"); mkdirSync(join(own, ".."), { recursive: true }); writeFileSync(own, "# Mine\n");
  const c = await s.completing(id, "mine"); assert.equal(c.taken, true); await assert.rejects(s.complete(id, c.digest, "mine"), /choose another name/); assert.equal(readFileSync(own, "utf8"), "# Mine\n");
}));

test("a plan does not take what looks like a key", { timeout: 60_000 }, () => withDeep(async (x) => {
  const { s } = x, { id } = await s.start(GIVEN); await s.brief(id, {}, true); await x.ends(id); await assert.rejects(s.answer(id, 1, { say: `AKIA${"Q".repeat(16)}` }), /password or a key/);
  await s.answer(id, 1, "enough"); assert.equal(await x.ends(id), "plan"); const plan = s.planOf(id)!;
  assert.throws(() => s.changePlan(id, [{ title: "T", looksInto: `AKIA${"Q".repeat(16)}`, questions: [1], sources: [] }]), /password or a key/); assert.equal(s.planOf(id)!.digest, plan.digest);
}));
