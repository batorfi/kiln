// r43 T040 (FR-005, FR-025): a question outlives the process that answers it, takes its turn in a scan, and can be stopped.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { TurnInput } from "#durable/types.ts";
import { ask, openPrivate, questionsOf } from "../src/ask.ts";
import { hold, scan, withSpace } from "../src/serve.ts";
import { played, PRICES, sourceWith, withWorld } from "./support/world.ts";

const good = (i: TurnInput): unknown => ({ answer: "In price.py.", claims: [{ text: "There.", source: sourceWith(i, "def apply_discount"), quote: "def apply_discount(total):" }] });
const until = async (done: () => boolean): Promise<void> => { for (let n = 0; !done(); n++) { assert.ok(n < 500, "it takes too long"); await new Promise((r) => setTimeout(r, 10)); } };

test("a question whose process went away is not harmed by a command without a model, and is answered by the next one with a model", () => withWorld(PRICES, async (w) => {
  const s = await w.open(), store = openPrivate(w.home.hostDir, "ana");
  try {
    let begun = false;
    const held = await hold(s, { by: "ana", hostDir: w.home.hostDir, model: async () => played(() => "", { answer: (i) => new Promise((_, no) => { begun = true; i.signal!.addEventListener("abort", () => no(new Error("aborted"))); }) }) });
    const { sessionId } = store.askExplore({ factoryId: "explore-shop", space: s.id, mode: "ask", text: "Where is the discount?", commit: s.commit });
    await held.session.run({ do: "ask", session: sessionId });
    await until(() => begun);
    await held.close();
    await withSpace(w.home, "shop", { by: "ana" }, (x) => x.run({ do: "correct", page: "profile", replaces: "Python", text: "Python 3" }));
    assert.equal(questionsOf(store, s)[0].state, "running");
    await ask(w.home, "shop", { by: "ana", question: "And the discount limit?", everyMs: 5, model: async () => played(() => "", { answer: good }) });
    assert.deepEqual(questionsOf(store, s).map((q) => [q.state, q.answer!.answer]), [["complete", "In price.py."], ["complete", "In price.py."]]);
  } finally { store.close(); }
}));

test("asked while another command scans with a model, it is answered between two modules; asked while one scans without, it says so", () => withWorld({ ...PRICES, "src/stock/a.py": "x = 1\n", "src/stock/__init__.py": "", "src/mail/a.py": "x = 1\n", "src/mail/__init__.py": "" }, async (w) => {
  await w.open();
  const order: string[] = [], model = async () => played((m) => { order.push("module"); return `# ${m}\n\nText.\n`; }, { answer: (i) => { order.push("question"); return good(i); } });
  let q: Promise<unknown> | undefined;
  await scan(w.home, "shop", { by: "ana", model, everyMs: 1, onProgress: (p) => { if (p.phase.startsWith("understanding")) q ??= ask(w.home, "shop", { by: "ana", question: "Where is the discount?", everyMs: 5, model }); } });
  await q;
  assert.ok(order.includes("question"), order.join());
  const held = await hold(await (await import("../src/space.ts")).findSpace(w.home, "shop"), { by: "ana", hostDir: w.home.hostDir });
  try {
    await assert.rejects(ask(w.home, "shop", { by: "ana", question: "Where is the discount?", everyMs: 5, model }), /works without a model/);
  } finally { await held.close(); }
  await assert.rejects(ask(w.home, "shop", { by: "ana", question: "Where is the discount?" }), /a question needs a model/);
}));

test("a question can be stopped, and a model that fails says why", () => withWorld(PRICES, async (w) => {
  await w.open();
  const stop = new AbortController();
  await assert.rejects(ask(w.home, "shop", { by: "ana", question: "Where is the discount?", everyMs: 5, signal: stop.signal, model: async () => played(() => "", { answer: (i) => new Promise((_, no) => { stop.abort(); i.signal!.addEventListener("abort", () => no(new Error("aborted"))); }) }) }), /the question was stopped/);
  await assert.rejects(ask(w.home, "shop", { by: "ana", question: "Where is the discount?", everyMs: 5, model: async () => played(() => "", { answer: () => { throw Object.assign(new Error("private detail"), { name: "ModelUnavailableError" }); } }) }), (e: Error) => /there is no answer: the model could not be reached/.test(e.message) && !e.message.includes("private detail"));
}));
