// r43 T029, T030 (contracts/explore.md): the commands of an explore space as a person types them. No model is ever used: scans run with `--no-model`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { showRecord } from "#durable/record/tools.ts";
import { at, commitAll, gitIn, MAIN, put, SHOP, withWorld, type World } from "../../explore/tests/support/world.ts";
import { readConfig } from "#record/config/read.ts";

interface Said { code: number; out: string; err: string }
const kiln = (args: string[]): Promise<Said> => new Promise((resolve) => execFile(process.execPath, [MAIN, ...args], { env: { ...process.env, NODE_TEST_CONTEXT: undefined } as NodeJS.ProcessEnv }, (e, out, err) => resolve({ code: e ? Number(e.code) : 0, out, err })));
const explore = (w: World, ...args: string[]): Promise<Said> => kiln(["explore", ...args, ...at(w)]);
const json = async (w: World, ...args: string[]): Promise<any> => JSON.parse((await explore(w, ...args, "--json")).out);

test("one command from a repository to a profile; then the scan, the map with places, the hot spots and the status", () => withWorld(SHOP, async (w) => {
  const o = await explore(w, "open", w.repo);
  assert.equal(o.code, 0, o.err);
  assert.match(o.out, /Space "shop", from commit [0-9a-f]{8}/);
  assert.match(o.out, /kiln explore scan shop/);
  assert.equal((await explore(w, "map")).code, 1, "there is no map before a scan");
  const s = await explore(w, "scan", "--no-model");
  assert.equal(s.code, 0, s.err);
  assert.match(s.out, /a model described 0 modules/);
  const m = await json(w, "map", "orders");
  assert.deepEqual(m.uses, [{ module: "prices", onlyInTests: false, at: { file: "packages/orders/index.js", from: 1, to: 1, commit: m.commit } }]);
  assert.match((await explore(w, "map", "shop", "prices")).out, /Used by orders/);
  assert.match((await explore(w, "map")).out, /orders .*\n    uses prices/);
  assert.match((await explore(w, "map", "nothing")).err, /no module "nothing"/);
  assert.equal((await explore(w, "hotspots")).code, 0);
  const st = await json(w, "status");
  assert.deepEqual([st.scan.state, st.behind, st.model, st.scanned.modulesDescribed], ["done", 0, null, 0]);
  assert.deepEqual((await json(w, "list")).map((x: { space: string }) => x.space), ["shop"]);
}));

test("the status names the pages whose code has changed since they were written", () => withWorld(SHOP, async (w) => {
  await explore(w, "open", w.repo);
  await explore(w, "scan", "--no-model");
  const page = join(w.home.home, "shop/knowledge/pages/answers/Old.md"), passages = JSON.stringify(["0000000000000000 1-1 packages/prices/index.js"]);
  mkdirSync(join(page, ".."), { recursive: true });
  writeFileSync(page, `---\ntype: answer\ncommit: ${gitIn(w.repo, "rev-parse", "HEAD").trim()}\ndrift-by: passages\npassages: ${passages}\n---\n\n# Old\n`);
  assert.deepEqual((await json(w, "status")).drifted, []);
  put(w.repo, { "docs/new.md": "new\n" });
  commitAll(w.repo, "second");
  await explore(w, "scan", "--no-model");
  assert.match((await explore(w, "status")).out, /drifted +the code has changed[^\n]*\n    pages\/answers\/Old\.md: packages\/prices\/index\.js no longer has the cited lines 1-1/);
}));

test("commands for gates, features and roadmaps refuse a space with the contract's sentence", () => withWorld(SHOP, async (w) => {
  await explore(w, "open", w.repo);
  const store = join(w.home.home, "shop", "store");
  for (const args of [["gate", "list"], ["feature", "state"], ["roadmap", "rows"], ["owner"], ["scan", "status"]]) {
    const r = await kiln([...args, "--store", store]);
    assert.equal(r.code, 1, args.join(" "));
    assert.equal(r.err.trim(), "this is an explore space: it has no roadmap and no gates. To adopt the factory: kiln init --from-space shop");
  }
  assert.doesNotMatch((await kiln(["record", "show", "--store", store])).err, /explore space/, "its record can be read");
}));

