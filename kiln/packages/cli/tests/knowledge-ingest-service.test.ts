// r56 T050 (FR-060 to FR-065, SC-012, SC-013): a document that a person adds. It is said before anything is sent; it is the ingest of the terminal; and it is still there after a restart.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { filesContaining } from "../../bench/tests/support/leak.ts";
import { ActError, type Ingest } from "../src/knowledge-acts.ts";
import { json } from "./support/kiln.ts";
import { filesOf, git, keeper, said, shape, withActs, type ActRig } from "./support/acts.ts";

const TEXT = "# Leases\n\nA lease lasts thirty seconds.\n\nA second paragraph.\n", doc = (o: Partial<Ingest> = {}): Ingest => ({ in: "factory", name: "leases", text: TEXT, ...o });
const no = async (run: () => Promise<unknown>, status: number, why: RegExp): Promise<ActError> => { try { await run(); } catch (e) { assert.ok(e instanceof ActError, String((e as Error).stack)); assert.equal(e.status, status, e.message); assert.match(e.message, why); return e; } throw new Error("it was not refused"); };
const add = async (r: ActRig, o: Ingest, by = "human@ana") => r.acts.ingest(o, (await r.acts.plan(o, by)).digest, by);

test("what is said first is what then happens, and until the yes nothing is written", () => withActs(async (r) => {
  const head = git(r.wiki, "rev-parse", "HEAD"), p = await r.acts.plan(doc({ focus: "the time" }), "human@ana");
  assert.deepEqual([p.id, p.name, p.scope, p.model, p.where, p.signs, p.restricted, p.stays], ["factory:leases", "leases", "factory", "gemma-test", "local", TEXT.length, false, false]);
  assert.equal(git(r.wiki, "rev-parse", "HEAD"), head); assert.equal(git(r.wiki, "status", "--porcelain"), ""); assert.equal(r.sent.length, 0); assert.deepEqual(await r.acts.work(), []);
  await no(() => r.acts.ingest(doc({ focus: "the time", text: `${TEXT}more` }), p.digest, "human@ana"), 409, /not what was confirmed/); await no(() => r.acts.ingest(doc({ focus: "the time", in: "workshop" }), p.digest, "human@ana"), 409, /not what was confirmed/); assert.equal(r.sent.length, 0);
  const w = await r.acts.ingest(doc({ focus: "the time" }), p.digest, "human@ana"); assert.deepEqual([w.id, w.state], ["factory:leases", "running"]); const d = await r.done(w.id);
  assert.deepEqual([d.state, d.pages.includes("pages/about-leases.md"), d.by, d.model, d.where], ["done", true, "human@ana", "gemma-test", "local"]); assert.equal(readFileSync(join(r.wiki, "raw/leases.md"), "utf8"), TEXT); assert.ok(JSON.stringify(r.sent[0]).includes("focus: the time"));
}));

for (const scope of ["factory", "workshop"] as const) test(`the ${scope}'s: the same files and the same record as in the terminal`, () => withActs((a) => withActs(async (b) => {
  const file = join(b.w.root, "leases.md"); writeFileSync(file, TEXT);
  await add(a, doc({ in: scope })); assert.equal((await a.done(`${scope}:leases`)).state, "done");
  const t = await b.run("wiki", "ingest", "--store", b.w.storeDir, "--source", file, "--by", "human@ana", "--vault", scope); assert.equal(t.code, 0, t.stdout);
  const v = scope === "factory" ? "wiki" : "shop"; assert.deepEqual(filesOf(a[v]), filesOf(b[v])); assert.deepEqual(shape(await a.events()), shape(await b.events())); assert.equal((await b.acts.work())[0].state, "done"); // what the terminal began is seen as well
})));

test("a document of the same name in the other knowledge base is another one", () => withActs(async (r) => {
  await add(r, doc()); await r.done("factory:leases"); await add(r, doc({ in: "workshop", text: "# Other\n\nwords\n" })); assert.equal((await r.done("workshop:leases")).state, "done");
  assert.equal(readFileSync(join(r.shop, "raw/leases.md"), "utf8"), "# Other\n\nwords\n"); assert.equal((await r.acts.work()).length, 2);
}));

test("what cannot be a document is refused with its reason, and leaves nothing", () => withActs(async (r) => {
  const key = ["sk", "live", "4f9aB2cD8eF1gH6jK3mN7pQ5rS0tU"].join("-"), planted = `# Notes\n\nfine\napi_key: ${key}\n`;
  const e = await no(() => r.acts.plan(doc({ text: planted }), "human@ana"), 422, /line 4/); assert.equal(e.more.line, 4); assert.ok(!e.message.includes(key));
  const file = join(r.w.root, "planted.md"); writeFileSync(file, planted); for (const scope of ["factory", "workshop"]) { const t = await r.run("wiki", "ingest", "--store", r.w.storeDir, "--source", file, "--by", "human@ana", "--vault", scope); assert.equal(t.code, 1); assert.match(json(t).detail, /line 4/); assert.ok(!t.stdout.includes(key)); }
  await no(() => r.acts.plan(doc({ text: "x".repeat(1024 * 1024 + 1) }), "human@ana"), 413, /1 MB/); await no(() => r.acts.plan(doc({ text: " \n" }), "human@ana"), 400, /no text/); await no(() => r.acts.plan(doc({ text: "%PDF\u0000\u0001" }), "human@ana"), 400, /not plain text/);
  for (const name of ["../x", "a/b", "", "a b", ".git"]) await no(() => r.acts.plan(doc({ name }), "human@ana"), 400, /name/);
  await no(() => r.acts.plan(doc({ in: "team" as never }), "human@ana"), 403, /published from a factory|published again/); await no(() => r.acts.plan(doc(), "human@ben"), 403, /only a Curator .*: ana/);
  assert.equal(r.sent.length, 0); assert.deepEqual(filesContaining(key, [r.w.storeDir, r.w.host, r.wiki, r.shop]), []); assert.equal(git(r.wiki, "status", "--porcelain"), ""); assert.deepEqual(await r.events("wiki.ingest-started"), []);
}));

