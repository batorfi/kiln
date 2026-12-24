// r56 T054 (FR-067 to FR-071, SC-014): a page a person writes or corrects: their words, KILN's labels, one commit, and nothing of anybody else overwritten.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import { digestOfPage } from "#knowledge/file-answer.ts";
import { pageSource, savePage, type NotSaved, type Saved } from "#knowledge/edit-page.ts";
import { commit, git, page, put, withVaults, type Vaults } from "./support/vaults.ts";

interface Rig { v: Vaults; f: Factory; save(name: string, text: string, digest?: string, by?: string): Promise<Saved | NotSaved>; open(name: string): Promise<{ path: string; text: string; digest: string }>; edits(): Promise<{ actor: string; data: Record<string, unknown> }[]> }
const rig = (run: (r: Rig) => Promise<void>): Promise<void> => withVaults(async (v) => {
  const store = join(v.dir, "store"), f = await openFactory({ store });
  try {
    await f.ready;
    await run({ v, f, save: (name, text, digest, by = "human@ana") => savePage(f, v.factory, "factory", { name, text, digest }, by), open: async (name) => { const s = await pageSource(v.factory, "factory", name); assert.ok(!("code" in s), JSON.stringify(s)); return s; }, edits: async () => (await withReader(store, (r) => collect(readRecord(fromReader(r))))).filter((e) => e.type === "wiki.page-edited") as never });
  } finally { await f.close(); }
});
const ok = (r: Saved | NotSaved): Saved => { assert.ok(!("code" in r), JSON.stringify(r)); return r; };
const no = (r: Saved | NotSaved, code: string, why: RegExp): NotSaved => { assert.ok("code" in r, JSON.stringify(r)); assert.equal(r.code, code, r.why); assert.match(r.why, why); return r; };
const read = (v: Vaults, p: string): string => readFileSync(join(v.factory, p), "utf8"), last = (v: Vaults): string[] => git(v.factory, ["show", "--name-only", "--format=%an <%ae>|%s", "HEAD"]).trim().split("\n").filter((l) => l !== "");

test("a new page: their words, labelled as theirs, in one commit under their name", () => rig(async ({ v, save, edits }) => {
  const text = "# Backoff\n\nWe wait twice as long each time.\n", s = ok(await save("backoff", text)); assert.equal(s.page, "pages/backoff.md");
  const now = read(v, s.page); assert.ok(now.endsWith(text), now); assert.match(now, /^origins: \["human research"\]$/m); assert.match(now, /^maturity: exploratory$/m); assert.match(now, /^written-by: "human@ana"$/m); assert.equal(s.digest, digestOfPage(now));
  const l = last(v); assert.match(l[0], /^ana <human@ana>\|/); assert.deepEqual(l.slice(1), ["pages/backoff.md"]); assert.equal(s.commit, git(v.factory, ["rev-parse", "HEAD"]).trim());
  const e = (await edits()).filter((x) => JSON.stringify(x.data).includes("backoff")); assert.equal(e.length, 1); assert.ok(JSON.stringify(e[0]).includes("human@ana"));
}));

test("what waits on disk, staged or not, is neither saved with it nor lost", () => rig(async ({ v, save, open }) => {
  put(v.factory, { "pages/note-2.md": "# Mine, not finished\n", "pages/half.md": "# Half\n" }); git(v.factory, ["add", "pages/half.md"]);
  const s = await open("note-1"); ok(await save("note-1", s.text.replace("Plain text", "Better text"), s.digest)); assert.deepEqual(last(v).slice(1), ["pages/note-1.md"]);
  assert.equal(read(v, "pages/note-2.md"), "# Mine, not finished\n"); assert.deepEqual(git(v.factory, ["status", "--porcelain"]).split("\n").filter((l) => l !== "").sort(), [" M pages/note-2.md", "A  pages/half.md"]);
  const w = await open("note-2"); no(await save("note-2", "# x\n\ny\n", w.digest), "refused", /not committed/); assert.equal(read(v, "pages/note-2.md"), "# Mine, not finished\n");
}));

test("a model's page that a person changed says both, and is not validated any more", () => rig(async ({ v, save, open }) => {
  put(v.factory, { "pages/checked.md": "---\norigins: [research step]\nmaturity: validated\nchecked-against: src/calm.ts\nsources: [source-1]\n---\n# Checked\n\nOld.\n" }); commit(v.factory);
  const s = await open("checked"); ok(await save("checked", s.text.replace("Old.", "New."), s.digest, "human@ben")); const now = read(v, "pages/checked.md");
  assert.match(now, /^origins: \["human research", ?"research step"\]$/m); assert.match(now, /^maturity: exploratory$/m); assert.match(now, /^changed-by: "human@ben"$/m); assert.match(now, /^sources: \[source-1\]$/m); assert.doesNotMatch(now, /written-by|validated/); assert.ok(now.endsWith("# Checked\n\nNew.\n"));
  const t = await open("checked"); ok(await save("checked", t.text.replace("maturity: exploratory", "maturity: decided").replace("New.", "Newer."), t.digest)); assert.match(read(v, "pages/checked.md"), /^maturity: exploratory$/m); assert.equal(read(v, "pages/checked.md").match(/^changed-by:/gm)!.length, 1); // the labels are KILN's, whatever the text says
}));

