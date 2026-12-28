// r56 T056 (FR-072 to FR-075, SC-012): the upkeep of a knowledge base, by the service and in the terminal on two copies: the same files and the same record.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { planTakeBack, type BackPlan } from "#knowledge/take-back.ts";
import { commitLearningRecorded } from "#knowledge/store.ts";
import { ActError } from "../src/knowledge-acts.ts";
import { json } from "./support/kiln.ts";
import { filesOf, git, keeper, said, shape, withActs, type ActRig, type Script } from "./support/acts.ts";

const by = "human@ana";
const add = async (r: ActRig, name: string, scope: "factory" | "workshop" = "factory", text = `# ${name}\n\nwords of ${name}\n`): Promise<string> => { const o = { in: scope, name, text }, p = await r.acts.plan(o, by); await r.acts.ingest(o, p.digest, by); const d = await r.done(p.id); assert.equal(d.state, "done", d.reason); return p.id; };
const no = async (run: () => Promise<unknown>, status: number, why: RegExp): Promise<ActError> => { try { await run(); } catch (e) { assert.ok(e instanceof ActError, String((e as Error).stack)); assert.equal(e.status, status, e.message); assert.match(e.message, why); return e; } throw new Error("it was not refused"); };
const both = (run: (a: ActRig, b: ActRig) => Promise<void>, o: { script?: Script } = {}): Promise<void> => withActs((a) => withActs((b) => run(a, b), o), o);
const same = async (a: ActRig, b: ActRig): Promise<void> => { assert.deepEqual(filesOf(a.wiki), filesOf(b.wiki)); assert.deepEqual(filesOf(a.shop), filesOf(b.shop)); assert.deepEqual(shape(await a.events()), shape(await b.events())); };
const term = async (r: ActRig, ...a: string[]) => { const t = await r.run("wiki", ...a, "--store", r.w.storeDir, "--by", by); assert.equal(t.code, 0, t.stdout + t.stderr); return json(t); };
const edit = (vault: string, path: string, change: (t: string) => string): void => { writeFileSync(join(vault, path), change(readFileSync(join(vault, path), "utf8"))); git(vault, "-c", "user.name=t", "-c", "user.email=human@cy", "commit", "-qam", "by hand"); };

const lints: Script = (i, n) => (i.role === "keeper" ? keeper(i, n) : said({ findings: [{ page: "pages/about-a.md", text: "contradicts about-b" }] }));
for (const scope of ["factory", "workshop"] as const) test(`a check of the ${scope}'s: seen while it runs, and it finds what the terminal finds`, () => both(async (a, b) => {
  await add(a, "a", scope); await add(b, "a", scope); const w = await a.acts.lint(scope, by); assert.deepEqual([w.state, w.model, w.where], ["running", "gemma-test", "local"]); assert.equal((await a.acts.lint(scope, by)).id, w.id);
  const d = await a.done(w.id); assert.equal(d.state, "done", d.reason); assert.ok(d.found! >= 1); const t = await term(b, "lint", "--vault", scope); assert.equal(t.findings, d.found); await same(a, b);
  const f = (await a.acts.findings())!; assert.ok(f.some((x) => x.kind === "contradiction" && x.scope === scope)); await a.acts.settle(f[0].id, by); assert.equal((await a.acts.findings())!.length, f.length - 1); await no(() => a.acts.settle("f-none", by), 404, /no finding/);
}, { script: lints }));

test("a check that was interrupted is finished after the next start, once, and a second check writes no finding twice", () => {
  let held = true;
  return withActs(async (r) => {
    await add(r, "a"); writeFileSync(join(r.wiki, "pages/bad.md"), "# Bad\r\n"); git(r.wiki, "add", "-A"); git(r.wiki, "-c", "core.autocrlf=false", "commit", "-qm", "bad"); const n = r.sent.length;
    await r.acts.lint("factory", by); for (const end = Date.now() + 8000; r.sent.length === n; await new Promise((s) => setTimeout(s, 20))) if (Date.now() > end) throw new Error("timed out");
    held = false; await r.again(); const left = (await r.acts.work()).filter((w) => w.what === "lint"); assert.equal(left.length, 1); assert.match(left[0].reason!, /stopped/); const [id] = await r.acts.resume(), d = await r.done(id); assert.equal(d.state, "done", d.reason);
    assert.equal((await r.events("wiki.lint-started")).length, 1); assert.equal((await r.events("wiki.lint-completed")).length, 1); const f = (await r.acts.findings())!; assert.ok(f.some((x) => x.kind === "contradiction")); assert.deepEqual(f.filter((x) => x.page?.name === "bad").map((x) => x.kind).sort(), ["form", "link"]);
    assert.equal((await r.acts.work()).filter((w) => w.what === "lint").length, 1); assert.deepEqual(await r.acts.resume(), []);
    await r.done((await r.acts.lint("factory", by)).id); assert.equal((await r.acts.findings())!.length, f.length); await r.again(); assert.deepEqual((await r.acts.work()).filter((w) => w.what === "lint").map((w) => [w.state, w.found! > 0]), [["done", true], ["done", true]]);
  }, { script: (i, n) => (held && i.role !== "keeper" ? new Promise((_, stop) => { (i as { signal?: AbortSignal }).signal?.addEventListener("abort", () => stop(new Error("stopped"))); }) : lints(i, n)) });
});

