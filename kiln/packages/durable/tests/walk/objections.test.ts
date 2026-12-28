// r63 T023 to T025 (FR-020 to FR-023, US3): a judge's objections have numbers, the author answers them once, the judge looks again, and a person who approves over one says why.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { partsOf } from "#contracts/documents/parts.ts";
import type { Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { DocName } from "#durable/store.ts";
import type { Move } from "#durable/types.ts";
import { acceptsFault, answersIn, look, notAccepted, type Objection, type ObjectionsDocData, NOTHING_TO_ADD, remarkIn } from "#durable/walk/objections.ts";
import { GOOD, openPlayed, turnsIn, type Writes } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "./support-child/roadmap.ts";

const ME = "human@anna", C = "gate:retry:1-concept:1", A1 = "gate:retry:2-architecture:1", A2 = "gate:retry:2-architecture:2", at = { gate: "2-architecture" as const, round: 1, by: "architecture-critic" }, f = (text: string) => ({ text, basis: ["design" as const] });
const DESIGN = (n: number): string => `# Design\n\n## Parts\n\nOne, version ${n}.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n`;
export const writes: Writes = (role, n) => (role === "feature-researcher" ? { "known.md": GOOD["known.md"]! } : role === "concept-writer" ? { "concept.md": GOOD["concept.md"]! } : role === "architecture-designer" ? { "design.md": DESIGN(n) } : {});
type Turn = (role: string, n: number) => object;
const two: Turn = (role, n) => (role === "architecture-critic" ? (n === 1 ? { verdict: "objection", note: "Two things.", findings: [f("The tries are lost."), f("The page asks too often.")] } : { verdict: "objection", note: "One is left.", earlier: [{ n: 1, state: "settled" }, { n: 2, state: "stays", why: "It is still often." }] }) : role === "architecture-designer" && n === 2 ? { results: ["Done.\n**O1: changed** — they are saved now\n- O2: I disagree, because at most 12 people wait."] } : {});
interface X { f: Factory; dir: string; doc<T>(name: DocName, key: string): Promise<T | undefined>; list(): Promise<Objection[]>; move(gate: string, m: Partial<Move>, key?: string): Promise<any>; briefs(role: string): string[]; events(type: string): Promise<any[]> }
async function atArchitecture(run: (x: X) => Promise<void>, turn: Turn, more: Writes = writes): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63o-")), f = await openPlayed(dir, { writes: more, turn });
  const doc = <T,>(name: DocName, key: string): Promise<T | undefined> => withReader(join(dir, "s"), (r) => r.snapshot(name, key)) as never;
  const x: X = { f, dir, doc, list: async () => (await doc<ObjectionsDocData>("kiln.objections", "retry"))?.list ?? [], briefs: (role) => turnsIn(dir).filter((t) => t.role === role).map((t) => t.brief), events: async (type) => (await f.inspect()).outbox.filter((e) => e.type === type).map((e) => { const { feature: _, ...d } = e.data as any; return d; }),
    move: async (gate, m, key = `m-${Math.random()}`) => { const b = (await f.brief(gate))!; return f.gates.submit(gate, key, { kind: "approve", decidedBy: ME, briefRef: b.briefRef, stateVersion: b.stateVersion, ...m } as Move); } };
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await f.walks.next("retry"); assert.equal((await x.move(C, {})).status, "committed"); assert.equal((await f.walks.next("retry", C)).openGate?.gateId, A1); await run(x); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}