test("changed elsewhere since: the present text is given back, and nothing is overwritten", () => rig(async ({ v, save, open }) => {
  const s = await open("retention"), other = page("Data retention", "48 months."); put(v.factory, { "pages/retention.md": other }); commit(v.factory);
  const r = no(await save("retention", s.text.replace("36", "12"), s.digest), "changed", /changed meanwhile/); assert.deepEqual(r.now, { text: other, digest: digestOfPage(other) }); assert.equal(read(v, "pages/retention.md"), other);
  const t = await open("retention"), both = await Promise.all([save("retention", t.text.replace("48", "1"), t.digest), save("retention", t.text.replace("48", "2"), t.digest)]); assert.equal(both.filter((x) => "code" in x && x.code === "changed").length, 1); assert.equal(both.filter((x) => !("code" in x)).length, 1);
  no(await save("retention", (await open("retention")).text, (await open("retention")).digest), "refused", /nothing was changed/);
}));

test("what is not changed here says where it is, and stays as it is", () => rig(async ({ v, f, save }) => {
  put(v.factory, { "pages/concept/docs/lease.md": page("Lease", "x") }); commit(v.factory); const head = git(v.factory, ["rev-parse", "HEAD"]);
  for (const [name, why] of [["lease", /Concepts screen/], ["raw/source-1.md", /source/], ["index.md", /KILN keeps/], ["log.md", /KILN keeps/], ["workshop/pages/retry-policy.md", /copy/]] as const) { const s = await pageSource(v.factory, "factory", name); assert.ok("code" in s, name); if (s.code !== "not-found") assert.match(s.why, why, name); assert.ok("code" in (await save(name, "# x\n\ny\n", "0")), name); }
  assert.ok("code" in (await pageSource(v.team, "team", "retry-policy"))); for (const name of ["../out", "concept/new", "a/../../b", "/etc/x", "index", "note-1", "source-1", "", ".git/x", "CON:"]) assert.ok("code" in (await save(name, "# x\n\ny\n")), name);
  no(await save("note-1", "# x\n\ny\n"), "taken", /there is a page/); assert.equal(git(v.factory, ["rev-parse", "HEAD"]), head); assert.ok(!existsSync(join(v.dir, "out.md"))); void f;
}));

test("a link in place of a file or of the folder is never written through", () => rig(async ({ v, save }) => {
  const outside = join(v.dir, "outside.md"); writeFileSync(outside, "# Outside\n\nx\n"); symlinkSync(outside, join(v.factory, "pages/linked.md")); commit(v.factory);
  assert.ok("code" in (await save("linked", "# x\n\ny\n", digestOfPage("# Outside\n\nx\n")))); assert.ok("code" in (await save("linked", "# x\n\ny\n"))); assert.equal(readFileSync(outside, "utf8"), "# Outside\n\nx\n");
  const away = join(v.dir, "away"); renameSync(join(v.factory, "pages"), away); symlinkSync(away, join(v.factory, "pages")); assert.ok("code" in (await save("fresh", "# x\n\ny\n"))); assert.ok(!existsSync(join(away, "fresh.md"))); const there = readFileSync(join(away, "note-1.md"), "utf8"); assert.ok("code" in (await pageSource(v.factory, "factory", "note-1"))); assert.ok("code" in (await save("note-1", "# x\n\ny\n", digestOfPage(there)))); assert.equal(readFileSync(join(away, "note-1.md"), "utf8"), there);
}));

test("a secret, broken properties, no words and too many are refused, and line ends are made one", () => rig(async ({ v, save }) => {
  const key = ["sk", "live", "4f9aB2cD8eF1gH6jK3mN7pQ5rS0tU"].join("-"), s = no(await save("k", `# K\n\napi_key: ${key}\n`), "secret", /line 3/); assert.equal(s.line, 3); assert.ok(!s.why.includes(key));
  no(await save("k", "---\norigins: [x\n---\n# K\n\nx\n"), "refused", /./); no(await save("k", "---\na: b\n---\n\n"), "refused", /empty/); no(await save("k", "x".repeat(1024 * 1024 + 1)), "too-large", /1 MB/); assert.ok(!existsSync(join(v.factory, "pages/k.md")));
  ok(await save("k", "\uFEFF# K\r\n\r\nx\r\n")); assert.ok(read(v, "pages/k.md").endsWith("---\n# K\n\nx\n"));
}));
