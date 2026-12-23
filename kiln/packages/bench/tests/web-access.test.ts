// r34 T043/T044 (FR-031, FR-034, FR-039, FR-040, SC-004): the web part of a plan, and what a session may then read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { captureWeb } from "#bench/capture.ts";
import { renderDraft } from "#bench/citations.ts";
import { askQuestion, describePlan, followUp, type PlanDeps } from "#bench/plan.ts";
import { makeSources, type SourceDeps } from "#bench/sources.ts";
import type { WebPolicy } from "#record/config/research-policy.ts";
import { answer, redirect, withSites, type Sites } from "./support/site.ts";
import { repository, withDesk, type Desk } from "./support/notes.ts";

const SEARCH = { endpoint: "http://search.example/find", queryParam: "q", results: "data.items", urlField: "link.href", titleField: "title", credentialEnv: "KEY" };
const on = (hosts = ["*"]): WebPolicy => ({ allow: true, search: true, hosts, policy: "factories/alpha.yaml: egress.web" });
function rig(d: Desk, s: Sites, over: { policy?: WebPolicy; search?: typeof SEARCH; limits?: { maxPages: number; linkDepth: number }; env?: Record<string, string> } = {}) {
  if (!existsSync(join(d.root, "repo"))) repository(join(d.root, "repo"), { "a.ts": "a\n" });
  const state = { policy: over.policy ?? on() };
  const contacted: string[] = [];
  const base = { store: d.store, notebook: d.notebook, repoPath: join(d.root, "repo"), vaults: {}, isExcluded: () => false };
  const deps: SourceDeps = { ...base, web: { policy: () => state.policy, search: () => over.search, contact: (_s, host) => { contacted.push(host); }, net: s.net, env: over.env ?? { KEY: "K" } } };
  const plan = (): PlanDeps => ({ ...base, model: { model: "m", locality: "local" }, web: state.policy, research: { limits: over.limits ?? { maxPages: 10, linkDepth: 1 }, ...(over.search ? { search: over.search } : {}) } });
  const reader = (id: string) => { const r = makeSources(deps, id, d.store.plan(d.store.session(id)!.planId!)!); return async (tool: string, args: Record<string, unknown>) => { const x = await r.call(tool, args, new AbortController().signal); return `${x.isError ? "REFUSED " : ""}${x.content}`; }; };
  const ask = (addresses: string[]) => { const v = askQuestion(plan(), "q", "alpha", { noteIds: [], codePaths: [], addresses }); return { v, id: v.session.id, read: reader(v.session.id) }; };
  return { state, contacted, plan, ask, reader };
}
const withWeb = (pages: Parameters<typeof withSites>[0], run: (d: Desk, s: Sites) => Promise<void>) => withSites(pages, (s) => withDesk((d) => run(d, s)));
const LINKS = {
  "docs.example/start": `<title>Start</title><p>welcome</p><a href="/next">n</a><a href="http://docs.example/gone">g</a><a href="http://other.example/x">o</a>`,
  "docs.example/next": `<p>next page</p><a href="/deep">d</a>`, "docs.example/deep": "deep", "docs.example/unlinked": "x", "other.example/x": "x",
};

test("the plan says what would be asked of whom; where the web is off it says why, and asks nothing", () => withWeb(LINKS, async (d, s) => {
  const r = rig(d, s);
  const text = describePlan(r.ask(["http://docs.example/start#top"]).v);
  assert.match(text, /Web +1 address you gave, on docs\.example; up to 10 pages; |Web +1 address you gave, on docs\.example; up to 10 pages, links 1 deep/);
  assert.match(text, /Leaves +requests for pages, to docs\.example\. Nothing else\./);
  assert.match(describePlan(r.ask([]).v), /not used: give an address with --web[\s\S]*nothing leaves this machine/);
  for (const bad of ["http://127.0.0.1:8080/", "http://10.0.0.1/", "file:///x"]) assert.throws(() => r.ask([bad]), /private network|only http|standard ports/);
  r.state.policy = on(["docs.example"]);
  assert.match(describePlan(r.ask(["http://docs.example/start", "http://other.example/x"]).v), /not allowed \(factories\/alpha\.yaml: egress\.web\): other\.example/);
  r.state.policy = { allow: false, hosts: [], policy: "profile: local-only" };
  const off = r.ask(["http://docs.example/start"]);
  assert.match(describePlan(off.v), /not allowed \(profile: local-only\)[\s\S]*nothing leaves this machine/);
  assert.match(await off.read("read-web", { url: "http://docs.example/start" }), /REFUSED/);
  assert.equal(s.asked.length, 0);
}));