test("a name that is taken is refused: a source is never rewritten", () => withActs(async (r) => {
  await add(r, doc()); await r.done("factory:leases"); await no(() => r.acts.plan(doc({ text: "# New\n\nwords\n" }), "human@ana"), 409, /never rewritten/); await no(() => r.acts.plan(doc(), "human@ana"), 409, /never rewritten/); assert.equal(r.sent.length, 1);
}));

test("restricted, with a keeper elsewhere: nothing is sent, and it can be kept as a page", () => withActs(async (r) => {
  const p = await r.acts.plan(doc({ restricted: true }), "human@ana"); assert.deepEqual([p.restricted, p.stays, p.where], [true, true, "remote"]);
  await no(() => r.acts.ingest(doc({ restricted: true }), p.digest, "human@ana"), 409, /nothing was sent/); assert.equal(r.sent.length, 0); assert.ok(!existsSync(join(r.wiki, "raw/leases.md")));
  const kept = await r.acts.keep(doc({ restricted: true }), "human@ana"), text = readFileSync(join(r.wiki, kept.page), "utf8"); assert.ok(text.endsWith(TEXT), text); assert.match(text, /^restricted: true$/m); assert.match(text, /^origins: \["external"\]$/m); assert.equal(git(r.wiki, "status", "--porcelain"), ""); assert.equal(r.sent.length, 0);
}, { remote: true }));
test("restricted, with a keeper on this machine: it is read here, and source and pages say it", () => withActs(async (r) => {
  await add(r, doc({ restricted: true })); assert.equal((await r.done("factory:leases")).state, "done"); for (const p of ["raw/leases.md", "pages/about-leases.md"]) assert.match(readFileSync(join(r.wiki, p), "utf8"), /^restricted: true$/m, p);
}));

test("a failure is told with its reason, also after a restart, and the same document can be tried again", () => {
  let broken = true;
  return withActs(async (r) => {
    await add(r, doc()); const f = await r.done("factory:leases"); assert.equal(f.state, "failed"); assert.ok(f.reason); await r.again(); const g = (await r.acts.work())[0]; assert.deepEqual([g.state, g.id], ["failed", "factory:leases"]); assert.ok(g.reason);
    broken = false; await no(() => r.acts.plan(doc({ text: "# Other\n\nwords\n" }), "human@ana"), 409, /never rewritten/); await add(r, doc()); assert.equal((await r.done("factory:leases")).state, "done"); assert.equal((await r.acts.work()).length, 1);
  }, { script: (i, n) => { if (broken) throw new Error("the model is not there"); return keeper(i, n); } });
});

test("stopped halfway: after the next start it is finished once, without a second yes", () => {
  let held = true;
  return withActs(async (r) => {
    await add(r, doc()); for (const end = Date.now() + 8000; r.sent.length === 0; await new Promise((s) => setTimeout(s, 20))) if (Date.now() > end) throw new Error("timed out");
    assert.equal((await r.acts.work())[0].state, "running"); held = false; await r.again();
    assert.deepEqual(await r.acts.resume(), ["factory:leases"]); assert.equal((await r.done("factory:leases")).state, "done"); assert.deepEqual(await r.acts.resume(), []);
    assert.equal((await r.events("wiki.ingest-completed")).length, 1); assert.equal(git(r.wiki, "log", "--oneline", "--", "raw/leases.md").trim().split("\n").length, 1);
  }, { script: (i, n) => (held ? new Promise((_, stop) => { const s = (i as { signal?: AbortSignal }).signal; s?.addEventListener("abort", () => stop(new Error("stopped"))); }) : keeper(i, n)) });
});
// r56 T044 (FR-061)
test("stopped halfway, and another model is set at the next start: nothing goes to it unasked, and with a new yes it does", () => {
  let held = true;
  const o: Parameters<typeof withActs>[1] = { script: (i, n) => (held ? new Promise((_, stop) => { const s = (i as { signal?: AbortSignal }).signal; s?.addEventListener("abort", () => stop(new Error("stopped"))); }) : keeper(i, n)) };
  return withActs(async (r) => {
    await add(r, doc()); for (const end = Date.now() + 8000; r.sent.length === 0; await new Promise((s) => setTimeout(s, 20))) if (Date.now() > end) throw new Error("timed out");
    held = false; o.remote = true; await r.again();
    assert.deepEqual(await r.acts.resume(), []); const w = (await r.acts.work())[0]; assert.equal(w.state, "failed"); assert.match(w.reason!, /stopped/);
    assert.equal((await r.acts.plan(doc(), "human@ana")).where, "remote"); await add(r, doc()); assert.equal((await r.done("factory:leases")).state, "done");
  }, o);
});
test("a check with nothing to say", () => withActs(async (r) => { const w = await r.acts.lint("factory", "human@ana"); assert.equal((await r.done(w.id)).state, "done"); }, { script: () => said({ findings: [] }) }));
