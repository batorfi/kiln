// r60 T024 (FR-021, FR-022, SC-003, research.md R8): a page of how the code is, from a repository whose structure is known. The model is played.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { BenchStore, type Session } from "#bench/store.ts";
import { parseBlocks } from "#knowledge/concepts/blocks.ts";
import { joinDraft } from "#knowledge/concepts/page.ts";
import { asIsHandler, inferParts, partsForAreas, passagesOf, type Runner } from "../src/as-is/inferred.ts";
import { firstDraft } from "../src/as-is/page.ts";
import { planReading, readCode } from "../src/as-is/read.ts";
import { lastScan } from "../src/look.ts";
import { scan } from "../src/serve.ts";
import { materialOf, type Material } from "../src/sources.ts";
import { SHOP, withWorld, type World } from "./support/world.ts";

const FILES = { ...SHOP, "CONTRIBUTING.md": "# Work\n\nRun `npm run lint-everything` first.\n", "packages/orders/store.js": 'import pg from "pg";\nexport const LIMIT = 100;\nexport const db = new pg.Pool();\n// An order that is older than a day is never changed.\nexport const open = (o) => Date.now() - o.at < 86400000;\nconst key = "zebra-9f8e7d6c5b4a39281706f5e4d3c2b1a0";\n' };
interface T { w: World; m: Material; store: BenchStore }
async function scanned(run: (t: T) => Promise<void>, files = FILES): Promise<void> {
  await withWorld(files, async (w) => {
    const s = await w.open();
    await scan(w.home, "shop", { by: "ana", noModel: true });
    const store = new BenchStore(w.home.hostDir);
    try { await run({ w, m: await materialOf(s, (await lastScan(s))!.commit), store }); } finally { store.close(); }
  });
}
/** Runs a session without a factory: `answer` gets the brief. */
export function runnerFor(store: BenchStore, m: Material, answer: (brief: string, n: number) => unknown, context = 8192): Runner & { briefs: string[] } {
  const h = asIsHandler({ store, role: "explorer", material: async () => m, model: () => "played:1", contextOf: () => context }), briefs: string[] = [];
  return {
    briefs, place: "explore-shop", model: "played:1", context,
    async run(id) {
      for (let answers = 0; ; answers++) {
        const s = store.session(id) as Session, { brief } = await h.prepare(s, { answers, reads: 0 });
        briefs.push(brief);
        const said = answer(brief, briefs.length);
        if ((await h.finish(s, typeof said === "string" ? said : JSON.stringify(said), { answers, reads: 0 })) !== "again") return;
      }
    },
  };
}
const n = (brief: string, part: string): number => Number(/^\[S(\d+)\]/.exec(brief.split(/(?=^\[S\d+\] )/m).find((t) => t.startsWith("[S") && t.includes(part)) ?? "")?.[1] ?? 0);

test("without a model: modules, what they use, stores, tests and what a document says otherwise, each measured, each at a place that opens", () => scanned(async ({ m }) => {
  const [map, ...rest] = await readCode(m, await planReading(m, { product: "shop" }, null));
  assert.equal(rest.length, 0);
  const texts = map.statements.map((s) => s.text);
  for (const t of ["`orders` uses `prices`.", "`orders` uses PostgreSQL."]) assert.ok(texts.includes(t), `${t} in ${texts.join("\n")}`);
  assert.ok(texts.some((t) => /^`orders` is the folder `packages\/orders`, written in JavaScript\.$/.test(t)), texts.join("\n"));
  const both = map.statements.find((s) => s.section === "Where documents and code disagree")!;
  assert.deepEqual(both.citations.map((c) => c.ref), ["CONTRIBUTING.md:3", "package.json:1"]);
  const [area] = await readCode(m, await planReading(m, { product: "shop", area: "orders" }, null));
  assert.deepEqual([area.name, area.title], ["as-is-orders", "Orders, as it is"]);
  assert.ok(area.statements.some((s) => s.section === "Tests" && s.text.includes("index.test.js")));
  for (const s of [...map.statements, ...area.statements]) {
    assert.equal(s.label, "measured");
    assert.ok(s.citations.length > 0, s.text);
    for (const c of s.citations) { const [, file, line] = /^(.+):(\d+)/.exec(c.ref)!; assert.ok((await m.exact(file))!.split("\n").length >= Number(line), c.ref); }
  }
  const page = firstDraft(map, m.commit, "ana"), blocks = parseBlocks(joinDraft(page)).blocks.filter((b) => b.idea);
  assert.deepEqual(blocks.map((b) => b.id), page.ideas.map((i) => i.id), "every idea on the page has its row, and the scope line is none");
  assert.match(page.body, /No model was asked/);
}));

