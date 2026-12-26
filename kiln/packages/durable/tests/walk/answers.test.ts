// r63 T017, T018 (FR-012 to FR-016, US2): what a person writes beside a document is kept while they write, goes out with their move in one commit, and comes back with an answer to each comment. Their own words stay.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import type { GateAnswersDocData, GateDraftDocData, DraftItem, OwnWordsDocData } from "#durable/gate/answers.ts";
import { repliesIn } from "#durable/gate/answers.ts";
import { withReader } from "#durable/record/tools.ts";
import type { DocName } from "#durable/store.ts";
import type { Move } from "#durable/types.ts";
import type { GateDocumentDocData } from "#durable/walk/document-check.ts";
import { faultyFirst, GOOD, openPlayed, turnsIn, type Writes } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "./support-child/roadmap.ts";

const ME = "human@anna", G1 = "gate:retry:1-concept:1", G2 = "gate:retry:1-concept:2", P = "concept-retry/", ASKS = `${GOOD["concept.md"]}\n## Open questions\n\n- Q: Cards only? → suggested: Yes | No\n- Q: Which bank? → suggested: All\n`;
interface X { f: Factory; dir: string; doc<T>(name: DocName, key: string): Promise<T | undefined>; put(kind: DraftItem["kind"], part: string, text: string | null, by?: string): Promise<any>; move(gate: string, m: Partial<Move>, key?: string): Promise<any>; file(): string }
async function atConcept(run: (x: X) => Promise<void>, o: { writes?: Writes; turn?: (role: string, n: number) => object } = {}): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63a-")), f = await openPlayed(dir, { writes: (role, n) => (role === "feature-researcher" ? { "known.md": "# Known\n\nShort.\n" } : role === "concept-writer" ? { "concept.md": n === 1 ? ASKS : ASKS.replace("Orders are lost.", "Orders are lost each day.") } : { "design.md": "# Design\n\n## Parts\n\nOne.\n\n## Alternatives\n\nNone.\n\n## Risks\n\nFew.\n" }), ...o });
  const x: X = { f, dir, doc: (name, key) => withReader(join(dir, "s"), (r) => r.snapshot(name, key)) as never, put: (kind, part, text, by = ME) => f.drafts.save(G1, by, { kind, file: "concept.md", part, text }), file: () => readFileSync(join(dir, "copy/retry/specs/001-retry/concept.md"), "utf8"),
    move: async (gate, m, key = `m-${Math.random()}`) => { const b = (await f.brief(gate))!, d = await f.drafts.read(gate, ME); return f.gates.submit(gate, key, { kind: "revise", decidedBy: ME, briefRef: b.briefRef, stateVersion: b.stateVersion, ...(d?.digest ? { answers: d.digest } : {}), ...m } as Move); } };
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); assert.equal((await f.walks.next("retry")).openGate?.gateId, G1); await run(x); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const no = (r: any, say: RegExp): void => { assert.equal(r.status, "refused", JSON.stringify(r)); assert.match(r.detail, say); };

