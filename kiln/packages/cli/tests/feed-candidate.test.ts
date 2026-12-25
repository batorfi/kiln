// r54 T019 to T021 (FR-021 to FR-024, SC-004, SC-007): an item becomes a candidate only in the words that its owner confirmed, counts for nothing, and stays private.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Candidate } from "#contracts/candidate.ts";
import { candidateDigest } from "#director/roadmap/candidates.ts";
import { candidatesOf, viewsOf } from "../src/candidate-service.ts";
import { PLACES, type Place } from "../src/feed-service.ts";
import { withActs, type ActRig } from "./support/acts.ts";
import { bench, feedOne, halfDone, reachOf } from "./support/feed.ts";
import { json } from "./support/kiln.ts";

const WORDS = { name: "Complete exports", sentence: "Exports hold every row.", assumptions: ["The last row is lost"] };
const all = (r: ActRig): Promise<Candidate[]> => candidatesOf(r.w.storeDir);
const withBench = (run: (r: ActRig, x: ReturnType<typeof bench>) => Promise<void>) => () => withActs(async (r) => { const x = bench(r.w); try { await run(r, x); } finally { x.close(); } });
/** Every file below these folders that holds the word. */
const holding = (word: string, ...dirs: string[]): string[] => dirs.flatMap((d) => (readdirSync(d, { recursive: true, withFileTypes: true })).filter((f) => f.isFile() && readFileSync(join(f.parentPath, f.name)).includes(word)).map((f) => join(f.parentPath, f.name)));

test("in the terminal: the draft's words are shown first, and nothing is there before the yes; then it says from the Feed, and unknown", withBench(async (r, { feed }) => {
  const id = feedOne(r.w.host, "PHRASE-ONE the last row is gone"), to = ["feed", "route", "--id", id, "--destination", "candidate", "--store", r.w.storeDir, "--host-dir", r.w.host, "--config-dir", r.w.config, "--json"];
  assert.match(json(await r.run(...to)).detail, /name is missing/);
  feed.store.writeProposal(id, "gist", [], [{ destination: "candidate", target: null, wording: "w", name: "Exports", sentence: "They hold every row." }], "m", 1);
  const asked = json(await r.run(...to, "--name", "Complete exports", "--assumes", "It is the last row")); assert.match(asked.shown, /What others will see:\n\nComplete exports\nThey hold every row\.\n\nUnknown[\s\S]*It is the last row[\s\S]*from the Feed[\s\S]*stays private/); assert.ok(!asked.shown.includes("PHRASE-ONE"));
  assert.deepEqual(await all(r), []); assert.deepEqual(feed.store.listRoutings(id), []);
  const made = json(await r.run(...to, "--name", "Complete exports", "--yes")).routing, [c] = await all(r); assert.deepEqual([c!.id, c!.name, c!.sentence, c!.from, c!.evidence.length], [made.made, "Complete exports", "They hold every row.", "feed", 0]);
  const shown = await r.run("candidate", "show", c!.id, "--store", r.w.storeDir, "--host-dir", r.w.host, "--config-dir", r.w.config); assert.match(shown.stdout, /from the Feed/); assert.match(shown.stdout, new RegExp(`Only you see this: it is linked to ${id}`));
  const back = await r.run("feed", "unroute", "--routing", made.id, "--host-dir", r.w.host, "--config-dir", r.w.config); assert.equal(back.code, 0, back.stderr); assert.deepEqual([(await all(r))[0]!.state, (await all(r))[0]!.closed!.because], ["closed", "Taken back to the Feed"]);
}));

test("SC-004: a candidate from an item is exactly as ready as the same one without it", withBench(async (r, { feed }) => {
  const k = { bases: [], findings: async () => [] } as never, id = feedOne(r.w.host, "x");
  for (const assumptions of [[], WORDS.assumptions]) {
    const { made } = (await feed.route(id, "candidate", { words: { ...WORDS, name: `n${assumptions.length}`, assumptions }, reach: async () => reachOf(r) })).routing!, c = (await all(r)).find((x) => x.id === made)!;
    const [is, without] = await viewsOf(k, [c, { ...c, from: "person" }]); assert.deepEqual(is!.readiness, without!.readiness); assert.equal(is!.readiness.word, "unknown");
    const [gone, plain] = await viewsOf(k, [c, { ...c, from: "person" as const }].map((x) => ({ ...x, evidence: [{ ref: "factory/none", says: "s", by: "a", at: 1 }] }))); assert.deepEqual(gone!.readiness, plain!.readiness);
    await feed.unroute(feed.store.listRoutings(id)[0]!.id, async () => reachOf(r));
  }
}));

