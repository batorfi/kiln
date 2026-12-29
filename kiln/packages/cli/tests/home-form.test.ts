// r32 T013 (FR-021, FR-025, SC-004): the form of a workshop is changed with a copy first, an older KILN does not touch a newer form, and the way back loses nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { copyBytes, NotThisForm, openHome, readHome, planBack, keepInHome } from "../src/home-form.ts";

const FILES = { "workshop.yaml": "name: Tea\n", "agents/worker.md": "work\n", "host/workshop.sqlite": "db", "host/events.jsonl": "{}\n", "host/courses/a.txt": "a step", "factories/tea/store/factory.sqlite": "one", "factories/tea/wiki/.git/HEAD": "x", "factories/tea/wiki/page.md": "page", "factories/tea/features/f/.git": "x", "factories/tea/features/f/a.ts": "code", "notebook/mine.md": "note" };
const put = (home: string, files: Record<string, string>): void => { for (const [f, t] of Object.entries(files)) { mkdirSync(join(home, f, ".."), { recursive: true }); writeFileSync(join(home, f), t); } }, text = (home: string, f: string): string => readFileSync(join(home, f), "utf8");
const all = (home: string, without = /^(kiln\.json|before|aside)/): Record<string, string> => Object.fromEntries(readdirSync(home, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(home.length + 1)).filter((f) => !without.test(f)).sort().map((f) => [f, text(home, f)]));
async function home(run: (h: string) => Promise<void>): Promise<void> { const h = mkdtempSync(join(tmpdir(), "k32h-")); try { put(h, FILES); await run(h); } finally { rmSync(h, { recursive: true, force: true }); } }
const two = (h: string): void => { writeFileSync(join(h, "factories/tea/store/factory.sqlite"), `two of ${text(h, "factories/tea/store/factory.sqlite")}`); }, old = { version: "1.0.0", form: 1, steps: {}, others: () => [] }, newer = { version: "1.1.0", form: 2, steps: { 1: two }, others: () => [] as string[] };

