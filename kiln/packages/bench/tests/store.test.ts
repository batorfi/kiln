// r34 T011 (data-model.md §1): who can read the private store, and the rules its tables keep.
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { filesContaining } from "./support/leak.ts";
import { BenchStore, BenchStoreError, localDay, type PlanContent } from "#bench/store.ts";

function withStore(run: (s: BenchStore, home: string, clock: { at: number }) => void): void {
  const home = mkdtempSync(join(tmpdir(), "k34bench-"));
  const clock = { at: new Date(2026, 11, 22, 12).getTime() };
  try {
    const s = new BenchStore(home, { now: () => clock.at });
    try { run(s, home, clock); } finally { s.close(); }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}
const plan = (over: Partial<PlanContent> = {}): PlanContent => ({ commit: "abc", codePaths: ["packages/lane/**"], vaults: ["factory"], noteIds: [], web: { allowed: false, addresses: [], hosts: [], maxPages: 10, linkDepth: 1 }, role: "researcher", model: "m", locality: "local", estimate: {}, leaves: [], ...over });
const usage = (ms: number, costUsd: number) => ({ requestedModel: "m", servedModel: "m", provider: "p", locality: "remote" as const, tokens: { input: 1, output: 1 }, costUsd, ms });
const done = (text: string) => ({ kind: "done" as const, result: { label: "r", results: [text] } });

test("only the user's account can read the store, even where the folder was open before", () => {
  const home = mkdtempSync(join(tmpdir(), "k34bench-"));
  try {
    mkdirSync(join(home, "bench"));
    chmodSync(join(home, "bench"), 0o755);
    const s = new BenchStore(home);
    s.setSetting("suggestions", "off");
    assert.equal(statSync(s.dir).mode & 0o777, 0o700);
    for (const f of readdirSync(s.dir)) assert.equal(statSync(join(s.dir, f)).mode & 0o077, 0, f);
    s.close();
    const again = new BenchStore(home);
    assert.equal(again.setting("suggestions"), "off");
    again.close();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

test("a session moves only along its states, and an ended one stays ended", () => withStore((s) => {
  const { id } = s.createSession({ kind: "research", factoryId: "a", question: "why?" });
  assert.throws(() => s.setState(id, "running"), BenchStoreError);
  for (const to of ["waiting", "running", "waiting", "running", "running"] as const) assert.equal(s.setState(id, to).state, to);
  const end = s.setState(id, "stopped", { stopCode: "cap-time", errorDetail: "private" });
  assert.deepEqual([end.stopCode, end.errorDetail, end.endedAt !== null], ["cap-time", "private", true]);
  for (const to of ["waiting", "running", "complete", "cancelled"] as const) assert.throws(() => s.setState(id, to), BenchStoreError);
}));

test("a plan is confirmed only as it was last shown, and cannot change afterwards", () => withStore((s) => {
  const { id } = s.createSession({ kind: "research", factoryId: "a", question: "why?" });
  const first = s.addPlan(id, plan());
  const second = s.addPlan(id, plan({ codePaths: ["docs/**"] }));
  assert.equal(s.confirmPlan(id, first.digest).status, "changed");
  assert.equal(s.plan(second.id)!.confirmedAt, null);
  assert.equal(s.confirmPlan(id, second.digest).status, "confirmed");
  assert.equal(s.confirmPlan(id, second.digest).status, "repeated");
  assert.throws(() => s.addPlan(id, plan()), BenchStoreError);
  assert.deepEqual(s.plan(second.id)!.codePaths, ["docs/**"]);
}));

test("one row for each round: a second write keeps the first answer and does not count its cost twice", () => withStore((s) => {
  const { id } = s.createSession({ kind: "ask", factoryId: "a" });
  s.saveRound(id, 0, done("first"), [usage(1000, 0.5)]);
  s.saveRound(id, 0, done("second"), [usage(1000, 0.5)]);
  assert.deepEqual(s.round(id, 0)!.turn, done("first"));
  assert.deepEqual({ ...s.spentToday() }, { ms: 1000, usd: 0.5 });
}));

test("spending is counted by the person's own day, over all sessions", () => withStore((s, _home, clock) => {
  const a = s.createSession({ kind: "ask", factoryId: "a" }).id;
  const b = s.createSession({ kind: "ask", factoryId: "b" }).id;
  s.addUsage(a, [usage(100, 0.1), usage(100, 0.1)]);
  s.addUsage(b, [usage(50, 0)]);
  assert.equal(s.spentToday().ms, 250);
  clock.at = new Date(2026, 11, 23, 0, 0, 1).getTime();
  assert.equal(localDay(clock.at), "2026-12-23");
  assert.equal(s.spentToday().ms, 0);
  assert.equal(s.spentBy(a).ms, 200);
}));

test("a suggestion is made once: after it is dismissed the same one is not made again", () => withStore((s) => {
  const make = () => s.addSuggestion({ type: "link", noteIds: ["n1"], target: "leases", text: "related", key: "link:n1:leases" });
  assert.equal(make(), true);
  assert.equal(s.answerSuggestion(s.suggestions("open")[0].id, "dismissed"), true);
  assert.equal(make(), false);
  assert.deepEqual(s.suggestions("open"), []);
}));

test("clearing a flagged secret does not cover text written afterwards", () => withStore((s) => {
  const n = s.addNote({ path: "a.md", digest: "1", source: "cli-text", capturedAt: 1, attachment: null, secretFlag: "secret-key", sourceVault: null, restricted: false });
  s.clearNote(n.id);
  s.setNoteContent(n.id, "1", "secret-key");
  assert.ok(s.note(n.id)!.clearedAt, "the same text stays cleared");
  s.setNoteContent(n.id, "2", "vendor-key-prefix");
  assert.deepEqual([s.note(n.id)!.clearedAt, s.note(n.id)!.secretFlag], [null, "vendor-key-prefix"]);
}));

test("the same source read twice is one row; changed content is another", () => withStore((s) => {
  const { id } = s.createSession({ kind: "research", factoryId: "a" });
  const one = s.addSource({ sessionId: id, type: "code", ref: "a.ts", commit: "c", text: "x" });
  assert.equal(s.addSource({ sessionId: id, type: "code", ref: "a.ts", commit: "c", text: "x" }).id, one.id);
  s.addSource({ sessionId: id, type: "code", ref: "a.ts", commit: "c", text: "y" });
  assert.deepEqual(s.sources(id).map((r) => r.text), ["x", "y"]);
}));

// r59 T009 (data-model.md §1)
test("one open draft of a concept at a time; a reply counts once; forgetting leaves the draft and whose its ideas are", () => withStore((s, _home, clock) => {
  const make = () => s.addConceptDraft({ factoryId: "a", part: "vision", name: "vision", baseVersion: 0, lastIdea: 0, also: ["brief"], path: (id) => `concepts/${id}.md` });
  const d = make();
  assert.throws(make, /UNIQUE/);
  assert.deepEqual([d.path, d.also, d.state, s.openConcept("a", "vision")!.id, s.openConcept("b", "vision")], [`concepts/${d.id}.md`, ["brief"], "open", d.id, undefined]);
  const turn = s.addConceptTurn(d.id, { task: "talk" }, "hello");
  const suggestion = { op: "add" as const, ideaId: null, section: "Principles", text: "t", paragraphs: [], reason: "r", assumption: false, basis: {}, citations: [] };
  for (let i = 0; i < 2; i++) s.addReply(d.id, turn.id, { text: "hi", detail: { question: { text: "why?", why: "it matters" } } }, [suggestion, suggestion]);
  assert.deepEqual([s.conceptMessages(d.id).map((m) => m.from), s.conceptSuggestions(d.id).map((x) => x.n)], [["person", "concept-maker"], [1, 2]]);
  const idea = { id: "i1", text: "t", section: "", origins: [{ kind: "you" as const, by: "ana" }], assumption: false, wording: { by: "ana" }, citations: [], removed: false };
  s.saveIdeas(d.id, "digest", 1, [idea], [{ n: 1, state: "accepted" }]);
  assert.deepEqual([s.conceptSuggestions(d.id, "open").length, s.conceptDraft(d.id)!.lastIdea], [1, 1]);
  assert.deepEqual(s.forgetConversation(d.id), { messages: 2, suggestions: 2 });
  assert.deepEqual([s.ideas(d.id), s.conceptMessages(d.id), s.session(turn.id)!.question], [[idea], [], null]);
  s.setConceptState(d.id, "approved");
  assert.ok(make());
  assert.deepEqual([s.countSearch(2), s.countSearch(2), s.countSearch(2), s.countSearch(0), s.searchesThisMonth()], [true, true, false, false, 2]);
  clock.at += 31 * 86_400_000;
  assert.equal(s.countSearch(2), true);
}));

// r43 T037 (data-model.md §5)
test("a question about a space is private, keeps its answer, and is deleted with everything that was read for it", () => withStore((s) => {
  const q = s.askExplore({ factoryId: "explore-shop", space: "x1", mode: "ask", text: "purple giraffe?", commit: "abc" });
  assert.deepEqual([s.session(q.sessionId)!.kind, s.session(q.sessionId)!.question, q.answer, q.keptAs], ["explore", null, null, null]);
  s.saveRound(q.sessionId, 0, done("{}"), [usage(5, 0.25)]);
  s.addSource({ sessionId: q.sessionId, type: "code", ref: "code:a.js, lines 1-2", text: "purple giraffe" });
  s.addRefusal(q.sessionId, "read-source x", "no");
  s.setExploreAnswer(q.sessionId, "{}");
  s.setExploreKept(q.sessionId, "pages/answers/a.md");
  assert.deepEqual(s.exploreQuestions("x1").map((x) => [x.answer, x.keptAs]), [["{}", "pages/answers/a.md"]]);
  assert.deepEqual(s.exploreQuestions("x2"), []);
  s.forgetExplore(q.sessionId);
  assert.deepEqual([s.exploreQuestions("x1"), s.session(q.sessionId), s.sources(q.sessionId), s.round(q.sessionId, 0), s.refusals(q.sessionId)], [[], undefined, [], undefined, []]);
  assert.equal(s.spentToday().usd, 0.25, "what it cost stays counted");
  const other = s.createSession({ kind: "research", factoryId: "a", question: "why?" });
  s.forgetExplore(other.id);
  assert.ok(s.session(other.id), "only questions about a space can be deleted this way");
}));

test("a store from before explore spaces opens and keeps what it has", () => {
  const home = mkdtempSync(join(tmpdir(), "k43bench-"));
  try {
    const s = new BenchStore(home), { id } = s.createSession({ kind: "research", factoryId: "a", question: "why?" });
    s.close();
    const db = new DatabaseSync(join(home, "bench", "bench.db"));
    db.exec("DROP TABLE explore_question");
    db.close();
    const again = new BenchStore(home);
    assert.equal(again.session(id)!.question, "why?");
    assert.equal(again.askExplore({ factoryId: "explore-x", space: "x", mode: "ask", text: "t", commit: "c" }).text, "t");
    again.close();
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});

// r60 T009 (data-model.md §7)
test("drafts made in an explore space go to the factory it becomes, with their conversations; one already open there stays", () => withStore((s) => {
  const make = (factoryId: string, name: string) => s.addConceptDraft({ factoryId, part: "concept", name, baseVersion: 0, lastIdea: 0, also: [], path: (id) => `concepts/${id}.md` });
  const [a, b, there] = [make("explore-shop", "stock"), make("explore-shop", "orders"), make("shop", "orders")];
  const turn = s.addConceptTurn(a.id, { task: "talk" }, "hello");
  assert.deepEqual(s.moveConcepts("explore-shop", "shop"), { moved: ["stock"], stayed: ["orders"] });
  assert.deepEqual([s.openConcept("shop", "stock")!.id, s.openConcept("shop", "orders")!.id, s.openConcept("explore-shop", "orders")!.id], [a.id, there.id, b.id]);
  assert.deepEqual([s.session(turn.id)!.factoryId, s.conceptMessages(a.id).length], ["shop", 1]);
  assert.deepEqual(["as-is", "compare"].map((kind) => s.createSession({ kind: kind as "as-is", factoryId: "shop" }).kind), ["as-is", "compare"]);
}));

// r56 T016
test("a question to the knowledge base: deleting it leaves nothing of it, and what it cost stays counted", () => withStore((s, home, clock) => {
  const ask = (text: string) => { clock.at += 1000; return s.askKnowledge({ factoryId: "a", text, scopes: ["factory", "team"], model: "m", place: "remote", feature: "feat" }); };
  const first = ask("PRIVATE-QUESTION-ABOUT-LEASES"), id = first.sessionId, other = ask("another one");
  assert.deepEqual([first.scopes, first.place, first.feature, first.answer, first.filed], [["factory", "team"], "remote", "feat", null, null]); assert.deepEqual(s.knowledgeQuestions("a").map((q) => q.sessionId), [other.sessionId, id]); assert.deepEqual(s.knowledgeQuestions("b"), []);
  s.saveRound(id, 0, done("PRIVATE-ANSWER-ABOUT-LEASES"), [usage(5, 0.5)]); s.addSource({ sessionId: id, type: "page", ref: "factory:x, lines 1-2", text: "PRIVATE-SOURCE-ABOUT-LEASES" }); s.addRefusal(id, "factory:PRIVATE-PAGE-NAME", "restricted");
  s.setKnowledgeAnswer(id, JSON.stringify({ text: "PRIVATE-ANSWER-ABOUT-LEASES" })); s.setKnowledgeFiled(id, { scope: "factory", page: "leases" }); assert.deepEqual(s.knowledgeQuestion(id)!.filed, { scope: "factory", page: "leases" });
  s.forgetExplore(id); assert.ok(s.knowledgeQuestion(id)); // not that kind
  s.forgetKnowledge(id); assert.equal(s.knowledgeQuestion(id), undefined); assert.equal(s.session(id), undefined); assert.equal(s.spentToday().usd, 0.5); assert.ok(s.knowledgeQuestion(other.sessionId));
  for (const p of ["PRIVATE-QUESTION", "PRIVATE-ANSWER", "PRIVATE-SOURCE", "PRIVATE-PAGE"]) assert.deepEqual(filesContaining(`${p}${p === "PRIVATE-PAGE" ? "-NAME" : "-ABOUT-LEASES"}`, [home]), []);
}));
test("a store from before r56 opens, keeps what it has, and takes questions", () => {
  const home = mkdtempSync(join(tmpdir(), "k34bench-"));
  try {
    const before = new BenchStore(home), { id } = before.createSession({ kind: "ask", factoryId: "a", question: "old" }); before.close();
    const db = new DatabaseSync(join(home, "bench", "bench.db")); db.exec("DROP TABLE knowledge_question"); db.close();
    const s = new BenchStore(home); assert.equal(s.session(id)!.question, "old"); assert.ok(s.askKnowledge({ factoryId: "a", text: "new", scopes: [], model: "m", place: "local" })); s.close();
  } finally { rmSync(home, { recursive: true, force: true }); }
});
