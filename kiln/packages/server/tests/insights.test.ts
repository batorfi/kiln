// r36 T014 to T017, T021 (SC-002, SC-003): every number against cases that were counted by hand, in the form that their count allows, and each number leads to exactly its cases.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { formOf, groupOf, middleOf, someone, type Case } from "#server/insight/form.ts";
import { Insights, type Of } from "#server/insight/insights.ts";
import type { Measure } from "#server/insight/measures.ts";
import { ME, min, Story, T0, write } from "./support/made-record.ts";

const BEN = "human@ben", DAY = 1440, c = (value: number, hit = false): Case => ({ factory: "f", factoryName: "f", feature: "x", name: "x", at: value, seq: 1, what: "w", value, hit });
type Room = { host: string; now: number; add(id: string, ...s: Story[]): Promise<Of>; more(id: string, ...s: Story[]): Promise<void>; ask(o: { id: string; at: number; feature: string; unit?: number; role?: string; model?: string; usd?: number; left?: boolean }): void; i: Insights; m(id: string, q?: object): Promise<Measure>; list: Of[] };
async function room(run: (r: Room) => Promise<void>, days = 60): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k36-ins-")), host = join(dir, "host"), list: Of[] = [], now = T0 + days * DAY * min; mkdirSync(host); const i = new Insights({ hostDir: host, me: () => ME, factories: () => list, now: () => now });
  try {
    await run({ host, now, list, i, more: (id, ...s) => write(join(dir, id), ...s), add: async (id, ...s) => { const f = { id, own: id, name: id, store: join(dir, id), running: true }; await write(f.store, ...s); list.push(f); return f; },
      ask: (o) => appendFileSync(join(host, "events.jsonl"), `${JSON.stringify({ seq: 1, type: "model.request-settled", subject: `factory:${o.id}`, time: new Date(T0 + o.at * min).toISOString(), actor: "system", data: { role: o.role ?? "code-reviewer", servedModel: o.model ?? "small", locality: o.left ? "remote" : "local", factory: o.id, row: o.feature, ...(o.unit === undefined ? {} : { unit: o.unit, ms: 1000 }), tokens: { input: 5, output: 7 }, costUsd: o.usd ?? 0 } })}\n`),
      m: async (id, q = {}) => (await i.all(q)).measures.find((x) => x.id === id)! });
  } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
/** One merged feature that waited `wait` minutes at Code review, sent back once where it says so. */
function feature(n: number, wait = 10, back = false): Story { const s = new Story(`f${n}`), at = n * 100; s.gate(at, at + 1, "gate0").admit(at + 1, { "2a-experience": n % 2 === 0 }); if (back) s.gate(at + 1, at + 1 + wait, "6-review", "revise").back(at + 1 + wait, "6-review", "@build", ["6-review"], "revise"); else s.gate(at + 1, at + 1 + wait, "6-review"); if (back) s.gate(at + 50, at + 60, "6-review"); return s.put(at + 70, "walk.completed", { approved: [] }); }
const of = (m: Measure, key: string): any => m.groups.find((g) => g.key === key);

test("0, 4, 5, 19 and 20 cases: each number has the form that its count allows, and below five no number at all", () => {
  for (const [n, form] of [[0, "list"], [4, "list"], [5, "rate"], [19, "rate"], [20, "full"]] as const) {
    assert.equal(formOf(n), form); const cases = Array.from({ length: n }, (_x, i) => c(i + 1, i < 2)), v = groupOf("value", "k", "K", cases) as any, s = groupOf("share", "k", "K", cases) as any; assert.equal(v.cases, n);
    if (form === "list") { assert.deepEqual([Object.keys(v).sort(), Object.keys(s).sort()], [["cases", "form", "key", "list", "name"], ["cases", "form", "key", "list", "name"]]); assert.equal(v.list.length, n); } else { assert.equal(v.middle, (n + 1) / 2); assert.deepEqual([s.hits, s.percent], [2, Math.round(200 / n)]); assert.ok(!("list" in v)); }
  }
  assert.equal(middleOf([9, 1, 5]), 5); assert.equal(middleOf([1, 2, 10, 100]), 6); assert.deepEqual([ME, BEN, "script:x", "delegation:d", "factory"].map((a) => someone(a, ME)), ["you", "a colleague", "a script", "your delegation", "KILN"]);
});

