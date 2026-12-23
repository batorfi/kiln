// r43 T035 (FR-026 to FR-028, SC-011): an answer that is kept is a page that others find; a correction stays through every later scan; what the code no longer says is marked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import type { TurnInput } from "#durable/types.ts";
import { checkPageDrift } from "#scan/pages.ts";
import { ask, openPrivate, questionsOf, type Mine } from "../src/ask.ts";
import type { Corrected, Kept } from "../src/keep.ts";
import { scan, withSpace, type SpaceCommand } from "../src/serve.ts";
import { findSpace, type Space } from "../src/space.ts";
import { at, commitAll, gitIn, MAIN, played, PRICES, put, sourceWith, withWorld, type World } from "./support/world.ts";

const good = (i: TurnInput): unknown => ({ answer: "The price module decides it.", claims: [{ text: "Orders over the limit get ten percent off.", source: sourceWith(i, "def apply_discount"), quote: "if total > LIMIT:\n        return total * (1 - RATE)" }, { fact: { kind: "value", name: "RATE", value: "0.1" } }, { text: "Doubtful.", source: 1, quote: "never written" }] });
const put_ = (w: World, question: string, answer: (i: TurnInput) => unknown = good): Promise<Mine> => ask(w.home, "shop", { by: "ana", question, everyMs: 5, model: async () => played(() => "", { answer }) });
const say = async <T>(w: World, c: SpaceCommand, by = "ana"): Promise<T> => (await withSpace(w.home, "shop", { by }, (x) => x.run(c))) as unknown as T;
const read = (s: Space, path: string): string => readFileSync(join(s.knowledge, path), "utf8");
const events = async (s: Space, type: string): Promise<Record<string, unknown>[]> => (await showRecord(s.store)).filter((e) => e.type === type).map((e) => e.data as Record<string, unknown>);
const scanned = async (w: World): Promise<Space> => { const s = await w.open(); await scan(w.home, "shop", { by: "ana", noModel: true }); return s; };
const Q = "Where is the discount decided?";

