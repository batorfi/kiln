// r60 T025 (FR-023, SC-004, research.md R9): the code goes on, a second reading comes, and a person's words are still theirs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { aboutDraft, correctIdea, draftPath, readDraft, startDraft, type Author } from "#bench/concept/draft.ts";
import { accept } from "#bench/concept/suggestions.ts";
import { BenchStore } from "#bench/store.ts";
import { parsePage, renderPage, splitDraft, type ConceptPage } from "#knowledge/concepts/page.ts";
import { changedSince } from "#scan/claims-changed.ts";
import { readAgain } from "../src/as-is/again.ts";
import type { Statement } from "../src/as-is/measured.ts";
import { firstDraft } from "../src/as-is/page.ts";
import { planReading, readCode } from "../src/as-is/read.ts";
import { lastScan } from "../src/look.ts";
import { scan } from "../src/serve.ts";
import { materialOf, type Material } from "../src/sources.ts";
import { commitAll, put, SHOP, withWorld, type World } from "./support/world.ts";

const readNow = async (w: World): Promise<Material> => { await scan(w.home, "shop", { by: "ana", noModel: true }); const s = (await w.open().catch(() => null)) ?? (await import("../src/space.ts").then((x) => x.findSpace(w.home, "shop"))); return materialOf(s, (await lastScan(s))!.commit); };
/** As an approval writes it and a next draft reads it, on a machine that knows nothing of the first. */
const approved = (a: Author, id: string): ConceptPage => { const o = readDraft(a, id); return parsePage(renderPage({ concept: o.draft.name, status: "approved", owner: "human@ana", version: 1, lastIdea: o.draft.lastIdea, view: "as-is", commit: aboutDraft(a.store, id).commit, ideas: o.ideas.filter((i) => !i.removed), ...splitDraft(o.text) }))!; };

test("corrections and additions stay; what they replaced is not offered again, also where the first draft was never seen; new, changed and gone are suggested", () => withWorld(SHOP, async (w) => {
  await w.open();
  const m = await readNow(w), store = new BenchStore(w.home.hostDir), a: Author = { store, owner: "ana" };
  const [map] = await readCode(m, await planReading(m, { product: "shop" }, null));
  const guess: Statement = { section: "Functional areas", text: "**Ordering**: Adds up what an order costs. Its modules: `orders`.", label: "inferred", item: true, citations: [{ ref: "packages/orders/index.js:2-9", at: m.commit.slice(0, 12), quote: "let sum = 0;" }] };
  const { draft } = startDraft(a, "f", "as-is-map", { page: firstDraft({ ...map, statements: [guess, ...map.statements] }, m.commit, "ana") });
  assert.equal(draft.about.commit, m.commit.slice(0, 12));
  const id = (part: string): string => readDraft(a, draft.draft.id).ideas.find((i) => i.text.includes(part))!.id;
  const prices = id("`prices` is the folder"), wrong = readDraft(a, draft.draft.id).ideas.find((i) => i.id === prices)!.text;
  let o = correctIdea(a, draft.draft.id, prices, "Prices belong to the finance team, and live in `packages/prices`.");
  assert.deepEqual(o.ideas.find((i) => i.id === prices)!.origins, [{ kind: "you", by: "ana", replaces: wrong }]);
  assert.deepEqual(o.ideas.find((i) => i.id === prices)!.citations, []);
  o = correctIdea(a, draft.draft.id, prices, "Prices belong to finance.");
  assert.equal(o.ideas.find((i) => i.id === prices)!.origins[0].replaces, wrong, "the sentence of the code, not of the first correction");
  writeFileSync(draftPath(store, o.draft), `${readFileSync(draftPath(store, o.draft), "utf8").replace("**In one sentence", "## What people say\n\nTea is the best seller.\n\n**In one sentence")}`);
  const page = approved(a, draft.draft.id);
  store.close();

  put(w.repo, { "packages/orders/index.js": SHOP["packages/orders/index.js"].toString().replace('import { price } from "prices";', 'import { price } from "prices";\nimport { ship } from "shipping";'), "packages/shipping/package.json": '{ "name": "shipping", "main": "index.js" }\n', "packages/shipping/index.js": "export const ship = () => 1;\n" });
  commitAll(w.repo, "shipping");
  const m2 = await readNow(w), space = await import("../src/space.ts").then((x) => x.findSpace(w.home, "shop")), elsewhere = new BenchStore(mkdtempSync(join(w.root, "other-"))), b: Author = { store: elsewhere, owner: "ben" };
  try {
    const next = startDraft(b, "f", "as-is-map", { page }).draft;
    const [now] = await readCode(m2, await planReading(m2, { product: "shop" }, null));
    const r = await readAgain({ ideas: next.ideas, found: now.statements, refused: [], stateOf: changedSince(space.code, m2.commit), asked: false });
    const said = r.suggestions.map((s) => `${s.op} ${s.text}`);
    assert.ok(said.includes("change `orders` uses `prices` and `shipping`."), said.join("\n"));
    assert.ok(said.some((s) => s.startsWith("add - `shipping` is the folder")));
    assert.ok(!said.some((s) => s.includes("`prices` is the folder")), "a person had put this right");
    const without = await readAgain({ ideas: next.ideas, found: now.statements, refused: ["`orders` uses `prices` and `shipping`."], stateOf: changedSince(space.code, m2.commit), asked: false });
    assert.ok(!without.suggestions.some((s) => s.op === "remove" || s.text.includes("`orders` uses")), "a change that was refused is not offered again, and does not make the old sentence look gone");
    elsewhere.addConceptSuggestions(next.draft.id, r.suggestions);
    assert.match(readDraft(b, next.draft.id).text, /Prices belong to finance\.[\s\S]*Tea is the best seller\./);
    const all = readDraft(b, next.draft.id).suggestions.map((s) => s.n), done = accept(b, next.draft.id, all).draft;
    assert.match(done.text, /Prices belong to finance\.[\s\S]*Tea is the best seller\./);
    const uses = done.ideas.find((i) => i.text === "`orders` uses `prices` and `shipping`.")!;
    assert.deepEqual([uses.origins, uses.wording.by, uses.citations[0].at], [[{ kind: "code", by: "", label: "measured" }], "KILN", m2.commit.slice(0, 12)]);
    const third = await readAgain({ ideas: done.ideas, found: now.statements, refused: [], stateOf: changedSince(space.code, m2.commit), asked: false });
    assert.deepEqual(third.suggestions, [], "read a third time, there is nothing to say");

    // a model says it in other words, the code gone from under it, and a commit nobody has any more
    const other: Statement = { ...guess, text: "**Ordering**: Sums prices. Its modules: `orders`.", citations: [{ ref: "packages/orders/index.js:3-9", at: m2.commit.slice(0, 12) }] };
    const ideas = done.ideas.filter((i) => i.text === guess.text), look = (state: "same" | "changed" | "cannot tell") => readAgain({ ideas, found: [other], refused: [], stateOf: async () => state, asked: true });
    assert.deepEqual((await look("same")).suggestions, []);
    assert.deepEqual((await look("changed")).suggestions.map((s) => [s.op, s.text]), [["change", other.text]]);
    assert.deepEqual((await look("cannot tell")).cannotTell, [ideas[0].id]);
    assert.equal(await changedSince(space.code, m2.commit)([{ ref: "packages/orders/index.js:1", at: "0123456789ab" }]), "cannot tell");
    assert.equal(await changedSince(space.code, m2.commit)([{ ref: "packages/orders/index.js:1", at: m.commit.slice(0, 12) }]), "same", "it moved nowhere, and still says so");
  } finally { elsewhere.close(); }
}));