test("maturity: by the terminal's rules", () => both(async (a, b) => {
  await add(a, "a"); await add(b, "a"); const m = await a.acts.maturity({ in: "factory", name: "about-a", to: "validated", against: "measurement:the timer" }, by); assert.equal(m.to, "validated"); await term(b, "maturity", "about-a", "--to", "validated", "--checked-against", "measurement:the timer"); await same(a, b);
  await no(() => a.acts.maturity({ in: "factory", name: "about-a", to: "decided" }, by), 409, /./); await no(() => a.acts.maturity({ in: "factory", name: "about-a", to: "exploratory" }, by).then(() => a.acts.maturity({ in: "factory", name: "about-a", to: "validated" }, by)), 409, /check/i); await no(() => a.acts.maturity({ in: "factory", name: "nothing", to: "validated", against: "x" }, by), 404, /no page/);
}));

test("taking back: what goes is shown first, what came later stays, and it is done once", () => both(async (a, b) => {
  for (const r of [a, b]) { await add(r, "a"); await add(r, "b"); }
  const id = "factory:a", p = await a.acts.whatGoes(id), what = Object.fromEntries(p.changes.map((c) => [c.path, c.what])); assert.deepEqual(what, { "index.md": "changes", "pages/about-a.md": "goes", "raw/a.md": "goes" }); assert.ok(existsSync(join(a.wiki, "pages/about-a.md")));
  await a.acts.revert(id, p.digest, by); const unit = (await b.acts.work()).find((w) => w.id === id)!.unit!; await term(b, "revert", "--ingest", unit); await same(a, b);
  const index = readFileSync(join(a.wiki, "index.md"), "utf8"); assert.ok(index.includes("[[about-b]]") && !index.includes("[[about-a]]"), index); assert.ok(!existsSync(join(a.wiki, "raw/a.md")));
  assert.equal((await a.acts.work()).find((w) => w.id === id)!.reverted, true); await no(() => a.acts.whatGoes(id), 409, /already/); assert.equal((await a.events("wiki.reverted")).length, 1); await no(() => a.acts.whatGoes("factory:zzz"), 404, /no such ingest/);
}));

test("a later change that builds on it: nothing is changed, and the page is named", () => withActs(async (r) => {
  const id = await add(r, "a"), unit = (await r.acts.work())[0].unit!; edit(r.wiki, "pages/about-a.md", (t) => t.replace("What it says.", "What Cy says.")); const head = git(r.wiki, "rev-parse", "HEAD");
  const e = await no(() => r.acts.whatGoes(id), 409, /pages\/about-a\.md/); assert.deepEqual(e.more.conflicts, ["pages/about-a.md"]); const t = await r.run("wiki", "revert", "--store", r.w.storeDir, "--ingest", unit, "--by", by); assert.equal(t.code, 1); assert.match(t.stdout, /nothing was changed/);
  assert.equal(git(r.wiki, "rev-parse", "HEAD"), head); assert.equal(git(r.wiki, "status", "--porcelain"), ""); assert.ok(!existsSync(join(r.wiki, ".git/REVERT_HEAD"))); assert.equal((await r.events("wiki.reverted")).length, 0);
}));

