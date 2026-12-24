// r56 T006, T007 (FR-001, FR-015, FR-016, FR-042, SC-001, SC-003): every page is found by its words, from the files as they are, and nothing outside is read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { listPages, pageNamed, searchIn, wordsOf, type Base } from "#knowledge/find.ts";
import { manyPages, page, put, withVaults, type Vaults } from "./support/vaults.ts";

const bases = (v: Vaults): Base[] => [{ scope: "factory", path: v.factory }, { scope: "workshop", path: v.workshop }, { scope: "team", path: v.team }];
const names = (all: Awaited<ReturnType<typeof listPages>>, q: string): string[] => searchIn(all, q).hits.map((h) => `${h.entry.scope}:${h.entry.name}`);

test("every page is found by the words of its title, in the base it is in", () => withVaults(async (v) => {
  const all = await listPages(bases(v));
  assert.equal(all.length, 52); // 50 of the factory, without the link and the pinned copy, and one of each other
  for (const e of all) if (wordsOf(e.title).length > 0) assert.ok(searchIn(all, e.title, 1000).hits.some((h) => h.entry === e), e.name);
  assert.deepEqual(names(all, "retry policy").toSorted(), ["factory:retry-policy", "workshop:retry-policy"]);
}));

test("all words must occur; case and accents do not matter; labels are not searched", () => withVaults(async (v) => {
  put(v.factory, { "pages/cafe.md": page("Café Größe", "Straße und Übergabe") });
  const all = await listPages(bases(v));
  assert.deepEqual(names(all, "CAFE grosse"), []); assert.deepEqual(names(all, "cafe GRÖSSE"), []); // ß is a letter of its own
  assert.deepEqual(names(all, "CAFE grö"), ["factory:cafe"]); assert.deepEqual(names(all, "ubergabe café"), ["factory:cafe"]);
  assert.deepEqual(names(all, "exploratory external"), []); assert.deepEqual(names(all, "   "), []);
}));

test("the title comes before a heading, a heading before the text, then how often, then the name", () => withVaults(async (v) => {
  put(v.workshop, { "pages/d.md": page("D", "zebra"), "pages/c.md": page("C", "zebra"), "pages/b.md": page("B", "zebra zebra zebra"), "pages/a2.md": page("A", "## About a zebra\n\ntext"), "pages/z.md": page("Zebra", "text") });
  assert.deepEqual(names(await listPages(bases(v)), "zebra"), ["workshop:z", "workshop:a2", "workshop:b", "workshop:c", "workshop:d"]);
}));

test("a hit shows the words around it, and where in them the word is", () => withVaults(async (v) => {
  put(v.workshop, { "pages/long.md": page("Long", `${"before ".repeat(30)}Ünïcorn 🦄 ${"after ".repeat(30)}`) });
  const [h] = searchIn(await listPages(bases(v)), "unicorn").hits, a = h.around[0];
  assert.equal(a.text.slice(a.from, a.to), "Ünïcorn"); assert.match(a.text, /^…before .* after…$/); assert.ok(a.text.length < 140);
}));

test("at most 50 are shown, and the number of all is said", () => withVaults(async (v) => {
  put(v.workshop, Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`pages/m-${i}.md`, page(`M ${i}`, "walrus")])));
  const r = searchIn(await listPages(bases(v)), "walrus"); assert.equal(r.hits.length, 50); assert.equal(r.total, 60);
}));

test("a broken page, one without a title and one with odd bytes are listed, and harm no other", () => withVaults(async (v) => {
  const all = await listPages(bases(v)); for (const n of ["broken", "no-title", "odd-bytes", "hostile"]) assert.ok(pageNamed(all, "factory", n), n);
  assert.equal(pageNamed(all, "factory", "no-title")!.title, "no-title"); assert.deepEqual(names(all, "still readable"), ["factory:broken"]);
}));

test("nothing outside a knowledge base is read: no link, no folder that is one, no name that is a path", () => withVaults(async (v) => {
  put(v.dir, { "elsewhere/secret.md": "# Secret outside\n" }); symlinkSync(join(v.dir, "elsewhere"), join(v.factory, "pages/sub"));
  const all = await listPages(bases(v)); assert.deepEqual(names(all, "outside"), []);
  for (const n of ["link", "sub/secret", "../../outside", "../raw/source-1", "/etc/hosts", "retry-policy.md"]) assert.equal(pageNamed(all, "factory", n), undefined, n);
  const linked = mkdtempSync(join(tmpdir(), "k56-")); try { symlinkSync(join(v.dir, "elsewhere"), join(linked, "pages")); assert.deepEqual(await listPages([{ scope: "factory", path: linked }]), []); } finally { rmSync(linked, { recursive: true }); }
  assert.deepEqual(await listPages([{ scope: "team", path: join(v.dir, "nowhere") }]), []);
}));

test("5,000 pages are read and searched in under a second", { timeout: 60_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "k56-many-"));
  return (async () => { try {
    manyPages(dir); const took: number[] = [];
    for (let i = 0; i < 3; i++) { const t = performance.now(), r = searchIn(await listPages([{ scope: "factory", path: dir }]), "needle ledger"); took.push(performance.now() - t); assert.equal(r.total, 50); }
    assert.ok(Math.min(...took) < 1000, `took ${took.map(Math.round).join(", ")} ms`);
  } finally { rmSync(dir, { recursive: true, force: true }); } })();
});
