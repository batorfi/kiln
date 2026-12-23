// r59 T041/T042 (FR-053, FR-057–FR-059, SC-011, research.md R16, R17): the public search provider, against answers in the form its documentation gives (read 2026-12-23).
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { askQuestion, describePlan, followUp, type PlanDeps } from "#bench/plan.ts";
import { sessionEvents } from "#bench/events.ts";
import { makeSources } from "#bench/sources.ts";
import type { SearchSource, WebPolicy } from "#record/config/research-policy.ts";
import { filesContaining } from "./support/leak.ts";
import { answer, redirect, withSites, type Sites } from "./support/site.ts";
import { repository, withDesk, type Desk } from "./support/notes.ts";

const PATH = "eu.parallel.ai/v1/search";
const KEY = "test-key-value";
const EXCERPT = "an okapi extract nobody asked for";
const REPLY = { search_id: "s1", session_id: "x", usage: [{ name: "sku_search", count: 1 }], warnings: null, results: [
  { url: "https://docs.example/leases", title: "Leases\u001b[31m", publish_date: null, excerpts: [EXCERPT] }, { url: "https://other.example/x", title: null, excerpts: [EXCERPT] },
  { url: "http://127.0.0.1/admin", title: "local", excerpts: [] }, { title: "no address", excerpts: [] }] };
const ok = answer(200, "application/json", JSON.stringify(REPLY));
type Pages = Parameters<typeof withSites>[0];

function rig(d: Desk, s: Sites, over: { perMonth?: number; hosts?: string[]; env?: Record<string, string>; maxPages?: number } = {}) {
  repository(join(d.root, "repo"), { "a.ts": "a\n" });
  const policy: WebPolicy = { allow: true, search: true, hosts: over.hosts ?? ["*"], policy: "factories/alpha.yaml: egress.web" };
  const source: SearchSource = { provider: "parallel", credentialEnv: "PKEY", perMonth: over.perMonth ?? 1000 };
  const told: string[] = [];
  const base = { store: d.store, notebook: d.notebook, repoPath: join(d.root, "repo"), vaults: {}, isExcluded: () => false };
  const plan: PlanDeps = { ...base, model: { model: "m", locality: "local" }, web: policy, research: { limits: { maxPages: over.maxPages ?? 10, linkDepth: 1 }, search: source } };
  const reader = (id: string) => { // made afresh, as after a restart
    const r = makeSources({ ...base, web: { policy: () => policy, search: () => source, contact: (_s, h) => { told.push(h); }, net: s.net, env: over.env ?? { PKEY: KEY } } }, id, d.store.plan(d.store.session(id)!.planId!)!);
    return async (args: Record<string, unknown>) => { const x = await r.call("read-web", args, new AbortController().signal); return `${x.isError ? "REFUSED " : ""}${x.content}`; };
  };
  const v = askQuestion(plan, "a private question about narwhals", "alpha", { noteIds: [], codePaths: [], addresses: [] });
  return { policy, plan, v, id: v.session.id, search: (query: string) => reader(v.session.id)({ query }), read: (url: string) => reader(v.session.id)({ url }), reader, told };
}
const world = (pages: Pages, run: (d: Desk, s: Sites) => Promise<void>) => withSites(pages, (s) => withDesk((d) => run(d, s)));
const searches = (s: Sites) => s.asked.filter((a) => a.host === "eu.parallel.ai");

test("exactly the words, the plan's sites and fixed settings are sent, to the EU address only; titles and addresses are used, extracts are kept nowhere", () => world({ [PATH]: ok, "docs.example/leases": "<p>lease text</p>" }, async (d, s) => {
  const r = rig(d, s, { hosts: ["docs.example", "*.docs.example"] });
  assert.equal((await r.search("  lease   clocks ")).split("\n(")[0], "Leases[31m — https://docs.example/leases");
  const [sent] = searches(s);
  assert.deepEqual([sent.method, sent.path], ["POST", "/v1/search"]);
  assert.deepEqual(JSON.parse(sent.body), { search_queries: ["lease clocks"], mode: "fast", advanced_settings: { max_results: 10, source_policy: { include_domains: ["docs.example", "*.docs.example"] } } });
  assert.deepEqual({ ...sent.headers }, { host: "eu.parallel.ai", "user-agent": "KILN-research", accept: "application/json", "accept-encoding": "identity", connection: "close", "content-type": "application/json", "content-length": String(sent.body.length), "x-api-key": KEY });
  assert.deepEqual(r.told, ["eu.parallel.ai"]);
  assert.match(await r.read("https://docs.example/leases"), /lease text/);
  assert.match(await r.read("https://other.example/x"), /REFUSED/, "a result outside the plan is not offered and cannot be read");
  assert.notDeepEqual(filesContaining("lease clocks", [d.root]), [], "the search looks where the words are kept (control)");
  assert.deepEqual(filesContaining(EXCERPT, [d.root]), []);
  assert.deepEqual(filesContaining(KEY, [d.root]), []);
}));

