// r60 stage 3 (T098–T100, R22; FR-060, FR-061): who may be asked for a second opinion, what of the answer is kept, and that the model of every turn is known.
import { test } from "node:test";
import assert from "node:assert/strict";
import { accept } from "#bench/concept/suggestions.ts";
import { isOutdated, materialFor, opinionHandler, parseOpinion, plainName, takeRemark, tookPart, whoMayBeAsked, type OpinionModel, type OpinionPage } from "#bench/concept/opinion.ts";
import { TEXT, withDraft, type Drafting } from "./support/concept.ts";

const model = (id: string, family: string, locality: OpinionModel["locality"] = "local", ...names: string[]): OpinionModel => ({ id, family, locality, names: [id, ...names] });
const ALL = [model("gemma:12b", "gemma"), model("gemma:31b", "gemma"), model("qwen:27b", "qwen"), model("deep-4", "deep", "remote", "deepmaker/deep-4"), model("deep-direct", "deep", "remote", "deep-4")];
const CAPTURE: OpinionPage = { name: "capture", title: "Capture", body: "A note is kept for 30 days. ^i1\n\nSee [[offline-capture]]. ^i2" };
const LONG: OpinionPage = { name: "sync", title: "Sync", body: `[[offline-capture]] ${"word ".repeat(4000)} ^i1` }, ALONE: OpinionPage = { name: "prices", title: "Prices", body: "Ten a month. ^i1" };
const parsed = (d: Drafting, remarks: unknown) => { const o = d.read(); return parseOpinion(`Sure:\n${JSON.stringify({ remarks })}`, o, materialFor(o, [CAPTURE], 9000)); };

test("a model that took part is not asked, under any provider's name; another family and this machine come first; the others are named with the reason", () => {
  const c = whoMayBeAsked(ALL, ["gemma:12b"], () => true);
  assert.deepEqual(c.offered.map((m) => m.id), ["qwen:27b", "deep-4", "deep-direct", "gemma:31b"]);
  assert.deepEqual(c.not, [{ id: "gemma:12b", why: "it helped with this draft" }]);
  assert.deepEqual(whoMayBeAsked(ALL, ["deep-4"], () => true).not.map((x) => x.id), ["deep-4", "deep-direct"]);
  assert.deepEqual(whoMayBeAsked(ALL, ["gemma:12b"], (l) => l === "local").not.map((x) => x.why), ["it helped with this draft", ...Array(2).fill("the concept-maker's drafts may not be sent there")]);
  assert.equal(whoMayBeAsked([ALL[0]], ["gemma:12b"], () => true).offered.length, 0);
  assert.equal(plainName("OpenRouter/Deep-4:latest"), "deep-4");
});

test("who took part: recorded turns, an earlier turn without a record, a draft of the version before; forgetting the conversation does not forget it", () => withDraft(TEXT, (d) => {
  const { store } = d.a, now = () => "present";
  assert.deepEqual(tookPart(store, d.read(), now), [], "written by hand");
  const end = (model?: string) => { const s = store.addConceptTurn(d.id, { task: "talk" }, "x"); if (model) store.answeredBy(s.id, model); store.setState(s.id, "waiting"); store.setState(s.id, "running"); store.setState(s.id, "complete"); return s; };
  assert.equal(store.session(end("first").id)!.model, "first");
  store.answeredBy(store.conceptSessions(d.id)[0].id, "other");
  assert.deepEqual(tookPart(store, d.read(), now), ["first"], "what is written down stays");
  end();
  assert.deepEqual(tookPart(store, d.read(), now), ["first", "present"]);
  store.forgetConversation(d.id);
  assert.deepEqual(tookPart(store, d.read(), now), ["first", "present"]);
  store.setConceptState(d.id, "approved");
  store.addConceptDraft({ factoryId: "alpha", part: "doc", name: "offline-capture", baseVersion: 1, lastIdea: 3, also: [], path: () => "x.md" });
  assert.deepEqual(store.conceptModels("alpha", "offline-capture"), { models: ["first"], unknown: true });
}));

test("it reads the draft and the pages linked with it, whole; what does not fit or is not linked is named", () => withDraft(TEXT, (d) => {
  const m = materialFor(d.read(), [CAPTURE, LONG, ALONE], 9000);
  assert.deepEqual([m.pages.map((p) => p.name), m.leftOut, m.notLinked, m.inPart], [["capture"], ["sync"], ["prices"], false]);
}));