test("only what the plan names, and links that stand in pages already read, on its hosts, within its depth and count", () => withWeb(LINKS, async (d, s) => {
  const { read, id } = rig(d, s, { limits: { maxPages: 3, linkDepth: 1 } }).ask(["http://docs.example/start"]);
  assert.match(await read("read-web", { url: "http://docs.example/next" }), /REFUSED.*nor a link in a page you have read/);
  assert.match(await read("read-web", { url: "http://docs.example/start" }), /^\[S1\] web:w-[0-9a-f]+, lines 1-\d+ \(Start\)\n<material>\nwelcome/);
  assert.match(await read("read-web", { url: "http://docs.example/next" }), /next page/);
  assert.match(await read("read-web", { url: "http://docs.example/deep" }), /REFUSED.*more than 1 link away/);
  assert.match(await read("read-web", { url: "http://docs.example/unlinked" }), /REFUSED/);
  assert.match(await read("read-web", { url: "http://docs.example/next?answer=secret" }), /REFUSED/, "an address made up from a real one");
  assert.match(await read("read-web", { url: "http://other.example/x" }), /REFUSED.*not in the plan/);
  assert.match(await read("read-web", { url: "http://docs.example/gone" }), /REFUSED.*allows 3 pages/, "an address that was refused counts too");
  assert.deepEqual([...new Set(s.asked.map((a) => a.host + a.path))], ["docs.example/robots.txt", "docs.example/start", "docs.example/next"]);
  assert.equal(d.store.sources(id).length, 2);
}));

test("a page is asked for once: the saved copy serves a restart, more pages of it, and a follow-up; the draft names address, date and copy", () => withWeb({ "docs.example/long": Array.from({ length: 900 }, (_, i) => `<p>paragraph ${i + 1}</p>`).join("") }, async (d, s) => {
  const r = rig(d, s);
  const first = r.ask(["http://docs.example/long"]);
  const page = await first.read("read-web", { url: "http://docs.example/long" });
  const name = /web:w-[0-9a-f]+/.exec(page)![0];
  assert.match(page, /page 1 of/);
  const restarted = r.reader(first.id);
  assert.equal(await restarted("read-web", { url: "http://docs.example/long" }), page);
  assert.match(await restarted("read-source", { ref: name, page: 2 }), /^\[S2\]/);
  assert.equal(s.asked.filter((a) => a.path === "/long").length, 1);
  const folder = join(d.store.dir, "web");
  assert.deepEqual(readdirSync(folder).sort(), [`${name.slice(4)}.original`, `${name.slice(4)}.txt`]);
  assert.match(readFileSync(join(folder, `${name.slice(4)}.txt`), "utf8"), /^http:\/\/docs\.example\/long\nread \d{4}-/);
  assert.equal(statSync(join(folder, `${name.slice(4)}.txt`)).mode & 0o077, 0);
  assert.match(renderDraft({ question: "q", answer: null, read: d.store.numberedSources(first.id), refused: [] }), new RegExp(`\\[S1\\] http://docs\\.example/long, read \\d{4}-\\d\\d-\\d\\d, copy: bench/web/${name.slice(4)}\\.txt`));

  d.store.confirmPlan(first.id, first.v.plan.digest);
  for (const st of ["waiting", "running", "complete"] as const) d.store.setState(first.id, st);
  const same = followUp(r.plan(), first.id, "more", { noteIds: [], codePaths: [] });
  assert.equal(same.confirmed, true);
  assert.equal(same.plan.web.maxPages, 9, "what is left of what was confirmed");
  assert.match(await r.reader(same.session.id)("read-source", { ref: name }), /^\[S1\]/, "it keeps its number");
  assert.equal(followUp(r.plan(), first.id, "more", { noteIds: [], codePaths: [], addresses: ["http://other.example/x"] }).confirmed, false);
}));

test("a policy that was tightened after the plan was confirmed wins", () => withWeb(LINKS, async (d, s) => {
  const r = rig(d, s);
  const { read } = r.ask(["http://docs.example/start"]);
  r.state.policy = { allow: false, hosts: [], policy: "policies/egress.yaml: web" };
  assert.match(await read("read-web", { url: "http://docs.example/start" }), /REFUSED.*no longer allowed/);
  r.state.policy = on(["other.example"]);
  assert.match(await read("read-web", { url: "http://docs.example/start" }), /REFUSED/);
  assert.equal(s.asked.length, 0);
}));