test("without site limits none are sent; the plan names provider, number, highest cost and what the words can reveal", () => world({ [PATH]: ok }, async (d, s) => {
  const r = rig(d, s);
  const text = describePlan(r.v);
  assert.match(text, /Search +Parallel \(eu\.parallel\.ai\), up to 10 searches, at most \$0\.01/);
  assert.match(text, /search words the model chooses from everything it reads, to eu\.parallel\.ai \(they can reveal/);
  await r.search("leases");
  assert.deepEqual(JSON.parse(searches(s)[0].body), { search_queries: ["leases"], mode: "fast", advanced_settings: { max_results: 10 } });
}));

test("each failure in its own words; no other address is tried; one that every search would meet ends searching in this research", async () => {
  const cases: [Pages[string], RegExp, boolean][] = [
    [answer(401), /refused the key; a new key can take about an hour/, true], [answer(402), /no credit/, true], [answer(429), /slow down/, true], [answer(422), /interface may have changed/, true],
    [answer(200, "application/json", '{"items":[]}'), /interface may have changed/, true], [answer(200, "application/json", "not json"), /interface may have changed/, true],
    [answer(500), /Parallel answered 500/, false], [redirect("https://elsewhere.example/v1/search", 307), /another address, which was not followed/, false],
  ];
  for (const [page, why, over] of cases) await world({ [PATH]: page, "elsewhere.example/v1/search": ok }, async (d, s) => {
    const r = rig(d, s);
    const first = await r.search("one");
    assert.match(first, /^REFUSED /);
    assert.match(first, why);
    assert.match(await r.search("one"), why, "the same words are not sent twice");
    assert.equal(searches(s).length, 1);
    const second = await r.search("two");
    assert.equal(searches(s).length, over ? 1 : 2, second);
    assert.deepEqual([...new Set(s.asked.map((a) => a.host))], ["eu.parallel.ai"]);
    assert.deepEqual(d.store.searched(r.id), over ? ["one"] : ["one", "two"], "words that left are listed although the search failed");
  });
});

test("without a key nothing is sent or counted, and the variable is named", () => world({ [PATH]: ok }, async (d, s) => {
  assert.match(await rig(d, s, { env: {} }).search("leases"), /REFUSED.*key is not set on this machine \(PKEY\)/);
  assert.deepEqual([s.asked.length, d.store.searchesThisMonth()], [0, 0]);
}));

test("the month's limit holds over all research; the plan's limit for one; cost and number are recorded, the words are not", () => world({ [PATH]: ok }, async (d, s) => {
  const r = rig(d, s, { perMonth: 3, maxPages: 2 });
  await r.search("one"); await r.search("two");
  assert.match(await r.search("three"), /the plan allows 2 searches/);
  const { usd } = d.store.spentBy(r.id);
  assert.ok(Math.abs(usd - 0.002) < 1e-9 && Math.abs(d.store.spentToday().usd - 0.002) < 1e-9);
  const [e] = sessionEvents(d.store, d.store.session(r.id)!, { at: "complete" });
  assert.equal((e.data as { searches?: number }).searches, 2);
  assert.doesNotMatch(JSON.stringify(e), /"one"|"two"/);
  const next = askQuestion(r.plan, "q2", "alpha", { noteIds: [], codePaths: [], addresses: [] });
  const again = r.reader(next.session.id);
  assert.doesNotMatch(await again({ query: "four" }), /REFUSED/);
  assert.match(await again({ query: "five" }), /this month's 3 searches are used up/);
  assert.equal(searches(s).length, 3);
}));

test("a restart uses an answer again; a follow-up asks again, within what is left of the plan", () => world({ [PATH]: ok }, async (d, s) => {
  const r = rig(d, s, { maxPages: 3 });
  const first = await r.search("leases");
  assert.equal(await r.search("leases"), first);
  assert.equal(searches(s).length, 1);
  d.store.confirmPlan(r.id, r.v.plan.digest);
  for (const state of ["waiting", "running", "complete"] as const) d.store.setState(r.id, state);
  const f = followUp(r.plan, r.id, "and then?", { noteIds: [], codePaths: [], addresses: [] });
  assert.deepEqual([f.confirmed, f.plan.web.search?.max, f.plan.web.maxPages], [true, 2, 3]);
  await r.reader(f.session.id)({ query: "leases" });
  assert.equal(searches(s).length, 2);
}));