test("a remark on what does not exist is dropped and counted; at most ten are kept", () => withDraft(TEXT, (d) => {
  const good = { kind: "contradiction", ideas: ["i2", "capture#i1"], why: "Both cannot be." };
  const r = parsed(d, [good, good, { ...good, ideas: ["i99"] }, { ...good, ideas: ["i2", "capture#i9"] }, { ...good, ideas: ["i2", "prices#i1"] }, { ...good, ideas: ["capture#i1"] }, { ...good, why: "" }, { ...good, kind: "style" }, "x", { kind: "weak premise", ideas: "^i3", why: "Is it so?" }, { kind: "missing", section: "## Principles", why: "Who decides?" }])!;
  assert.deepEqual(r.remarks.map((x) => [x.n, x.kind, x.ideas, x.pages.map((p) => `${p.page}#${p.idea}`), x.section]), [[1, "contradiction", ["i2"], ["capture#i1"], undefined], [2, "premise", ["i3"], [], undefined], [3, "missing", [], [], "Principles"]]);
  assert.equal(r.dropped, 7);
  const many = parsed(d, Array.from({ length: 14 }, (_, i) => ({ ...good, why: `Reason ${i}.` })))!;
  assert.deepEqual([many.remarks.length, many.dropped], [10, 4]);
  assert.equal(parsed(d, "none"), null);
  assert.deepEqual(parsed(d, []), { remarks: [], dropped: 0 });
}));

test("the remarks are kept once and beside the conversation; one that is taken is a suggestion, and marked as suggested when it is accepted", () => withDraft(TEXT, async (d) => {
  const { store } = d.a, before = d.text(), h = opinionHandler({ ...d.a, contextOf: () => 8192, pages: async () => [CAPTURE] }), s = store.beginOpinion(d.id, "qwen:27b"), NONE = { answers: 0, reads: 0 };
  d.read();
  const run = await h.prepare(s, NONE);
  assert.deepEqual([run.role, run.model], ["concept-maker", "qwen:27b"]);
  assert.match(run.brief, /<page name="capture">[\s\S]*30 days\. \^i1[\s\S]*<draft name="offline-capture">/);
  assert.equal(await h.finish(s, "no idea", NONE), "again");
  const answer = JSON.stringify({ remarks: [{ kind: "contradiction", ideas: ["i2", "capture#i1"], why: "Both cannot be.", instead: "Recording waits.\n# Heading ^i7" }, { kind: "missing", ideas: [], section: "Principles", why: "Who decides?", instead: "An inspector decides." }, { kind: "premise", ideas: ["i3"], why: "Is there always a person?" }] });
  await h.finish(s, answer, NONE); await h.finish(s, answer, NONE);
  assert.deepEqual([store.opinions(d.id).length, store.conceptMessages(d.id).length, store.conceptSuggestions(d.id).length, d.text() === before || d.text().includes("^i1")], [1, 0, 0, true]);
  const [o] = store.opinions(d.id);
  assert.deepEqual([1, 2, 3, 1].map((n) => takeRemark(store, d.read(), o, n)), [1, 2, 3, 1], "taken twice, it is the same suggestion");
  assert.deepEqual(store.conceptSuggestions(d.id).map((x) => [x.op, x.ideaId, x.section, x.text]), [["change", "i2", null, "Recording waits. # Heading"], ["add", null, "Principles", "An inspector decides."], ["add", null, "Open questions", "Is there always a person?"]]);
  assert.deepEqual(store.conceptModels("alpha", "offline-capture").models, [], "nothing of it is in the draft yet");
  accept(d.a, d.id, [2]);
  assert.deepEqual(d.read().ideas.at(-1)!.origins, [{ kind: "suggested", by: "ana" }]);
  assert.deepEqual(store.conceptModels("alpha", "offline-capture").models, ["qwen:27b"], "now it took part");
  d.edit((t) => t.replace("never waits", "waits for nobody"));
  assert.equal(isOutdated(o.remarks[0], d.read()), true);
  assert.throws(() => takeRemark(store, d.read(), o, 1), /changed since/);
  store.forgetConversation(d.id);
  assert.deepEqual(store.opinions(d.id), []);
}));