test("nothing is deleted and no test runs without --yes; wrong usage is 2", () => withWorld(SHOP, async (w) => {
  await explore(w, "open", w.repo);
  await explore(w, "scan", "--no-model");
  const t = await explore(w, "tests");
  assert.equal(t.code, 1);
  assert.match(t.out, /This is the repository's own code\. It runs as you/);
  assert.match(t.out, /Nothing has run/);
  const r = await explore(w, "remove", "shop");
  assert.equal(r.code, 1);
  assert.match(r.out, /Nothing has been deleted/);
  assert.ok(existsSync(join(w.home.home, "shop")));
  for (const wrong of [[], ["dance"], ["remove"], ["open"], ["list", "x"], ["status", "--yes"], ["open", w.repo, "--colour"]]) assert.equal((await explore(w, ...wrong)).code, 2, wrong.join(" "));
  const gone = await explore(w, "remove", "shop", "--yes", "--keep-knowledge", join(w.root, "kept"));
  assert.equal(gone.code, 0, gone.err);
  assert.ok(!existsSync(join(w.home.home, "shop")) && existsSync(join(w.root, "kept", "pages/codebase/Start here.md")));
}));

const FAR = { "providers/ollama-local.yaml": "type: ollama\nendpoint: http://127.0.0.1:9\nresidency: managed-by-kiln\nlocality: local\n", "providers/far.yaml": "type: anthropic\nlocality: remote\ncredentials: env:NOT_SET_ANYWHERE\ndata_handling:\n  training: false\n  retention_days: 30\n  region: eu\n", "models.yaml": "- id: far-model\n  provider: far\n  family: far\n  version: \"1\"\n  tier: standard\n" };

test("a model elsewhere is used only after --allow-remote, which first shows what leaves and to whom, and is recorded", () => withWorld(SHOP, async (w) => {
  const config = join(w.root, "no-config");
  for (const [f, text] of Object.entries(FAR)) { mkdirSync(join(config, f, ".."), { recursive: true }); writeFileSync(join(config, f), text); }
  await explore(w, "open", w.repo);
  const space = join(w.home.home, "shop"), allowed = async (): Promise<unknown[]> => (await showRecord(join(space, "store"))).filter((e) => e.type === "explore.model-allowed").map((e) => [e.actor, e.data]);
  const asked = await explore(w, "model", "far-model");
  assert.equal(asked.code, 1);
  assert.match(asked.out, /what     when a scan describes a module, the text of that module's files[^\n]*\n +when you ask a question, the question, and the parts of the code/);
  assert.deepEqual(readConfig(join(space, "config")).tiers.explorer, "standard");
  assert.match(asked.out, /to whom  far; by its own terms: it does not train on what it receives, keeps it for 30 days, in eu/);
  assert.deepEqual(await allowed(), []);
  assert.equal(readConfig(join(space, "config")).factories.get("explore-shop")?.profile, "local-only");
  const yes = await explore(w, "model", "far-model", "--allow-remote");
  assert.equal(yes.code, 0, yes.err);
  assert.deepEqual(await allowed(), [["human@ana", { model: "far-model", locality: "remote", by: "human@ana" }]]);
  assert.equal(readConfig(join(space, "config")).factories.get("explore-shop")?.profile, "hybrid");
  assert.doesNotMatch(readFileSync(join(config, "models.yaml"), "utf8"), /explore/, "the workshop's own settings stay as they were");
  assert.equal((await json(w, "status")).modelLocality, "remote");
}));

test("the entry points are listed without a model, all or by a word", () => withWorld({ ...SHOP, "packages/orders/app.js": 'import express from "express";\nimport { total } from "./index.js";\nconst app = express();\napp.get("/total", total);\n' }, async (w) => {
  await explore(w, "open", w.repo);
  assert.match((await explore(w, "entries")).err, /has not been scanned/);
  await explore(w, "scan", "--no-model");
  const all = await explore(w, "entries");
  assert.match(all.out, /^Requests \(1\)\n  GET \/total  packages\/orders\/app\.js:4  total\n\nFollow one: kiln explore trace shop "<name>"/);
  assert.deepEqual((await json(w, "entries", "total")).entries.map((e: { name: string }) => e.name), ["GET /total"]);
  assert.match((await explore(w, "entries", "shop", "basket")).out, /No entry point has "basket" in it/);
  assert.equal((await explore(w, "trace")).code, 2);
}));

test("a scan in the background goes on after its command has ended", () => withWorld(SHOP, async (w) => {
  await explore(w, "open", w.repo);
  const started = await json(w, "scan", "--background", "--no-model"), alive = (): boolean => { try { process.kill(started.pid, 0); return true; } catch { return false; } };
  assert.equal(started.background, true);
  let state = "";
  for (let i = 0; i < 60 && state !== "done"; i++) { state = (await json(w, "status")).scan.state; }
  assert.equal(state, "done");
  for (let i = 0; i < 100 && alive(); i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(alive(), false, "and then it ends");
}));

/** Answers as Ollama does, on a port of its own: loads, unloads, and a worker's conversation: a module's page, or an answer after one look. */
async function pretendOllama(use: (port: number, seen: { loaded: Set<string>; texts: string[] }) => Promise<void>): Promise<void> {
  const seen = { loaded: new Set<string>(), texts: [] as string[] };
  const server = http.createServer((req, res) => {
    let text = "";
    req.on("data", (d) => { text += d; });
    req.on("end", () => {
      const body = text === "" ? {} : JSON.parse(text), send = (v: unknown): void => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(v)); };
      if (req.url === "/api/tags") return send({ models: [{ name: "small:1", model: "small:1", size: 1000 }] });
      if (req.url === "/api/ps") return send({ models: [...seen.loaded].map((name) => ({ name, model: name })) });
      if (req.url === "/api/show") return send({ model_info: { "small.context_length": 32768 } });
      if (req.url === "/api/generate") { if (body.keep_alive === 0) seen.loaded.delete(body.model); else seen.loaded.add(body.model); return send({ done: true }); }
      const messages = body.messages as { role: string; content: unknown }[], tools = (body.tools ?? []) as { function: { name: string } }[];
      const module = /module: ([\w.-]+)/.exec(JSON.stringify(messages))?.[1] ?? "?", describing = /its code:/.test(JSON.stringify(messages));
      if (describing || /Question: /.test(JSON.stringify(messages))) seen.texts.push(JSON.stringify(messages));
      const asked = messages.map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content))).join("\n"), place = /\[S(\d+)\] code:packages\/orders\/index\.js/.exec(asked)?.[1];
      const call = tools.length > 0 && !messages.some((m) => m.role === "tool");
      const message = call
        ? { role: "assistant", content: null, tool_calls: [{ index: 0, id: "c1", type: "function", function: { name: tools[0].function.name, arguments: "{}" } }] }
        : { role: "assistant", content: /Question: /.test(asked) ? JSON.stringify({ answer: "It adds up the prices.", claims: [{ text: "Each line counts its price times its count.", source: Number(place), quote: "sum += price(l.name) * l.count;" }, { text: "It rounds.", source: 1, quote: "Math.round(sum)" }, { fact: { kind: "calls", from: "total", to: "price" } }], unknown: ["the currency"] }) : `# ${module}\n\nWritten by a model about ${module}.\n` };
      const finish = call ? "tool_calls" : "stop", usage = { prompt_tokens: 5, completion_tokens: 5, total_tokens: 10 }, base = { id: "x", created: 1, model: body.model };
      if (!body.stream) return send({ ...base, object: "chat.completion", choices: [{ index: 0, message, finish_reason: finish }], usage });
      res.setHeader("content-type", "text/event-stream");
      for (const c of [{ ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta: message, finish_reason: null }] }, { ...base, object: "chat.completion.chunk", choices: [{ index: 0, delta: {}, finish_reason: finish }], usage }]) res.write(`data: ${JSON.stringify(c)}\n\n`);
      res.end("data: [DONE]\n\n");
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  try { await use((server.address() as AddressInfo).port, seen); } finally { server.closeAllConnections(); server.close(); }
}