test("what was shown is what is done: a change in between is refused, and unsaved work is not touched", () => withActs(async (r) => {
  const id = await add(r, "a"); await add(r, "b"); const p = await r.acts.whatGoes(id); edit(r.wiki, "index.md", (t) => `${t}- by hand\n`); await no(() => r.acts.revert(id, p.digest, by), 409, /changed since/); assert.ok(existsSync(join(r.wiki, "pages/about-a.md")));
  const q = await r.acts.whatGoes(id); writeFileSync(join(r.wiki, "pages/about-a.md"), "# not saved yet\n"); await no(() => r.acts.revert(id, q.digest, by), 409, /not committed/); assert.equal(readFileSync(join(r.wiki, "pages/about-a.md"), "utf8"), "# not saved yet\n"); git(r.wiki, "checkout", "--", "pages/about-a.md");
  writeFileSync(join(r.wiki, "pages/about-b.md"), "# mine\n"); await r.acts.revert(id, q.digest, by); assert.equal(readFileSync(join(r.wiki, "pages/about-b.md"), "utf8"), "# mine\n"); assert.ok(readFileSync(join(r.wiki, "index.md"), "utf8").includes("- by hand"));
}));

test("killed between the files and the commit: asked again, it is finished, once", () => withActs(async (r) => {
  const id = await add(r, "a"), p = await r.acts.whatGoes(id), plan = (await planTakeBack(r.wiki, (await r.acts.work())[0].unit!)) as BackPlan; git(r.wiki, "read-tree", "-m", "-u", plan.onto, plan.tree); assert.ok(!existsSync(join(r.wiki, "pages/about-a.md"))); assert.notEqual(git(r.wiki, "status", "--porcelain"), "");
  await r.acts.revert(id, p.digest, by); assert.equal(git(r.wiki, "status", "--porcelain"), ""); assert.equal(git(r.wiki, "log", "--format=%s").match(/take back/g)!.length, 1); assert.equal((await r.events("wiki.reverted")).length, 1);
}));

test("only an ingest can be taken back, whatever is given as its number", () => withActs(async (r) => {
  await add(r, "a"); const head = git(r.wiki, "rev-parse", "HEAD"); for (const x of ["", ".*", "1.*", "revert-1", "--help", "maturity-1", "999"]) { const t = await r.run("wiki", "revert", "--store", r.w.storeDir, "--by", by, `--ingest=${x}`, "--ingest", x || "?"); assert.notEqual(t.code, 0, x); } assert.equal(git(r.wiki, "rev-parse", "HEAD"), head);
}));

test("a learning: listed, proposed once for the workshop, and a restricted one stays here", () => both(async (a, b) => {
  for (const r of [a, b]) { await add(r, "a"); const o = { in: "factory" as const, name: "secret", text: "# S\n\nx\n", restricted: true }, p = await r.acts.plan(o, by); await r.acts.ingest(o, p.digest, by); await r.done(p.id); await commitLearningRecorded(r.o.f.commands, "l-1", "pages/about-a.md", "e1"); await commitLearningRecorded(r.o.f.commands, "l-2", "pages/about-secret.md", "e2"); }
  const l = await a.acts.learnings(); assert.deepEqual(l.map((x) => [x.id, x.title, x.status, x.stays]).sort(), [["l-1", "About a", "recorded", false], ["l-2", "About secret", "recorded", true]]);
  const w = await a.acts.propose("l-1", by), d = await a.done(w.id); assert.equal(d.state, "done", d.reason); await term(b, "propose", "--learning", "l-1"); await same(a, b); assert.equal((await a.acts.learnings()).find((x) => x.id === "l-1")!.status, "accepted"); await no(() => a.acts.propose("l-1", by), 409, /already/); await no(() => a.acts.propose("l-9", by), 404, /no such/);
  const n = a.sent.length, s = await a.done((await a.acts.propose("l-2", by)).id); assert.equal(s.state, "failed"); assert.match(s.reason!, /restricted/); assert.equal(a.sent.length, n);
}));

const DEAD = "# Refunds\n\nIt waits while the payment is tried again. See [[lost|a map]].\n", RETRY = "# Trying again\n\nThree times.\n";
const finds: Script = (i, n) => (i.role === "keeper" ? keeper(i, n) : said({ findings: [{ page: "pages/refunds.md", kind: "unlinked", words: "tried again", to: "pages/retry.md", text: "It speaks of trying again" }, { page: "pages/retry.md", kind: "unlinked", words: "made up", to: "refunds", text: "not so" }] }));
const lay = (r: ActRig): void => { writeFileSync(join(r.wiki, "pages/refunds.md"), DEAD); writeFileSync(join(r.wiki, "pages/retry.md"), RETRY); git(r.wiki, "add", "-A"); git(r.wiki, "-c", "user.name=t", "-c", "user.email=t@x", "commit", "-qm", "laid"); };
const line = async (r: ActRig, kind: string, page: string) => (await r.acts.findings())!.find((x) => x.kind === kind && x.page?.name === page && (kind !== "link" || x.link?.what !== "index"))!; // that the index does not name a page is a finding of the kind "link" too, and of two from one moment either can be first