test("taken back is refused once somebody else worked on it, or it is proposed for the roadmap; a person who is no Decider can take back their own, and close no other", () => withActs(async (r) => {
  const x = bench(r.w), { feed } = x, reach = async () => reachOf(r), make = async (name: string) => { const c = (await feed.route(feedOne(r.w.host, name), "candidate", { words: { ...WORDS, name }, reach })).routing!; return { choice: c.id, is: (await all(r)).find((y) => y.id === c.made)! }; };
  try {
    const own = await make("own"); assert.equal((await feed.unroute(own.choice, reach)).state, "taken-back");
    const other = await make("other"); assert.equal(((await r.o.f.candidate({ kind: "evidence", id: other.is.id, seen: candidateDigest(other.is), ref: "factory/a", says: "s", proves: [] }, "human@ben")) as { status: string }).status, "applied");
    await assert.rejects(feed.unroute(other.choice, reach), /somebody else has worked on it/); assert.equal(feed.store.getRouting(other.choice)!.state, "active");
    const row = await make("row"); await r.o.f.candidate({ kind: "to-roadmap", id: row.is.id, seen: candidateDigest(row.is), serves: [] }, "human@ana"); await assert.rejects(feed.unroute(row.choice, reach), /proposed for the roadmap/);
    await r.o.f.candidate({ kind: "propose", id: "cd-0123456789", name: "typed", sentence: "s", assumptions: [], from: "person" }, "human@ana"); const typed = (await all(r)).find((c) => c.name === "typed")!;
    assert.equal(((await r.o.f.candidate({ kind: "close", id: typed.id, seen: candidateDigest(typed), because: "b" }, "human@ana")) as { reason?: string }).reason, "not-authorized", "the r35 rule stands for all others");
    const mine = await make("mine"); assert.equal(((await r.o.f.candidate({ kind: "close", id: mine.is.id, seen: candidateDigest(mine.is), because: "b" }, "human@ben")) as { reason?: string }).reason, "not-authorized");
  } finally { x.close(); }
}, { roster: "name: w\nowner: human@ana\nroster:\n  - person: human@ana\n    roles: [Observer]\n  - person: human@cleo\n    roles: [Decider, Curator]\n" }));

test("ended before or after the factory made it: it is carried on, and is there once; refused, the item waits again", withBench(async (r, { feed }) => {
  const id = feedOne(r.w.host, "x"), real = reachOf(r);
  await assert.rejects(feed.route(id, "candidate", { words: WORDS, reach: async () => ({ ...real, candidate: async () => { throw new Error("the connection is gone"); } }) }), /connection is gone/); assert.equal((await all(r)).length, 0);
  const [c] = feed.store.listRoutings(id); assert.equal(c!.state, "sending"); await feed.carryOn(real); assert.equal((await all(r)).length, 1); assert.equal(feed.store.getRouting(c!.id)!.state, "active");
  halfDone(feed, c!.id); await feed.carryOn(real); assert.deepEqual([(await all(r)).length, feed.store.getRouting(c!.id)!.state], [1, "active"]);
  const no = feedOne(r.w.host, "y"), closed: typeof real = { ...real, candidate: async () => ({ status: "refused", reason: "invalid-move", detail: "not now" }) as never };
  await assert.rejects(feed.route(no, "candidate", { words: WORDS, reach: async () => closed }), /not now/); assert.equal(feed.view(feed.must(no)).standing, "unsorted");
  const secret = feedOne(r.w.host, "z", { secretFlagged: true }); await assert.rejects(feed.route(secret, "candidate", { words: WORDS, reach: async () => real }), /may hold a secret/); feed.clear(secret); await feed.route(secret, "candidate", { words: WORDS, reach: async () => real });
}));

test("SC-007: a phrase of an item is in no event, log, error or record that others read; sent to a gate, it is in that factory only", withBench(async (r, { feed, desk }) => {
  const word = "ZEPPELIN-WORDS", id = feedOne(r.w.host, `The ${word} are private`), reach = async () => reachOf(r), errors: string[] = [];
  feed.store.writeProposal(id, `about ${word}`, [], [], "m", 1);
  for (const to of Object.keys(PLACES) as Place[]) if (!["gate-evidence", "step-question", "knowledge-page", "not-now", "roadmap-input"].includes(to)) await feed.route(id, to, { words: WORDS, reach });
  for (const to of (Object.keys(PLACES) as Place[]).filter((p) => p !== "knowledge-page")) await feed.route(id, to, { target: "nothing", words: WORDS, reach }).catch((e: Error) => errors.push(e.message)).finally(() => {}); // the line for the roadmap is one that its owner chose to write there
  assert.ok(errors.length > 3); assert.ok(!errors.join().includes(word));
  const inHost = holding(word, r.w.host).map((f) => f.slice(r.w.host.length + 1)); assert.ok(inHost.every((f) => /^(feed\/|workshop\.sqlite|notebook\/|bench\/)/.test(f)), inHost.join()); assert.ok(!inHost.includes("events.jsonl"));
  assert.deepEqual(holding(word, r.w.storeDir), [], "nothing that was refused stays there"); await r.o.f.walks.admit("a", "fast", { flow: "v2", facts: { paths: ["src/a.ts"], labels: [], journeys: [] } }); const g = (await r.o.f.walks.next("fast")).openGate!.gateId;
  await feed.route(id, "gate-evidence", { target: g, reach }); assert.ok(holding(word, r.w.storeDir).length > 0); assert.deepEqual((await r.events()).filter((e) => JSON.stringify(e).includes(word)), []); void desk;
}));
