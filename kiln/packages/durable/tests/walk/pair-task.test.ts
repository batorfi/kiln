// r66 T022, T023 (FR-009 to FR-015, research R6, R10): features are tried together while Merge is open, one after another, and no gate waits for it. The trial itself is played here; `cli/tests/pair-trial.test.ts` has the real one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { OnBoard } from "#contracts/meetings.ts";
import type { Factory } from "#durable/factory.ts";
import type { PairTrial, TogetherApi, TrialEnd } from "#durable/types.ts";
import type { Meets } from "#durable/walk/meet.ts";
import { moveHere, walkTo } from "./support.ts";
import { other, playedBoard } from "./support-child/board.ts";
import { approveSafePoint, events, ME, workers } from "./support-child/building.ts";
import { openPlayed, whole } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "./support-child/roadmap.ts";

const GATE = "gate:retry:9-pr:1", FITS: TrialEnd = { state: "fits", ms: 5 }, FAILS: TrialEnd = { state: "fails", ms: 9, command: "npm test", says: "expected 6", places: [{ name: "total", by: "this", at: { file: "src/retry.ts", line: 2 }, gone: false, used: { file: "src/v.ts", line: 7 } }, { name: "old", by: "other", at: { file: "src/v.ts", line: 1 }, gone: true, used: { file: "src/page.ts", line: 3 } }] };
const written = (x: Partial<OnBoard> = {}): OnBoard => other({ gate: "7-verification", gateName: "Verification", place: 10, built: true, head: "v1", state: "waits", task: null, of: null, planned: [{ path: "src/v.ts", task: { n: 6, title: "Redeem", built: 7 } }], ...x });
const until = async (is: () => boolean | Promise<boolean>, what: string): Promise<void> => { for (let i = 0; i < 400; i++) { if (await is()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(`it did not come: ${what}`); };
interface Played extends TogetherApi { main_: string; tried: string[]; ended: number; gives: Map<string, TrialEnd>; hold: Promise<void> | null }
/** `gives`: by the commits of the others. */
function trials(gives: Record<string, TrialEnd> = {}): Played {
  const p: Played = { main_: "m1", tried: [], ended: 0, gives: new Map(Object.entries(gives)), hold: null, main: async () => p.main_,
    try: async (_c, x) => { x.began(); const what = x.others.map((o) => o.head).join("+"); p.tried.push(what); if (p.hold) await Promise.race([p.hold, new Promise((_, no) => x.signal.addEventListener("abort", () => { p.ended++; no(x.signal.reason); }, { once: true }))]); return p.gives.get(what) ?? FITS; } };
  return p;
}
const meets = async (f: Factory): Promise<Meets> => ((await f.brief(GATE))!.evidence as unknown as { meets: Meets }).meets, tried = async (f: Factory) => (await events(f, "pair.tried")).map((e) => e.data as { others: string[]; state: string; main: string; by: string | null });
async function atMerge(b: ReturnType<typeof playedBoard>, t: Played, run: (f: Factory, dir: string, again: () => Promise<Factory>) => Promise<void>, now = { at: 0 }): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k66r-")), open = (): Promise<Factory> => openPlayed(dir, { ...whole(dir), others: b, together: t, now: () => Date.now() + now.at } as never); let f = await open();
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "5-checkpoint"); await f.allowCommands("retry", "allow", ME, { commands: ["npm test"] }); await approveSafePoint(f); await walkTo(f, "retry", "9-pr"); await run(f, dir, async () => { await f.close(); f = await open(); await f.ready; return f; }); }
  finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}