test("what is written is kept, bound to its part, for one person; it can be changed and taken back, and it is no event", () => atConcept(async (x) => {
  const n = (await x.f.inspect()).outbox.length; assert.equal((await x.put("comment", `${P}premises`, " Who measured it? ")).draft.comments[0].text, "Who measured it?"); await x.put("comment", `${P}premises`, "Who measured it, and when?"); const r = await x.put("comment", `${P}the-problem`, "How many?"); assert.deepEqual(r.draft.comments.map((c: any) => c.text), ["Who measured it, and when?", "How many?"]); assert.equal(r.draft.open, 2);
  assert.equal((await x.f.drafts.read(G1, "human@ben"))!.digest, null); assert.equal((await x.put("comment", `${P}the-problem`, null)).draft.comments.length, 1); assert.equal((await x.f.inspect()).outbox.length, n); assert.equal(await x.f.drafts.read("gate:shop:gate0:1", ME), null);
  no(await x.put("comment", "no-such-part", "x"), /not in the document/); no(await x.put("comment", `${P}premises`, "x".repeat(4001)), /at most 4000/); no(await x.put("words", `${P}premises`, "a\n\n## New part"), /heading or a numbered point/); no(await x.put("answer", `${P}premises`, "x"), /asks nothing/); no(await x.put("words", "Q:cards-only", "x"), /answered, and not changed/); assert.equal((await x.f.drafts.save(G1, "script:x", { kind: "comment", file: "concept.md", part: `${P}premises`, text: "x" })).status, "refused");
  assert.equal((await x.doc<GateDraftDocData>("kiln.gate-draft", `${G1}|${ME}`))!.words?.length ?? 0, 0, "what was refused is not kept");
}));
test("a move without what was written is refused and names it; with it, all of it goes out in the commit of the move, once", () => atConcept(async (x) => {
  await x.put("comment", `${P}premises`, "Who measured it?"); await x.put("words", `${P}the-problem`, "One order in 40 is lost."); await x.put("answer", "Q:cards-only", "Yes");
  no(await x.move(G1, { answers: undefined, note: "again" }), /^not-sent: you wrote 3 remarks/); no(await x.move(G1, { answers: "a".repeat(64) }), /changed since/); no(await x.move(G1, { answers: "x" }), /digest/);
  const b = (await x.f.brief(G1))!, m: Move = { kind: "revise", decidedBy: ME, briefRef: b.briefRef, stateVersion: b.stateVersion, answers: (await x.f.drafts.read(G1, ME))!.digest! }; assert.equal((await x.f.gates.submit(G1, "k1", m)).status, "committed", "no note is needed when remarks go with it"); assert.equal((await x.f.gates.submit(G1, "k1", m)).status, "repeat");
  const a = (await x.doc<GateAnswersDocData>("kiln.gate-answers", G1))!; assert.deepEqual(a.comments!.map((c) => [c.n, c.title, c.was, c.text]), [[1, "Premises", "Most failures are short.", "Who measured it?"]]); assert.deepEqual([a.words![0]!.was, a.words![0]!.text, a.answers![0]!.asks], ["Orders are lost.", "One order in 40 is lost.", "Cards only?"]); assert.equal((await x.f.drafts.read(G1, ME))!.digest, null);
  const e = (await x.f.inspect()).outbox.filter((v) => v.type === "gate.answered"); assert.equal(e.length, 1); assert.doesNotMatch(JSON.stringify(e), /measured|order in 40|Cards/); no(await x.put("comment", `${P}premises`, "late"), /is decided/);
}));
test("approving waits for the answers to all questions, takes them along in one go, and puts words and answers into the document", () => atConcept(async (x) => {
  no(await x.move(G1, { kind: "approve" }), /^open-questions: 2 questions are open/); await x.put("answer", "Q:cards-only", "Yes"); no(await x.move(G1, { kind: "approve" }), /1 question is open/); await x.put("answer", "Q:which-bank", "All of them"); await x.put("words", `${P}the-problem`, "[FEATURE NAME] is lost."); no(await x.move(G1, { kind: "approve" }), /^your-words: 1\. concept\.md, line 5: .*template/);
  await x.put("words", `${P}the-problem`, "One order in 40 is lost."); assert.equal((await x.move(G1, { kind: "approve" })).status, "committed"); assert.equal((await x.f.walks.next("retry", G1)).openGate?.gateKey, "2-architecture"); assert.ok(x.file().includes("One order in 40 is lost.")); assert.ok(x.file().includes("- Q: Cards only? → A: Yes\n- Q: Which bank? → A: All of them"));
}));
test("the writer gets each comment with its number and part, and the next round shows what was done, what was not answered, and own words that were changed", () => atConcept(async (x) => {
  await x.put("comment", `${P}premises`, "Who measured it?"); await x.put("comment", `${P}in-scope-and-out-of-scope`, "Invoices too?"); await x.put("comment", `${P}the-problem`, "How many?"); await x.put("words", `${P}the-problem`, "One order in 40 is lost."); await x.move(G1, {}); assert.equal((await x.f.walks.next("retry", G1)).openGate?.gateId, G2);
  const told = turnsIn(x.dir).filter((t) => t.role === "concept-writer")[1]!.brief; assert.match(told, /Comments of the person[\s\S]*To answer: C1, C2, C3\.[\s\S]*C1\. concept\.md, Premises \(“Most failures are short\.”\):\nWho measured it\?/); assert.match(told, /Words of the person[\s\S]*“One order in 40 is lost\.”/); assert.doesNotMatch(told, /What the person asked for/);
  const a = (await x.doc<GateAnswersDocData>("kiln.gate-answers", G1))!; assert.deepEqual(a.comments!.map((c) => c.reply), [{ state: "changed", says: "the source stands there now" }, { state: "kept", says: "the feature is about cards" }, undefined]); assert.ok(a.answeredAt);
  const d = (await x.doc<GateDocumentDocData>("kiln.gate-document", G2))!; assert.equal(d.after, G1); assert.deepEqual(d.ownChanged, [{ file: "concept.md", key: `${P}the-problem`, was: "One order in 40 is lost.", now: "Orders are lost each day." }]);
  assert.deepEqual((await x.f.inspect()).outbox.filter((e) => e.type === "comments.replied").map((e) => { const { feature: _, gate: __, ...r } = e.data as any; return r; }), [{ asked: 3, changed: 1, kept: 1, silent: 1, wordsChanged: 1 }]); assert.equal((await x.doc<OwnWordsDocData>("kiln.own-words", "retry|1-concept"))!.files!["concept.md"]!.length, 1);
}, { turn: (role, n) => (role === "concept-writer" && n === 2 ? { results: ["Done.\n\n**C1: changed** — the source stands there now\n- C2: kept — the feature is about cards\nC3: I do not know"] } : {}) }));
test("what is approved is one commit, also after a kill, and the next step begins after it", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63ac-")), commits = () => readFileSync(join(dir, "commits.txt"), "utf8").trim().split("\n"); try {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, "feature.document-committed", "open", "approves"], { encoding: "utf8", timeout: 60_000 }); assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800)); assert.deepEqual(commits(), [G1]); assert.ok(!turnsIn(dir).some((t) => t.role === "architecture-designer"));
    const f = await openPlayed(dir, { writes: faultyFirst(0) }); try { await f.ready; await f.walks.next("retry", G1); assert.deepEqual(commits(), [G1]); const e = (await f.inspect()).outbox.filter((x) => x.type === "document.committed"); assert.equal(e.length, 1); assert.deepEqual((e[0]!.data as any).files, ["known.md", "concept.md"]); assert.ok(turnsIn(dir).some((t) => t.role === "architecture-designer")); } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("a document that somebody changed in the copy is read again before it is decided, and nothing written is lost", () => atConcept(async (x) => {
  await x.put("comment", `${P}premises`, "Who measured it?"); await x.put("comment", `${P}the-problem`, "How many?"); const old = { ...(await x.f.brief(G1))! }; writeFileSync(join(x.dir, "copy/retry/specs/001-retry/concept.md"), ASKS.replace("## Premises", "## Premises and assumptions"));
  const m = { briefRef: old.briefRef, stateVersion: old.stateVersion }; for (let n = 0; n < 2; n++) { const r = await x.move(G1, m); assert.equal(r.reason, "stale", `try ${n + 1}: the one who still has the old page is refused again`); }
  const d = (await x.f.drafts.read(G1, ME))!; assert.equal(d.comments!.length, 2); assert.ok((await x.doc<GateDocumentDocData>("kiln.gate-document", G1))!.files![1]!.text.includes("Premises and assumptions")); assert.equal((await x.move(G1, {})).status, "committed"); assert.equal((await x.doc<GateAnswersDocData>("kiln.gate-answers", G1))!.comments![0]!.text, "Who measured it?");
}));
test("what the writer says is read in its form alone", () => {
  const c = (n: number) => ({ n, file: "a", part: "p", title: "t", was: "", text: "x" }), r = (s: string) => repliesIn(s, [c(1), c(2)]).map((x) => x.reply && `${x.reply.state}:${x.reply.says}`);
  assert.deepEqual(r("C1: changed — a\nC1: kept — b\nC2: kept"), ["changed:a", undefined], "the first counts, and a refusal needs its reason"); assert.deepEqual(r("`C1: changed`\nC9: changed — x\nabout C2: changed — x"), ["changed:", undefined]); const t0 = performance.now(); r(`${"*".repeat(100_000)}\n${"C1".repeat(100_000)}`); assert.ok(performance.now() - t0 < 500);
});
test("killed after the words were put into the copy, the walk goes on with them, and they are told once", async () => {
  const dir = mkdtempSync(join(tmpdir(), "k63ak-")); try {
    const r = spawnSync(process.execPath, [join(import.meta.dirname, "support-child/feature-owner.ts"), dir, "feature.answers-written", "open", "answers"], { encoding: "utf8", timeout: 60_000 }); assert.equal(r.signal, "SIGKILL", r.stderr.slice(-800)); const at = join(dir, "copy/retry/specs/001-retry/concept.md"); assert.ok(readFileSync(at, "utf8").includes("My words.")); writeFileSync(at, "half");
    const f = await openPlayed(dir, { writes: faultyFirst(0) }); try { await f.ready; assert.equal((await f.walks.next("retry", G1)).openGate?.gateId, G2); const t = turnsIn(dir).filter((x) => x.role === "concept-writer"); assert.equal(t.length, 2); assert.match(t[1]!.brief, /My words\./); assert.equal((await f.inspect()).outbox.filter((e) => e.type === "gate.answered").length, 1); } finally { await f.close(); }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("a comment on the concept leaves the research as it is, and it still belongs to the new round; a comment on the research, or a note, sends the researcher out again (r63, found by the first paid walk)", () => atConcept(async (x) => {
  const went = () => turnsIn(x.dir).filter((t) => t.role === "feature-researcher").length; assert.equal(went(), 1); assert.match(turnsIn(x.dir)[0]!.brief, /Ask no question in it/); assert.doesNotMatch(turnsIn(x.dir)[0]!.brief, /Ask at most three/);
  await x.put("comment", `${P}premises`, "Who measured it?"); await x.move(G1, {}); assert.equal((await x.f.walks.next("retry", G1)).openGate?.gateId, G2); assert.equal(went(), 1);
  assert.deepEqual((await x.doc<GateDocumentDocData>("kiln.gate-document", G2))!.files!.map((f) => f.name), ["known.md", "concept.md"]);
  assert.equal((await x.f.drafts.save(G2, ME, { kind: "comment", file: "known.md", part: "known", text: "How short?" })).status, "saved"); await x.move(G2, {}); const G3 = G2.replace(/2$/, "3"); assert.equal((await x.f.walks.next("retry", G2)).openGate?.gateId, G3); assert.equal(went(), 2);
  await x.move(G3, { note: "Find out more." }); assert.equal((await x.f.walks.next("retry", G3)).openGate?.gateId, G3.replace(/3$/, "4")); assert.equal(went(), 3);
}));
test("the researcher asks the person nothing: a question in its document goes back to it before anybody sees it", () => atConcept(async (x) => {
  const all = turnsIn(x.dir).filter((t) => t.role === "feature-researcher"); assert.equal(all.length, 2); assert.match(all[1]!.brief, /known\.md asks a person: How many\? Only the next writer asks/); assert.equal((await x.f.drafts.read(G1, ME))!.open, 2, "only those of the concept");
}, { writes: (role, n) => (role === "feature-researcher" ? { "known.md": `# Known\n\nShort.\n${n === 1 ? "\n## Open questions\n\n- Q: How many? → suggested: 3 | 5\n" : ""}` } : { "concept.md": ASKS }) }));
test("a comment that goes with an approval is told to every later step, and not again to the writer of that document (r63, found by the first paid walk)", () => atConcept(async (x) => {
  await x.put("answer", "Q:cards-only", "Yes"); await x.put("answer", "Q:which-bank", "All"); await x.put("comment", `${P}premises`, "The bank gives the first receipt again."); await x.move(G1, { kind: "approve", note: "Keep it small." }); const v = await x.f.walks.next("retry", G1); assert.equal(v.openGate?.gateKey, "2-architecture");
  for (const role of ["architecture-designer", "architecture-critic"]) assert.match(turnsIn(x.dir).find((t) => t.role === role)!.brief, /# Remarks with an approval[\s\S]*Concept:\n- Keep it small\.\n- concept\.md, Premises: The bank gives the first receipt again\./, role); assert.equal(turnsIn(x.dir).filter((t) => t.role === "concept-writer").length, 1);
}));
