// r35 T027 (FR-040 to FR-046, R9): the candidates of a factory, changed only through it: who may do what, two people at once, the same act twice.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Candidate, CandidateCommand } from "#contracts/candidate.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { showRecord } from "#durable/record/tools.ts";
import type { CandidateResult, LaneApi, Refusal } from "#durable/types.ts";
import { candidateDigest, readCandidates, runCandidateCommand } from "#director/roadmap/candidates.ts";
import { allRoadmapRows } from "#director/roadmap/versions.ts";
import { rowProposals } from "#director/roadmap/reshape.ts";

const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
interface W { f: Factory; store: string; act(c: CandidateCommand, by?: string): Promise<CandidateResult>; no(c: CandidateCommand, by?: string): Promise<Refusal>; get(id?: string): Promise<Candidate>; seen(id?: string): Promise<string> }
const [A, B] = ["cd-000000000a", "cd-000000000b"];
/** ana decides, cur is a Curator, pia and ops are neither. */
async function world(run: (w: W) => Promise<void>, roster = true): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k35-cand-")), [store, configDir] = [join(dir, "s"), join(dir, "kiln.config")];
  mkdirSync(configDir, { recursive: true });
  if (roster) writeFileSync(join(configDir, "workshop.yaml"), "name: w\nowner: ana\nroster:\n  - { person: ana, roles: [Decider] }\n  - { person: human@cur, roles: [curator] }\n  - { person: ops, roles: [Operator] }\n");
  const f = await openFactory({ store, configDir, lane: lane() });
  const run1 = (c: CandidateCommand, by: string) => runCandidateCommand(f.commands, configDir, c, by), get = async (id = A) => { const c = (await readCandidates(store)).find((x) => x.id === id); assert.ok(c, `no ${id}`); return c; };
  try {
    await f.ready;
    await run({ f, store, get, seen: async (id = A) => candidateDigest(await get(id)), act: async (c, by = "pia") => { const r = await run1(c, by); assert.notEqual(r.status, "refused", JSON.stringify(r)); return (r as { result: CandidateResult }).result; }, no: async (c, by = "pia") => { const r = await run1(c, by); assert.equal(r.status, "refused", JSON.stringify(r)); return r as Refusal; } });
  } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const propose = (o: Partial<Extract<CandidateCommand, { kind: "propose" }>> = {}): CandidateCommand => ({ kind: "propose", id: A, name: "Fast exports", sentence: "Customers export their orders in seconds.", assumptions: ["It fits"], from: "note", ...o });
const events = async (store: string) => (await showRecord(store)).filter((e) => e.type.startsWith("bench.candidate"));

test("propose, and add evidence that proves an assumption; the roadmap stays as it was and no event holds a word of it", () => world(async (w) => {
  await w.act(propose({ name: "  Fast\n exports " }));
  assert.equal((await w.get()).name, "Fast exports");
  await w.act({ kind: "evidence", id: A, seen: await w.seen(), ref: "factory/spike-report-1", says: "Partly: 6.2 seconds.", answer: "partly", proves: ["It fits"] }, "ops");
  const c = await w.get();
  assert.deepEqual([c.state, c.from, c.by, c.others, c.assumptions], ["open", "note", "pia", true, [{ text: "It fits", proof: "factory/spike-report-1" }]]);
  assert.deepEqual(c.evidence.map((e) => [e.ref, e.answer, e.by]), [["factory/spike-report-1", "partly", "ops"]]);
  assert.match((await w.no({ kind: "evidence", id: A, seen: await w.seen(), ref: "factory/spike-report-1", says: "x", proves: [] })).detail!, /already/);
  await w.act({ kind: "edit", id: A, seen: await w.seen(), assumptions: ["It fits", "No new service"] }, "ana");
  await w.act({ kind: "evidence", id: A, seen: await w.seen(), ref: "factory/spike-report-1", says: "other words", proves: ["No new service"] });
  assert.deepEqual([(await w.get()).assumptions[1]!.proof, (await w.get()).evidence.map((e) => e.says)], ["factory/spike-report-1", ["Partly: 6.2 seconds."]], "it proves one that was added later, and its words stay");
  const all = (await events(w.store)).filter((e) => e.type !== "bench.candidate-changed");
  assert.deepEqual(all.map((e) => [e.type, e.actor]), [["bench.candidate-proposed", "human@pia"], ["bench.candidate-evidenced", "human@ops"]]);
  assert.doesNotMatch(JSON.stringify(all), /exports|orders|fits|6\.2/i);
  assert.deepEqual([await allRoadmapRows(w.store), await rowProposals(w.store)], [[], []]);
}));