test("every measure at 0, 4, 5, 19 and 20 features: its form, and exactly as many cases as it says, one by one", async () => {
  await Promise.all([0, 4, 5, 19, 20].map((n) => room(async (r) => {
    await r.add("shop", ...(n === 0 ? [new Story("none").gate(0, 1, "gate0", "reject").put(1, "walk.not-admitted", { gate: "gate:none:gate0:1", round: 1, noteRef: "x", noteDigest: "a".repeat(64) })] : Array.from({ length: n }, (_x, i) => feature(i, i + 1, i < 3)))); const all: any = await r.i.all(), want = n < 5 ? "list" : n < 20 ? "rate" : "full";
    if (n === 0) { assert.equal(all.begun.all, 0); assert.deepEqual(all.few, []); return; } const merge = all.measures.find((m: Measure) => m.id === "admission-merge"); assert.equal(merge.groups[0].form, want); assert.equal(merge.groups[0].cases, n); assert.equal(all.dots?.length ?? null, n === 20 ? 20 : null); assert.equal(all.few?.length ?? null, n < 5 ? n : null);
    if (n >= 5) assert.equal(merge.groups[0].middle, 69 * min); const back = all.measures.find((m: Measure) => m.id === "gate-back").groups.find((g: any) => g.key === "6-review"); assert.equal(back.cases, n + 3); if (n + 3 >= 5) assert.deepEqual([back.hits, back.percent], [3, Math.round(300 / (n + 3))]);
    for (const m of all.measures as Measure[]) for (const g of m.groups) {
      const every: any = await r.i.cases({ measure: m.id, group: g.key }); assert.equal(every.found, g.cases, `${m.id} ${g.key}`); assert.equal(formOf(g.cases), g.form); assert.ok(m.means.length > 20 && m.doesNotSay.length > 10, m.id);
      if ("hits" in g) { const [a, b]: any[] = await Promise.all([r.i.cases({ measure: m.id, group: g.key, which: "hits" }), r.i.cases({ measure: m.id, group: g.key, which: "rest" })]); assert.deepEqual([a.found, b.found], [g.hits, g.cases - g.hits], `${m.id} ${g.key}`); } for (const x of every.cases) assert.ok(x.seq > 0 && x.feature && x.factory === "shop", m.id);
    }
  })));
});

test("gates: waiting is of people alone, a clock that was set back is left out and said, no colleague has a name, and the reader sees their own", () => room(async (r) => {
  const s = new Story("one").gate(0, 5, "gate0").admit(5), at = (n: number): number => 5 + n * 20;
  for (let i = 0; i < 6; i++) s.gate(at(i), at(i) + [1, 2, 3, 4, 5, 60][i]!.valueOf() % 20 + (i === 5 ? 9 : 0), "6-review", i < 2 ? "revise" : "approve", i % 2 ? BEN : ME); // 1, 2, 3, 4, 5 and 9 minutes
  s.gate(200, 200, "6-review").gate(210, 219, "6-review", "approve", "delegation:d1").gate(220, 229, "6-review", "approve", "script:x"); await r.add("shop", s);
  const all: any = await r.i.all(), wait = of(all.measures.find((m: any) => m.id === "gate-wait"), "6-review"), back = of(all.measures.find((m: any) => m.id === "gate-back"), "6-review");
  assert.equal(wait.cases, 6); assert.equal(wait.middle, 3.5 * min); assert.deepEqual([back.hits, back.cases], [2, 7]); assert.deepEqual(all.measures.find((m: any) => m.id === "gate-wait").leftOut, [{ why: "the clock of this machine was set back while it waited", cases: 1 }, { why: "a script decided, and no person", cases: 1 }]);
  assert.deepEqual(all.decided, { all: 10, people: 8, delegation: 1, other: 1 }); assert.deepEqual(of(all.measures.find((m: any) => m.id === "delegated"), "all").hits, 1); assert.equal(of(all.measures.find((m: any) => m.id === "gate-again"), "6-review").list[0].what, "opened 9 times");
  assert.deepEqual([all.own.decided, all.own.cases], [5, 4]); const every = JSON.stringify([all, await r.i.cases({ measure: "gate-wait", group: "6-review" }), await r.i.cases({ measure: "own", group: "own" }), await r.i.gate("6-review")]); assert.deepEqual((await r.i.gate("6-review")).says, ["Code review in this workshop waits 4 min (the middle of 6 cases, a small sample).", "It sent work back in 2 of 7 cases."]); assert.deepEqual((await r.i.gate("9-pr")).says, null); assert.match((await r.i.gate("roadmap")).says?.[0] ?? "none", /none/); assert.doesNotMatch(every, /ben|anna|human@|script:|delegation:/); assert.match(every, /"by":"a colleague"/);
  const mine: any = await r.i.cases({ measure: "own", group: "own" }); assert.ok(mine.cases.every((x: any) => x.by === "you"));
}));