test("a search: only with a configured source, disclosed in the plan; its results can be read, on allowed hosts", () => withWeb({
  ...LINKS, "search.example/find?": answer(200, "application/json", JSON.stringify({ data: { items: [{ title: "Next", link: { href: "http://docs.example/next" } }, { title: "Bad", link: { href: "http://127.0.0.1/" } }, { title: "Out", link: { href: "http://other.example/x" } }, {}] } })),
}, async (d, s) => {
  assert.match(await rig(d, s).ask(["http://docs.example/start"]).read("read-web", { query: "x" }), /REFUSED.*no search source/);
  const r = rig(d, s, { search: SEARCH, policy: on(["*.example", "docs.example"]) });
  r.state.policy = on(["docs.example"]);
  const { v, read } = r.ask([]);
  assert.match(describePlan(v), /Leaves +search words the model chooses from everything it reads, to search\.example \(they can reveal parts of your notes and drafts\); requests for the pages it finds, to docs\.example/);
  const found = await read("read-web", { query: " lease  clocks " });
  assert.match(found, /^Next — http:\/\/docs\.example\/next\n\(read-web/);
  assert.equal(s.asked.at(-1)!.path, "/find?q=lease+clocks");
  assert.equal(s.asked.at(-1)!.headers.authorization, "Bearer K");
  assert.match(await read("read-web", { url: "http://docs.example/next" }), /next page/);
  const n = s.asked.length;
  assert.equal(await read("read-web", { query: "lease clocks" }), found);
  assert.match(await read("read-web", { query: "sk-abcdefghijklmnop" }), /REFUSED.*secret/);
  assert.match(await read("read-web", { query: "x".repeat(201) }), /REFUSED/);
  assert.equal(s.asked.length, n);
  assert.match(await rig(d, s, { search: SEARCH, env: {} }).ask([]).read("read-web", { query: "x" }), /REFUSED.*key is not set/);
}));

test("keeping a page as a note: under the same policy, dated, each host told first; off means no request", () => withWeb({ ...LINKS, "docs.example/moved": redirect("http://docs.example/start") }, async (d, s) => {
  const told: string[] = [];
  const note = await captureWeb(d.notebook, "http://docs.example/moved", on(["docs.example"]), (id, host) => told.push(`${id} ${host}`), s.net);
  const { text } = d.notebook.read(note.id);
  assert.match(text, /# Start\n\nwelcome/);
  assert.match(text, /address: "http:\/\/docs\.example\/start"/);
  assert.equal(note.source, "web");
  assert.ok(told.length >= 2 && told.every((t) => t === `${note.id} docs.example`));
  const n = s.asked.length;
  await assert.rejects(captureWeb(d.notebook, "http://docs.example/start", { allow: false, hosts: [], policy: "profile: local-only" }, () => {}, s.net), /not allowed \(profile: local-only\); nothing was requested/);
  await assert.rejects(captureWeb(d.notebook, "http://other.example/x", on(["docs.example"]), () => {}, s.net), /not in the plan|not allowed/);
  assert.equal(s.asked.length, n);
}));

// r59 T004 (R9, R18)
test("research begun in a concept session is judged by the concept-maker's permission, and named pages do not mean searching", () => withWeb({ ...LINKS, "search.example/find?": answer(200, "application/json", JSON.stringify({ data: { items: [] } })) }, async (d, s) => {
  const r = rig(d, s, { search: SEARCH });
  const asked: string[] = [];
  const v = askQuestion({ ...r.plan(), askedBy: "concept-maker" }, "q", "alpha", { noteIds: [], codePaths: [], addresses: ["http://docs.example/start"] });
  assert.deepEqual([v.plan.role, v.plan.askedBy], ["researcher", "concept-maker"]);
  const reader = (search: boolean) => makeSources({ store: d.store, notebook: d.notebook, repoPath: join(d.root, "repo"), vaults: {}, isExcluded: () => false, web: { policy: (role) => { asked.push(role); return { ...on(), search }; }, search: () => SEARCH, contact: () => {}, net: s.net, env: { KEY: "K" } } }, v.session.id, v.plan);
  assert.equal((await reader(false).call("read-web", { url: "http://docs.example/start" }, new AbortController().signal)).isError, false);
  assert.match((await reader(false).call("read-web", { query: "capture" }, new AbortController().signal)).content, /searching the web is no longer allowed/);
  assert.deepEqual([...new Set(asked)], ["concept-maker"]);
  r.state.policy = { ...on(), search: false };
  assert.equal(r.ask(["http://docs.example/start"]).v.plan.web.searchHost, undefined);
  assert.equal(s.asked.some((a) => a.host === "search.example"), false);
}));