test("a kept answer is one page with its question, places and labels, in the index, and the next question finds it", () => withWorld(PRICES, async (w) => {
  const s = await scanned(w), q = await put_(w, Q);
  const k = await say<Kept>(w, { do: "keep", question: q.id });
  assert.deepEqual(k, { page: "pages/answers/Where is the discount decided.md", already: false });
  const text = read(s, k.page);
  assert.match(text, /^---\n[\s\S]*type: answer\ncommit: [0-9a-f]{40}\nkept-by: "ana"\nkept-at: 20/);
  assert.match(text, /origins: \["?factory-produced"?\]/);
  assert.match(text, /# Where is the discount decided\?/);
  assert.match(text, /ten percent off\. \[inferred\]\n  - `src\/orders\/price\.py:9-10`/);
  assert.match(text, /RATE has the value 0\.1\. \[measured\]/);
  assert.match(text, /## Not confirmed\n\n- Doubtful\. \(the quoted text was not found\)/);
  assert.match(read(s, "index.md"), /- \[\[Where is the discount decided\]\]: an answer, kept by ana/);
  assert.deepEqual(gitIn(s.knowledge, "show", "--format=", "--name-only", "HEAD").trim().split("\n").sort(), ["index.md", k.page].sort());
  assert.deepEqual(await say<Kept>(w, { do: "keep", question: q.id }), { ...k, already: true });
  const kept = await events(s, "explore.answer-kept");
  assert.equal(kept.length, 1);
  assert.deepEqual([kept[0].measured, kept[0].inferred, kept[0].notConfirmed, kept[0].by], [1, 1, 1, "human@ana"]);
  assert.match(String(kept[0].page), /^answer:[0-9a-f]{16}$/);

  let given = "";
  const next = await put_(w, "Which module decides the discount?", (i) => { given = i.brief; return { answer: "As kept.", claims: [{ text: "It was asked before.", source: sourceWith(i, "factory:Where is the discount decided"), quote: "Orders over the limit get ten percent off." }] }; });
  assert.match(given, /factory:Where is the discount decided/);
  assert.deepEqual([(next.answer!.claims[0].citations[0] as { page: string }).page, next.answer!.claims[0].label], ["Where is the discount decided", "inferred"]);
  // Another answer to the same question is another page.
  const other = await put_(w, Q, (i) => ({ answer: "Again.", claims: [{ text: "There.", source: sourceWith(i, "def apply_discount"), quote: "def apply_discount(total):" }] }));
  assert.equal((await say<Kept>(w, { do: "keep", question: other.id })).page, "pages/answers/Where is the discount decided (2).md");
  await assert.rejects(say(w, { do: "keep", question: next.id, as: "start HERE" }), /there is a page/);
  await assert.rejects(say(w, { do: "keep", question: next.id }, "bob"), /are ana's/);
}));

test("an answer without anything confirmed is not kept, and a deleted question leaves its page", () => withWorld(PRICES, async (w) => {
  const s = await scanned(w), q = await put_(w, Q, () => ({ answer: "No.", claims: [] }));
  await assert.rejects(say(w, { do: "keep", question: q.id }), /nothing in this answer was confirmed/);
  const k = await say<Kept>(w, { do: "keep", question: (await put_(w, Q)).id });
  const store = openPrivate(w.home.hostDir, "ana");
  try {
    for (const x of questionsOf(store, s)) store.forgetExplore(x.sessionId);
    assert.deepEqual([questionsOf(store, s), store.sessions({ kind: "explore" })], [[], []]);
  } finally { store.close(); }
  assert.ok(existsSync(join(s.knowledge, k.page)));
  assert.ok(!readFileSync(join(w.home.hostDir, "bench/bench.db")).includes("discount decided"), "nothing of it is left in the file");
}));

test("a correction is shown first, wins in later answers, and is still there after two more scans", () => withWorld(PRICES, async (w) => {
  const s = await scanned(w), page = "pages/codebase/Start here.md", wrong = "Takes orders and says what they cost.";
  assert.match(read(s, page), new RegExp(wrong));
  const c = await say<Corrected>(w, { do: "correct", page: "start here", replaces: wrong, text: "Decides the discount for $& orders." });
  assert.equal(c.already, false);
  const stands = (): void => { const t = read(s, page); assert.match(t, /\*\*Decides the discount for \$& orders\.\*\* \[from a person\]\n> Corrected by ana on 20/); assert.match(t, /~~Takes orders and says what they cost\.~~/); assert.equal(t.split("[from a person]").length, 2); };
  stands();
  assert.equal((await say<Corrected>(w, { do: "correct", page: "Start here", replaces: wrong, text: "Decides the discount for $& orders." })).already, true);
  stands();
  for (const n of [1, 2]) { put(w.repo, { "src/orders/more.py": `x = ${n}\n` }); commitAll(w.repo, `more ${n}`); await scan(w.home, "shop", { by: "ana", noModel: true }); stands(); }
  assert.deepEqual((await events(s, "explore.corrected")).map((e) => [e.page, e.correctionId]), [[page, c.id]]);
  assert.ok(!JSON.stringify(await showRecord(s.store)).includes("Decides the discount"));

  let given = "";
  const q = await put_(w, "What is decided about the discount for orders?", (i) => { given = i.brief; return { answer: "It takes orders.", claims: [{ text: "It says what they cost.", source: 1, quote: wrong }] }; });
  assert.match(given, /^\[S1\] correction:/m);
  assert.deepEqual([q.answer!.claims[0].label, q.answer!.claims[0].text, q.answer!.claims[0].replaces], ["from a person", "Decides the discount for $& orders.", wrong]);

  await say(w, { do: "correct", page: "Start here", replaces: "Decides the discount for $& orders.", text: "Second thoughts." });
  const t = read(s, page);
  assert.ok(t.includes("**Second thoughts.**") && !t.includes("**Decides the discount"), "a corrected correction does not count any more");
  for (const [page_, replaces, why] of [["nothing", wrong, /no page/], ["Start here", "it never said this", /does not say/], ["Start here", "x", /at least four/]] as const) await assert.rejects(say(w, { do: "correct", page: page_, replaces, text: "y" }), why);
}));

test("a kept page has drifted when a cited passage is gone, and not when it only moved", () => withWorld(PRICES, async (w) => {
  const s = await scanned(w), k = await say<Kept>(w, { do: "keep", question: (await put_(w, Q)).id });
  let why: string | undefined;
  const drift = async (): Promise<boolean> => { await scan(w.home, "shop", { by: "ana", noModel: true }); const now = await findSpace(w.home, "shop"); const d = (await checkPageDrift(s.knowledge, k.page, now.commit, s.code))!; why = d.why; return d.drifted; };
  put(w.repo, { "src/orders/price.py": `# a new first line\n${PRICES["src/orders/price.py"]}` });
  commitAll(w.repo, "moved");
  const moved = await drift();
  assert.equal(moved, false, why);
  put(w.repo, { "src/orders/price.py": PRICES["src/orders/price.py"].replace("> LIMIT", ">= LIMIT") });
  commitAll(w.repo, "changed");
  assert.equal(await drift(), true);
}));

test("killed at many moments of keeping and correcting: one page, one line, one commit, one event", () => withWorld(PRICES, async (w) => {
  const s = await scanned(w), q = await put_(w, Q);
  const run = (args: string[], after?: number): Promise<number | null> => new Promise((resolve) => {
    const p = spawn(process.execPath, [MAIN, "explore", ...args, ...at(w)], { stdio: "ignore", env: { ...process.env, NODE_TEST_CONTEXT: undefined } as NodeJS.ProcessEnv });
    const look = after === undefined ? undefined : setInterval(() => { if (existsSync(join(s.store, "owner.lock"))) { clearInterval(look); setTimeout(() => p.kill("SIGKILL"), after); } }, 2);
    p.once("exit", (code) => { clearInterval(look); resolve(code); });
  });
  const change = ["correct", "Start here", "--replaces", "Takes orders", "--with", "Takes many orders"];
  let killed = 0;
  for (let after = 0; after <= 240; after += 30) for (const args of [["keep", q.id], change]) if ((await run(args, after)) === null) killed++;
  assert.ok(killed >= 4, `${killed} were killed`);
  for (const args of [["keep", q.id], change]) assert.equal(await run(args), 0);
  assert.deepEqual(readdirSync(join(s.knowledge, "pages/answers")), ["Where is the discount decided.md"]);
  assert.equal(read(s, "index.md").split("[[Where is").length, 2);
  const log = gitIn(s.knowledge, "log", "--format=%s");
  for (const m of ["an answer was kept", "a person corrected a page"]) assert.equal(log.split(m).length, 2, log);
  assert.deepEqual([(await events(s, "explore.answer-kept")).length, (await events(s, "explore.corrected")).length], [1, 1]);
}));