test("a model's sentence stands only with words that are in the code; what it calls measured is inferred, and what it made up is counted", () => scanned(async ({ m, store }) => {
  const r = runnerFor(store, m, (b) => {
    if (/For each module in the list/.test(b)) return { answer: "", claims: [
      { module: "orders", text: "Works out what an order costs", label: "measured", source: n(b, "function total"), quote: "export function total(lines) {" },
      { module: "prices", text: "Says what one thing costs.", source: 1, quote: "words that stand nowhere at all" },
    ] };
    return { answer: "", claims: [{ term: "Open order", text: "An order that is less than a day old.", fact: { kind: "count" }, source: n(b, "never changed"), quote: "An order that is older than a day is never changed." }] };
  });
  const pages = await readCode(m, await planReading(m, { product: "shop" }, 8192), { store, runner: r });
  assert.deepEqual(pages.map((p) => p.name), ["as-is-map", "as-is-vocabulary"]);
  const said = pages.flatMap((p) => p.statements).filter((s) => s.label === "inferred");
  assert.deepEqual(said.map((s) => s.text), ["**Orders**: Works out what an order costs. Its modules: `orders`.", "**Open order**: An order that is less than a day old."]);
  assert.match(said[1].citations[0].ref, /^packages\/orders\/store\.js:4$/);
  assert.equal(pages[0].dropped, 1);
  assert.ok(!r.briefs.some((b) => b.includes("zebra-9f8e")), "a secret is not sent");
  assert.ok(!JSON.stringify(pages).includes("zebra-9f8e"));

  // an area of the map: its modules come from the page's own text
  const map = joinDraft(firstDraft(pages[0], m.commit, "ana"));
  const a = runnerFor(store, m, (b) => ({ answer: "", claims: /Say what this one area is for/.test(b) ? [{ text: "It keeps orders.", source: 1, quote: "export function total(lines) {" }] : [{ text: "At most a day.", source: 99, quote: "Date.now() - o.at < 86400000" }] }));
  const [area] = await readCode(m, await planReading(m, { product: "shop", area: "orders", map }, 8192), { store, runner: a });
  assert.deepEqual(area.statements.filter((s) => s.label === "inferred").map((s) => [s.section, s.text]), [["", "It keeps orders."], ["How it works", "At most a day."]]);
}));

test("the work is cut to fit a small model, and a part that is done is not asked again", () => scanned(async ({ m, store }) => {
  const parts = await partsForAreas(m, 2048);
  for (const p of parts) assert.ok((await passagesOf(m, p, 2048)).reduce((x, y) => x + y.text.length, 0) <= 2048 * 4 * 0.6);
  const good = { answer: "", claims: [{ module: "prices", text: "Says what things cost.", source: 2, quote: "export const price = (name)" }] };
  const r = runnerFor(store, m, (_b, k) => (k === 1 ? "I cannot say." : good));
  const first = await inferParts({ store, m, parts, runner: r });
  assert.equal(r.briefs.length, parts.length + 1, "asked once more after an answer of no use");
  assert.match(r.briefs[1], /could not be used/);
  assert.ok(r.briefs.every((b) => b.startsWith("Task: description of existing code\n")), "the files of the concept-maker and the explorer have rules for this task");
  assert.deepEqual(first.flatMap((f) => f.areas.map((x) => x.title)), ["Prices"]);
  const again = await inferParts({ store, m, parts, runner: { ...r, run: () => { throw new Error("nothing should run"); } } });
  assert.deepEqual(again, first);
}));

test("modules are put into areas once there is a sentence for each, and a sentence rests on the module's own files", () => scanned(async ({ m, store }) => {
  const r = (own: boolean) => runnerFor(store, m, (b) => (/Put these modules/.test(b) ? { answer: "", claims: [{ area: "Selling things", modules: ["prices", "orders", "ghosts"] }, { area: "Again", modules: ["orders"] }] }
    : /For each module/.test(b) ? { answer: "", claims: [{ module: "orders", text: "Adds up an order", source: n(b, own ? "function total" : "const price"), quote: own ? "export function total(lines) {" : "export const price = (name)" }, { module: "prices", text: "Knows prices.", source: n(b, "const price"), quote: "export const price = (name)" }] }
    : { answer: "", claims: [] }), own ? 8192 : 8191);
  const run = async (own: boolean) => { const x = r(own); return (await readCode(m, await planReading(m, { product: "shop" }, x.context), { store, runner: { ...x, model: `played:${own}` } }))[0]; };
  assert.deepEqual((await run(true)).statements.filter((s) => s.label === "inferred").map((s) => [s.text, s.citations.length]), [["**Selling things**: `prices`: Knows prices. `orders`: Adds up an order. Its modules: `prices`, `orders`.", 2]]);
  const other = await run(false);
  assert.deepEqual([other.statements.filter((s) => s.label === "inferred").map((s) => s.text), other.dropped], [["**Prices**: Knows prices. Its modules: `prices`."], 1]);
}));

test("a part that takes the model too long is asked in two halves, and not as a whole again; one that cannot be divided says so", () => scanned(async ({ m, store }) => {
  const parts = await partsForAreas(m, 8192), asked: string[][] = [];
  assert.equal(parts.length, 1);
  const r = runnerFor(store, m, (b) => ({ answer: "", claims: [["orders", "export function total(lines) {"], ["prices", "export const price = (name)"]].filter(([x]) => b.includes(`- ${x} (`)).map(([x, quote]) => ({ module: x, text: `Is about ${x}.`, source: n(b, quote), quote })) }));
  const slow = (most: number): Runner => ({ ...r, run: async (id) => { const of = JSON.parse(store.session(id)!.question!).part.modules as string[]; asked.push(of); if (of.length <= most) return r.run(id); store.setState(id, "stopped", { stopCode: "timeout" }); throw new Error("too long"); } });
  await assert.rejects(inferParts({ store, m, parts, runner: slow(0) }), /too long/);
  const before = asked.length, found = await inferParts({ store, m, parts, runner: slow(1) });
  assert.deepEqual(found.flatMap((f) => f.areas.flatMap((x) => x.modules)).sort(), ["orders", "prices"]);
  assert.ok(asked.slice(before).every((x) => x.length === 1), "the whole was not tried again");
}));

test("an area that is not there is refused, with the names that are", () => scanned(async ({ m, w }) => {
  await assert.rejects(planReading(m, { product: "shop", area: "billing" }, null), /no area, module or folder "billing"[\s\S]*orders, prices/);
  assert.equal(readFileSync(join(w.repo, "README.md"), "utf8"), SHOP["README.md"]);
}));