test("what is private, missing, too long, hidden or secret is refused, and leaves nothing", () => world(async (w) => {
  for (const [o, why] of [[{ name: " " }, /name is missing/], [{ name: "x".repeat(81) }, /longer than 80/], [{ sentence: "x".repeat(301) }, /longer than 300/], [{ name: "a\u202eb" }, /cannot be seen/], [{ sentence: "use sk-abcdefghijklmnop1234" }, /may contain a secret/], [{ assumptions: Array.from({ length: 13 }, (_, i) => `a${i}`) }, /up to 12/], [{ id: "../x" }, /is no candidate/], [{ from: "x" as never }, /not known/]] as const) assert.match((await w.no(propose(o as never))).detail!, why);
  assert.deepEqual(await readCandidates(w.store), []);
  await w.act(propose()); const seen = await w.seen(), e = { kind: "evidence", id: A, seen, says: "x", proves: [] } as const;
  for (const ref of ["n-0123456789", "sp-0123456789", "s-0123456789", "private/x", "factory/", "factory/a\nb"]) assert.match((await w.no({ ...e, ref })).detail!, /others can read/, ref);
  assert.match((await w.no({ ...e, ref: "factory/a", proves: ["It flies"] })).detail!, /does not assume "It flies"/);
  assert.match((await w.no({ ...e, ref: "factory/a", id: B })).detail!, /there is no candidate/);
  assert.equal(await w.seen(), seen);
  assert.match((await w.no(propose({ name: "Other" }))).detail!, /there already/); assert.match((await w.no(propose(), "ops")).detail!, /there already/);
  await w.act(propose()); assert.equal((await readCandidates(w.store)).length, 1, "sent again, it is the same one");
}));

test("its proposer changes it until somebody else has added to it; after that, and for the rest, a Decider or a Curator", () => world(async (w) => {
  await w.act(propose());
  assert.equal((await w.no({ kind: "edit", id: A, seen: await w.seen(), name: "X" }, "ops")).reason, "not-authorized");
  for (const c of [{ kind: "close", because: "no" }, { kind: "reopen", because: "no" }] as const) assert.match((await w.no({ ...c, id: A, seen: await w.seen() })).detail!, /only a Decider or a Curator can .*: ana, cur/);
  await w.act({ kind: "edit", id: A, seen: await w.seen(), sentence: "In seconds.", assumptions: ["It fits", "No new service"] }, "human@pia");
  assert.equal((await w.get()).others, false, "the same person, spelled otherwise");
  await w.act({ kind: "evidence", id: A, seen: await w.seen(), ref: "factory/a", says: "x", proves: ["It fits"] }, "ops");
  assert.match((await w.no({ kind: "edit", id: A, seen: await w.seen(), name: "X" })).detail!, /once somebody else has added/);
  await w.act({ kind: "edit", id: A, seen: await w.seen(), assumptions: ["It fits", "It is wanted"] }, "cur");
  assert.deepEqual((await w.get()).assumptions, [{ text: "It fits", proof: "factory/a" }, { text: "It is wanted" }], "what stays keeps its proof");
  await w.act({ kind: "edit", id: A, seen: await w.seen(), without: ["factory/a"] }, "ana");
  assert.deepEqual([(await w.get()).evidence, (await w.get()).assumptions[0]], [[], { text: "It fits" }]);
  assert.match((await w.no({ kind: "edit", id: A, seen: await w.seen(), name: "Fast exports" }, "ana")).detail!, /nothing would change/);
}));

test("without a roster everybody may", () => world(async (w) => { await w.act(propose()); await w.act({ kind: "close", id: A, seen: await w.seen(), because: "Too large." }, "ops"); }, false));

