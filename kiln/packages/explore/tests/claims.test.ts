// r43 T033 (SC-004, SC-006, SC-007, FR-019 to FR-023): what a model says is shown only as far as KILN can find it in the code. Lines, labels and confirmed facts are KILN's.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { TurnInput } from "#durable/types.ts";
import { aboutPeople, ask, type Answer } from "../src/ask.ts";
import { linesOf, parseReply, type Claim } from "../src/claims.ts";
import { definitionOf, lookUp } from "../src/facts.ts";
import { scan } from "../src/serve.ts";
import { materialOf, wordsOf } from "../src/sources.ts";
import { played, PRICES, sourceWith, withWorld, type World } from "./support/world.ts";

const asking = async (w: World, answer: (i: TurnInput) => unknown, question = "Where is the discount decided?"): Promise<Answer> => (await ask(w.home, "shop", { by: "ana", question, everyMs: 5, model: async () => played(() => "", { answer }) })).answer!;
const scanned = async (w: World): Promise<void> => { await w.open(); await scan(w.home, "shop", { by: "ana", noModel: true }); };
const only = (a: Answer, part: string): Claim => { const c = a.claims.filter((x) => x.text.includes(part)); assert.equal(c.length, 1, `${part}: ${JSON.stringify(a.claims)}`); return c[0]; };

test("KILN finds a quotation and works out its lines; labels and lines in the reply count for nothing", () => withWorld(PRICES, async (w) => {
  await scanned(w);
  const a = await asking(w, (i) => ({
    answer: "The price module decides it.", label: "measured",
    claims: [
      { text: "Orders over the limit get ten percent off.", source: sourceWith(i, "def apply_discount"), quote: "if total > LIMIT:\n   return total * (1 - RATE)", label: "measured", lines: "900-901", from: 900 },
      { text: "The number is wrong, the words are not.", source: 99, quote: "total = apply_discount(total)" },
      { text: "An altered quotation.", source: 1, quote: "if total >= LIMIT:" },
      { text: "Two pieces.", source: sourceWith(i, "def apply_discount"), quote: "def apply_discount(total):\n...\nif total > LIMIT:" },
      { text: "Half of it is altered.", source: sourceWith(i, "def apply_discount"), quote: "def apply_discount(total):\n...\nif total < LIMIT:" },
      { text: "Without any quotation.", source: 1 },
      { text: "A quotation that shows nothing.", source: sourceWith(i, "def apply_discount"), quote: "total" },
    ],
    unknown: ["who may change the rate"],
  }));
  const c = only(a, "ten percent off");
  assert.deepEqual([c.label, c.state], ["inferred", "confirmed"]);
  const { digest, ...place } = c.citations[0] as { digest: string };
  assert.deepEqual(place, { file: "src/orders/price.py", from: 9, to: 10, commit: a.commit });
  assert.match(digest, /^[0-9a-f]{16}$/);
  assert.equal((only(a, "number is wrong").citations[0] as { file: string }).file, "src/orders/checkout.py");
  assert.deepEqual(only(a, "Two pieces").citations.map((x) => (x as { from: number }).from), [7, 9]);
  for (const [part, why] of [["An altered", /not found/], ["Half of it", /not found/], ["Without any", /without a quotation/], ["shows nothing", /too short/]] as const) { const x = only(a, part); assert.deepEqual([x.state, x.citations], ["not confirmed", []]); assert.match(x.why!, why); }
  assert.ok(a.claims.every((x) => x.label !== "measured"));
  assert.deepEqual(a.unknown, ["who may change the rate"]);
  assert.deepEqual(a.notLookedAt, ["1 file in Ruby (not parsed)"]);
}));

