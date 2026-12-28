// r56 T037, T062 (contracts/knowledge.md, FR-040 to FR-042, FR-076, FR-077): the Knowledge screen's routes, as a browser asks them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mayAsk } from "../src/knowledge-fields.ts";
import { WIKI_USAGE } from "../src/wiki-usage.ts";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { filesOf, git } from "./support/acts.ts";
import { withWeb } from "./support/knowledge-web.ts";
import { WorkshopStore, captureItem, writeRawContent } from "#server/feed-store.ts";

const READS = ["", "/page?in=factory&name=leases", "/search?q=lease", "/questions", "/findings", "/work", "/learnings", "/source?in=factory&name=leases"].map((p) => `/knowledge${p}`);

test("everything needs the page's secret, a change needs it in its header, and what is not in the list is refused", () => withWeb(async (x) => {
  for (const p of READS) { assert.equal((await x.get(p, "")).status, 403, p); const ok = await x.get(p); assert.equal(ok.status, 200, `${p}: ${JSON.stringify(ok.body)}`); assert.equal(ok.headers.get("cache-control"), "no-store"); }
  assert.equal((await x.act("lint", { in: "factory" }, {})).status, 403); assert.equal((await x.act("lint", { in: "factory" }, { cookie: "kiln_secret=test-secret" })).status, 403);
  for (const [c, f] of [["gate", {}], ["constructor", {}], ["lint", {}], ["lint", { in: 3 }], ["lint", { in: "moon" }], ["lint", { in: "factory", by: "human@ben" }], ["ask", { text: "x", in: "factory" }], ["ask", { text: "x", in: [] }], ["ask", { text: " " }], ["ask", { text: "x".repeat(2001) }], ["save", { in: "factory", name: "", text: "x" }], ["ingest", { in: "factory", name: "x", text: "y", restricted: "yes" }]] as const) { const r = await x.act(c, f); assert.equal(r.status, 400, `${c} ${JSON.stringify(f).slice(0, 80)}: ${r.status} ${JSON.stringify(r.body)}`); }
  assert.equal(x.sent.length, 0);
}));

test("reading: pages by kind with flags, one page, hits, and no request to a model and no file changed", () => withWeb(async (x) => {
  const before = filesOf(x.wiki), { body: all } = await x.get("/knowledge");
  assert.equal(all.you, "ana"); assert.equal(all.total, 4); assert.deepEqual(all.bases.map((b: { scope: string; may: boolean }) => [b.scope, b.may]), [["factory", true], ["workshop", true]]); assert.deepEqual(all.keeper, { model: "gemma-test", where: "local", place: "on this machine" });
  assert.ok(all.kinds.flatMap((k: { pages: { at?: number }[] }) => k.pages).every((p: { at?: number }) => p.at! > 0));
  const { body: p } = await x.get("/knowledge/page?in=factory&name=leases"); assert.equal(p.title, "Leases"); assert.deepEqual(p.links.map((l: { to: string; exists: boolean }) => [l.to, l.exists]), [["limits", true], ["nowhere", false]]); assert.deepEqual(p.edit, { may: true }); assert.ok(p.file.endsWith("/wiki/pages/leases.md"));
  const { body: c } = await x.get("/knowledge/page?in=factory&name=concept/notes"); assert.equal(c.concept, true); assert.equal(c.edit.may, false); assert.match(c.edit.why, /Concepts screen/); assert.doesNotMatch(c.edit.why, /kiln concept/);
  const { body: hits } = await x.get("/knowledge/search?q=lease"); assert.ok(hits.total >= 3); assert.equal((await x.get("/knowledge/search?q=")).status, 400); assert.equal((await x.get("/knowledge/search?q=a&in=moon")).status, 400);
  for (const n of ["gone", "../../etc/passwd", "raw/x", "%2e%2e/index", ""]) assert.equal((await x.get(`/knowledge/page?in=factory&name=${n}`)).status, 404, n);
  assert.equal(x.sent.length, 0); assert.deepEqual(filesOf(x.wiki), before);
}));

test("a question is asked, answered, filed after its page was seen, and deleted; only the filed page tells of it", () => withWeb(async (x) => {
  const Q = "PRIVATE-QUESTION how long is a lease?", { status, body } = await x.act("ask", { text: Q, in: ["factory"] }); assert.equal(status, 200, JSON.stringify(body));
  const id = body.done.id as string, v = await x.ended(id); assert.equal(v.state, "answered"); assert.deepEqual(v.cited.map((c: { page: string }) => c.page), ["leases"]); assert.deepEqual(v.removed, [{ name: "factory:made-up", why: "no such page" }]);
  assert.equal((await x.get("/knowledge/questions")).body.questions[0].id, id); for (const at of [x.w.storeDir, x.wiki]) assert.deepEqual(filesContaining("PRIVATE-QUESTION", [at]), []);
  assert.equal((await x.act("stop", { id })).status, 409); assert.equal((await x.act("draft", { id, in: "factory", name: "limits" })).status, 409, "a name that is taken");
  const { body: d } = await x.act("draft", { id, in: "factory", name: "lease-time" }); assert.ok(d.done.parts.length > 2); assert.ok(!existsSync(join(x.wiki, "pages/lease-time.md")));
  assert.equal((await x.act("file", { id, in: "factory", name: "lease-time", digest: "0".repeat(16) })).status, 409); assert.ok(!existsSync(join(x.wiki, "pages/lease-time.md")));
  const f = await x.act("file", { id, in: "factory", name: "lease-time", digest: d.done.digest }); assert.equal(f.status, 200, JSON.stringify(f.body)); assert.match(readFileSync(join(x.wiki, "pages/lease-time.md"), "utf8"), /thirty seconds/); assert.equal((await x.events("wiki.answer-filed"))[0].actor, "human@ana");
  assert.equal((await x.act("forget", { id })).status, 200); assert.equal((await x.get(`/knowledge/question?id=${id}`)).status, 404); assert.ok(existsSync(join(x.wiki, "pages/lease-time.md")));
}));