test("closing needs a reason and keeps it; opened again with one", () => world(async (w) => {
  await w.act(propose());
  assert.match((await w.no({ kind: "close", id: A, seen: await w.seen(), because: " " }, "ana")).detail!, /reason is missing/);
  await w.act({ kind: "close", id: A, seen: await w.seen(), because: "Too large for what it gives." }, "ana");
  const c = await w.get(), seen = candidateDigest(c);
  assert.deepEqual([c.state, c.closed!.because, c.closed!.by, c.sentence], ["closed", "Too large for what it gives.", "ana", "Customers export their orders in seconds."]);
  for (const x of [{ kind: "edit", name: "X" }, { kind: "close", because: "again" }, { kind: "evidence", ref: "factory/a", says: "x", proves: [] }] as const) assert.match((await w.no({ ...x, id: A, seen } as CandidateCommand, "ana")).detail!, /is closed/);
  assert.match((await w.no({ kind: "reopen", id: A, seen, because: "" }, "ana")).detail!, /reason is missing/);
  await w.act({ kind: "reopen", id: A, seen, because: "It is asked for again." }, "ana");
  assert.deepEqual([(await w.get()).state, (await w.get()).closed, (await w.get()).reopened!.because], ["open", undefined, "It is asked for again."]);
  assert.match((await w.no({ kind: "reopen", id: A, seen: await w.seen(), because: "x" }, "ana")).detail!, /not closed/);
  assert.deepEqual((await events(w.store)).map((e) => e.type), ["bench.candidate-proposed", "bench.candidate-closed", "bench.candidate-reopened"]);
}));

test("merged: evidence, proofs and work go along, and later work follows", () => world(async (w) => {
  const [k1, k2] = ["1".repeat(32), "2".repeat(32)];
  await w.act(propose()); await w.act(propose({ id: B, name: "Exports as a file", assumptions: ["It fits", "One format is enough"] }), "ops");
  await w.act({ kind: "evidence", id: A, seen: await w.seen(), ref: "factory/a", says: "x", proves: ["It fits"] });
  await w.act({ kind: "work", id: A, key: k1, work: { kind: "spike", minutes: 84, usd: 0.1 } });
  const merge = { kind: "merge", id: A, seen: await w.seen(), into: B, intoSeen: await w.seen(B) } as const;
  assert.equal((await w.no(merge)).reason, "not-authorized");
  assert.match((await w.no({ ...merge, into: A, intoSeen: merge.seen }, "ana")).detail!, /into itself/);
  assert.equal((await w.act(merge, "ana")).id, B);
  const [a, b] = [await w.get(), await w.get(B)];
  assert.deepEqual([a.state, a.into, b.state], ["merged", B, "open"]);
  assert.deepEqual([b.evidence.map((e) => e.ref), b.assumptions, b.work[k1]!.minutes], [["factory/a"], [{ text: "It fits", proof: "factory/a" }, { text: "One format is enough" }], 84]);
  await w.act({ kind: "work", id: A, key: k1, work: { kind: "spike", minutes: 90, usd: 0.1 } }); await w.act({ kind: "work", id: A, key: k2, work: { kind: "research", minutes: 6, usd: 0 } });
  assert.deepEqual(Object.values((await w.get(B)).work).map((x) => x.minutes).sort(), [6, 90]);
  assert.match((await w.no({ kind: "evidence", id: A, seen: await w.seen(), ref: "factory/b", says: "x", proves: [] })).detail!, new RegExp(`merged into ${B}`));
}));

test("two people at once: the second is told and nothing is overwritten; the same act twice is one act", () => world(async (w) => {
  await w.act(propose()); const seen = await w.seen();
  const first: CandidateCommand = { kind: "edit", id: A, seen, name: "Exports in seconds" };
  await w.act(first);
  const second = await w.no({ kind: "edit", id: A, seen, name: "Quick exports" }, "ana");
  assert.equal(second.reason, "stale"); assert.match(second.detail!, /changed since you saw it/);
  await w.act(first); // its answer got lost, and it is sent again
  assert.equal((await w.get()).name, "Exports in seconds"); assert.equal((await events(w.store)).length, 2);
  await w.act({ kind: "edit", id: A, seen: await w.seen(), name: "Fast exports" });
  await w.act({ kind: "edit", id: A, seen: await w.seen(), name: "Exports in seconds" });
  assert.equal((await w.get()).name, "Exports in seconds", "there and back and there again is no repeat");
}));

test("a total of work names nobody, is counted once, and is nothing a person has to look at again", () => world(async (w) => {
  await w.act(propose()); const seen = await w.seen(), work: CandidateCommand = { kind: "work", id: A, key: "a".repeat(32), work: { kind: "spike", minutes: 84, usd: 0.2 } };
  await w.act(work); await w.act(work); await w.act({ ...work }, "ops");
  assert.equal(await w.seen(), seen); assert.equal(Object.keys((await w.get()).work).length, 1);
  const e = (await events(w.store)).filter((x) => x.type === "bench.candidate-changed");
  assert.deepEqual(e.map((x) => [x.actor, x.data]), [["factory", { candidateId: A, what: "work" }]]);
  assert.match((await w.no({ ...work, work: { kind: "spike", minutes: -1, usd: 0 } } as CandidateCommand)).detail!, /no account of work/);
}));