test("each one whose code is written is tried, one after another, and then all that fit at once; one that is still built is not", () => { const b = playedBoard([written(), written({ feature: "limits", title: "Retry limits", head: "l1", began: 9 }), other({ feature: "early", title: "Early" })]), t = trials(); return atMerge(b, t, async (f) => {
  await until(async () => (await tried(f)).length === 3, "all three"); assert.deepEqual([...t.tried.slice(0, 2)].sort(), ["l1", "v1"]); assert.equal(t.tried[2]!.split("+").sort().join(), "l1,v1");
  const m = (await meets(f)).together!; assert.deepEqual(m.trials.map((x) => [x.title, x.state, x.now, x.old]).sort(), [["Retry limits", "fits", "done", undefined], ["Vouchers", "fits", "done", undefined]]); assert.deepEqual([m.can, m.all?.state, m.all?.old], [true, "fits", undefined]);
  await new Promise((r) => setTimeout(r, 100)); assert.equal(t.tried.length, 3, "nothing is tried twice"); assert.deepEqual((await tried(f)).map((x) => [x.state, x.main, x.by]), [["fits", "m1", null], ["fits", "m1", null], ["fits", "m1", null]]);
}); });
test("the gate opens and is decided while a trial still runs, and the decision ends the trial", () => { const b = playedBoard([written()]), t = trials(); t.hold = new Promise(() => {}); return atMerge(b, t, async (f) => {
  await until(() => t.tried.length === 1, "the trial"); const m = (await meets(f)).together!; assert.deepEqual([m.trials[0]!.now, m.trials[0]!.state, typeof m.trials[0]!.began], ["runs", undefined, "number"]);
  const brief = await f.brief(GATE), v = await f.walks.state("retry"), { outcome } = await moveHere(f, "retry", v as never, { kind: "approve" }, "go"); assert.ok(brief); assert.equal(outcome.status, "committed"); await until(() => t.ended === 1, "its end"); assert.equal((await tried(f)).length, 0);
}); });
test("what fails only with both stands at the gate with its places and tasks, is on the board for the other one, and holds nothing back", () => { const b = playedBoard([written()]), t = trials({ v1: FAILS }); return atMerge(b, t, async (f) => {
  const before = (await f.brief(GATE))!.stateVersion; await until(async () => (await tried(f)).length === 1, "the trial"); const x = (await meets(f)).together!.trials[0]!; assert.deepEqual([x.state, x.command, x.says], ["fails", "npm test", "expected 6"]);
  assert.deepEqual(x.places, [{ name: "total", changedBy: "this", at: { file: "src/retry.ts", line: 2, task: 2 }, gone: false, usedAt: { file: "src/v.ts", line: 7, task: 6 } }, { name: "old", changedBy: "other", at: { file: "src/v.ts", line: 1, task: 6 }, gone: true, usedAt: { file: "src/page.ts", line: 3, task: 3 } }]);
  assert.deepEqual(b.results.map((r) => [r.by.feature, r.trial.other.feature, r.trial.state]), [["retry", "vouchers", "fails"]]); assert.equal((await f.brief(GATE))!.stateVersion, before, "no decision goes stale because of it"); assert.equal(t.tried.length, 1, "one that does not fit is not tried with all");
  const v = await f.walks.state("retry"); assert.equal((await moveHere(f, "retry", v as never, { kind: "approve" }, "go")).outcome.status, "committed");
}); });
test("another commit makes a result old; it is tried anew after ten minutes, or at once when a person asks", () => { const b = playedBoard([written()]), t = trials(), now = { at: 0 }; return atMerge(b, t, async (f) => {
  await until(async () => (await tried(f)).length === 1, "the first"); b.becomes([written({ head: "v2" })]); await new Promise((r) => setTimeout(r, 120)); assert.equal(t.tried.length, 1); let x = (await meets(f)).together!.trials[0]!; assert.deepEqual([x.old, x.now, x.state], [true, "done", "fits"]);
  assert.equal((await f.meetAct(GATE, "again", ME, { do: "again", other: { store: "/other", feature: "vouchers" } })).status, "applied"); await until(async () => (await tried(f)).length === 2, "asked for"); x = (await meets(f)).together!.trials[0]!; assert.deepEqual([x.old, x.now, (await tried(f))[1]!.by], [undefined, "done", ME]);
  assert.equal((await f.meetAct(GATE, "again", ME, { do: "again", other: { store: "/other", feature: "vouchers" } })).status, "repeat"); await new Promise((r) => setTimeout(r, 80)); assert.equal(t.tried.length, 2, "the same key does it once");
  t.main_ = "m2"; b.becomes([written({ head: "v2" })]); await new Promise((r) => setTimeout(r, 80)); assert.equal(t.tried.length, 2); now.at = 11 * 60_000; b.becomes([written({ head: "v2" })]); await until(async () => (await tried(f)).length === 3, "after ten minutes"); assert.equal((await tried(f))[2]!.main, "m2");
}, now); });
test("who may ask, where, and for whom", () => { const b = playedBoard([written(), other({ feature: "early" })]), t = trials(); return atMerge(b, t, async (f) => {
  await until(async () => (await tried(f)).length === 1, "the first"); const ask = async (key: string, o: object = {}, by = ME, gate = GATE): Promise<string> => { const r = await f.meetAct(gate, key, by, { do: "again", ...o } as never); assert.equal(r.status, "refused"); return (r as { detail: string }).detail; };
  assert.match(await ask("a", {}, "factory"), /only a person/); assert.match(await ask("b", {}, ME, "gate:retry:4-plan:1"), /at Merge/); assert.match(await ask("c", { other: { store: "/other", feature: "early" } }), /not past Implementation/); t.hold = new Promise(() => {});
  assert.equal((await f.meetAct(GATE, "d", ME, { do: "again" })).status, "applied"); await until(() => t.tried.length === 2, "it runs"); assert.match(await ask("e"), /tries them already/);
}); });
test("closed while it runs, it leaves no result, and after a start it is tried once", () => { const b = playedBoard([written()]), t = trials(); t.hold = new Promise(() => {}); return atMerge(b, t, async (_f, _d, again) => {
  await until(() => t.tried.length === 1, "the trial"); t.hold = null; const g = await again(); assert.equal(t.ended, 1); await until(async () => (await tried(g)).length === 1, "after the start"); assert.equal(t.tried.length, 2); const h = await again(); await new Promise((r) => setTimeout(r, 150)); assert.equal(t.tried.length, 2); assert.equal((await meets(h)).together!.trials[0]!.state, "fits");
}); });
test("a trial that breaks is said, and is not begun again and again; of a restricted feature the record has no name", () => { const b = playedBoard([written({ title: null })]), t = trials(); t.try = async (_c, x) => { x.began(); t.tried.push("x"); throw new Error("the disk is full"); }; return atMerge(b, t, async (f) => {
  await until(async () => (await tried(f)).length === 1, "the first"); await new Promise((r) => setTimeout(r, 150)); assert.equal(t.tried.length, 1); const x = (await meets(f)).together!.trials[0]!; assert.equal(x.state, "not-tried"); assert.match(x.why!, /the disk is full/); assert.deepEqual((await tried(f))[0]!.others, ["restricted"]);
}); });
test("nobody else past Implementation: nothing is tried, and the gate says so", () => { const b = playedBoard([other()]), t = trials(); return atMerge(b, t, async (f) => { assert.deepEqual((await meets(f)).together, { can: true, trials: [] }); assert.equal(t.tried.length, 0); }); });

