// r61 T038, T040, T044 (FR-031, SC-004, SC-008): Health in the browser says what the terminal says. What nobody looked at is unknown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { raiseBrokenGuarantee } from "#server/health/broken-guarantee.ts";
import { WorkshopStore, type HealthSignal } from "#server/health/store.ts";
import { HealthService, needsALook } from "../src/health-service.ts";
import { REPORT, saidOf, WORDS } from "../src/health-words.ts";
import { json, kiln } from "./support/kiln.ts";

const HOUR = 3_600_000, entry = (conditionKey: string, evidence: object, more: object = {}) => ({ domain: "x", conditionKey, subject: "factory:shop", headline: `the headline of ${conditionKey}`, severity: "warning" as const, whyItMatters: "why", evidence, likelyCause: "a guess", suggestedAction: "do this", clearsWhen: "it is gone", brokenGuarantee: false, ...more });
interface At { dir: string; s: HealthService; store: WorkshopStore; to(now: number): void; page(): Promise<any> }
async function room(run: (x: At) => Promise<void>, answers = true): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k61-health-")), store = new WorkshopStore(dir); let now = Date.now();
  const s = new HealthService({ hostDir: dir, configDir: fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)), me: () => "human@anna", factories: () => [], now: () => now, answers: async () => answers, free: () => 120 * 1024 ** 3 });
  try { await run({ dir, s, store, to: (n) => { now = n; }, page: () => s.page() }); } finally { store.close(); rmSync(dir, { recursive: true, force: true }); }
}
const refused = (status: number, words: RegExp) => (e: any) => { assert.equal(e.status, status, e.message); assert.match(e.message, words); return true; };