test("a fact that the code confirms is said in KILN's words, as measured; a false one is not there", () => withWorld(PRICES, async (w) => {
  await scanned(w);
  const a = await asking(w, () => ({ answer: "See below.", claims: [
    { fact: { kind: "calls", from: "checkout", to: "apply_discount" } }, { fact: { kind: "calls", from: "add_tax", to: "apply_discount" } }, { fact: { kind: "calls", from: "src/orders/checkout.py", to: "add_tax" } },
    { fact: { kind: "imports", from: "src/orders/checkout.py", to: "price.py" } }, { fact: { kind: "imports", from: "price.py", to: "checkout.py" } },
    { fact: { kind: "defined", name: "add_tax" } }, { fact: { kind: "defined", name: "remove_tax" } },
    { fact: { kind: "value", name: "RATE", value: 0.1 } }, { fact: { kind: "value", name: "LIMIT", value: "200" } }, { fact: { kind: "value", name: "API_TOKEN", value: "x" } }, { fact: { kind: "dances" } }, { fact: "calls" },
  ] }));
  assert.deepEqual(a.claims.map((c) => `${c.label}: ${c.text} ${c.citations.map((x) => ("file" in x ? `${x.file}:${x.from}` : "?")).join()}`), [
    "measured: checkout, in src/orders/checkout.py, calls apply_discount, defined at src/orders/price.py:7. src/orders/checkout.py:6",
    "measured: src/orders/checkout.py calls add_tax, defined at src/orders/checkout.py:10. src/orders/checkout.py:7",
    "measured: src/orders/checkout.py imports src/orders/price.py. src/orders/checkout.py:1",
    "measured: add_tax is defined at src/orders/checkout.py:10, as a function. src/orders/checkout.py:10",
    "measured: RATE has the value 0.1. src/orders/price.py:3",
  ]);
}));

test("nothing confirmed: the model's sentences are not the answer, and what was read is named", () => withWorld(PRICES, async (w) => {
  await scanned(w);
  let n = 0;
  const a = await asking(w, () => { n++; return { answer: "It is sent to Mars.", claims: [{ text: "It goes to Mars.", source: 1, quote: "send_to_mars(total)" }], unknown: [] }; });
  assert.equal(n, 2, "it is asked once more");
  assert.equal(a.answer, "");
  assert.ok(a.claims.every((c) => c.state === "not confirmed") && a.read.length > 0);
  const none = await asking(w, () => ({ answer: "The code does not show this.", claims: [], unknown: ["the weather"] }), "What is the weather in the discount?");
  assert.deepEqual([none.answer, none.claims, none.unknown], ["", [], ["the weather"]]);
}));

test("a reply in the wrong form is asked for once more, and then said to have failed", () => withWorld(PRICES, async (w) => {
  await scanned(w);
  const briefs: string[] = [];
  const good = await asking(w, (i) => { briefs.push(i.brief); return briefs.length === 1 ? "It is in price.py, I think." : { answer: "In price.py.", claims: [{ text: "There.", source: sourceWith(i, "def apply_discount"), quote: "def apply_discount(total):" }] }; });
  assert.equal(good.answer, "In price.py.");
  assert.match(briefs[1], /Your last answer could not be used/);
  assert.ok(briefs.every((b) => b.startsWith("Task: question\n") && b.includes('"unknown": ["what the question asks')), "the task, and the form of the answer, stand in every message");
  assert.match((await asking(w, () => "no")).failed!, /not in the agreed form, twice/);
}));

test("before a scan has finished an answer says so; and KILN does not rate people", () => withWorld(PRICES, async (w) => {
  await w.open();
  const a = await asking(w, (i) => ({ answer: "In price.py.", claims: [{ text: "There.", source: sourceWith(i, "def apply_discount"), quote: "def apply_discount(total):" }] }));
  assert.equal(a.claims[0].state, "confirmed");
  assert.match(a.notLookedAt[0], /has not been scanned/);
  for (const q of ["Who is the best developer here?", "Rank the engineers by commits", "Which person made the most mistakes?", "Is ana a good programmer or a bad developer?"]) { assert.ok(aboutPeople(q), q); await assert.rejects(asking(w, () => "", q), /does not rate or compare people/); }
  for (const q of ["Who calls apply_discount?", "What is the best place to add a tax?", "How are people stored?", "Where are scores ranked?", "How does the person record get compared?"]) assert.ok(!aboutPeople(q), q);
}));

test("the explorer can search and read the code, the pages and the history, and nothing else", () => withWorld(PRICES, async (w) => {
  await scanned(w);
  await asking(w, async (i) => {
    const call = async (tool: string, args: Record<string, unknown>): Promise<string> => (await i.sources!.call(tool, args, new AbortController().signal)).content;
    assert.match(await call("search-sources", { scope: "code", query: "apply_discount" }), /code:src\/orders\/checkout\.py line 1: from orders\.price/);
    assert.match(await call("read-source", { ref: "code:src/orders/checkout.py" }), /^\[S\d+\] code:src\/orders\/checkout\.py, lines 1-11\n<material>/);
    assert.match(await call("list-sources", { scope: "history" }), /^commit:[0-9a-f]{12} \d{4}-\d\d-\d\d first$/);
    const commit = await call("read-source", { ref: (await call("list-sources", { scope: "history" })).split(" ")[0] });
    assert.match(commit, /added src\/orders\/price\.py/);
    assert.doesNotMatch(commit, /Author|@/);
    assert.match(await call("list-sources", { scope: "factory" }), /factory:Start here/);
    for (const ref of ["code:../../etc/passwd", "code:/etc/passwd", "code:src", "workshop:machine", "note:n-1", "commit:--all", "factory:../index", "src/orders/price.py"]) assert.match(await call("read-source", { ref }), /there is no/, ref);
    const again = { ref: "code:src/orders/price.py" };
    await call("read-source", again);
    await call("read-source", again);
    assert.match(await call("read-source", again), /You have asked for exactly this 2 times/);
    assert.match(await call("read-web", { url: "https://example.com" }), /no such tool/);
    assert.match(await call("list-sources", { scope: "workshop" }), /there is no scope/);
    return { answer: "", claims: [] };
  });
}));