test("a document: what would be sent is said first, then exactly that is sent; a secret, a size and a restricted one are refused with their words", () => withWeb(async (x) => {
  const doc = { in: "factory", name: "billing", text: "# Billing\n\nRetries three times.\n" }, { body: a } = await x.act("ingest", doc); assert.deepEqual([a.done.plan.model, a.done.plan.place, a.done.plan.stays], ["gemma-test", "at local", false]); assert.equal(x.sent.length, 0); assert.ok(!existsSync(join(x.wiki, "raw/billing.md")));
  assert.equal((await x.act("ingest", { ...doc, text: "other", confirmed: a.done.plan.digest })).status, 409); assert.equal(x.sent.length, 0);
  const b = await x.act("ingest", { ...doc, confirmed: a.done.plan.digest }); assert.equal(b.status, 200, JSON.stringify(b.body)); const w = await x.done(b.body.done.work.id); assert.equal(w.state, "done"); assert.ok(w.pages.length > 0); assert.equal((await x.get("/knowledge/work")).body.work[0].name, "billing");
  const s = await x.act("ingest", { ...doc, name: "keys", text: `one\npassword: ${"hunter2Zx".repeat(3)}\n` }); assert.equal(s.status, 422, JSON.stringify(s.body)); assert.equal(s.body.line, 2); assert.ok(!JSON.stringify(s.body).includes("hunter2"));
  for (const n of [1024 * 1024 + 1, 4 * 1024 * 1024]) assert.equal((await x.act("ingest", { ...doc, name: "big", text: "x".repeat(n) })).status, 413, String(n));
  const r = { ...doc, name: "contract", restricted: true }, { body: p } = await x.act("ingest", r); assert.equal(p.done.plan.stays, true); assert.equal((await x.act("ingest", { ...r, confirmed: p.done.plan.digest })).status, 409); const sent = x.sent.length;
  assert.equal((await x.act("keep", r)).status, 200); assert.equal(x.sent.length, sent); assert.match(readFileSync(join(x.wiki, "pages/contract.md"), "utf8"), /restricted: true[\s\S]*Retries three times/);
  const g = (await x.get("/knowledge/work")).body.work.at(-1), back = await x.get(`/knowledge/revert?id=${encodeURIComponent(g.id)}`); assert.equal(back.status, 200); assert.equal((await x.act("revert", { id: g.id, digest: "no" })).status, 409); assert.equal((await x.act("revert", { id: g.id, digest: back.body.digest })).status, 200); assert.ok(!existsSync(join(x.wiki, "raw/billing.md")));
}, { remote: true }));

test("a page is read as Markdown, seen as it would be, saved, and not over somebody else's change", () => withWeb(async (x) => {
  const { body: s } = await x.get("/knowledge/source?in=factory&name=limits"), text = `${s.text}\nMore. [[leases]]\n`; assert.equal((await x.act("preview", { text })).body.done.parts.at(-1).kind, "paragraph");
  writeFileSync(join(x.wiki, "pages/limits.md"), "# Limits\n\nFive now.\n"); const no = await x.act("save", { in: "factory", name: "limits", text, digest: s.digest }); assert.equal(no.status, 409); assert.match(no.body.now.text, /Five now/); assert.match(readFileSync(join(x.wiki, "pages/limits.md"), "utf8"), /Five now/); git(x.wiki, "commit", "-qam", "by hand");
  const ok = await x.act("save", { in: "factory", name: "limits", text, digest: no.body.now.digest }); assert.equal(ok.status, 200, JSON.stringify(ok.body)); assert.match(git(x.wiki, "log", "-1", "--format=%an"), /ana/);
  assert.equal((await x.act("save", { in: "factory", name: "limits", text: "# New\n\nx\n" })).status, 409); assert.equal((await x.act("save", { in: "factory", name: "closed", text: "# Closed\n\nx\n", restricted: true })).status, 200); assert.match(readFileSync(join(x.wiki, "pages/closed.md"), "utf8"), /^restricted: true$/m);
  assert.equal((await x.act("save", { in: "team", name: "x", text: "# x\n\ny\n" })).status, 403); assert.equal((await x.get("/knowledge/source?in=factory&name=concept/notes")).status, 403);
  assert.equal((await x.act("maturity", { in: "factory", name: "limits", to: "validated" })).status, 409); assert.equal((await x.act("maturity", { in: "factory", name: "limits", to: "validated", against: "source:the manual" })).status, 200); assert.equal((await x.act("maturity", { in: "factory", name: "gone", to: "exploratory" })).status, 404);
}));

