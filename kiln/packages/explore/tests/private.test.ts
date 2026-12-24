// r43 T034 (SC-008, FR-025, FR-041): what a person asks is in their private store and in the request to the model that answers, and nowhere else; a secret in the code is not even there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ask, openPrivate } from "../src/ask.ts";
import { scan, withSpace } from "../src/serve.ts";
import { played, PRICES, put, commitAll, sourceWith, withWorld } from "./support/world.ts";

const holding = (root: string, part: string): string[] => {
  const out: string[] = [];
  const walk = (dir: string): void => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p); else if (readFileSync(p).includes(part)) out.push(relative(root, p)); } };
  walk(root);
  return out;
};
const SECRET = "zebra-9f8e7d6c5b4a39281706f5e4d3c2b1a0", PHRASE = "purple giraffe", REPLY = "yellow walrus", OWN = "sk-abcdefghijklmnopqrstuv";

test("a question and its answer are in the private store only, and a secret of the code goes nowhere", () => withWorld(PRICES, async (w) => {
  put(w.repo, { "notes.txt": `token rotated\npassword = "${SECRET}"\n` });
  commitAll(w.repo, `rotate the token ${OWN}`);
  await w.open();
  const sent: string[] = [];
  const model = async () => played((m, i) => { sent.push(JSON.stringify(i)); return `# ${m}\n\nText.\n`; }, {
    answer: async (i) => {
      sent.push(JSON.stringify({ ...i, sources: undefined, signal: undefined }));
      const call = async (tool: string, args: Record<string, unknown>): Promise<string> => { const r = (await i.sources!.call(tool, args, new AbortController().signal)).content; sent.push(r); return r; };
      assert.match(await call("read-source", { ref: "code:src/orders/price.py" }), /API_TOKEN = "\[secret withheld\]"/);
      await call("read-source", { ref: "code:notes.txt" });
      await call("search-sources", { scope: "code", query: `${SECRET} token password` });
      const commit = /commit:\w+/.exec(await call("search-sources", { scope: "history", query: "rotate" }))![0];
      await call("read-source", { ref: commit });
      return { answer: `${REPLY}. The key is ${OWN}.`, claims: [{ text: `${REPLY} at the token`, source: sourceWith(i, "API_TOKEN"), quote: 'API_TOKEN = "[secret withheld]"' }], unknown: [] };
    },
  });
  await scan(w.home, "shop", { by: "ana", model });
  const q = await ask(w.home, "shop", { by: "ana", question: `Which token does the ${PHRASE} use, ${OWN}?`, everyMs: 5, model });
  assert.equal(q.answer!.claims[0].state, "confirmed", JSON.stringify(q.answer));
  assert.ok(sent.some((t) => t.includes(PHRASE)), "the model that answers is asked the question");
  for (const x of [SECRET, OWN]) assert.ok(sent.every((t) => !t.includes(x)), `${x} was sent`);
  for (const part of [PHRASE, REPLY]) assert.deepEqual(holding(w.root, part).filter((p) => !p.startsWith("host/bench/bench.db")), [], part);
  assert.deepEqual(holding(w.home.home, OWN), [], "a secret in the question stays with the person who typed it");
  assert.deepEqual(holding(w.root, SECRET).filter((p) => !p.startsWith("shop/")), [], "also not in the private store; git keeps its own copy packed");
  assert.equal(statSync(join(w.home.hostDir, "bench/bench.db")).mode & 0o077, 0);
  assert.throws(() => openPrivate(w.home.hostDir, "bob"), /are ana's, and nobody else/);
  // Kept, it is a page: with the question, and still without a secret.
  const k = (await withSpace(w.home, "shop", { by: "ana" }, (x) => x.run({ do: "keep", question: q.id }))) as { page: string };
  // git packs a folder's list of names, but about once in 250 times that makes it no smaller, and then the page's name can be read there too
  assert.deepEqual(holding(w.home.home, PHRASE).filter((p) => !p.startsWith("shop/knowledge/.git/objects/")), ["shop/knowledge/.git/index", "shop/knowledge/index.md", `shop/knowledge/${k.page}`], "in the page, its index line and git's list of names, not in the record");
  assert.deepEqual(holding(w.home.home, OWN), []);
}));