test("a look numbers what it finds, settles what is named or approved, and keeps what it says nothing about", () => {
  const one = look([], at, { verdict: "objection", findings: [f("A"), f("B"), f(" a ")] }); assert.deepEqual([one.list.map((o) => [o.n, o.text, o.state]), one.raised], [[[1, "A", "open"], [2, "B", "open"]], 2], "the same thing twice is one objection");
  const two = look(one.list, { ...at, round: 2 }, { verdict: "objection", findings: [f("C")], earlier: [{ n: 1, state: "settled", why: "good" }] }); assert.deepEqual(two.list.map((o) => [o.n, o.state, o.looked?.state]), [[1, "settled", "settled"], [2, "open", "stays"], [3, "open", undefined]]);
  assert.deepEqual(look(two.list, at, { verdict: "approve" }).list.map((o) => o.state), ["settled", "settled", "settled"]); assert.deepEqual(look(two.list, at, { verdict: "approve", earlier: [{ n: 3, state: "stays" }] }).list.map((o) => o.state), ["settled", "settled", "open"]);
  assert.equal(look(one.list, at, { verdict: "objection", findings: [f("A")], earlier: [{ n: 1, state: "settled" }, { n: 2, state: "settled" }] }).list.filter((o) => o.state === "open").length, 1, "what is raised again is not settled");
  assert.deepEqual(look(one.list, at, { verdict: "objection", note: "O1: settled — fine\nO2: stays — no" }).list.map((o) => [o.state, o.looked?.says]), [["settled", "fine"], ["open", "no"]]); assert.equal(look([], at, { verdict: "objection", note: "Too big." }).list[0]!.text, "Too big."); assert.equal(look([], at, { verdict: "approve", findings: [f("A")] }).list.length, 0);
});
test("without a verdict there is an entry that says so, once, and the next verdict ends it", () => {
  const none = look([], at, {}); assert.deepEqual(none.list.map((o) => [o.none, o.text]), [[true, "The architecture critic gave no judgment."]]); assert.equal(look(none.list, { ...at, round: 2 }, {}).list.length, 1); assert.equal(look(none.list, at, { verdict: "approve" }).list[0]!.state, "settled");
});
test("an answer needs its form, a reason where it disagrees, and is marked where nothing was changed", () => {
  const { list } = look([], at, { verdict: "objection", findings: [f("A"), f("B"), f("C")] }), r = answersIn("O1: changed — it is saved\nO2: I disagree\nO3: disagree — too rare\nO9: changed", list, { gate: at.gate, round: 1, changed: false });
  assert.deepEqual([r.changed, r.disagrees, r.silent], [1, 1, 1]); assert.deepEqual(r.list.map((o) => o.answer), [{ state: "changed", says: "it is saved", round: 1, same: true }, undefined, { state: "disagrees", says: "too rare", round: 1 }]);
});
test("a list of reasons has to be readable, and fits exactly what is open", () => {
  for (const [v, say] of [["x", /is a list/], [[{ n: 0, reason: "x" }], /number/], [[{ n: 1, reason: " " }], /say why/], [[{ n: 1, reason: "x".repeat(2001) }], /at most 2000/], [[{ n: 1, reason: "a" }, { n: 1, reason: "b" }], /twice/], [[{ n: 1, reason: "a", by: "x" }], /number/]] as const) assert.match(acceptsFault(v)!, say);
  const { list } = look([], at, { verdict: "objection", findings: [f("A"), f("B")] }); assert.match(notAccepted(list, at.gate, [{ n: 1, reason: "x" }])!, /^objections-open: one objection is open \(O2\)/); assert.match(notAccepted(list, at.gate, [1, 2, 7].map((n) => ({ n, reason: "x" })))!, /O7 is not open/); assert.equal(notAccepted(list, "3-spec", undefined), null);
});

