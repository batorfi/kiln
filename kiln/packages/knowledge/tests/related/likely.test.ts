// r64 T004, T005 (research R1): KILN picks the pages that a model compares, and what it does not pick the model never sees. So it is measured here, without a model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listPages, type Entry } from "#knowledge/find.ts";
import { byLikeness, likelyFor, wordsIn } from "#knowledge/related/likely.ts";
import { FAR, PLANTED, relatedBase } from "../support/related-base.ts";
import { page, put } from "../support/vaults.ts";

const entry = (name: string, title: string, body: string): Entry => ({ scope: "factory", name, path: `pages/${name}.md`, title, kind: "other", text: page(title, body) });
async function base(run: (all: Entry[]) => void | Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k64-base-"));
  try { put(dir, relatedBase()); await run(await listPages([{ scope: "factory", path: dir }])); } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("of the twenty relations of the invented base, seventeen are found by words alone; the other three say the same in other words", () => base((all) => {
  assert.equal(all.length, 40);
  const words = wordsIn(all), by = new Map(all.map((e) => [e.name, e])), rank = (a: string, b: string): number => likelyFor(words, by.get(a)!, undefined, 40).indexOf(by.get(b)!) + 1;
  const ranks = PLANTED.map(([a, , b]) => ({ a, b, there: rank(a, b), back: rank(b, a) })), ok = (n: number): boolean => n > 0 && n <= 8, missed = ranks.filter((r) => !ok(r.there) && !ok(r.back));
  // The rest is what the first request is for: with it a model on this machine named all three (specs/050-links-by-meaning/notes.md).
  assert.deepEqual(missed.map((r) => r.a), ["two-regions", "session-length", "backup-schedule"]); assert.ok(missed.every((r) => FAR.includes(r.a)));
  assert.equal(ranks.filter((r) => ok(r.there)).length, 17, "also when only the first page of each pair is asked about, as after an addition");
}));

test("behind the likely ones every other page follows, once", () => base((all) => {
  const words = wordsIn(all), me = all.find((e) => e.name === "two-regions")!, order = byLikeness(words, me, (o) => o.name === "canteen").map((x) => x.entry);
  assert.equal(order.length, 38); assert.equal(new Set(order).size, 38); assert.ok(!order.includes(me)); assert.deepEqual(order.slice(0, 8), likelyFor(words, me));
}));

test("at most eight, never the page itself, nothing that is left out, and the same each time", () => base((all) => {
  const words = wordsIn(all), me = all.find((e) => e.name === "payment-retries")!, first = likelyFor(words, me);
  assert.equal(first.length, 8); assert.ok(!first.includes(me)); assert.deepEqual(likelyFor(words, me), first);
  const rest = likelyFor(words, me, (o) => o === first[0]); assert.ok(!rest.includes(first[0])); assert.deepEqual(rest.slice(0, 7), first.slice(1));
}));

test("what is linked already does not make a page likely", () => {
  const all = [entry("a", "Alpha", "Kettles and cups.\n\n## Related\n\n- See also [[z]]: zebra zebra zebra"), entry("z", "Zebra", "zebra stripes"), entry("k", "Kitchen", "kettles boil")];
  assert.deepEqual(likelyFor(wordsIn(all), all[0]).map((e) => e.name), ["k"]);
});

test("an empty page and one that nothing is like get nothing", () => {
  const all = [entry("a", "", ""), entry("b", "Quokka", "marsupial"), entry("c", "Kettle", "boils")];
  for (const e of all) assert.deepEqual(likelyFor(wordsIn(all), e), []);
});

test("a thousand pages take less than ten seconds", () => {
  const vocabulary = Array.from({ length: 6000 }, (_, i) => `w${(i * 7919) % 6000}x`), all = Array.from({ length: 1000 }, (_, i) => entry(`p${i}`, `Page ${i}`, Array.from({ length: 600 }, (_, k) => vocabulary[Math.floor(((i * 131 + k * k * 17) % 6000) * (((k * 31 + i) % 100) / 100))]).join(" ")));
  const from = performance.now(), words = wordsIn(all); for (const e of all) likelyFor(words, e);
  const took = performance.now() - from; assert.ok(took < 10_000, `${Math.round(took)} ms`);
});
