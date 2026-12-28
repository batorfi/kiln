// r43 T045 (FR-030 to FR-033): a request, a job and an event with known paths; what the code does not say is a gap, and never measured.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import type { TurnInput } from "#durable/types.ts";
import { answerText } from "../../cli/src/explore-ask.ts";
import { NoTrace, scannedMaterial, trace, type Mine } from "../src/ask.ts";
import type { Kept } from "../src/keep.ts";
import { scan, withSpace } from "../src/serve.ts";
import { findSpace } from "../src/space.ts";
import { drawn, entriesOf, startOf, treeOf } from "../src/trace.ts";
import { played, sourceWith, withWorld, type World } from "./support/world.ts";

const FLOW = {
  "pyproject.toml": '[project]\nname = "shop"\n',
  "shop/__init__.py": "",
  "shop/api.py": 'from fastapi import APIRouter\nfrom shop.orders import place\nrouter = APIRouter()\n\n\n@router.post("/orders")\ndef create(body):\n    return place(body)\n\n\n@router.get("/orders")\ndef listed():\n    return []\n',
  "shop/orders.py": 'from shop.store import save\nfrom shop.price import total\n\n\ndef place(body):\n    if not body.lines:\n        raise ValueError("empty")\n    sum = total(body)\n    save(body, sum)\n    body.notifier.announce(body)\n    return sum\n',
  "shop/price.py": "def total(body):\n    return sum(l.price for l in body.lines)\n",
  "shop/store.py": 'def save(body, sum):\n    db.execute("INSERT INTO orders VALUES (?)", sum)\n',
  "shop/mail.py": 'def announce(body):\n    smtp.send(body.email)\n',
  "shop/sms.py": 'def announce(body):\n    sms.send(body.phone)\n',
  "shop/jobs.py": 'from celery import shared_task\nfrom shop.store import save\nfrom django.dispatch import receiver\nfrom django.db.models.signals import post_save\n\n\n@shared_task\ndef sweep():\n    save(None, 0)\n\n\n@receiver(post_save)\ndef after(order):\n    sweep()\n',
};
const traced = async (w: World, from: string, answer: (i: TurnInput) => unknown): Promise<Mine> => trace(w.home, "shop", { by: "ana", from, everyMs: 5, model: async () => played(() => "", { answer }) });
const step = (i: TurnInput, part: string, does: string, text: string, quote: string, more = {}): unknown => ({ does, target: "it", text, source: sourceWith(i, part), quote, ...more });
const lines = (q: Mine): string[] => q.answer!.claims.map((c) => `${c.gap ? "gap! " : ""}${c.state === "confirmed" ? c.label : "not confirmed"}: ${c.text} ${c.citations.map((x) => ("file" in x ? `${x.file}:${x.from}` : "?")).join()}`.trim());
const world = (run: (w: World) => Promise<void>): Promise<void> => withWorld(FLOW, async (w) => { await w.open(); await scan(w.home, "shop", { by: "ana", noModel: true }); await run(w); });