test("the author answers each objection once, the judge looks once more, and then the gate opens with what stays", () => atArchitecture(async (x) => {
  assert.deepEqual(turnsIn(x.dir).slice(-4).map((t) => t.role), ["architecture-designer", "architecture-critic", "architecture-designer", "architecture-critic"]);
  assert.deepEqual((await x.list()).map((o) => [o.n, o.state, o.answer?.state, o.looked?.state]), [[1, "settled", "changed", "settled"], [2, "open", "disagrees", "stays"]]);
  const [, answers] = x.briefs("architecture-designer"), [first, again] = x.briefs("architecture-critic"); assert.match(answers!, /Your part: answer the judge/); assert.match(answers!, /To answer: O1, O2\.[\s\S]*O1\. The tries are lost\./); assert.doesNotMatch(first!, /earlier objections/); assert.match(again!, /Your earlier objections[\s\S]*O1\. The tries are lost\.\nThe author: changed — they are saved now[\s\S]*O2\.[\s\S]*I disagree — at most 12 people wait/);
  assert.deepEqual(await x.events("judge.answered"), [{ gate: "2-architecture", round: 1, role: "architecture-critic", verdict: "objection", raised: 2, settled: 0, stays: 0, again: true }, { gate: "2-architecture", round: 1, role: "architecture-critic", verdict: "objection", raised: 0, settled: 1, stays: 1, again: false }]);
  assert.deepEqual(await x.events("objections.answered"), [{ gate: "2-architecture", asked: 2, changed: 1, disagrees: 1, silent: 0 }]); assert.doesNotMatch(JSON.stringify((await x.f.inspect()).outbox), /tries are lost|12 people/, "no text of an objection is in the log");
  const e = (await x.f.brief(A1))!.evidence as any; assert.equal(e.objections.here.length, 2); assert.equal(e.objections.over.length, 0);
}, two));
test("a judge that has no objection looks once, and the author is not asked again", () => atArchitecture(async (x) => { assert.equal(x.briefs("architecture-critic").length, 1); assert.equal(x.briefs("architecture-designer").length, 1); assert.deepEqual(await x.list(), []); assert.equal((await x.move(A1, {})).status, "committed"); }, () => ({})));
test("approving over an open objection needs a reason for each, and every later step and gate is told of it", () => atArchitecture(async (x) => {
  const no = async (m: Partial<Move>, say: RegExp): Promise<void> => { const r = await x.move(A1, m); assert.equal(r.status, "refused"); assert.match(r.detail, say); };
  await no({}, /^objections-open: one objection is open \(O2\)/); await no({ accepts: [{ n: 1, reason: "x" }, { n: 2, reason: "x" }] }, /O1 is not open/); await no({ accepts: [{ n: 2, reason: "" }] }, /say why/); await no({ kind: "revise", note: "x", accepts: [{ n: 1, reason: "x" }] }, /O1 is not open/);
  const b = (await x.f.brief(A1))!, m: Move = { kind: "approve", decidedBy: ME, briefRef: b.briefRef, stateVersion: b.stateVersion, accepts: [{ n: 2, reason: "At most 12 wait at once." }] }; assert.equal((await x.f.gates.submit(A1, "k", m)).status, "committed"); assert.equal((await x.f.gates.submit(A1, "k", m)).status, "repeat"); assert.equal((await x.f.gates.submit(A1, "k", { ...m, accepts: [{ n: 2, reason: "Other." }] })).status, "refused");
  const o = (await x.list())[1]!; assert.deepEqual([o.state, o.accepted!.by, o.accepted!.reason, o.accepted!.gateId], ["accepted", ME, "At most 12 wait at once.", A1]); assert.deepEqual(await x.events("objection.accepted"), [{ gate: "2-architecture", round: 1, objections: [2] }]);
  for (let n = 0; n < 200 && x.briefs("spec-writer").length === 0; n++) await new Promise((r) => setTimeout(r, 25)); assert.match(x.briefs("spec-writer")[0]!, /Decided by the person[\s\S]*O2\. The page asks too often\.\nThe person: At most 12 wait at once\./);
}, two));
test("after a person sends it back, the author has the open objections with numbers, and the judge gets the answers in its first look", () => atArchitecture(async (x) => {
  assert.equal((await x.move(A1, { kind: "revise", note: "Make it simpler." })).status, "committed"); assert.equal((await x.f.walks.next("retry", A1)).openGate?.gateId, A2);
  const d = x.briefs("architecture-designer"), c = x.briefs("architecture-critic"); assert.match(d[2]!, /Make it simpler[\s\S]*To answer: O2\.[\s\S]*You said: I disagree[\s\S]*The judge: it stays — It is still often\./); assert.match(c[2]!, /O2\.[\s\S]*changed — every 30 seconds/); assert.equal(c.length, 3); assert.equal(d.length, 3, "what was answered in this round is not asked a second time"); assert.ok((await x.list()).every((o) => o.state === "settled"));
}, (role, n) => (role === "architecture-critic" && n === 3 ? { verdict: "approve" } : role === "architecture-designer" && n === 3 ? { results: ["O2: changed — every 30 seconds"] } : two(role, n))));
test("a judge without a verdict is no approval: the gate says so, asks for a reason, and the author has nothing to answer", () => atArchitecture(async (x) => {
  assert.equal(x.briefs("architecture-critic").length, 1); assert.deepEqual((await x.list()).map((o) => [o.none, o.state]), [[true, "open"]]); assert.equal(((await x.f.brief(A1))!.evidence as any).judgeVerdict, null); assert.match((await x.move(A1, {})).detail, /objections-open/); assert.equal((await x.move(A1, { accepts: [{ n: 1, reason: "I read it myself." }] })).status, "committed");
}, (role) => (role === "architecture-critic" ? { verdict: undefined } : {})));

