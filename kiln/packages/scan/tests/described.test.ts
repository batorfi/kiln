// What KILN does with the page of a model: the sources are looked up, the terms go to the glossary, neighbours are named, and a reply without a page is asked for once more.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory } from "#durable/factory.ts";
import type { LaneApi, TurnInput } from "#durable/types.ts";
import { ensureVault, readVaultFile } from "#knowledge/vault.ts";
import { checkSources, sourcesSaid, termsIn, withoutSources, type Lines } from "#scan/described.ts";
import { scanKind } from "#scan/task.ts";
import { shownTo, usedWithin } from "#scan/workspace.ts";
import { commitAll, gitIn, put } from "./support/repo.ts";

const LINES: Lines = new Map([["src/price.ts", { shown: 40, total: 90 }], ["src/app/(shop)/page.tsx", { shown: 9, total: 9 }], ["src/a/index.ts", { shown: 5, total: 5 }], ["src/b/index.ts", { shown: 5, total: 5 }], ["Makefile", { shown: 3, total: 3 }], ["tests/price.test.ts", { shown: 0, total: 12 }]]);
const marks = (text: string): string[] => [...checkSources(text, LINES).page.matchAll(/ \[([^\]]+)\]/g)].map((m) => m[1]!);

test("a source stands when the file is there and the model was shown the lines, however it is written", () => {
  for (const s of ["(src/price.ts:12-18)", "(`src/price.ts:12–18`)", "(price.ts:3, 7-9)", "(src/app/(shop)/page.tsx:1-9)", "(Makefile:2)", "(src/price.ts:1; src/a/index.ts:5)"]) { const c = checkSources(`It adds up ${s}.`, LINES); assert.deepEqual([c.marked, c.page], [0, `It adds up ${s}.`], s); assert.ok(c.sources > 0, s); }
  assert.equal(checkSources("(src/price.ts:1; src/a/index.ts:5)", LINES).sources, 2);
});
test("a source that does not stand is marked with the reason, right after it", () => {
  assert.deepEqual(marks("(src/price.ts:80-91)"), ["no such lines"]); assert.deepEqual(marks("(src/price.ts:18-12)"), ["no such lines"]); assert.deepEqual(marks("(src/price.ts:3, 95)"), ["no such lines"]); assert.deepEqual(marks("(src/price.ts:41)"), ["the model was not shown these lines"]); assert.deepEqual(marks("(tests/price.test.ts:3)"), ["the model was not shown these lines"]);
  assert.deepEqual(marks("(src/tax.ts:3)"), ["no such file in this module"]); assert.deepEqual(marks("(tax.ts:3)"), ["no such file in this module"]); assert.deepEqual(marks("(index.ts:3)"), ["more than one file has this name"]);
  assert.equal(checkSources("A (`src/tax.ts:3`), B (src/price.ts:1).", LINES).page, "A (`src/tax.ts:3` [no such file in this module]), B (src/price.ts:1).");
});
test("a source that names only empty lines is marked, one that also names others is not", () => {
  const lines: Lines = new Map([["a.ts", { shown: 9, total: 9, empty: new Set([1, 4, 5]) }]]), of = (s: string): number => checkSources(s, lines).marked;
  assert.deepEqual([of("(a.ts:1)"), of("(a.ts:4-5)"), of("(a.ts:2, 5)"), of("(a.ts:4-6)"), of("(a.ts:2)")], [1, 1, 1, 0, 0]); assert.match(checkSources("(a.ts:1)", lines).page, /nothing stands there/);
});
test("a time, an address and what stands in code are no sources", () => {
  const page = "At 12:30 it calls http://localhost:8080/a and https://example.com:443/x, 127.0.0.1:99.\n```\nsrc/tax.ts:3\n```"; assert.deepEqual(checkSources(page, LINES), { page, sources: 0, marked: 0 });
  assert.match(sourcesSaid({ sources: 0, marked: 0 }), /names no source/); assert.match(sourcesSaid({ sources: 4, marked: 1 }), /the 4 sources that it names: 1 does not stand, and is marked/);
});
test("terms are read however the list is written, and at most eight", () => {
  assert.deepEqual(termsIn("# a\n\n## Terms\n\n- **Loan**: a book (src/a.ts:3)\n- **Fine:** money owed\n- `Due day` – when it is due\n- just words\n\n## Open questions\n\n- **Why**: not a term\n"), [{ term: "Loan", means: "a book (src/a.ts:3)" }, { term: "Fine", means: "money owed" }, { term: "Due day", means: "when it is due" }]);
  assert.equal(termsIn(`## Terms\n${Array.from({ length: 12 }, (_, i) => `- **T${i}**: x`).join("\n")}`).length, 8); assert.deepEqual(termsIn("# a\n\nNothing.\n"), []);
  assert.equal(withoutSources("It lends books (src/app/(shop)/page.tsx:1-9). It is small (really)."), "It lends books. It is small (really).");
});

