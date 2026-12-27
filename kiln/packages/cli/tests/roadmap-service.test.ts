// r61 T032, T034, T035 (US3, FR-007 to FR-010, FR-028, FR-029): the roadmap as a page reads and changes it, with a real factory and a planner whose answers are written here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { editRoadmapRow } from "#director/roadmap/rows.ts";
import { rowProposals } from "#director/roadmap/reshape.ts";
import { showRecord } from "#durable/record/tools.ts";
import { changesOf, movedAmong } from "../src/roadmap-service.ts";
import { drive, PLAIN } from "../../durable/tests/walk/support.ts";
import { drafts, ME, room } from "./support/roadmap-room.ts";

const refused = (status: number, says: RegExp, field?: string) => (e: any): boolean => { assert.equal(e.status, status, e.message); assert.match(e.message, says); if (field) assert.equal(e.more.field, field); return true; };
const rows = (r: object[]): string => JSON.stringify({ rows: r });
const RAW = /human@|roadmap-row|[0-9a-f]{8}-[0-9a-f]{4}|\/the\/repo|undefined|\[object|kiln (?:roadmap|director|note)/;

test("a feature is added, changed and pinned as in the terminal, keeps its place, and a refusal says at which field", () => room(async (x) => {
  const a = await x.row("Card payments"), b = await x.row("  Export to   CSV ", { needs: [a] }), c = await x.row("Reminders", { needs: [a] });
  let p = await x.page(); assert.deepEqual(p.planned.map((r: any) => [r.n, r.name, r.needs.map((d: any) => [d.n, d.name])]), [[1, "Card payments", []], [2, "Export to CSV", [[1, "Card payments"]]], [3, "Reminders", [[1, "Card payments"]]]]); assert.deepEqual([p.version.n, p.version.ok, p.version.faults], [3, true, []]);
  const one = p.planned[0]; assert.deepEqual((await x.act("change", { id: a, seen: one.seen, name: "Card payments, without storing the number", needs: [], pinned: true })).problems, []);
  p = await x.page(); assert.deepEqual(p.planned.map((r: any) => [r.n, r.name, r.pinned]), [[1, "Card payments, without storing the number", true], [2, "Export to CSV", false], [3, "Reminders", false]]);
  await assert.rejects(x.act("change", { id: a, seen: one.seen, name: "Something else" }), refused(409, /changed since you read it/)); assert.equal((await x.act("change", { id: a, seen: p.planned[0].seen, name: "Card payments, without storing the number" })).nothing, true); assert.equal((await x.page()).versions, 4);
  await assert.rejects(x.act("change", { id: a, seen: p.planned[0].seen, needs: [b] }), refused(422, /Export to CSV needs this feature itself/, "needs")); await assert.rejects(x.act("change", { id: a, seen: p.planned[0].seen, needs: [a] }), refused(422, /cannot need itself/, "needs")); await assert.rejects(x.act("change", { id: c, seen: p.planned[2].seen, needs: ["no-such-row"] }), refused(422, /not planned here/, "needs"));
  await assert.rejects(x.act("add", { name: " " }), refused(400, /say what the feature is/, "name")); await assert.rejects(x.act("change", { id: c, seen: p.planned[2].seen, name: "" }), refused(400, /say what the feature is/, "name")); await assert.rejects(x.act("add", { name: "X", serves: ["PAY-9"] }), refused(422, /no approved PRD here/, "serves")); await assert.rejects(x.act("add", { name: "X", workspace: "/tmp" }), refused(400, /does not know workspace/)); await assert.rejects(x.act("change", { id: "nothing", seen: "x", name: "y" }), refused(404, /no such planned feature/));
  assert.equal((await x.page()).planned.length, 3, "nothing of what was refused is there");
  // the same press twice is one feature
  const key = "the-same-key-1"; const [q, r] = [await x.act("add", { key, name: "Once" }), await x.act("add", { key, name: "Once" })]; assert.equal(q.id, r.id); assert.equal((await x.page()).planned.length, 4);
  const made = (await showRecord(x.store)).filter((e) => e.type === "roadmap.row-edited"); assert.equal(made.length, 5); assert.ok(made.every((e) => e.actor === ME)); assert.equal((made[1]!.data as any).rowId, b);
  // what a cycle that the terminal made looks like
  await editRoadmapRow(x.f.commands, x.store, a, { deps: [b] }, ME); p = await x.page(); assert.equal(p.version.ok, false); assert.match(p.version.faults[0], /These need each other.*Card payments.*Export to CSV/); assert.doesNotMatch(JSON.stringify(p.version.faults), RAW);
  await x.act("change", { id: c, seen: p.planned[2].seen, territory: ["src/mail/**"] }); p = await x.page(); assert.deepEqual(p.planned[2].territory, ["src/mail/**"]); await assert.rejects(x.act("change", { id: c, seen: p.planned[2].seen, territory: [] }), refused(422, /write \*\*/, "territory"));
}));

test("the planner is asked with nothing typed but the wish: who answers, where and at what price is said first, and each proposal waits", () => room(async (x) => {
  const a = await x.row("Card payments"), pinned = await x.row("Export", { pinned: true }); void pinned;
  let p = await x.page(); assert.deepEqual([p.planner.can, p.planner.model, p.planner.place, p.planner.left], [true, "gemma4:4b", "on this machine", false]); assert.equal(p.work, null); assert.equal((await x.act("plan")).seen.model.model, "gemma4:4b"); assert.equal(x.asked.length, 0, "asking what it would be asks nobody");
  x.answer = rows([{ op: "add", title: "Refunds", reason: "Customers ask for them.", serves: [] }, { op: "edit", row: a, title: "Card payments, in one step", reason: "It is one flow.", serves: [] }]);
  const go = await x.sure("plan"); assert.equal(go.done, "plan"); assert.match(go.said.says.join(" "), /reads the planned features/); p = await x.settled(); assert.equal(p.work.say, "The planner proposes 2 changes.");
  assert.deepEqual(p.proposals.map((q: any) => [q.op, q.name, q.was, q.from, q.past]), [["add", "Refunds", null, "from the planner", null], ["edit", "Card payments, in one step", "Card payments", "from the planner", null]]); assert.equal(x.asked[0]!.workspace, "/the/repo"); assert.equal(x.asked[0]!.model, "gemma4:4b"); assert.deepEqual(p.alternatives, []);
  assert.equal((await x.page()).planned.length, 2, "nothing is taken over by itself"); const [add, edit] = p.proposals;
  await x.act("accept", { id: add.id }); p = await x.page(); assert.deepEqual(p.planned.map((r: any) => r.name), ["Card payments", "Export", "Refunds"]); await assert.rejects(x.act("accept", { id: add.id }).then((r) => assert.equal(r.done, "accept")).then(() => x.act("decline", { id: add.id })), refused(409, /decided in the meantime/));
  await x.act("change", { id: a, seen: p.planned[0].seen, name: "Card payments for shops" }); p = await x.page(); assert.match(p.proposals[0].past, /was changed since/); await assert.rejects(x.act("accept", { id: edit.id }), refused(409, /changed since this was proposed/)); await x.act("decline", { id: edit.id }); assert.deepEqual((await x.page()).proposals, []);
  const e = await showRecord(x.store); assert.deepEqual(e.filter((y) => y.type === "roadmap.row-proposal-decided").map((y) => [(y.data as any).decision, y.actor]), [["accept", ME], ["decline", ME]]);
  // an answer that is none
  x.answer = "I would do refunds first."; await x.sure("plan"); p = await x.settled(); assert.equal(p.work.state, "failed"); assert.match(p.work.say, /could not be read/); assert.doesNotMatch(p.work.say, RAW);
  await assert.rejects(x.act("plan", { model: "gpt" }), refused(400, /does not know model/));
}));

test("the planner's question is answered into what the person gave it, and an alternative stands beside the roadmap until it is taken or dropped", () => room(async (x) => {
  await x.row("Card payments"); await x.row("Reminders"); x.answer = '{"question":"Card payments and invoices both touch the cart. Which comes first?"}'; await x.sure("plan"); let p = await x.settled();
  assert.equal(p.work.say, "The planner asks you something first."); assert.match(p.question.text, /Which comes first/); await assert.rejects(x.act("answer", { seen: "x", text: "Invoices" }), refused(409, /something else now/)); await x.act("answer", { seen: p.question.seen, text: "Invoices" });
  p = await x.page(); assert.equal(p.question, null); assert.deepEqual(p.brief.constraints, ["Card payments and invoices both touch the cart. Which comes first? Invoices"]);
  await x.act("inputs", { seen: p.brief.seen, goals: ["customers can pay by card", ""], mustNots: ["a new cloud service"], ownRows: ["Refunds"] }); await assert.rejects(x.act("inputs", { seen: p.brief.seen, goals: [] }), refused(409, /changed since you read them/)); assert.match(readFileSync(join(x.configDir, "roadmap-brief.md"), "utf8"), /customers can pay by card/);
  x.answer = rows([{ op: "add", title: "Invoices", reason: "They bring money sooner.", serves: [] }, { op: "add", title: "Dunning", reason: "It follows from invoices.", serves: [] }]);
  const go = await x.sure("alternative", { text: "What would come first if invoices mattered most?" }); assert.match(go.said.says.join(" "), /replaces nothing.*You ask: What would come first/); p = await x.settled(); assert.match((x.asked.at(-1)!.inputs as { ref: string }[]).at(-1)!.ref, /Goals: customers can pay by card[\s\S]*Which comes first\? Invoices/);
  assert.deepEqual(p.proposals, []); const [alt] = p.alternatives; assert.deepEqual([alt.letter, alt.asked, alt.proposals.map((q: any) => q.name)], ["A", "What would come first if invoices mattered most?", ["Invoices", "Dunning"]]); assert.equal(p.planned.length, 2);
  const beside = await x.s.compare({ other: String(alt.unit) }) as any; assert.deepEqual(beside.changes.added.map((q: any) => q.name), ["Invoices", "Dunning"]); assert.equal(beside.changes.same, 2);
  const all = await x.act("accept-all", { unit: alt.unit }); assert.deepEqual([all.count, all.left], [2, []]); p = await x.page(); assert.deepEqual(p.planned.map((r: any) => r.name), ["Card payments", "Reminders", "Invoices", "Dunning"]); await assert.rejects(x.act("decline-all", { unit: alt.unit }), refused(409, /in the meantime/));
  x.answer = "It would be delayed by about a week."; await x.sure("ask", { text: "What if cards came last?" }); p = await x.settled(); assert.deepEqual(p.answers.map((q: any) => [q.question, q.answer]), [["What if cards came last?", "It would be delayed by about a week."]]); assert.ok((await showRecord(x.store)).some((e) => e.type === "roadmap.synthesis-answered" && e.actor === ME));
  // while it works, nothing else is asked
  let free = (): void => {}; x.answer = () => new Promise((r) => { free = () => r(rows([{ op: "add", title: "Late", reason: "r", serves: [] }])); }); await x.sure("plan"); await assert.rejects(x.act("ask", { text: "And now?" }), refused(409, /at work/)); assert.equal((await x.page()).work.state, "working"); while (x.asked.length < 4) await new Promise((r) => setTimeout(r, 10)); free(); p = await x.settled(); assert.equal(p.work.say, "The planner proposes 1 change."); assert.equal(p.proposals.length, 1);
}));

test("what the first word said is what is done: another planner, budget or wish in between is shown again", () => room(async (x) => {
  const key = "one-press-only-1", first = await x.act("alternative", { key, text: "Invoices first" }); await assert.rejects(x.act("alternative", { key, text: "Cards first", confirmed: first.digest }), refused(409, /something else now/));
  const p = join(x.configDir, "tiers.yaml"), was = readFileSync(p, "utf8"); writeFileSync(p, was.replace("planner: standard", "planner: strongest")); await assert.rejects(x.act("alternative", { key, text: "Invoices first", confirmed: first.digest }), (e: any) => { assert.equal(e.status, 409); assert.notEqual(e.more.seen.model.model, "gemma4:4b"); assert.equal(e.more.seen.model.left, true); assert.match(e.more.seen.says.join(" "), /may spend|no limit/); return true; });
  assert.equal(x.asked.length, 0); writeFileSync(join(x.configDir, "roadmap-brief.md"), "goals: 7\n"); await assert.rejects(x.act("plan"), refused(422, /cannot be read/)); const page = await x.page(); assert.match(page.brief.trouble, /cannot be read/); await assert.rejects(x.act("inputs", { seen: page.brief.seen, goals: ["x"] }), refused(422, /does not write over it/)); assert.equal(readFileSync(join(x.configDir, "roadmap-brief.md"), "utf8"), "goals: 7\n");
}));

test("a proposed feature says where it would stand and what it needs, in the page and beside the roadmap", () => room(async (x) => {
  const a = await x.row("Card payments"); await x.row("Reminders"); const add = (title: string, more: object) => ({ op: "add", title, reason: "r", serves: [], ...more }); x.answer = rows([add("Receipts", { needs: [a], after: a, whyHere: "It is about a payment." }), add("Choose how", { needs: ["Receipts"] })]);
  await x.sure("plan"); let p = await x.settled(); let [one, two] = p.proposals; assert.deepEqual([one.waits, one.past], [null, null]); assert.deepEqual(one.stands, { n: 2, last: false, after: "Card payments", behind: null, needs: ["Card payments"], whyHere: "It is about a payment.", from: 1, before: [{ name: "Card payments", now: 1, pinned: false }], then: [{ name: "Reminders", now: 2, pinned: false }], more: 0 });
  assert.deepEqual([two.name, two.waits, two.stands.last], ["Choose how", "Receipts", true]); await assert.rejects(x.act("accept", { id: two.id }), refused(409, /needs “Receipts”, which is only proposed\. Accept that one first/));
  await x.act("accept", { id: one.id }); p = await x.page(); assert.deepEqual(p.planned.map((r: any) => r.name), ["Card payments", "Receipts", "Reminders"]); assert.equal(p.proposals[0].waits, null);
  x.answer = rows([add("Coupons", { after: "first" }), add("Vouchers", { needs: ["Coupons"], after: "Coupons" })]); await x.sure("alternative", { text: "Coupons first" }); p = await x.settled(); const unit = p.alternatives[0].unit, c = await x.s.compare({ other: String(unit) }) as any; assert.deepEqual(c.changes.added, [{ name: "Coupons", needs: [] }, { name: "Vouchers", needs: ["Coupons"] }]);
  const all = await x.act("accept-all", { unit }); assert.deepEqual([all.count, all.left], [2, []]); assert.deepEqual((await x.page()).planned.map((r: any) => r.name), ["Coupons", "Vouchers", "Card payments", "Receipts", "Reminders"]);
}));

test("two versions are compared in words: added, moved, reworded and the rest; and an older version without wording says so", () => room(async (x) => {
  const a = await x.row("Card payments"), b = await x.row("Reminders"), p = await x.page(); await x.act("change", { id: a, seen: p.planned[0].seen, name: "Pay by card, without storing the number", needs: [b], pinned: true }); await x.row("Refunds", { needs: [a] });
  const c = await x.s.compare({ from: "2", to: "4" }) as any; assert.deepEqual([c.versions.length, c.from, c.to, c.versions[0].by], [4, 2, 4, "changed by you"]);
  assert.deepEqual(c.changes, { added: [{ name: "Refunds", needs: ["Pay by card, without storing the number"] }], removed: [], moved: [], reworded: [{ name: "Pay by card, without storing the number", was: "Card payments" }], other: [{ name: "Pay by card, without storing the number", what: ["It needs Reminders. Before: nothing.", "It is pinned now."] }], same: 1 });
  const d = await x.s.compare({}) as any; assert.deepEqual([d.from, d.to], [3, 4]); await assert.rejects(x.s.compare({ from: "9" }), refused(404, /no such version/)); await assert.rejects(x.s.compare({ from: "1.5" }), refused(404, /no such version/));
  assert.deepEqual([...movedAmong(["a", "b", "c", "d"], ["a", "d", "b", "c"])], ["d"]); assert.deepEqual([...movedAmong(["a", "b", "c"], ["b", "c", "n"])], []); assert.deepEqual([...movedAmong([], ["a"])], []);
  const old = changesOf({ ids: ["a", "b"], digests: { a: "1", b: "2" } }, { ids: ["b"], digests: { b: "3" } }, (id) => `Feature ${id}`); assert.deepEqual([old.removed, old.reworded, old.other], [[{ name: "Feature a" }], [], [{ name: "Feature b", what: ["Something about it changed. KILN kept no wording in versions of that time."] }]]);
}));

test("the director says why something waits, what happened since then and why an entry is there, each time with the entries behind it", () => room(async (x) => {
  const a = await x.row("Card payments"), b = await x.row("Reminders", { needs: [a] }); let w = await x.s.why({ feature: b }) as any;
  assert.deepEqual(w.says, ["Reminders waits because Card payments is not merged.", "Card payments was not begun."]); assert.equal(w.sources.length, 2); assert.ok(w.sources.every((s: any) => s.what === "a planned feature was changed"));
  w = await x.s.why({ feature: a }) as any; assert.match(w.says[0], /waits for you\. It begins when you admit it at the Roadmap gate.*needs no other feature/);
  await x.f.walks.admit("adm-1", a, PLAIN); await drive(x.f, a, (g) => (g.gateKey === "1-concept" ? undefined : { decidedBy: ME, ...(g.gateKey === "gate0" ? { admit: {} } : {}) }));
  w = await x.s.why({ feature: a }) as any; assert.match(w.says[0], /Card payments waits at Concept, for a decision of yours/); assert.equal(w.sources[0].what, "a gate opened"); const [gate] = (await showRecord(x.store, { from: w.sources[0].seq, to: w.sources[0].seq })); assert.equal(gate!.type, "gate.opened");
  assert.match((await x.s.why({ feature: b }) as any).says[1], /Card payments waits at Concept/); const p = await x.page(); assert.deepEqual([p.begun.map((r: any) => r.name), p.planned.map((r: any) => r.name)], [["Card payments"], ["Reminders"]]);
  w = await x.s.why({ since: "today" }) as any; assert.match(w.says[0], /^\d+ entries since then/); assert.equal(w.sources.length, 12); assert.ok(w.more > 0); assert.ok(w.sources[0].seq > w.sources[1].seq); await assert.rejects(async () => x.s.why({ since: "ever" }), refused(400, /since when/));
  w = await x.s.why({ entry: String(gate!.seq) }) as any; assert.match(w.says[0], new RegExp(`Entry ${gate!.seq} \\(a gate opened\\) is there because of`)); await assert.rejects(x.s.why({ entry: "999999" }), refused(404, /no such entry/)); await assert.rejects(async () => x.s.why({ entry: "abc" }), refused(400, /number/));
  w = await x.s.why({}) as any; assert.match(w.says[0], /^1 feature is under way/); await assert.rejects(x.s.why({ feature: "nothing" }), refused(404, /no such feature/));
  assert.doesNotMatch(JSON.stringify([await x.s.why({ feature: a }), await x.s.why({ feature: b }), await x.s.why({ since: "today" }), await x.s.why({})]), RAW); assert.equal(x.asked.length, 0, "no model was asked");
}));

test("a draft of the planner is read with what it would change and accepted or declined once, and a finding speaks against a feature until somebody settles it", () => room(async (x) => {
  const a = await x.row("Card payments"), [no, yes] = await drafts(x, a, 2) as [string, string];
  let p = await x.page(); assert.equal(p.drafts.length, 2); const of = (id: string): any => p.drafts.find((d: any) => d.draftId === id), one = of(no).proposals[0]; assert.deepEqual([of(no).check, one.about, one.was, one.now, one.reason], ["checked, no problem found", "Card payments", "Card payments", "Pay by card", "Say what the customer does."]);
  await assert.rejects(x.act("draft", { draftId: no, proposalId: one.proposalId, decision: "decline", seen: "other" }), refused(409, /changed since you read it/)); assert.equal((await x.act("draft", { draftId: no, proposalId: one.proposalId, decision: "decline", seen: one.seen })).done, "decline"); await assert.rejects(x.act("draft", { draftId: no, proposalId: one.proposalId, decision: "accept", seen: one.seen }), refused(409, /in the meantime/));
  const other = of(yes).proposals[0]; await x.act("draft", { draftId: yes, proposalId: other.proposalId, decision: "accept", seen: other.seen }); p = await x.page(); assert.deepEqual(p.drafts, []); assert.deepEqual((await showRecord(x.store)).filter((e) => e.type === "director.proposal-decided").map((e) => [(e.data as any).decision, e.actor]), [["rejected", ME], ["accepted", ME]]);
  writeFileSync(join(x.wiki, "pages", "limits.md"), '---\norigins: ["research step"]\nmaturity: exploratory\n---\n# Export limits\n\nTen calls a minute.\n'); assert.deepEqual((await x.s.findings() as any).pages, [{ ref: "factory/limits", title: "Export limits" }]);
  await assert.rejects(x.act("flag", { id: a, page: "factory/none", because: "x" }), (e: any) => refused(422, /there is no page/, "page")(e) && !RAW.test(e.message)); await assert.rejects(x.act("flag", { id: a, page: "factory/limits", because: "" }), refused(400, /speaks against/, "because")); await x.act("flag", { id: a, page: "factory/limits", because: "Only ten calls a minute." });
  p = await x.page(); assert.deepEqual(p.corrections.map((c: any) => [c.rowId, c.title, c.why, c.by]), [[a, "Export limits", "Only ten calls a minute.", "anna"]]); await x.act("settle", { id: p.corrections[0].id, because: "The limit was raised." }); assert.deepEqual((await x.page()).corrections, []); assert.equal((await rowProposals(x.store)).length, 0); assert.ok(existsSync(x.wiki));
}));

test("the page moves, drops and puts back a planned feature, says what is in the way, and refuses what was changed meanwhile", () => room(async (x) => {
  const a = await x.row("Card payments"), b = await x.row("Refunds"), c = await x.row("Part refunds", { needs: [b] }), names = async (): Promise<string[]> => (await x.page()).planned.map((r: any) => r.name); let p = await x.page();
  assert.deepEqual(p.planned.map((r: any) => [r.up.can, r.down.can]), [[false, true], [true, false], [false, false]]); assert.equal(p.planned[2].up.not, "It cannot go above “Refunds”, because it needs it."); assert.equal(p.planned[1].down.not, "It cannot go below “Part refunds”, which needs it."); assert.equal(p.planned[0].up.not, null); assert.deepEqual(p.planned[1].neededBy, [{ id: c, name: "Part refunds" }]);
  await x.act("move", { id: b, way: "up", over: a }); assert.deepEqual(await names(), ["Refunds", "Card payments", "Part refunds"]); await assert.rejects(x.act("move", { id: b, way: "up", over: a }), refused(409, /order was changed since you read it/)); await assert.rejects(x.act("move", { id: b, way: "left", over: a }), refused(400, /up or down/)); await assert.rejects(x.act("move", { id: b, way: "up" }), (e: any) => e.status === 400);
  p = await x.page(); const r = p.planned[0]; await assert.rejects(x.act("drop", { id: b, seen: r.seen, neededBy: [] }), refused(409, /what needs it, was changed/)); await assert.rejects(x.act("drop", { id: b, seen: "x", neededBy: [c] }), refused(409, /changed since you read it/));
  assert.deepEqual((await x.act("drop", { id: b, seen: r.seen, neededBy: [c], why: "Support does it by hand" })).problems, []); p = await x.page(); assert.deepEqual(p.planned.map((f: any) => [f.name, f.needs.length]), [["Card payments", 0], ["Part refunds", 0]]); assert.equal(p.version.ok, true); assert.deepEqual(p.dropped.map((f: any) => [f.name, f.by, f.why]), [["Refunds", "you", "Support does it by hand"]]); assert.doesNotMatch(JSON.stringify(p.dropped), /human@/);
  assert.deepEqual((await x.s.compare({}) as any).changes.removed, [{ name: "Refunds" }]); await assert.rejects(x.act("drop", { id: b, seen: r.seen, neededBy: [] }), refused(404, /no such planned feature/));
  assert.deepEqual((await x.act("put-back", { id: b })).needed, ["Part refunds"]); assert.deepEqual(await names(), ["Refunds", "Card payments", "Part refunds"]); await assert.rejects(x.act("put-back", { id: b }), refused(409, /on the roadmap already/)); assert.deepEqual((await x.page()).dropped, []);
}));