test("a model on this machine is checked, writes the pages, is counted, and is out of memory afterwards", () => withWorld({ ...SHOP, "packages/prices/keys.js": 'export const password = "hunter2-hunter2-hunter2";\n' }, (w) => pretendOllama(async (port, seen) => {
  const config = join(w.root, "no-config");
  mkdirSync(join(config, "providers"), { recursive: true });
  writeFileSync(join(config, "providers", "ollama-local.yaml"), `type: ollama\nendpoint: http://127.0.0.1:${port}\nresidency: managed-by-kiln\nlocality: local\n`);
  await explore(w, "open", w.repo);
  const m = await explore(w, "model", "small:1");
  assert.equal(m.code, 0, m.err + m.out);
  const s = await explore(w, "scan");
  assert.equal(s.code, 0, s.err + s.out);
  assert.match(s.out, /Using small:1, on this machine\./);
  const space = join(w.home.home, "shop"), v = await json(w, "status");
  assert.equal(v.scanned.modulesDescribed, v.scanned.modules, s.out);
  assert.match(readFileSync(join(space, "knowledge/pages/codebase/modules/orders.md"), "utf8"), /Written by a model about orders/);
  assert.deepEqual([...seen.loaded], []);
  assert.ok(seen.texts.length > 0 && seen.texts.every((t) => !t.includes("hunter2")), "a secret in the code is not sent to a model either");
  assert.match(readFileSync(join(w.home.hostDir, "events.jsonl"), "utf8"), /"factory":"explore-shop","row":"explore"/);

  // A question, with the same model.
  seen.texts.length = 0;
  const q = await explore(w, "ask", "How is the total of an order worked out?");
  assert.equal(q.code, 0, q.err + q.out);
  assert.match(q.out, /It adds up the prices\.\n\n  inferred  Each line counts its price times its count\.\n            packages\/orders\/index\.js:6\n  measured  total, in packages\/orders\/index\.js, calls price, defined at packages\/prices\/index\.js:1\.\n            packages\/orders\/index\.js:6\n\n  not confirmed  It rounds\.   \(the quoted text was not found\)/);
  assert.match(q.out, /Not found: the currency\.\n.*for you to judge\.\nCommit [0-9a-f]{8}\. Private to you: kiln explore keep q-[0-9a-f]{6}/);
  assert.ok(seen.texts.length > 0 && seen.texts.every((t) => !t.includes("hunter2")));
  const [mine] = await json(w, "questions"), at_ = mine.claims[0].citations[0];
  assert.deepEqual(at_, { file: "packages/orders/index.js", from: 6, to: 6, commit: at_.commit });
  assert.match((await explore(w, "questions")).out, /How is the total of an order worked out\?\n +\d{4}-\d\d-\d\d, answered/);
  const k = await json(w, "keep", mine.question, "--as", "Order total");
  assert.ok(existsSync(k.path) && k.path.endsWith("pages/answers/Order total.md"));
  const c = await explore(w, "correct", "Order total", "--replaces", "It adds up the prices.", "--with", "It adds up prices and tax.");
  assert.match(c.out, /Corrected, as said by ana\./, c.err);
  assert.match(readFileSync(k.path, "utf8"), /\*\*It adds up prices and tax\.\*\* \[from a person\]/);
  assert.match((await explore(w, "ask", "Who is the worst developer?")).err, /does not rate or compare people/);
  assert.match((await explore(w, "remove", "shop")).out, /Your 1 private question about it stays in your own store/);
  assert.match((await explore(w, "forget", mine.question)).out, /Deleted: the question.*The page that was kept stays/);
  assert.deepEqual(await json(w, "questions"), []);
  for (const wrong of [["ask"], ["ask", "shop"], ["keep"], ["correct", "x"], ["forget"], ["forget", "q-1234", "--all"]]) assert.equal((await explore(w, ...wrong)).code, 2, wrong.join(" "));
  assert.deepEqual([...seen.loaded], []);
})));