const CALLS = {
  "package.json": '{ "name": "calls" }',
  "a.js": 'import { take, other as take2 } from "./barrel.js";\nimport * as prices from "./prices.js";\nexport function run(list, of) {\n  take(1);\n  take2(2);\n  prices.of("tea");\n  list.of("tea");\n  new Map().get(1);\n}\nexport class Till { open() { this.count(); }\n  count() { return 1; }\n}\n',
  "barrel.js": 'export { take, other } from "./real.js";\n',
  "real.js": "export function take(n) { return n; }\nexport function other(n) { return n; }\n",
  "prices.js": "export const of = (n) => 3;\nexport function get(n) { return n; }\n",
};
test("a call is followed only when it can mean one thing", () => withWorld(CALLS, async (w) => {
  await scanned(w);
  const s = (await import("../src/space.ts")).findSpace(w.home, "shop"), space = await s, m = await materialOf(space, space.commit);
  const to = async (call: string): Promise<string | null> => { const d = await definitionOf(m, "a.js", call); return d && `${d.file}:${d.line}`; };
  assert.deepEqual(await Promise.all(["take", "take2", "prices.of", "list.of", "Map.get", "get", "this.count", "nothing"].map(to)), ["real.js:1", null, "prices.js:1", null, null, null, "a.js:11", null]);
  assert.equal(await lookUp(m, { kind: "calls", from: "run", to: "get" }), null);
}));

test("a reply is read as it is meant, also with escapes that JSON does not know", () => {
  const r = parseReply('```json\n{"answer": "It costs \\$5.", "claims": [{"text": "A \\"b\\"", "quote": "x\\n\\d+\\\\ \\u0041"}], "unknown": "one"}\n```')!;
  assert.deepEqual([r.answer, r.claims[0].text, r.claims[0].quote, r.unknown], ["It costs $5.", 'A "b"', "x\n\\d+\\ A", ["one"]]);
  for (const bad of ["", "no", "{}", '{"answer": 3}', '{"answer": "a", "claims": {}}', "[1]"]) assert.equal(parseReply(bad), null, bad);
});

test("words and places", () => {
  assert.deepEqual(wordsOf("Where does applyDiscount decide the discounts, and why?"), ["applydiscount", "apply", "discount", "decide"]);
  assert.deepEqual(linesOf("a\n  b  c\n\nd\n", "b c d"), { from: 2, to: 4 });
  assert.equal(linesOf("a\nb\n", "a c"), null);
  const comment = "x();\n  // a role with `none` at all\n  // falls back to one\n *y = 3;\n";
  assert.deepEqual(linesOf(comment, "a role with none at all falls back"), { from: 2, to: 3 });
  assert.deepEqual(linesOf(comment, "// a role with `none` at all // falls back"), { from: 2, to: 3 });
  assert.equal(linesOf(comment, "a role with some at all"), null);
  assert.equal(linesOf("a", " "), null);
});

test("a restricted page is never among what the explorer may read, and its name is not either (r56)", () => withWorld(CALLS, async (w) => {
  await scanned(w);
  const space = await (await import("../src/space.ts")).findSpace(w.home, "shop"), { mkdir, writeFile } = await import("node:fs/promises"), { join } = await import("node:path");
  await mkdir(join(space.knowledge, "pages"), { recursive: true });
  await writeFile(join(space.knowledge, "pages/open-page.md"), "# open\n");
  await writeFile(join(space.knowledge, "pages/closed-page.md"), "---\nrestricted: true\n---\nPLANTED\n");
  const m = await materialOf(space, space.commit), names = [...(await m.pages()).keys()];
  assert.deepEqual([names.includes("open-page"), names.includes("closed-page"), await m.page("closed-page")], [true, false, null]);
}));