test("a request: the steps in order, the calls between them found by KILN, and a call that cannot be resolved is a gap", () => world(async (w) => {
  let brief = "";
  const q = await traced(w, "POST /orders", (i) => {
    brief = i.brief;
    return { answer: "An order is priced and saved.", steps: [
      step(i, "def place", "fails", "An empty order is refused.", 'raise ValueError("empty")'),
      step(i, "def total", "applies", "The prices are added up.", "return sum(l.price for l in body.lines)"),
      step(i, "def save", "writes", "The order is stored.", 'db.execute("INSERT INTO orders VALUES (?)", sum)', { label: "measured" }),
      step(i, "def place", "sends", "The customer is told.", "body.notifier.announce(body)"),
      step(i, "def place", "sends", "Made up.", "queue.push(body)"),
    ], unknown: ["who is told"] };
  });
  assert.deepEqual(lines(q), [
    "measured: POST /orders is handled by create, defined at shop/api.py:7. shop/api.py:6",
    "measured: create calls place, defined at shop/orders.py:5. shop/api.py:8",
    "inferred: An empty order is refused. shop/orders.py:7",
    "measured: place calls total, defined at shop/price.py:1. shop/orders.py:8",
    "inferred: The prices are added up. shop/price.py:2",
    "measured: place calls save, defined at shop/store.py:1. shop/orders.py:9",
    "inferred: The order is stored. shop/store.py:2",
    "inferred: The customer is told. shop/orders.py:10",
    "not confirmed: Made up.",
  ]);
  assert.ok(brief.startsWith("Task: trace\n") && !brief.includes('"claims"'), "a trace is not told the form of an answer to a question");
  assert.match(brief, /Calls where KILN could not tell what they lead to[^\n]*\n- body\.notifier\.announce in shop\/orders\.py/);
  const t = q.answer!.trace!;
  assert.match(t.stopped.join("\n"), /the code does not say which code these calls lead to: body\.notifier\.announce \(shop\/orders\.py:10\)/);
  assert.deepEqual(treeOf(t), ["POST /orders  shop/api.py:6", "└─ create  shop/api.py:7", "   └─ place  shop/orders.py:5", "      ├─ total  shop/price.py:1", "      └─ save  shop/store.py:1"]);
  assert.match(drawn(t), /^```mermaid\nflowchart LR\n  n0\[\["POST \/orders"\]\]\n  n1\["create"\][\s\S]*n0 --> n1\n  n1 --> n2/);
  assert.equal(q.mode, "trace");
}));

test("a step that no call leads to is a gap, with the model's reason if it gave one, and is never measured", () => world(async (w) => {
  const q = await traced(w, "POST /orders", (i) => ({ answer: "Mail.", steps: [
    step(i, "def create", "handles", "It takes the order.", "return place(body)"),
    { does: "sends", target: "mail", text: "A mail goes out.", source: 99, quote: "smtp.send(body.email)", why: "the notifier could be the mail module" },
  ] }));
  assert.equal(lines(q).at(-1), "not confirmed: A mail goes out."); // it was never read
  let read = false;
  const r = await trace(w.home, "shop", { by: "ana", from: "POST /orders", everyMs: 5, model: async () => { const p = played(() => "", { answer: (i) => ({ answer: "Mail.", steps: [
    step(i, "def create", "handles", "It takes the order.", "return place(body)"),
    { does: "sends", target: "mail", text: "A mail goes out.", source: 99, quote: "smtp.send(body.email)", why: "the notifier could be the mail module" },
    { does: "sends", target: "phone", text: "Or a message.", source: 99, quote: "sms.send(body.phone)" },
  ] }) }), run = p.workers.runTurn; p.workers.runTurn = async (input) => { for (const f of ["mail", "sms"]) { await input.sources!.call("read-source", { ref: `code:shop/${f}.py` }, new AbortController().signal); read = true; } return run(input); }; return p; } });
  assert.ok(read);
  assert.deepEqual(lines(r).slice(-2), ["gap! inferred: A mail goes out. shop/mail.py:2", "gap! inferred: Or a message. shop/sms.py:2"]);
  assert.match(r.answer!.claims.at(-2)!.gap!, /^KILN found no call that leads here[^.]*\. The model's reason: the notifier could be the mail module$/);
  assert.match(r.answer!.claims.at(-1)!.gap!, /^KILN found no call that leads here[^.]*$/);
  assert.deepEqual(r.answer!.trace!.links.map((l) => l.measured), [true, false, false]);
  assert.match(drawn(r.answer!.trace!), /-\.->\|"not found in the code"\|/);
}));

test("a job and an event are followed too, and a reply that cannot be used still leaves what KILN found", () => world(async (w) => {
  const job = await traced(w, "sweep", (i) => ({ answer: "It saves.", steps: [step(i, "def save", "writes", "It stores nothing.", 'db.execute("INSERT INTO orders VALUES (?)", sum)')] }));
  assert.deepEqual(lines(job).slice(0, 2), ["measured: sweep is handled by sweep, defined at shop/jobs.py:8. shop/jobs.py:7", "measured: sweep calls save, defined at shop/store.py:1. shop/jobs.py:9"]);
  const event = await traced(w, "event post_save", () => "no json");
  assert.deepEqual(lines(event), ["measured: post_save is handled by after, defined at shop/jobs.py:13. shop/jobs.py:12"]);
  assert.match(event.answer!.failed!, /not in the agreed form/);
  assert.match(event.answer!.trace!.stopped.join(), /not followed: sweep \(shop\/jobs\.py:8\)/);
}));

test("a line that begins a function without a name starts there, and a step that is a call leads to what is called", () => withWorld({ "package.json": '{ "name": "shop" }\n', "a.js": 'import { save } from "./b.js";\nimport { price } from "./b.js";\nexport function phases() {\n  price();\n  return {\n    store: async (task) => {\n      await save(task);\n    },\n  };\n}\n', "b.js": "export function save(t) {\n  db.put(t);\n}\nexport function price() {\n  return 1;\n}\n" }, async (w) => {
  await w.open();
  await scan(w.home, "shop", { by: "ana", noModel: true });
  const q = await traced(w, "a.js:6", (i) => ({ answer: "It saves.", steps: [step(i, "store: async", "writes", "It calls save.", "await save(task);"), step(i, "function save", "writes", "It stores.", "db.put(t);")] }));
  assert.deepEqual(lines(q), ["inferred: It calls save. a.js:7", "measured: store calls save, defined at b.js:1. a.js:7", "inferred: It stores. b.js:2"]);
  assert.deepEqual(treeOf(q.answer!.trace!), ["store  a.js:6", "└─ save  b.js:1"]);
}));

test("a name that matches several is listed, a place in the code works, and a name that is not there says what to do", () => world(async (w) => {
  const never = (): unknown => assert.fail("no model is needed for this");
  await assert.rejects(traced(w, "/orders", never), /"\/orders" could be 2 entry points:\n  http POST \/orders \(shop\/api\.py:6\)\n  http GET \/orders \(shop\/api\.py:11\)\nChoose one by its place, such as shop\/api\.py:6/);
  await assert.rejects(traced(w, "/basket", never), /knows no entry point "\/basket"/);
  await assert.rejects(traced(w, "shop/api.py:900", never), /shop\/api\.py has \d+ lines/);
  const { m } = await scannedMaterial(await w.open().catch(async () => (await import("../src/space.ts")).findSpace(w.home, "shop")));
  assert.deepEqual([(await startOf(m, "orders.py:9")).name, (await startOf(m, "shop/api.py:6")).name, (await startOf(m, "http GET /orders (shop/api.py:11)")).handler], ["place", "POST /orders", "listed"]);
  const { entries, ...older } = m;
  assert.deepEqual(await entriesOf({ ...older, entries: null }), entries);
}));

test("a trace is shown with its tree and gaps, and is kept as a page of its own kind with a drawing", () => world(async (w) => {
  const q = await traced(w, "POST /orders", (i) => ({ answer: "An order is saved.", steps: [
    step(i, "def save", "writes", "The order is stored.", 'db.execute("INSERT INTO orders VALUES (?)", sum)'),
    step(i, "def sweep", "sends", "Never read.", "save(None, 0)"),
  ], unknown: ["who is told"] }));
  const text = answerText(q);
  assert.match(text, /^An order is saved\.\n\n  POST \/orders  shop\/api\.py:6\n  └─ create  shop\/api\.py:7\n     └─ place/);
  assert.match(text, /measured +place calls save, defined at shop\/store\.py:1\.\n +shop\/orders\.py:9\n  inferred +1\. writes it: The order is stored\./);
  assert.match(text, /Where it stopped:\n  the code does not say which code these calls lead[\s\S]*Not found: who is told\./);
  const k = (await withSpace(w.home, "shop", { by: "ana" }, (x) => x.run({ do: "keep", question: q.id }))) as unknown as Kept, s = await findSpace(w.home, "shop");
  assert.equal(k.page, "pages/answers/Trace of http POST orders.md");
  const page = readFileSync(join(s.knowledge, k.page), "utf8");
  assert.match(page, /^---\n[\s\S]*type: trace\n[\s\S]*drift-by: passages/);
  assert.match(page, /## Steps\n\n- POST \/orders is handled by create[\s\S]*\n1\. \*\*writes\*\* it: The order is stored\. \[inferred\]\n   - `shop\/store\.py:2`/);
  assert.match(page, /## Where it stopped\n\n- the code does not say which code these calls lead to: body\.notifier\.announce[\s\S]*## Drawing\n\n```mermaid/);
  assert.match(readFileSync(join(s.knowledge, "index.md"), "utf8"), /\[\[Trace of http POST orders\]\]: a trace, kept by ana/);
  const kept = (await showRecord(s.store)).filter((e) => /-kept$/.test(e.type));
  assert.deepEqual(kept.map((e) => [e.type, (e.data as { measured: number }).measured, JSON.stringify(e).includes("POST")]), [["explore.trace-kept", 3, false]]);
}));

test("without an answer from the model, or without a model, the calls that KILN found are still there", () => world(async (w) => {
  for (const model of [undefined, async () => played(() => "", { answer: () => { throw Object.assign(new Error("slow"), { name: "GenerationTimeoutError" }); } })]) {
    await assert.rejects(trace(w.home, "shop", { by: "ana", from: "POST /orders", everyMs: 5, ...(model ? { model } : {}) }), (e: Error) => {
      assert.ok(e instanceof NoTrace);
      assert.match(e.message, model ? /took too long/ : /needs a model/);
      assert.deepEqual(treeOf(e.outline).map((l) => l.replace(/ .*[─] /, "").split("  ")[0].replace(/^[└├]─ /, "")), ["POST /orders", "create", "place", "total", "save"]);
      return true;
    });
  }
}));

test("a space that was not scanned says so", () => withWorld(FLOW, async (w) => {
  await w.open();
  await assert.rejects(traced(w, "POST /orders", () => ""), /has not been scanned, so KILN does not know what enters the program/);
}));
