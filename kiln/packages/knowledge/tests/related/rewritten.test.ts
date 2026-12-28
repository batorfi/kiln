// r64 T014 (research R7): a page is written again, by a keeper, by the story of a feature or by a check of links. Its related pages stay, and a commit that only sets links makes no page younger.
import { test } from "node:test";
import assert from "node:assert/strict";
import { proseOf } from "#knowledge/link-fix.ts";
import { runIngest } from "#knowledge/operations.ts";
import { asChange, change, follow } from "#knowledge/related/decide.ts";
import { relatedPart, withoutRelated, withRelated } from "#knowledge/related/section.ts";
import { relationKey } from "#knowledge/related/view.ts";
import { lastPageCommits } from "#knowledge/vault.ts";
import { room, type Room } from "../support/related-room.ts";
import { git, page, put } from "../support/vaults.ts";

const FILES = { "pages/a.md": page("A", "Three words here."), "pages/b.md": page("B", "Four words stand here.") }, key = relationKey("factory", "a", "b");
const place = (r: Room) => ({ f: r.f, vaults: r.vaults, scope: "factory" as const, storeDir: r.store });
const link = async (r: Room): Promise<void> => { await change(place(r), await follow(place(r)), { decision: "t0", what: "found", by: "factory", person: false, summary: "x" }, [asChange({ key, a: "a", b: "b", kind: "rests on", reason: "It says so.", quotes: { a: "", b: "" }, places: ["a", "b"] }, "look", ["a", "b"])]); };

test("a keeper writes the page anew as a whole and forgets the section: it is there again in the same commit", async () => {
  let here: Room; await room({ factory: FILES }, async (r) => {
    here = r; await link(r); const part = relatedPart(r.page("a")), n = r.log().length; assert.match(part, /Rests on \[\[b\]\]/);
    const x = await runIngest(r.f, r.vaults.factory, r.store, "ollama:played", "s", "# a source\n", undefined, "human@anna"); assert.ok(!("refused" in x));
    assert.match(r.page("a"), /Quite other words/); assert.equal(relatedPart(r.page("a")), part); assert.equal(r.log().length, n + 1); assert.equal(git(r.vaults.factory, ["status", "--porcelain"]), "");
  }, (_t, i) => { if (i.role !== "keeper") return "{}"; put(here.vaults.factory, { "pages/a.md": page("A", "Quite other words.") }); return JSON.stringify({ operation: "ingest", pagesWritten: ["pages/a.md"], summary: "x" }); });
});
test("something is added at the page's end: it goes before the section", () => {
  const with1 = `# T\n\nOne.\n\n## Related\n\n- See also [[b]]: both.\n`, next = withRelated(`${withoutRelated(with1).trimEnd()}\n\n## Two\n\nMore.\n`, relatedPart(with1));
  assert.equal(next, "# T\n\nOne.\n\n## Two\n\nMore.\n\n## Related\n\n- See also [[b]]: both.\n"); assert.equal(withRelated("# T\n", ""), "# T\n");
});
test("a commit of links is no update of a page", () => room({ factory: FILES }, async (r) => {
  const before = await lastPageCommits(r.vaults.factory); await link(r); const after = await lastPageCommits(r.vaults.factory);
  const of = (m: unknown): string => JSON.stringify(m instanceof Map ? [...m] : m); assert.equal(of(after), of(before)); assert.equal(r.log().length > 1, true);
}));
test("a check for missing links does not look into the section, and every place keeps its number", () => {
  const text = "# T\n\nOne bank.\n\n## Related\n\n- See also [[b]]: the bank says so.\n", seen = proseOf(text); assert.equal(seen.length, text.length); assert.equal(seen.match(/bank/g)!.length, 1);
});