// ── the other feature hears of it ──
const TRIAL: PairTrial = { other: { store: "/me", feature: "retry", factory: "shop" }, title: "Retry a payment", heads: ["v1", "r1", "m1"], state: "fails", gate: "gate:vouchers:9-pr:1", at: 5, command: "npm test", says: "expected 6, got 7", places: [{ name: "total", changedBy: "this", at: { file: "src/v.ts", line: 1, task: 6 }, gone: false, usedAt: { file: "src/retry.ts", line: 3, task: 2 } }] };
const building = async (b: ReturnType<typeof playedBoard>, failsAt: number, run: (f: Factory, dir: string) => Promise<void>): Promise<void> => {
  const dir = mkdtempSync(join(tmpdir(), "k66f-")), f = await openPlayed(dir, { ...whole(dir, { says: (_t, n) => (n === failsAt ? { exit: 1, output: "1 test failed" } : undefined) }), others: b }); b.results.push({ by: { store: "/other", feature: "vouchers" }, trial: TRIAL });
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "4-plan"); await run(f, dir); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
};
const toMerge = async (f: Factory, gate: "6-review" = "6-review"): Promise<void> => { await walkTo(f, "retry", "5-checkpoint"); await f.allowCommands("retry", "allow", ME, { commands: ["npm test"] }); await approveSafePoint(f); await walkTo(f, "retry", gate); };
test("the other feature reads the same finding at its next gate, until the one that found it is gone", () => { const b = playedBoard([written({ gate: "9-pr", gateName: "Merge" })]); return building(b, 0, async (f) => {
  const found = async () => ((await f.brief("gate:retry:4-plan:1"))!.evidence as unknown as { meets: Meets }).meets.found; assert.deepEqual((await found())?.map((x) => [x.title, x.gateName, x.merged, x.trial.command, x.trial.places!.length]), [["Vouchers", "Merge", false, "npm test", 1]]);
  b.others = [written({ state: "dropped" })]; assert.equal(await found(), undefined); b.others = [written({ state: "waits" })]; b.results[0] = { ...b.results[0]!, trial: { ...TRIAL, state: "fits" } }; assert.equal(await found(), undefined);
}); });
test("its worker gets the finding when the same command fails after the first one is in main, and not before", async () => {
  for (const [state, command, gets] of [["merged", "npm test", true], ["waits", "npm test", false], ["merged", "npm run lint", false]] as const) { const b = playedBoard([written({ state })]); await building(b, 3, async (f, dir) => {
    b.results[0] = { ...b.results[0]!, trial: { ...TRIAL, command } }; await toMerge(f); const again = workers(dir).filter((w) => /What failed after try/.test(w)); assert.equal(again.length, 1); assert.equal(/Another feature that this one has to follow/.test(again[0]!), gets, `${state} ${command}`);
    if (gets) { assert.match(again[0]!, /"Vouchers" is in main now[\s\S]*"Vouchers" changed `total` \(src\/v\.ts:1\), and this feature uses it in src\/retry\.ts:3[\s\S]*expected 6, got 7/); assert.ok(workers(dir).filter((w) => !/What failed/.test(w)).every((w) => !/has to follow/.test(w))); }
  }); }
});