test("time: KILN's work per gate and kind of step, without the time in which it did not run, and which gate took the most", () => room(async (r) => {
  const story = (n: number): Story => { const a = n * 1000, s = new Story(`t${n}`).gate(a, a + 1, "gate0").admit(a + 1).step(a + 1, a + 11, "author:1-concept:1").gate(a + 11, a + 12, "1-concept"), u = s.begin(a + 12, "judge:6-review:1", true); s.lane(a + 12, u, true); if (n === 4) s.start(a + 42).lane(a + 42, u, false, "owner-restart").again(a + 42, u, "judge:6-review:1", true), s.lane(a + 42, u, true); s.lane(a + 52, u, false).end(a + 52, u, "judge:6-review:1"); return s.gate(a + 52, a + 53, "6-review").put(a + 53, "walk.completed", { approved: [] }); };
  await r.add("shop", ...Array.from({ length: 5 }, (_x, n) => story(n))); const work = await r.m("gate-work"), most = await r.m("gate-most"), kinds = await r.m("step-time");
  assert.deepEqual([of(work, "1-concept").middle, of(work, "6-review").middle], [10 * min, 40 * min]); const cases: any = await r.i.cases({ measure: "gate-work", group: "6-review" }); assert.deepEqual(cases.cases.map((x: any) => x.value / min), [10, 40, 40, 40, 40], "the fifth stood still for 30 minutes");
  assert.deepEqual([of(most, "6-review").hits, of(most, "1-concept").hits], [5, 0]); assert.deepEqual([of(kinds, "writes").middle, of(kinds, "judges").middle], [10 * min, 40 * min]); assert.match((await r.m("step-failed")).note!, /^1 step was taken up again after a stop/);
}));