test("links (g13): found, shown as they would be, set by one press or in the terminal, and taken back", () => both(async (a, b) => {
  for (const r of [a, b]) { lay(r); const d = await r.done((await r.acts.lint("factory", by)).id); assert.equal(d.state, "done", d.reason); }
  const x = await line(a, "unlinked", "refunds"), all = (await a.acts.findings())!; assert.equal(all.filter((f) => f.kind === "unlinked").length, 1); // what the model made up is not there
  assert.deepEqual(x.link, { can: "ready", what: "add", before: "It waits while the payment is ", words: "tried again", after: ".", shown: "tried again", digest: x.link!.digest, to: { name: "retry", title: "Trying again" } });
  assert.deepEqual((({ can, remove, words }) => [can, remove, words])((await line(a, "link", "refunds")).link!), ["choose", true, "a map"]);
  await no(() => a.acts.link({ finding: x.id, digest: "0".repeat(16) }, by), 409, /has changed since you saw it/); await no(() => a.acts.link({ finding: "f-none", digest: "x" }, by), 404, /no finding/);
  const d = await a.acts.link({ finding: x.id, digest: x.link!.digest! }, by); assert.match(git(a.wiki, "log", "-1", "--format=%an %s"), /^ana link pages\/refunds\.md to pages\/retry\.md/); assert.equal(readFileSync(join(a.wiki, "pages/refunds.md"), "utf8"), DEAD.replace("tried again", "[[retry|tried again]]")); assert.ok(d.commit);
  const shown = await b.run("wiki", "findings", "--links", "--store", b.w.storeDir, "--config-dir", b.w.config, "--host-dir", b.w.host, "--vault-path", b.wiki); assert.equal(shown.code, 0, shown.stderr); assert.match(shown.stdout, /then: It waits while the payment is \[tried again\]\.  → retry/);
  const y = await line(b, "unlinked", "refunds"); await term(b, "findings", "--link", y.id); await same(a, b);
  assert.ok(!(await a.acts.findings())!.some((f) => f.id === x.id)); await no(() => a.acts.link({ finding: x.id, digest: x.link!.digest! }, by), 409, /ana has settled this finding already/);
  await a.acts.unlink(x.id, by); await term(b, "findings", "--unlink", y.id); assert.equal(readFileSync(join(a.wiki, "pages/refunds.md"), "utf8"), DEAD); await same(a, b); assert.equal((await line(a, "unlinked", "refunds")).id, `${x.id}-again`); await no(() => a.acts.unlink(x.id, by), 409, /taken back already/);
  const m = await line(a, "link", "refunds"); await a.acts.link({ finding: m.id, digest: m.link!.digest!, remove: true }, by); assert.match(readFileSync(join(a.wiki, "pages/refunds.md"), "utf8"), /See a map\.\n$/);
}, { script: finds }));

test("links (g13): all that are ready at once; one whose page has changed is left, and what a person did not want is not suggested again", () => withActs(async (r) => {
  lay(r); await r.done((await r.acts.lint("factory", by)).id); const ready = (await r.acts.findings())!.filter((x) => x.link?.can === "ready"); assert.deepEqual(ready.map((x) => x.kind).sort(), ["link", "link", "unlinked"]);
  edit(r.wiki, "pages/refunds.md", (t) => t.replace("waits", "is held")); const d = await r.acts.links(ready.map((x) => `${x.id} ${x.link!.digest}`), by); assert.equal(d.done.length, 2); assert.deepEqual(d.left.map((x) => [x.page, x.why]), [["Refunds", "the page has changed since you saw it"]]);
  const index = readFileSync(join(r.wiki, "index.md"), "utf8"); assert.match(index, /\[\[refunds\]\]: Refunds/); assert.match(index, /\[\[retry\]\]: Trying again/);
  const x = await line(r, "unlinked", "refunds"); await r.acts.settle(x.id, by); await r.done((await r.acts.lint("factory", by)).id); assert.equal((await r.acts.findings())!.filter((f) => f.kind === "unlinked").length, 0); await no(() => r.acts.links([], by), 400, /name the links/);
}, { script: finds }));
