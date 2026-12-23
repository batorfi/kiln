// r59 T050, T049 (SC-006, SC-011, FR-052, FR-054, FR-057, R13): research asked for from a concept. A person takes a finding in; its source comes with it, into the approved page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { answer, withSites } from "../../bench/tests/support/site.ts";
import { json, kiln } from "./support/kiln.ts";
import { makeWorld, openResearch, reply, type World } from "./support/research.ts";

const concept = (w: World) => (...args: string[]) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config]);
const allowSearch = (w: World): void => {
  mkdirSync(join(w.config, "policies"), { recursive: true });
  writeFileSync(join(w.config, "policies", "research.yaml"), "search: { provider: parallel, default: on }\n");
  writeFileSync(join(w.config, "factories", "alpha.yaml"), "name: alpha\nprofile: hybrid\negress: { rules: [], web: { allow: true, roles: [concept-maker, researcher], search: true } }\n");
};
const FOUND = JSON.stringify({ findings: [{ text: "Field workers lose the signal daily", sources: ["S1"], quote: "the signal is lost every day" }, { text: "Everybody wants photos", sources: [] }, { text: "Nobody took this one", sources: ["S1"] }], confidence: { level: "medium", why: "one page" }, notFound: [] });
const PAGE = "<title>Field study</title><p>In the field the signal is lost every day, workers said.</p>";

test("public search from a concept: only the words leave, and a finding taken in keeps its page, day and quotation when approved", async () => {
  const w = makeWorld();
  const key = process.env.PARALLEL_API_KEY;
  process.env.PARALLEL_API_KEY = "test-key";
  const DRAFTED = "okapi secret of the draft";
  await withSites({ "eu.parallel.ai/v1/search": answer(200, "application/json", JSON.stringify({ results: [{ url: "https://study.example/field", title: "Field study", excerpts: ["never kept"] }] })), "study.example/field": PAGE }, async (s) => {
    allowSearch(w);
    const o = await openResearch(w, (i) => reply(i, [{ tool: "read-web", args: { query: "field workers signal loss" } }, { tool: "read-web", args: { url: "https://study.example/field" } }, FOUND]), undefined, undefined, s.net);
    const c = concept(w);
    try {
      const { path } = json(await c("start", "offline-capture", "--json"));
      writeFileSync(path, `# Offline capture\n\n${DRAFTED}.\n`);
      const planned = await c("research", "offline-capture", "how often is the signal lost?");
      assert.equal(planned.code, 0, planned.stdout + planned.stderr);
      assert.match(planned.stdout, /Search +Parallel \(eu\.parallel\.ai\), up to 10 searches, at most \$0\.01[\s\S]*reveal parts of your notes and drafts/);
      const [, id, digest] = /kiln research confirm (\S+) --digest (\S+)/.exec(planned.stdout)!;
      assert.equal(s.asked.length, 0, "nothing leaves before the plan is confirmed");
      const early = await c("take", "offline-capture", id, "1");
      assert.match(early.stderr, /has no findings: it is planned/);
      const done = await w.run("confirm", id, "--digest", digest, "--store", w.storeDir, "--wait");
      assert.equal(done.code, 0, done.stdout + done.stderr);
      assert.match(done.stdout, /Search words sent to eu\.parallel\.ai:\n- field workers signal loss/);
      const sent = s.asked.filter((a) => a.host === "eu.parallel.ai");
      assert.deepEqual(sent.map((a) => JSON.parse(a.body).search_queries), [["field workers signal loss"]]);
      assert.doesNotMatch(JSON.stringify(s.asked), /okapi|how often is the signal/);

      const listed = await c("take", "offline-capture", id);
      assert.match(listed.stdout, /1\. Field workers[\s\S]*2\. Everybody wants photos\n {3}no source: it cannot be taken in/);
      const none = await c("take", "offline-capture", id, "1", "2");
      assert.equal(none.code, 1);
      assert.match(none.stderr, /finding 2 rests on nothing that was read\. Nothing was taken in/);
      assert.doesNotMatch(readFileSync(path, "utf8"), /Field workers/);
      const taken = await c("take", "offline-capture", id, "1", "--section", "Why it is needed");
      assert.equal(taken.code, 0, taken.stdout + taken.stderr);
      assert.match(readFileSync(path, "utf8"), /## Why it is needed\n\nField workers lose the signal daily/);

      writeFileSync(path, `${readFileSync(path, "utf8").trimEnd()}\n\n**In one sentence:** Capture works without a signal.\n`);
      const to = /--digest ([0-9a-f]+)/.exec((await c("check", "offline-capture")).stdout);
      assert.ok(to, (await c("check", "offline-capture")).stdout);
      const approved = json(await c("approve", "offline-capture", "--digest", to[1], "--json"));
      const page = readFileSync(join(w.root, "wiki", approved.path), "utf8");
      assert.match(page, /from research, taken in by zsolt \| researcher, accepted by zsolt \| https:\/\/study\.example\/field, read \d{4}-\d\d-\d\d: "the signal is lost every day"/);
      assert.doesNotMatch(page, /Everybody wants photos|Nobody took this one|never kept/);
    } finally { await o.close(); }
  }).finally(() => { if (key === undefined) delete process.env.PARALLEL_API_KEY; else process.env.PARALLEL_API_KEY = key; w.remove(); });
});

test("research that read restricted knowledge gives nothing to a concept", async () => {
  const w = makeWorld();
  mkdirSync(join(w.root, "wiki", "wiki"), { recursive: true });
  const o = await openResearch(w, (i) => reply(i, [{ tool: "read-source", args: { ref: "code:src/lease.ts" } }, JSON.stringify({ findings: [{ text: "Leases last", sources: ["S1"] }], confidence: { level: "high", why: "" }, notFound: [] })]));
  const c = concept(w);
  try {
    assert.equal((await c("start", "leases")).code, 0);
    const { id, digest } = json(await c("research", "leases", "how long?", "--json"));
    assert.equal((await w.run("confirm", id, "--digest", digest, "--store", w.storeDir, "--wait")).code, 0);
    assert.equal((await c("take", "leases", id, "1")).code, 0, "from code, with its commit (control)");
    o.store.addSource({ sessionId: id, type: "knowledge", ref: "workshop:wiki/kept-close.md", text: "kept close", restricted: true });
    const no = await c("take", "leases", id, "1");
    assert.equal(no.code, 1);
    assert.match(no.stderr, /read restricted knowledge/);
  } finally { await o.close(); w.remove(); }
});

test("the day's budget stops a conversation before the model is asked, and says so", async () => {
  const w = makeWorld();
  let asked = 0;
  mkdirSync(join(w.config, "policies"), { recursive: true });
  writeFileSync(join(w.config, "policies", "research.yaml"), "caps: { usd_per_person_per_day: 1 }\n");
  const o = await openResearch(w, (i) => { asked++; return reply(i, [JSON.stringify({ say: "Yes.", proposals: [] })]); });
  const c = concept(w);
  try {
    assert.equal((await c("start", "vision")).code, 0);
    assert.equal((await c("say", "vision", "hello")).code, 0);
    const [spent] = o.store.sessions({ kind: "concept" });
    o.store.addUsage(spent.id, [{ requestedModel: "m", servedModel: "m", provider: "p", locality: "remote", tokens: { input: 1, output: 1 }, costUsd: 2, ms: 1 } as never]);
    const before = asked;
    const r = await c("say", "vision", "and more");
    assert.equal(r.code, 1);
    assert.match(r.stderr, /today's budget for research is used up[\s\S]*What you wrote is kept/);
    assert.equal(asked, before);
  } finally { await o.close(); w.remove(); }
});