test("of a large module at most ten files are shown: where it begins, then those that most of its files use, tests left out", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kd-")), names = Array.from({ length: 20 }, (_, i) => `m/f${String(i).padStart(2, "0")}.ts`), files = [...names, "m/tests/x.test.ts"];
  try {
    put(dir, Object.fromEntries(files.map((f) => [f, `${"// words of this file\n".repeat(200)}`]))); const module = { name: "m", files, entryPoints: ["m/f19.ts"], dependsOn: [] };
    const from = (file: string, ...to: string[]) => ({ file, line: 1, name: "x", files: to, folders: [] }), used = usedWithin(module, [from("m/f00.ts", "m/f18.ts"), from("m/f01.ts", "m/f18.ts", "m/f17.ts"), from("m/f01.ts", "m/f17.ts"), from("m/tests/x.test.ts", "m/f16.ts"), from("other/a.ts", "m/f15.ts")]); assert.deepEqual([...used], [["m/f18.ts", 2], ["m/f17.ts", 1]]);
    const s = await shownTo(dir, module, used), heads = [...s.text!.matchAll(/^=== (m\S+)/gm)].map((m) => m[1]); assert.deepEqual(heads, ["m/f19.ts", "m/f18.ts", "m/f17.ts", ...names.slice(0, 7)]); assert.match(s.note, /It saw 10 of the module's 21 files, 10 of them only in part/); assert.ok(s.lines.get("m/f19.ts")!.shown > 60); assert.equal(s.lines.get("m/f15.ts")!.shown, 0); assert.ok(s.text!.length < 20_000);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

async function scan(answer: (module: string, n: number, i: TurnInput) => string, run: (read: (page: string) => Promise<string>, asked: TurnInput[]) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "kd-")), repo = join(dir, "library"), vault = join(dir, "vault"), asked: TurnInput[] = [], held = new Set<number>();
  const lane = { async acquire(s: number) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s: number) { held.delete(s); }, holds: (s: number) => held.has(s) } as unknown as LaneApi;
  mkdirSync(repo); gitIn(repo, "init", "-q"); put(repo, { "src/loans/index.js": 'import { find } from "../members/index.js";\nexport const lend = (b, id) => find(id);\n', "src/members/index.js": "export const find = (id) => ({ id });\n" }); commitAll(repo, "init"); await ensureVault(vault);
  const moduleOf = (i: TurnInput): string => /module: (\S+)/.exec(i.inputs[0]!.ref)![1]!;
  const f = await openFactory({ store: join(dir, "s"), tasks: (s) => [scanKind(s)], vaultPath: vault, lane, workers: { async runTurn(i) { asked.push(i); const m = moduleOf(i); return { kind: "done", result: { label: i.role!, results: [answer(m, asked.filter((a) => moduleOf(a) === m).length, i)] } }; } } });
  try {
    await f.ready; const t = await f.tasks.create("k", "kiln.scan", { repoPath: repo, vaultPath: vault, model: "fake:1" }, { kind: "factory" }); if (t.status === "refused") throw new Error(t.reason);
    for (let i = 0; ; i++) { const now = (await f.tasks.list()).find((x) => x.id === t.id)!; if (now.status === "terminal") { assert.equal(now.outcome!.status, "completed", JSON.stringify(now.outcome)); break; } assert.ok(i < 2000); await new Promise((r) => setTimeout(r, 10)); }
    await run(async (p) => (await readVaultFile(vault, `pages/codebase/${p}.md`)) ?? "", asked);
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const said = (i: TurnInput): string => i.inputs.map((x) => x.ref).join("\n");
const page = (m: string): string => { const file = `src/${m.split("-").at(-1)}/index.js`; return `# ${m}\n\nKeeps track of the ${m} for the desk of the library (${file}:1).\n\n## What it does\n\nIt looks (${file}:1), and more (${file}:99).\n\n## Terms\n\n- **Member**: a person of ${m} (${file}:1)\n\n## Open questions\n\n${[1, 2, 3, 4].map((n) => `- Why ${n} of ${m}?`).join("\n")}\n`; };

test("a scan marks what does not stand, fills the glossary, keeps three questions, and shows the opening without its source", () => scan((m) => page(m), async (read, asked) => {
  assert.equal(asked.length, 2); const names = asked.map((i) => /module: (\S+)/.exec(said(i))![1]!), loans = names.find((n) => /loans/.test(n))!, members = names.find((n) => /members/.test(n))!;
  const p = await read(`modules/${loans}`); assert.match(p, /index\.js:99 \[no such lines\]\)/); assert.match(p, /\*A model wrote this description\. It saw 1 of the module's 1 files\. KILN looked up the 4 sources that it names: 1 does not stand, and is marked\. Whether they support the text was not checked\.\*/);
  const g = await read("Glossary"); assert.match(g, new RegExp(`- \\*\\*Member\\*\\*: a person of ${loans} \\(.*\\(\\[\\[modules/${loans}\\]\\]\\)\n- \\*\\*Member\\*\\*: a person of ${members}`)); assert.ok(!g.includes("No terms listed"));
  const q = await read("Open questions"); assert.match(q, /Why 3 of/); assert.ok(!q.includes("Why 4 of"));
  const start = await read("Start here"); assert.match(start, new RegExp(`Keeps track of the ${loans} for the desk of the library\\. \\|`));
}));
test("a reply without a page is asked for once more, with the reason, and never a third time", () => scan((m, n) => (/loans/.test(m) && n === 2 ? page(m) : '{"ok": true}'), async (read, asked) => {
  const of = (re: RegExp): TurnInput[] => asked.filter((i) => re.test(/module: (\S+)/.exec(said(i))![1]!)); assert.deepEqual([of(/loans/).length, of(/members/).length], [2, 2]);
  assert.ok(!said(of(/loans/)[0]!).includes("held no page")); assert.match(said(of(/loans/)[1]!), /Your last reply held no page/); assert.match(said(of(/loans/)[1]!), /export const lend/);
  assert.match(await read("Start here"), /Keeps track of the/); assert.match(await read("Scan report " + new Date().toISOString().slice(0, 10)), /Not understood: \S*members/);
}));