async function toVerification(run: (f: Factory, dir: string) => Promise<void>, turn: Turn, rounds?: number): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63v-")), f = await openPlayed(dir, { turn });
  try {
    await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry", rounds === undefined ? {} : { fixRounds: rounds }); let g = (await f.walks.next("retry")).openGate!;
    while (g.gateKey !== "7-verification") { const b = (await f.brief(g.gateId))!; assert.equal((await f.gates.submit(g.gateId, `a-${g.gateId}`, { kind: "approve", decidedBy: ME, briefRef: b.briefRef, stateVersion: b.stateVersion })).status, "committed"); g = (await f.walks.next("retry", g.gateId)).openGate!; }
    await run(f, dir);
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const verifier = (dir: string): number => turnsIn(dir).filter((t) => t.role === "verifier").length, repairs = async (f: Factory): Promise<number> => (await f.inspect()).outbox.filter((e) => e.type === "walk.fix-round").length;
const failsUntil = (last: number): Turn => (role, n) => (role === "verifier" ? (n <= last ? { verdict: "objection", findings: [f(`FR-1 is not proven, look ${n}`)] } : { verdict: "approve" }) : {});
const objects = async (dir: string): Promise<Objection[]> => (await withReader(join(dir, "s"), (r) => r.snapshot("kiln.objections", "retry")) as ObjectionsDocData).list!;
test("Verification repairs what the verifier really found, and stops when it is content", () => toVerification(async (f, dir) => {
  assert.equal(verifier(dir), 2); assert.equal(await repairs(f), 1); const w = turnsIn(dir).filter((t) => t.role === "worker"); assert.match(w.at(-1)!.brief, /What the judge found[\s\S]*FR-1 is not proven, look 1/); assert.ok((await objects(dir)).every((o) => o.state === "settled"));
}, failsUntil(1)));
test("it repairs at most as often as the person allowed, and what is not proven then needs a reason", () => toVerification(async (f, dir) => {
  assert.equal(await repairs(f), 1); assert.equal(verifier(dir), 2); const g = "gate:retry:7-verification:1", b = (await f.brief(g))!, r = await f.gates.submit(g, "k", { kind: "approve", decidedBy: ME, briefRef: b.briefRef, stateVersion: b.stateVersion }); assert.match((r as any).detail, /objections-open: 2 objections are open/);
}, failsUntil(9), 1));
test("a verifier without a verdict opens the gate and uses up no repair", () => toVerification(async (f, dir) => { assert.equal(await repairs(f), 0); assert.equal(verifier(dir), 1); assert.deepEqual((await objects(dir)).map((o) => [o.gate, o.none, o.state]), [["7-verification", true, "open"]]); }, (role) => (role === "verifier" ? { verdict: undefined } : {})));
test("a crash after the judge spoke loses nothing and counts nothing twice", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63k-")); try {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, "feature.judge-read", "open", "approves", "objects"], { encoding: "utf8", timeout: 60_000 }); assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800)); assert.equal(turnsIn(dir).filter((t) => t.role === "architecture-critic").length, 1);
    const f2 = await openPlayed(dir, { writes, turn: two }); try { await f2.ready; assert.equal((await f2.walks.next("retry", C)).openGate?.gateId, A1); assert.equal(turnsIn(dir).filter((t) => t.role === "architecture-critic").length, 2); assert.deepEqual((await objects(dir)).map((o) => [o.n, o.state]), [[1, "settled"], [2, "open"]]); } finally { await f2.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const mine = (x: X, text: string | null, part = "design/parts"): Promise<any> => x.f.drafts.save(A1, ME, { kind: "words", file: "design.md", part, text });
const until = async (ok: () => Promise<boolean>): Promise<void> => { for (let n = 0; n < 200; n++) { if (await ok()) return; await new Promise((r) => setTimeout(r, 25)); } assert.fail("it did not happen in time"); };
const looked = async (x: X): Promise<void> => until(async () => !(await x.doc<ObjectionsDocData>("kiln.objections", "retry"))?.looking);
test("a person's own words are approved without another reading, and the record keeps which parts no judge has read", () => atArchitecture(async (x) => {
  assert.equal((await mine(x, "Two, and a worker.")).status, "saved"); const d = await x.f.drafts.read(A1, ME); assert.equal((await x.move(A1, { answers: d!.digest! })).status, "committed");
  assert.deepEqual((await x.doc<ObjectionsDocData>("kiln.objections", "retry"))!.unseen, { [A1]: [{ file: "design.md", part: "design/parts", title: "Parts" }] }); assert.deepEqual(await x.events("judge.not-seen"), [{ gate: "2-architecture", round: 1, parts: 1 }]);
  const g = (await x.f.walks.next("retry", A1)).openGate; if (g) assert.deepEqual(((await x.f.brief(g.gateId))!.evidence as any).objections.unseen, [{ gate: "2-architecture", parts: [{ file: "design.md", part: "design/parts", title: "Parts" }] }]);
}, () => ({}), (role, n) => (role === "spec-writer" ? { "spec.md": "# Feature Specification: Retry\n\n## User Scenarios & Testing\n\n### User Story 1 - Pay (Priority: P1)\n\nA person pays.\n\n## Requirements\n\n### Functional Requirements\n\n- **FR-001**: It MUST try again.\n\n## Success Criteria\n\n- **SC-001**: It works.\n" } : writes(role, n))));
const ASKS = "\n## Open questions\n\n- Q: How often? → suggested: 3 times | 5 times\n", asking: Writes = (role, n) => (role === "architecture-designer" ? { "design.md": DESIGN(n) + ASKS } : writes(role, n)), answer = async (x: X, text: string): Promise<void> => { const v = await x.f.drafts.save(A1, ME, { kind: "answer", file: "design.md", part: partsOf(DESIGN(1) + ASKS).find((p) => p.question)!.key, text }); assert.equal(v.status, "saved", JSON.stringify(v)); };
test("the suggested answer is what the judge has read, so taking it is no approval without a reading; another answer is one", async () => {
  for (const [text, parts] of [["3 times", undefined], ["5 times", ["How often?"]], ["4 times", ["How often?"]]] as const) await atArchitecture(async (x) => {
    await answer(x, text); assert.equal((await x.move(A1, { answers: (await x.f.drafts.read(A1, ME))!.digest! })).status, "committed");
    assert.deepEqual((await x.doc<ObjectionsDocData>("kiln.objections", "retry"))!.unseen?.[A1]?.map((u) => u.title), parts, text); assert.equal((await x.events("judge.not-seen")).length, parts ? 1 : 0);
  }, () => ({}), asking);
});
test("a judge who is asked again is told of the suggested answer that the person took", () => atArchitecture(async (x) => {
  await answer(x, "3 times"); assert.equal((await x.f.lookAgain(A1, "l1", ME)).status, "applied"); await looked(x); assert.match(x.briefs("architecture-critic").at(-1)!, /Changed by the person since you read it[\s\S]*How often\?[\s\S]*A: 3 times/);
}, () => ({}), asking));
test("asked to look again, the judge reads the person's changes beside its objections, and its new judgment counts at the open gate", () => atArchitecture(async (x) => {
  await mine(x, "Two, and a worker."); const old = (await x.f.brief(A1))!; assert.equal((await x.f.lookAgain(A1, "l1", ME)).status, "applied"); assert.equal((await x.f.lookAgain(A1, "l1", ME)).status, "repeat"); await looked(x);
  const b = x.briefs("architecture-critic"); assert.equal(b.length, 3); assert.match(b[2]!, /Changed by the person since you read it[\s\S]*design\.md, Parts now says:\nTwo, and a worker\.[\s\S]*Your earlier objections[\s\S]*O2\./); assert.ok((await x.list()).every((o) => o.state === "settled"));
  assert.equal((await x.f.gates.submit(A1, "old", { kind: "approve", decidedBy: ME, briefRef: old.briefRef, stateVersion: old.stateVersion, answers: (await x.f.drafts.read(A1, ME))!.digest!, accepts: [{ n: 2, reason: "x" }] })).status, "refused", "what was read has changed"); assert.equal((await x.move(A1, { answers: (await x.f.drafts.read(A1, ME))!.digest! })).status, "committed");
  assert.equal((await x.doc<ObjectionsDocData>("kiln.objections", "retry"))!.unseen, undefined, "the judge has read these words"); assert.deepEqual(await x.events("judge.asked-again"), [{ gate: "2-architecture", round: 1, role: "architecture-critic" }]);
}, (role, n) => (role === "architecture-critic" && n === 3 ? { verdict: "approve" } : two(role, n))));
test("looking again has its limits: a person, an open gate with a judged document, and three times", () => atArchitecture(async (x) => {
  const no = async (gate: string, say: RegExp, by = ME): Promise<void> => { const r = await x.f.lookAgain(gate, `k${Math.random()}`, by) as any; assert.equal(r.status, "refused", JSON.stringify(r)); assert.match(r.detail ?? r.reason, say); };
  await no(A1, /only a person/, "script:x"); await no("gate:retry:9-pr:1", /unknown-gate/); await no(C, /no judge reads/);
  for (let n = 0; n < 3; n++) { assert.equal((await x.f.lookAgain(A1, `l${n}`, ME)).status, "applied"); await looked(x); } await no(A1, /3 times/); await x.move(A1, {}); await until(async () => { const r = await x.f.lookAgain(A1, `z${Math.random()}`, ME) as any; return r.status === "refused" && /decided/.test(r.detail); });
}, () => ({})));
test("a report is read without its answers to objections, and one that has nothing to add is no remark", () => {
  for (const nothing of ["", "Nothing to add.", "**Nothing to add**", "nothing to add\n\n## Objections\n\nO1: changed — it waits", "O2: I disagree, because the person decided it"]) assert.equal(remarkIn(nothing), "", nothing);
  assert.equal(remarkIn("Not done: the wait.\n\n**Objections**\n\nO1: changed — it waits\nO2: I disagree, because it is decided"), "Not done: the wait."); assert.equal(remarkIn("O1: changed — it waits\n\nNot done: the wait."), "Not done: the wait.", "what stands after the answers is kept");
  assert.equal(remarkIn("Nothing to add. But look at the loop."), "Nothing to add. But look at the loop.");
  assert.ok(readFileSync(new URL("../../../../../kiln.config/agents/worker.md", import.meta.url), "utf8").includes(`"${NOTHING_TO_ADD}"`), "the worker is told these words");
});
