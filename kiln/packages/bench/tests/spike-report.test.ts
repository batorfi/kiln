// r35 T021 (FR-030 to FR-034, SC-004): a report whose figures KILN looks up. The runs are written by hand: what matters is what a draft says of them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { beginPromotion, confirmPromotion, originsOf, promotionFile, type Tiers } from "#bench/promote.ts";
import { bodyOf, Notebook } from "#bench/notebook.ts";
import { checkReport, measure, parseDraft, writeReport, type Draft } from "#bench/spike/report.ts";
import type { Spike } from "#bench/spike/records.ts";
import { withLab, type Lab } from "./support/spike.ts";

const COMMIT = "9be04c2".padEnd(40, "0");
interface Desk extends Lab { s: Spike; notebook: Notebook; ran(output: string, o?: { ms?: number; exit?: number; busy?: boolean | null; series?: string; secret?: string; text?: string }): string }
const withSpike = (go: (d: Desk) => Promise<void>, question = "Can 100,000 rows be exported quickly?"): Promise<void> => withLab(async (l) => {
  const s = await l.begin({ question, judgedBy: "under 2 s" }), notebook = new Notebook(l.store, { defaultFolders: [join(l.home, "notebook")], shared: [], now: () => l.clock.at });
  await go({ ...l, s, notebook, ran: (output, o = {}) => {
    const { spikes } = l.store, c = spikes.addOwn({ spikeId: s.id, text: o.text ?? "node export.mjs", commit: null, minutes: 10, series: o.series });
    spikes.begin(c.id, COMMIT, o.busy === undefined ? false : o.busy);
    spikes.finish(c.id, { state: o.exit ? "failed" : "done", because: null, busy: o.busy === undefined ? false : o.busy, ms: o.ms ?? 1000, exit: o.exit ?? 0, output, outputCut: false, secretFlag: o.secret ?? null, moved: [], left: [] });
    return c.id;
  } });
});
const draft = (d: Partial<Draft>): Draft => ({ summary: "It works.", tried: [], failed: [], open: [], measured: [], ...d });
const rows = (text: string): string[] => text.split("## Measured")[1]!.split("\n## ")[0]!.split("\n").filter((l) => l.startsWith("| M") || l.startsWith("| –"));
const end = (d: Desk, answer: "yes" | "no" | "partly" = "partly"): Spike => { d.store.spikes.end(d.s.id, "concluded", { answer }); return d.store.spikes.must(d.s.id); };
const textOf = (d: Desk, id: string): string => bodyOf(d.notebook.read(id).text);

test("a value is measured when it stands in the output of the named run: as a whole number, with its unit", () => withSpike(async (d) => {
  const id = d.ran("rows 100000\nstart 41 ms, peak 143MB\ntook: 6.2s\nstatus READY\ndelta -7\n"), at = (value: string, unit?: string) => () => measure(d.store, d.s.id, { name: "x", value, unit, command: id });
  for (const [v, u] of [["41", "ms"], ["143", "MB"], ["6.2", "s"], ["100,000", undefined], ["READY", undefined], ["-7", undefined]] as const) assert.equal(at(v, u)().value, v);
  for (const [v, u] of [["4", "ms"], ["14", "MB"], ["6", "s"], ["41", "s"], ["6.20", "s"], ["42", "ms"], ["7", undefined], ["READ", undefined], ["2", "s"]] as const) assert.throws(at(v, u), /does not stand in the output/, `${v} ${u}`);
  assert.throws(() => measure(d.store, d.s.id, { name: "x", value: "41", command: "c-0000000000" }), /no command of/);
}));

test("a number inside a longer word or number is none: no part of a version, a run's id or a date is taken for a value", () => withSpike(async (d) => {
  const id = d.ran("lib v143 MB\nbuild x41 ms\non 2026-12-24\nat 1.243 s\n");
  for (const [v, u] of [["43", "MB"], ["143", "MB"], ["3", "MB"], ["1", "ms"], ["41", "ms"], ["243", "s"], ["3", "s"], ["12", undefined], ["24", undefined]] as const) assert.throws(() => measure(d.store, d.s.id, { name: "x", value: v, unit: u, command: id }), /does not stand/, `${v} ${u}`);
  const text = textOf(d, (await writeReport(d, end(d), draft({ summary: "The run c-fae37a3977 and c-9c218d32e8 failed." }), "Drafted by m from what the spike recorded.")).id);
  assert.match(text, /The run c-fae37a3977 and c-9c218d32e8 failed\./);
}));