test("the same form: only which version wrote last is kept, and an empty account stays empty", () => home(async (h) => {
  assert.equal(readHome(h)!.form, 1, "without the file it is the first form"); assert.deepEqual(await openHome({ home: h, ...old }), { did: "nothing" }); assert.deepEqual(readHome(h), { form: 1, wroteLast: "1.0.0", look: "never", lookedAt: null, newest: null }); assert.deepEqual(all(h), all(h)); assert.equal(existsSync(join(h, "before")), false);
  assert.deepEqual(await openHome({ home: join(h, "none"), ...old }), { did: "nothing" }); assert.equal(existsSync(join(h, "none")), false);
}));
test("a newer form: first a copy of databases, settings and log, then the step; what git keeps and the notes are not copied", () => home(async (h) => {
  await openHome({ home: h, ...old }); const bytes = copyBytes(h), r = await openHome({ home: h, ...newer }); assert.equal(r.did, "changed"); assert.equal(r.bytes, bytes); assert.equal(text(h, "factories/tea/store/factory.sqlite"), "two of one"); assert.equal(readHome(h)!.form, 2);
  assert.deepEqual(all(r.copy!, /^$/), { "agents/worker.md": "work\n", "factories/tea/store/factory.sqlite": "one", "host/events.jsonl": "{}\n", "host/workshop.sqlite": "db", "workshop.yaml": "name: Tea\n" }); await openHome({ home: h, ...newer }); assert.equal(text(h, "factories/tea/store/factory.sqlite"), "two of one", "only once"); assert.equal(readdirSync(join(h, "before")).length, 1);
}));
test("an older KILN touches nothing of a form that it does not know, and says what to do", () => home(async (h) => {
  await openHome({ home: h, ...newer }); const was = all(h, /^$/); await assert.rejects(openHome({ home: h, ...old }), (e: Error) => e instanceof NotThisForm && /KILN 1\.1\.0 wrote this workshop, in a form that 1\.0\.0 does not know\. Nothing was touched\. Take the newer one: kiln update/.test(e.message)); assert.deepEqual(all(h, /^$/), was);
  writeFileSync(join(h, "kiln.json"), "{"); await assert.rejects(openHome({ home: h, ...newer }), NotThisForm); assert.equal(readFileSync(join(h, "kiln.json"), "utf8"), "{");
}));
test("the way back: the copy takes its place, what was made since lies aside, and what git and the person keep is as it was", () => home(async (h) => {
  await openHome({ home: h, ...old }); await keepInHome(h, { look: "weekly" }); await openHome({ home: h, ...newer }); put(h, { "factories/tea/store/factory.sqlite": "decided since", "factories/new/store/factory.sqlite": "a new one", "notebook/mine.md": "a later note", "factories/tea/wiki/page.md": "a later page" });
  const { aside } = await planBack(h); assert.equal(text(h, "factories/tea/store/factory.sqlite"), "decided since", "nothing yet"); await openHome({ home: h, ...old }); assert.deepEqual(all(h), { ...FILES, "notebook/mine.md": "a later note", "factories/tea/wiki/page.md": "a later page" }); assert.equal(text(aside, "factories/tea/store/factory.sqlite"), "decided since"); assert.equal(text(aside, "factories/new/store/factory.sqlite"), "a new one");
  assert.deepEqual(readHome(h), { form: 1, wroteLast: "1.0.0", look: "weekly", lookedAt: null, newest: null }); await openHome({ home: h, ...old }); await assert.rejects(planBack(h), /no copy of this workshop from before/); assert.equal(readdirSync(join(h, "before")).length, 1, "the copy stays");
}));
test("broken off in the step, it begins again from the copy; broken off on the way back, also the older KILN finishes it", () => home(async (h) => {
  await openHome({ home: h, ...old }); await assert.rejects(openHome({ home: h, ...newer, steps: { 1: (x) => { writeFileSync(join(x, "factories/tea/store/factory.sqlite"), "half"); throw new Error("no power"); } } }), /no power/); assert.equal(readHome(h)!.form, 1);
  await openHome({ home: h, ...newer }); assert.equal(text(h, "factories/tea/store/factory.sqlite"), "two of one"); const good = all(h);
  const kept = readHome(h)!.kept!.folder; put(h, { "factories/tea/store/factory.sqlite": "since" }); const aside = join(h, "aside", "x"), units = ["agents", "factories/tea/store", "host/events.jsonl", "host/workshop.sqlite", "workshop.yaml"]; writeFileSync(join(h, ".under-way.json"), JSON.stringify({ does: "back", folder: kept, aside, units, form: 1, version: "1.0.0" })); mkdirSync(join(aside, "factories/tea"), { recursive: true }); cpSync(join(h, "factories/tea/store"), join(aside, "factories/tea/store"), { recursive: true }); rmSync(join(h, "factories/tea/store"), { recursive: true });
  await openHome({ home: h, ...old }); assert.deepEqual(all(h), FILES); assert.equal(text(aside, "factories/tea/store/factory.sqlite"), "since"); assert.equal(existsSync(join(h, ".under-way.json")), false); await openHome({ home: h, ...newer }); assert.deepEqual(all(h), good);
}));
test("the form is not changed while another version still uses the folder, and never by two at once", () => home(async (h) => {
  const was = all(h); await assert.rejects(openHome({ home: h, ...newer, others: () => ["1.0.0"], waitMs: 300 }), /KILN 1\.0\.0 still runs with this workshop\. End it first/); assert.deepEqual(all(h), was); let n = 0; const slow = { ...newer, steps: { 1: async (x: string) => { n++; await new Promise((y) => setTimeout(y, 200)); two(x); } } };
  await Promise.all([1, 2, 3].map(() => openHome({ home: h, ...slow }))); assert.equal(n, 1); assert.equal(text(h, "factories/tea/store/factory.sqlite"), "two of one");
}));
test("twelve commands at the same moment: each one goes on, the form is right, and nothing half is left", () => home(async (h) => {
  const src = new URL("../src/home-form.ts", import.meta.url).href, once = (n: number) => new Promise<void>((yes, no) => execFile(process.execPath, ["--input-type=module", "-e", `const { openHome, keepInHome } = await import(${JSON.stringify(src)}); const { writeFileSync } = await import("node:fs"); await openHome({ home: ${JSON.stringify(h)}, version: "1.1.0", form: 2, steps: { 1: (x) => writeFileSync(x + "/factories/tea/store/factory.sqlite", "two of one") }, others: () => [] }); await keepInHome(${JSON.stringify(h)}, { lookedAt: ${n} });`], (e, _o, err) => (e ? no(new Error(err)) : yes())));
  await openHome({ home: h, ...old }); await Promise.all(Array.from({ length: 12 }, (_, i) => once(i + 1))); const x = readHome(h)!; assert.equal(x.form, 2); assert.equal(x.wroteLast, "1.1.0"); assert.ok(x.kept); assert.equal(readdirSync(join(h, "before")).length, 1); assert.deepEqual(readdirSync(h).filter((f) => /new|changing|under-way/.test(f)), []);
}));