test("models and judges: by role and model, from the entry on that says so, with what came after an objection; two models are never ranked", () => room(async (r) => {
  const judge = (s: Story, a: number, z: number, model: string, verdict: string, findings?: number): number => { const u = s.begin(a, "judge:6-review:1", true); s.lane(a, u, true).lane(z, u, false); s.put(z, "unit.settled", { unit: u, label: "judge:6-review:1", owner: "task:1", role: "code-reviewer", model, verdict, ...(findings === undefined ? {} : { findings }) }, { subject: `unit:${u}` }); return u; };
  const s: Story[] = [new Story("old").gate(0, 1, "gate0").admit(1).step(1, 5, "judge:6-review:1").gate(5, 6, "6-review")];
  for (let n = 0; n < 7; n++) { const a = 100 * (n + 1), x = new Story(`m${n}`).gate(a, a + 1, "gate0").admit(a + 1), u = judge(x, a + 1, a + 1 + (n < 6 ? 6 : 2), n < 6 ? "small" : "big", n % 2 ? "objection" : "approve", n); r.ask({ id: "shop", at: a + 2, feature: `m${n}`, unit: u, model: n < 6 ? "small" : "big", usd: n < 6 ? 0 : 0.2, left: n === 6 }); x.gate(a + 20, a + 30, "6-review", n === 1 ? "revise" : "approve"); s.push(x); }
  await r.add("shop", ...s); const all: any = await r.i.all(), m = (id: string): any => all.measures.find((x: any) => x.id === id);
  assert.deepEqual([of(m("judge-objected"), "code-reviewer").hits, of(m("judge-objected"), "code-reviewer").cases], [3, 7]); assert.equal(m("judge-objected").since, T0 + 107 * min); assert.deepEqual(m("judge-objected").leftOut, [{ why: "the step ended before KILN recorded this", cases: 1 }]);
  assert.deepEqual(of(m("judge-back"), "code-reviewer").list.map((x: any) => x.hit), [false, false, true]); assert.deepEqual(of(m("judge-despite"), "code-reviewer").list.map((x: any) => x.hit), [true, true, false]);
  assert.equal(of(m("judge-findings"), "code-reviewer").middle, 3); assert.equal(of(m("step-time-model"), "code-reviewer small").middle, 6 * min); assert.deepEqual(of(m("step-cost-model"), "code-reviewer big").list.map((x: any) => x.value), [0.2]);
  assert.deepEqual(all.compared.map((x: any) => [x.role, x.models.map((y: any) => [y.model, y.steps, y.place])]), [["code-reviewer", [["small", 6, "on this machine"], ["big", 1, "elsewhere"]]]]); assert.equal(all.compared[0].differ, null);
  assert.deepEqual(all.used.map((u: any) => [u.model, u.requests, u.tokens, u.usd, u.features]), [["big", 1, 12, 0.2, 1], ["small", 6, 72, 0, 6]]); for (const u of all.used) assert.equal(((await r.i.cases({ measure: "used", group: u.key })) as any).found, u.requests); assert.deepEqual(all.costly, [{ factory: "shop", feature: "m6", name: "m6", value: 0.2 }]); assert.doesNotMatch(JSON.stringify(all), /score|winner|better|rank/i);
}));

test("repairs, delegations and gates with a condition", () => room(async (r) => {
  const fix = (s: Story, at: number, n: number, pass = 1): Story => s.put(at, "walk.fix-round", { kind: "mitigate", n, cap: 2, verdict: "fail", pass }), s = Array.from({ length: 6 }, (_x, n) => { const a = n * 100, x = new Story(`r${n}`).gate(a, a + 1, "gate0").admit(a + 1, { "2a-experience": n === 0 }); if (n < 5) x.put(a + 2, "delegation.armed", { of: "g", by: ME, at: "x" }); for (let k = 1; k <= Math.min(n, 2); k++) fix(x, a + 3 + k, k); if (n < 2) x.put(a + 8, "delegation.ended", { reason: n ? "disarmed" : "objection", by: n ? ME : "6-review" }); return x.gate(a + 10, a + 11, "7-verification"); });
  await r.add("shop", ...s); assert.equal(of(await r.m("fix-rounds"), "7-verification").middle, 2); const passed = of(await r.m("fix-passed"), "7-verification"); assert.deepEqual([passed.hits, passed.cases], [1, 5]); const d = of(await r.m("delegation-ended"), "all"); assert.deepEqual([d.hits, d.cases], [1, 5]); const a = of(await r.m("gate-applied"), "2a-experience"); assert.deepEqual([a.hits, a.cases], [1, 6]);
}));