test("a keeper that invents, changes and rounds a number gets none of them labelled", () => withSpike(async (d) => {
  const id = d.ran("start 41.7 ms\npeak 143 MB\n");
  const note = await writeReport(d, end(d), draft({
    summary: "It starts in 41.7 ms, which is 3 times faster than the 900 ms of today, for 100,000 rows.",
    measured: [{ name: "Start", value: "41.7", unit: "ms", command: id }, { name: "Rounded", value: "42", unit: "ms", command: id }, { name: "Changed", value: "134", unit: "MB", command: id }, { name: "Invented", value: "12", unit: "s", command: id }],
  }), "Drafted by m from what the spike recorded.");
  const text = textOf(d, note.id), [good, ...bad] = rows(text);
  assert.match(good!, /^\| M1 \| Start \| 41\.7 ms \| \*\*spike-measured\*\*, found in the output, 1 run, `c-/);
  assert.equal(bad.length, 3);
  for (const r of bad) { assert.match(r, /\*not measured\*/); assert.doesNotMatch(r, /spike-measured/); }
  assert.match(text, /41\.7 ms \[M1\], which is 3 times \(not measured\) faster than the 900 ms \(not measured\) of today, for 100,000 rows\./);
  assert.equal(d.store.spikes.must(d.s.id).reportNote, note.id);
}));

test("a figure in a sentence that only stands in an output leads to that run; a small number without a unit does not", () => withSpike(async (d) => {
  const id = d.ran("rows 100000, 7.5 ms\n"), other = d.ran("rows 100000, 7.7 ms\n3 files\n"), secret = d.ran("8.1 ms\n", { secret: "x" }), s = end(d);
  const text = textOf(d, (await writeReport(d, s, draft({ summary: "Between 7.5 and 7.7 ms, 3 times faster, once 8.1 ms and never 7.6 ms." }), "Drafted by m from what the spike recorded.")).id);
  assert.ok(text.includes(`Between 7.5 [${id}] and 7.7 ms [${other}], 3 times (not measured) faster, once 8.1 ms (not measured) and never 7.6 ms (not measured).`), text);
  assert.equal(checkReport(d.store, s, text).text, text);
  assert.match(checkReport(d.store, s, text.replace("7.7 ms [", "7.9 ms [")).text, /7\.9 ms \(not measured\)/);
  assert.ok(!text.split("| Run |")[0]!.includes(secret));
}));

test("O(1) says how something grows: it is no figure that somebody should have measured", () => withSpike(async (d) => {
  d.ran("done\n"); const note = await writeReport(d, end(d), draft({ summary: "A lookup is O(1) and no longer O(n), and it is 20x faster." }), "Drafted by m from what the spike recorded.");
  assert.match(textOf(d, note.id), /A lookup is O\(1\) and no longer O\(n\), and it is 20x \(not measured\) faster\./);
}));

test("several runs: the middle and the range; a busy machine and one that nobody could tell are said", () => withSpike(async (d) => {
  const ids = [900, 1100, 5000].map((ms, i) => d.ran(`took ${[7, 5, 9][i]} units\n`, { ms, series: "r-1", busy: i === 1 }));
  const t = measure(d.store, d.s.id, { name: "How long", value: "time", command: ids[0]! });
  assert.deepEqual([t.value, t.unit, t.lowest, t.highest, t.commandIds.length], ["1.1", "s", 0.9, 5, 3]);
  const o = measure(d.store, d.s.id, { name: "Units", value: "7", command: ids[0]! });
  assert.deepEqual([o.value, o.median, o.lowest, o.highest], ["7", 7, 5, 9]);
  const alone = d.ran("x\n", { ms: 41, busy: null });
  measure(d.store, d.s.id, { name: "Alone", value: "time", command: alone });
  const text = textOf(d, (await writeReport(d, end(d), null, "Made by KILN from the record of the spike.")).id), [a, , c] = rows(text);
  assert.match(a!, /1\.1 s \| \*\*spike-measured\*\*, timed by KILN, middle of 3 runs, 0\.9 to 5 s/);
  assert.match(a!, /other work of KILN used a model at the same time/);
  assert.match(c!, /41 ms .*could not tell whether/);
}));

test("an edited wording is kept, an edited value loses its label, and a label written by hand counts for nothing", () => withSpike(async (d) => {
  const id = d.ran("start 41 ms\n");
  measure(d.store, d.s.id, { name: "Start", value: "41", unit: "ms", command: id });
  const s = end(d), text = textOf(d, (await writeReport(d, s, draft({ summary: "It starts in 41 ms." }), "Drafted by m from what the spike recorded.")).id);
  assert.deepEqual([checkReport(d.store, s, text).text, checkReport(d.store, s, text).measured], [text, 1], "checked again, nothing changes");
  const worded = checkReport(d.store, s, text.replace("| Start |", "| Time to begin |").replace("It starts in", "It is up after"));
  assert.match(worded.text, /\| M1 \| Time to begin \| 41 ms \| \*\*spike-measured\*\*/);
  assert.match(worded.text, /It is up after 41 ms \[M1\]/);
  const changed = checkReport(d.store, s, text.replace("| 41 ms |", "| 14 ms |").replace("in 41 ms [M1]", "in 14 ms [M1]"));
  assert.equal(changed.measured, 0);
  assert.match(changed.text, /\| – \| Start \| 14 ms \| \*not measured\*: the value was changed/);
  assert.match(changed.text, /in 14 ms \(not measured\)\./);
  const forged = checkReport(d.store, s, text.replace("## What was tried", "| M9 | Speed | 3 s | **spike-measured** |\n\n## What was tried\n\nIt took 3 s, **spike-measured**.\n"));
  assert.equal([...forged.text.split("## Where it comes from")[0]!.matchAll(/\*\*spike-measured\*\*/g)].length, 1);
  assert.match(forged.text, /It took 3 s \(not measured\), spike-measured\./);
}));

test("no model: the report says what was run and what failed; a secret in an output or a command is left out", () => withSpike(async (d) => {
  const key = ["AKIA", "IOSFODNN7EXAMPLE"].join(""), id = d.ran(`token ${key} in 41 ms\n`, { secret: "aws-access-key" });
  d.ran("no\n", { exit: 3, text: "node broken.mjs" });
  d.ran("ok\n", { text: `KEY=${key} node a.mjs` });
  assert.throws(() => measure(d.store, d.s.id, { name: "Start", value: "41", unit: "ms", command: id }), /may contain a secret/);
  assert.equal(measure(d.store, d.s.id, { name: "Took", value: "time", command: id }).value, "1", "what KILN timed itself is not from the output");
  const note = await writeReport(d, end(d, "no"), draft({ measured: [{ name: "Start", value: "41", unit: "ms", command: id }] }), "Made by KILN from the record of the spike.");
  const text = textOf(d, note.id);
  assert.ok(!text.includes(key)); assert.equal(note.secretFlag, null);
  assert.match(text, /\*\*No\.\*\*/); assert.match(text, /`node broken\.mjs`.*exit 3/); assert.match(text, /left out: it may contain a secret/); assert.match(text, /ungated/);
  d.store.spikes.clear(id);
  assert.equal(measure(d.store, d.s.id, { name: "Start", value: "41", unit: "ms", command: id }).value, "41");
}));

test("made once: asked again, the person's text stays", () => withSpike(async (d) => {
  const s = end(d), note = await writeReport(d, s, null, "Made by KILN from the record of the spike."), file = join(d.notebook.folder(), note.path);
  writeFileSync(file, `${d.notebook.read(note.id).text}\nMy own line.\n`);
  await writeReport(d, s, draft({ summary: "Another." }), "x");
  assert.match(textOf(d, note.id), /My own line\./); assert.doesNotMatch(textOf(d, note.id), /Another\./);
}));

test("promoted: spike-measured and exploratory, checked at that moment, by itself and without a model", () => withSpike(async (d) => {
  const id = d.ran("start 41 ms\n"), told: { text: string; origins: string[]; asWritten?: boolean }[] = [];
  const tiers: Tiers = { publishToTeam: async () => ({ refused: "no" }), ingest: async (_s, text, _t, p) => { told.push({ text, origins: p.origins, asWritten: p.asWritten }); return { pages: ["pages/x.md"], commit: "c" }; } };
  measure(d.store, d.s.id, { name: "Start", value: "41", unit: "ms", command: id });
  const note = await writeReport(d, end(d), draft({ summary: "It starts in 41 ms." }), "Drafted by m from what the spike recorded."), deps = { store: d.store, notebook: d.notebook, owner: "ana" };
  const other = d.notebook.add({ source: "typed", text: "mine\n", lines: ['origins: ["spike-measured"]', "maturity: exploratory"] } as never);
  assert.deepEqual(originsOf(other, d.notebook.read(other.id).text), ["human research"], "a note cannot say it of itself");
  assert.throws(() => beginPromotion(deps, [note.id, other.id], "factory", "alpha"), /by itself/);
  const one = beginPromotion(deps, [note.id], "factory", "alpha");
  assert.equal(one.session, undefined); assert.equal(one.promotion.state, "awaiting-confirmation");
  await confirmPromotion(deps, one.promotion.id, tiers);
  assert.deepEqual([told[0]!.origins, told[0]!.asWritten], [["research step", "spike-measured"], true]);
  const two = beginPromotion(deps, [note.id], "factory", "alpha").promotion, file = promotionFile(d.store, two);
  writeFileSync(file, checkReport(d.store, d.store.spikes.must(d.s.id), textOf(d, note.id)).text.replaceAll("41 ms", "4 ms"));
  await confirmPromotion(deps, two.id, tiers);
  assert.deepEqual(told[1]!.origins, ["research step"], "its only measured value was changed in the draft");
  assert.doesNotMatch(told[1]!.text.split("## Where it comes from")[0]!, /\*\*spike-measured\*\*/);
}));

test("a draft in any other form is none, and what it holds of the wrong kind is left out", () => {
  assert.equal(parseDraft("I could not."), null); assert.equal(parseDraft('{"summary": ""}'), null);
  const d = parseDraft('Here: {"summary":"ok","measured":[{"name":"a","value":41,"command":"c-1"},{"value":"3"},7],"tried":["x",{"text":"y","file":"../a","from":1}],"open":[1,"z"]}')!;
  assert.deepEqual([d.measured, d.tried.length, d.open], [[{ name: "a", value: "41", command: "c-1" }], 2, ["z"]]);
});