test("a check runs in the background, its finding is settled once, and the page is not changed by it", () => withWeb(async (x) => {
  const { body } = await x.act("lint", { in: "factory" }), w = await x.done(body.done.id); assert.equal(w.state, "done");
  const { body: f } = await x.get("/knowledge/findings"); assert.equal(f.settle.may, true); assert.deepEqual(f.findings.map((y: { kind: string }) => y.kind).sort(), ["contradiction", "link"]); const one = f.findings.find((y: { kind: string }) => y.kind === "contradiction").id, before = readFileSync(join(x.wiki, "pages/limits.md"), "utf8");
  assert.equal((await x.act("settle", { finding: one })).status, 200); assert.equal((await x.act("settle", { finding: one })).status, 200, "the same person again: the same answer"); assert.equal((await x.events("wiki.finding-resolved")).length, 1); assert.equal((await x.act("settle", { finding: "nope" })).status, 404); assert.equal(readFileSync(join(x.wiki, "pages/limits.md"), "utf8"), before); assert.ok((await x.get("/knowledge")).body.checked > 0);
}, { script: () => ({ kind: "done", result: { label: "x", results: [JSON.stringify({ findings: [{ page: "pages/limits.md", text: "contradicts leases" }] })] } }) }));

test("a Feed item goes whole", () => withWeb(async (x) => {
  const store = new WorkshopStore(x.w.host), text = "A long note. ".repeat(200), item = captureItem(x.w.host, store, { kind: "text", contentHash: "h", source: "web-text", secretFlagged: false }, Date.now()); writeRawContent(x.w.host, item.id, Buffer.from(text)); store.close();
  const { body } = await x.act("from-feed", { item: item.id, in: "factory", name: "from-the-dba" }); assert.equal(body.done.text, text);
  const r = await x.act("from-feed", { item: item.id, in: "factory", name: "from-the-dba", confirmed: body.done.plan.digest }); assert.equal(r.status, 200, JSON.stringify(r.body)); await x.done(r.body.done.work.id); assert.equal(readFileSync(join(x.wiki, "raw/from-the-dba.md"), "utf8"), text); assert.equal((await x.act("from-feed", { item: "nope", in: "factory" })).status, 404);
}));

test("without the Curator's role every write to the factory's knowledge is refused, with who has it", () => withWeb(async (x) => {
  const { body } = await x.get("/knowledge"); assert.equal(body.bases[0].may, false); assert.deepEqual(body.bases[0].who, ["ben"]); assert.equal(body.bases[1].may, true);
  for (const [c, f] of [["ingest", { name: "a", text: "b" }], ["keep", { name: "a", text: "b" }], ["save", { name: "a", text: "b" }], ["lint", {}], ["maturity", { name: "limits", to: "exploratory" }], ["draft", { id: "q-1234567890", name: "a" }]] as const) { const r = await x.act(c, { in: "factory", ...f }); assert.equal(r.status, 403, c); assert.deepEqual(r.body.who, ["ben"], c); }
  assert.equal((await x.act("settle", { finding: "x" })).status, 403); assert.equal((await x.act("ask", { text: "How long?" })).status, 200, "everybody may ask");
}, { roster: "name: w\nowner: human@ana\nroster:\n  - person: human@ben\n    roles: [Curator]\n  - person: human@ana\n    roles: [Observer]\n" }));

test("T062 (FR-076): every command of `kiln wiki` has its place on the screen", () => {
  const place: Record<string, string> = { search: "/knowledge/search", ingest: "ingest", query: "ask", questions: "/knowledge/questions", file: "file", stop: "stop", forget: "forget", lint: "lint", findings: "settle", revert: "revert", propose: "propose", maturity: "maturity", "for-zed": "for-zed", links: "accept-links", read: "/knowledge/page" };
  const commands = [...new Set([...WIKI_USAGE.matchAll(/kiln wiki ([a-z-]+)/g)].map((m) => m[1]))], js = readFileSync(new URL("../../web/public/s8-knowledge.js", import.meta.url), "utf8");
  for (const c of commands) { const p = place[c]; assert.ok(p, `\`kiln wiki ${c}\` has no place on the screen: add an act or a route, and name it here`); if (p.startsWith("/")) assert.ok(js.includes(`get("${p}"`), p); else { assert.ok(Object.hasOwn(mayAsk, p), p); assert.ok(js.includes(`act("${p}"`), `the screen never asks for "${p}"`); } }
  assert.deepEqual(Object.keys(place).filter((c) => !commands.includes(c)), [], "a command that is gone");
  for (const a of Object.keys(mayAsk)) assert.ok(js.includes(`act("${a}"`), `the screen never asks for "${a}"`);
});