test("it goes on from the last entry, counts one factory or all, keeps to the time that was asked, and says what it does not count", () => room(async (r) => {
  await r.add("shop", ...Array.from({ length: 5 }, (_x, n) => feature(n))); await r.add("pay", feature(1)); const f = r.list[0]!;
  assert.equal(((await r.i.all()) as any).begun.all, 6); assert.equal(((await r.i.all({ factory: "pay" })) as any).begun.all, 1); await r.more("shop", feature(7)); assert.equal(((await r.i.all({ factory: "shop" })) as any).begun.all, 6); assert.equal(((await r.i.all({ days: 30 })) as any).begun.all, 0, "sixty days later"); assert.equal(((await r.i.all({ days: 0 })) as any).begun.all, 7);
  await assert.rejects(r.i.all({ days: 7 }), RangeError); await assert.rejects(r.i.all({ factory: "nobody" }), /no such factory/); await assert.rejects(r.i.cases({ measure: "nothing", group: "x" }), /no such measure/); await assert.rejects(r.i.cases({ measure: "gate-wait", group: "__proto__" }), /no case/);
  r.list.push({ id: "gone", own: "gone", name: "gone", store: join(r.host, "nowhere") }); const all: any = await r.i.all(); assert.deepEqual([all.left, all.counted.length], [[{ id: "gone", name: "gone", why: "It has no record yet." }], 2]); r.list.splice(r.list.indexOf(f), 1); assert.equal(((await r.i.all()) as any).begun.all, 1, "a factory that was taken off the list is not counted");
}));

test("a record with an entry missing or changed is left out, and the page is told which and why; the others are counted", () => room(async (r) => {
  await r.add("good", feature(1)); const hurt = (f: Of, how: (events: any[]) => any[]): void => { const db = new DatabaseSync(join(f.store, "factory.sqlite")); try { const row = db.prepare("SELECT document_id AS id, seq, content FROM document_revisions WHERE content LIKE '{\"events\":%'").get() as { id: number; seq: number; content: string }, d = JSON.parse(row.content); db.prepare("UPDATE document_revisions SET content = ? WHERE document_id = ? AND seq = ?").run(JSON.stringify({ ...d, events: how(d.events) }), row.id, row.seq); } finally { db.close(); } };
  hurt(await r.add("gap", feature(1), feature(2)), (e) => e.filter((_x, i) => i !== 3)); hurt(await r.add("changed", feature(1)), (e) => e.map((x, i) => (i === 2 ? { ...x, data: { move: 5 } } : x)));
  const all: any = await r.i.all(); assert.deepEqual([all.counted.map((x: any) => x.id), all.begun.all], [["good"], 1]); assert.deepEqual(all.left, [{ id: "changed", name: "changed", why: "Its record is not whole: an entry is missing or was changed." }, { id: "gap", name: "gap", why: "Its record is not whole: an entry is missing or was changed." }]);
}));

test("nothing in KILN acts on an insight: only what shows them reads them", () => {
  const root = fileURLToPath(new URL("../../", import.meta.url)), found: string[] = []; for (const p of readdirSync(root)) { let files: string[] = []; try { files = readdirSync(join(root, p, "src"), { recursive: true }) as string[]; } catch { continue; } for (const f of files) if (f.endsWith(".ts") && /(?:from|import\() ?"[^"]*insight\/(?:insights|measures|facts|form)\.ts"/.test(readFileSync(join(root, p, "src", f), "utf8"))) found.push(`${p}/${f}`); }
  assert.deepEqual(found.filter((f) => !f.startsWith("server/insight/")).sort(), ["cli/flow-service.ts", "cli/insight-commands.ts", "server/door/door.ts"], "the pages and the commands");
  const cli = join(root, "cli", "src"), use = readdirSync(cli).filter((f) => f.endsWith(".ts") && /insight-commands\.ts"/.test(readFileSync(join(cli, f), "utf8"))).sort(); assert.deepEqual(use, ["feature-commands.ts", "gate-commands.ts", "main.ts"], "they print it, and nothing else"); assert.deepEqual(readdirSync(cli).filter((f) => f.endsWith(".ts") && /flow-service\.ts"/.test(readFileSync(join(cli, f), "utf8"))).sort(), ["flow-commands.ts", "policy-service.ts"], "it shows how often a gate applied, and nothing else"); assert.equal([...readFileSync(join(cli, "gate-commands.ts"), "utf8").matchAll(/insight-commands/g)].length, 1);
});