test("every kind of problem that KILN can raise has words of its own", () => {
  const at = fileURLToPath(new URL("../../server/src/health/", import.meta.url)), all = readdirSync(at).filter((f) => f.endsWith(".ts")).map((f) => readFileSync(join(at, f), "utf8")).join("\n");
  const keys = new Set([...all.matchAll(/CONDITION_KEY = "([a-z-]+)"/g), ...all.matchAll(/conditionKey: "([a-z-]+)"/g)].map((m) => m[1]!)); for (const m of /type BrokenGuaranteeCondition = ([^;]+);/.exec(all)![1]!.matchAll(/"([a-z-]+)"/g)) keys.add(m[1]!);
  assert.ok(keys.size >= 15, String(keys.size)); assert.deepEqual([...keys].filter((k) => !Object.hasOwn(WORDS, k)), []); assert.deepEqual(Object.keys(WORDS).filter((k) => !keys.has(k)), [], "words for something that cannot happen");
  for (const k of keys) { const said = saidOf(entry(k, {}) as unknown as HealthSignal); assert.ok(said.title && said.means && said.closes, k); assert.doesNotMatch(JSON.stringify(said), /undefined|\[object|conditionKey/, k); }
  const other = saidOf(entry("something-new", {}) as unknown as HealthSignal); assert.deepEqual([other.title, other.try], ["the headline of something-new", "do this"]);
});
test("nobody has looked: the checks are unknown, and not one of them is well", () => room(async (x) => {
  const p = await x.page(); assert.equal(p.looked, null); assert.equal(p.unknown, true); assert.deepEqual(p.checks.filter((c: any) => c.word === "unknown").length, 3); assert.ok(p.checks.filter((c: any) => c.since === null).every((c: any) => c.kind !== "ok"));
  const t = Date.now(); x.store.writeHeartbeat("watcher", t, "workshop"); x.to(t + 1000); assert.deepEqual((await x.page()).checks.map((c: any) => [c.word, c.kind]), [["kept", "ok"], ["clean", "ok"], ["as usual", "ok"], ["120 GB", "ok"], ["answers", "ok"]]);
  x.to(t + HOUR); assert.equal((await x.page()).checks[0].word, "unknown", "an hour ago is not now");
}));
test("a model server that does not answer is said, and is not taken for unknown", () => room(async (x) => { const c = (await x.page()).checks.at(-1); assert.deepEqual([c.word, c.kind], ["no answer", "danger"]); }, false));
test("the page and the terminal show the same entries, and a person says that they know in either", () => room(async (x) => {
  const t = Date.now(); x.store.raiseSignal(entry("factory-budget-reached", { factory: "shop", spentUsd: 10.4, factoryBudgetUsd: 10 }), t - 5000); const b = x.store.raiseSignal(entry("orphaned-worktree", { factoryId: "old", path: "/there" }), t - 4000);
  const p = await x.page(); assert.deepEqual(p.needs.map((n: any) => n.title).sort(), ["The budget of shop is used up", "The working folder of old is still there"]); assert.equal(needsALook(x.dir), 2);
  const [a] = p.needs.filter((n: any) => /budget/.test(n.title)); await x.s.act({ act: "know", id: a.id }); const r = await kiln(["health", "ack", b.id, "--host-dir", x.dir, "--by", "human@anna"]); assert.equal(r.code, 0, r.stderr);
  const q = await x.page(); assert.deepEqual([q.needs.length, q.seen.length, needsALook(x.dir)], [0, 2, 0]);
  const log = readFileSync(join(x.dir, "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((e) => /acknowledged/.test(e.type)); assert.equal(log.length, 2); assert.deepEqual([log[0].type, log[0].actor, Object.keys(log[0].data).sort()], [log[1].type, log[1].actor, Object.keys(log[1].data).sort()], "the same event from both");
}));
test("what was left for a time comes back when the time is over", () => room(async (x) => {
  const t = Date.now(), e = x.store.raiseSignal(entry("slow-model-load", { model: "m", waitedMs: 90000, baselineMeanMs: 9000 }), t); await x.s.act({ act: "later", id: e.id, for: "1h" });
  let p = await x.page(); assert.deepEqual([p.needs.length, p.later.length], [0, 1]); assert.ok(p.later[0].until > t); assert.equal(needsALook(x.dir, t), 0);
  x.to(t + HOUR + 5000); p = await x.page(); assert.deepEqual([p.needs.length, p.later.length], [1, 0]); assert.equal(needsALook(x.dir, t + HOUR + 5000), 1);
}));
test("a broken promise cannot be left for later, and never closes", () => room(async (x) => {
  raiseBrokenGuarantee(x.dir, x.store, { condition: "disallowed-egress", subject: "factory:shop", headline: "x", whyItMatters: "y", evidence: {}, directorAction: null }, Date.now()); const [n] = (await x.page()).needs; assert.deepEqual([n.word, n.mayWait, n.kind], ["Promise broken", false, "danger"]); assert.equal((await x.page()).checks[0].word, "broken", "also when nobody has looked since");
  await assert.rejects(x.s.act({ act: "later", id: n.id, for: "1h" }), refused(422, /cannot be left for later/)); await x.s.act({ act: "know", id: n.id }); assert.equal((await x.page()).seen.length, 1);
}));
test("an entry that has closed by itself is not opened again by saying that one knows of it, here or in the terminal", () => room(async (x) => {
  const e = x.store.raiseSignal(entry("orphaned-worktree", {}), 1000); x.store.resolveSignal(e.id, 2000); await assert.rejects(x.s.act({ act: "know", id: e.id }), refused(409, /closed by itself/)); await assert.rejects(x.s.act({ act: "later", id: e.id, for: "1d" }), refused(409, /closed by itself/));
  const r = await kiln(["health", "ack", e.id, "--host-dir", x.dir]); assert.equal(r.code, 1); assert.equal(json(r).state, "resolved"); assert.equal(x.store.getSignal(e.id)!.state, "resolved");
}));
test("the last crash stands by itself, and does not count as something to look at", () => room(async (x) => { x.store.raiseSignal(entry(REPORT, { gapMs: 7 * 60_000 }), Date.now()); const p = await x.page(); assert.equal(p.needs.length, 0); assert.match(p.crash.means, /for 7 min/); assert.equal(needsALook(x.dir), 0); }));
test("the bundle is shown whole before it is saved, and is the one of the terminal", () => room(async (x) => {
  x.store.raiseSignal(entry("orphaned-worktree", { path: "/there" }), 1000); const b = (x.s.bundle() as any), mine = JSON.parse(b.text), out = join(x.dir, "b.json"), config = fileURLToPath(new URL("../../../fixtures/kiln.config-valid", import.meta.url)); const r = await kiln(["health", "bundle", "--host-dir", x.dir, "--config-dir", config, "--out", out]); assert.equal(r.code, 0, r.stderr);
  const his = JSON.parse(readFileSync(out, "utf8")); for (const y of [mine, his]) delete y.generatedAt; assert.deepEqual(mine, his); assert.equal(b.entries, 1); assert.equal(b.secret, null); assert.ok(b.files.length >= 2);
}));
test("what is not asked for properly is refused", () => room(async (x) => {
  for (const [a, status, words] of [[{ act: "know" }, 400, /id/], [{ act: "know", id: "nope" }, 404, /no such entry/], [{ act: "fix", id: "x" }, 400, /does not know/], [{ act: "know", id: "x", for: "1h" }, 400, /does not know for/]] as const) await assert.rejects(x.s.act({ ...a }), refused(status, words));
  const e = x.store.raiseSignal(entry("orphaned-worktree", {}), 1000); for (const f of ["", "9h", "constructor", 5]) await assert.rejects(x.s.act({ act: "later", id: e.id, for: f }), refused(400, /for how long/));
}));
