// r64 T020, T022 (FR-010 to FR-027): what the Knowledge screen is told of related pages, and what a person does with them there: a look, suggestions, accepting, turning down, taking back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { add, playsAdded, until, withLinks, type Links } from "./support/links.ts";

const related = async (x: Links, scope = "factory") => { const r = await x.get(`/knowledge/related?in=${scope}`); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body; };
const look = async (x: Links, more: object = {}) => { const { offer } = await related(x), r = await x.act("look-for-links", { in: "factory", model: offer.model, most: String(offer.mostUsd), ...more }); assert.equal(r.status, 200, JSON.stringify(r.body)); return until(() => related(x), (b) => b.look?.state !== "running"); };
const file = (x: Links, n: string): string => readFileSync(join(x.wiki, `pages/${n}.md`), "utf8"), named = (x: { key: string; digest: string }): string => `${x.key} ${x.digest}`;
const page = async (x: Links, n: string) => (await x.get(`/knowledge/page?in=factory&name=${n}`)).body;

test("a look: its price before, what it found with the quoted words, and both pages after one press", () => withLinks(async (x) => {
  const before = await related(x); assert.equal(before.look, null); assert.deepEqual([before.waiting, before.down, before.may], [[], [], true]); assert.equal(before.offer.pages, 40); assert.equal(before.offer.place, "on this machine");
  const after = await look(x); assert.equal(after.look.state, "done"); assert.equal(after.look.read, 40); assert.ok(after.waiting.length >= 18, String(after.waiting.length)); assert.equal((await x.get("/knowledge")).body.suggested, after.waiting.length);
  const one = after.waiting.find((w: { a: { name: string } }) => w.a.name === "payment-retries"); assert.equal(one.how, "rests on"); assert.equal(one.b.name, "bank-rules"); assert.ok(one.quotes.a && one.quotes.b);
  assert.equal((await page(x, "bank-rules")).suggested.length > 0, true); const d = await x.act("accept-links", { in: "factory", relations: [named(one)] }); assert.equal(d.status, 200, JSON.stringify(d.body)); assert.equal(d.body.done.done.length, 1);
  assert.match(file(x, "payment-retries"), /## Related\n\n- Rests on \[\[bank-rules\]\]: /); assert.match(file(x, "bank-rules"), /\n- .*\[\[payment-retries\]\]: /);
  const p = await page(x, "payment-retries"); assert.equal(p.related[0].to.name, "bank-rules"); assert.ok(!JSON.stringify(p.parts).includes("Rests on"), "the section stands apart from the text");
  const u = await x.act("undo-links", { in: "factory", decision: d.body.done.decision }); assert.equal(u.status, 200, JSON.stringify(u.body)); assert.doesNotMatch(file(x, "payment-retries"), /## Related/); assert.equal((await related(x)).waiting.length, after.waiting.length);
}));
test("turned down, brought back, removed; and many at once, where one that has changed is left", () => withLinks(async (x) => {
  const { waiting } = await look(x), [a, b, c, d, e] = waiting, down = await x.act("turn-down-links", { in: "factory", relations: [named(a)] }); assert.equal(down.status, 200, JSON.stringify(down.body));
  let now = await related(x); assert.deepEqual(now.down.map((r: { key: string }) => r.key), [a.key]); assert.equal(now.waiting.length, waiting.length - 1);
  assert.equal((await x.act("bring-back-links", { in: "factory", relations: [named(now.down[0])] })).status, 200); now = await related(x); assert.equal(now.waiting.length, waiting.length);
  const many = await x.act("accept-links", { in: "factory", relations: [named(b), named(c), named(d), `${e.key} 0000000000000000`] }); assert.equal(many.status, 200, JSON.stringify(many.body)); assert.equal(many.body.done.done.length, 3); assert.equal(many.body.done.left.length, 1); assert.ok(many.body.done.left[0].why);
  const has = (await page(x, b.a.name)).related.find((r: { key: string }) => r.key === b.key), gone = await x.act("remove-links", { in: "factory", relations: [`${b.key} ${has.digest}`] }); assert.equal(gone.status, 200, JSON.stringify(gone.body)); assert.doesNotMatch(file(x, b.a.name), new RegExp(`\\[\\[${b.b.name}\\]\\]: `));
}));
test("without the right to write everything can be read and nothing is done; without a model it says so", async () => {
  await withLinks(async (x) => { const r = await related(x); assert.equal(r.may, false); assert.ok(r.why); const d = await x.act("look-for-links", { in: "factory", model: r.offer.model, most: "0.10" }); assert.equal(d.status, 403, JSON.stringify(d.body)); assert.equal(x.linked.length, 0); }, { roster: "name: w\nowner: human@ana\nroster:\n  - person: human@ben\n    roles: [Curator]\n  - person: human@ana\n    roles: [Observer]\n" });
  await withLinks(async (x) => { const r = await related(x); assert.match(r.offer.why, /page-linker/); }, { noModel: true });
});
test("an addition says where it belongs, what older pages could say, and what it cost; one that failed is looked at again", () => { let broken = true; return withLinks(async (x) => {
  assert.equal((await x.act("look-for-links", { in: "factory", model: "gemma-test", most: "a lot" })).status, 400);
  const id = await add(x, "trying"), work = (state: string) => until(async () => (await x.get("/knowledge/work")).body.work.find((k: { id: string }) => k.id === id), (k) => k?.related?.state === state);
  let w = await work("failed"); assert.deepEqual([w.related.set, w.related.wants], [[], []]); broken = false;
  const again = await x.act("look-again", { id }); assert.equal(again.status, 200, JSON.stringify(again.body)); w = await work("done");
  assert.deepEqual(w.related.set.map((s: { page: { name: string }; lines: { phrase: string; to: { name: string } }[] }) => [s.page.name, s.lines.map((l) => [l.phrase, l.to.name])]), [["about-trying", [["rests on", "bank-rules"], ["example of", "safe-repeat"]]]]);
  assert.deepEqual(w.related.wants.map((k: { page: { name: string }; phrase: string }) => [k.page.name, k.phrase]).sort(), [["bank-rules", "is the ground for"], ["safe-repeat", "has the example"]]); assert.equal(w.related.count, 2); assert.equal(w.related.model, "gemma-test"); assert.ok(Math.abs(w.related.usd - 0.04) < 1e-9 && w.usd >= w.related.usd, `${w.related.usd} ${w.usd}`); assert.equal((await related(x)).offer.minutes, 80, "from what it took before: two requests for each of forty pages, a minute each");
  assert.match(file(x, "about-trying"), /## Related/); assert.doesNotMatch(file(x, "bank-rules"), /## Related/); const all = await x.act("accept-links", { in: "factory", relations: w.related.wants.map(named) }); assert.equal(all.body.done.done.length, 2, JSON.stringify(all.body)); assert.match(file(x, "bank-rules"), /\[\[about-trying\]\]/);
  const goes = (await x.get(`/knowledge/revert?id=${id}`)).body, back = await x.act("revert", { id, digest: goes.digest }); assert.equal(back.status, 200, JSON.stringify(back.body)); assert.doesNotMatch(file(x, "bank-rules"), /about-trying/);
}, { usd: 0.01, says: (told) => (broken ? "no answer" : playsAdded(told)) }); });
test("more than three links of a check are set right in one step: the list is not cut short", () => withLinks(async (x) => {
  const r = await x.act("links", { findings: ["a 1", "b 2", "c 3", "d 4", "e 5"] }); assert.notEqual(r.status, 400, JSON.stringify(r.body)); assert.equal((await x.act("accept-links", { in: "factory", relations: Array.from({ length: 201 }, (_, i) => `k${i} d`) })).status, 400);
}));
