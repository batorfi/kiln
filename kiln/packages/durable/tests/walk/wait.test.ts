// r66 T015 to T017 (FR-005, FR-006, FR-008, research R4): a feature waits for another one. The gate leaves "Needs you", decides nothing, and comes back by itself.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { OnBoard } from "#contracts/meetings.ts";
import type { Factory } from "#durable/factory.ts";
import type { Meets } from "#durable/walk/meet.ts";
import { moveHere, walkTo } from "./support.ts";
import { other, playedBoard } from "./support-child/board.ts";
import { events, ME } from "./support-child/building.ts";
import { openPlayed, whole } from "./support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "./support-child/roadmap.ts";

const GATE = "gate:retry:4-plan:1", FOR = { store: "/other", feature: "vouchers" }, wait = (f: Factory, key = "w", by = ME, gate = GATE, to = FOR) => f.meetAct(gate, key, by, { do: "wait", for: to });
const until = async (is: () => boolean | Promise<boolean>, what: string): Promise<void> => { for (let i = 0; i < 300; i++) { if (await is()) return; await new Promise((r) => setTimeout(r, 20)); } assert.fail(`it did not come: ${what}`); };
const inNeeds = async (f: Factory): Promise<boolean> => (await f.needs()).some((n) => n.gateId === GATE), meets = async (f: Factory): Promise<Meets> => ((await f.brief(GATE))!.evidence as unknown as { meets: Meets }).meets;
async function on(b: ReturnType<typeof playedBoard>, run: (f: Factory, again: () => Promise<Factory>) => Promise<void>, host?: object): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k66w-")), open = async (): Promise<Factory> => { const o = { ...whole(dir), others: b }; return openPlayed(dir, { ...o, ...(host ? { host } : {}) } as never); }; let f = await open();
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "4-plan"); await until(() => b.mine.get("retry")?.gate === "4-plan", "the board"); await run(f, async () => { await f.close(); f = await open(); await f.ready; return f; }); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
test("the gate leaves \"Needs you\", stays open, and is back when the other feature is merged, dropped, stopped or sent back", async () => {
  for (const [now, what] of [[{ state: "merged" }, "merged"], [{ state: "dropped" }, "dropped"], [{ state: "failed" }, "stopped"], [{ state: "stands-still", since: 9 }, "stopped"], [{ place: 6, gate: "4-plan" }, "sent-back"], [null, "dropped"]] as [Partial<OnBoard> | null, string][]) {
    const b = playedBoard([other()]); await on(b, async (f) => {
      assert.equal(await inNeeds(f), true); assert.equal((await wait(f)).status, "applied"); assert.equal(await inNeeds(f), false); assert.equal(b.mine.get("retry")!.waitsFor?.feature, "vouchers");
      const m = await meets(f); assert.deepEqual([m.wait!.title, m.wait!.by, m.wait!.now!.gateName, m.wait!.ended], ["Vouchers", ME, "Implementation", undefined]); assert.equal((await f.gates.state(GATE)).state, "waiting", "nothing is decided");
      b.becomes([other({ task: 5 })]); await new Promise((r) => setTimeout(r, 60)); assert.equal(await inNeeds(f), false, "it goes on, so this one waits on");
      b.becomes(now ? [other(now)] : []); await until(() => inNeeds(f), what); assert.equal((await meets(f)).wait!.ended!.what, what); assert.equal(b.mine.get("retry")!.waitsFor, null);
      assert.deepEqual((await events(f, "gate.waits")).map((e) => e.data), [{ gate: GATE, feature: "retry", other: "vouchers", factory: "shop-web", by: ME }]); assert.deepEqual((await events(f, "gate.wait-ended")).map((e) => e.data), [{ gate: GATE, feature: "retry", what, by: null }]);
    });
  }
});
test("a person ends the waiting, and a decision ends it too", () => { const b = playedBoard([other()]); return on(b, async (f) => {
  await wait(f); assert.equal((await f.meetAct(GATE, "e", ME, { do: "end-wait" })).status, "applied"); assert.equal(await inNeeds(f), true); assert.equal((await f.meetAct(GATE, "e2", ME, { do: "end-wait" })).status, "refused"); assert.equal((await f.meetAct(GATE, "e", ME, { do: "end-wait" })).status, "repeat");
  assert.equal((await wait(f, "w2")).status, "applied"); const v = await f.walks.state("retry"); const { outcome } = await moveHere(f, "retry", v as never, { kind: "approve" }, "go"); assert.equal(outcome.status, "committed");
  assert.deepEqual((await events(f, "gate.wait-ended")).map((e) => [(e.data as { what: string }).what, (e.data as { by: string }).by]), [["person", ME], ["decided", "script:r14"]]); await until(() => b.mine.get("retry")?.waitsFor === null, "the board");
}); });
test("sent to another gate while it waits, the waiting is over", () => { const b = playedBoard([other()]); return on(b, async (f) => { await wait(f); await f.walks.move("retry", "back", { kind: "reject", decidedBy: ME, target: "3-spec", note: "Other." }); assert.deepEqual((await events(f, "gate.wait-ended")).map((e) => (e.data as { what: string }).what), ["decided"]); }); });
test("who may, where, and for whom; a circle is refused with its reason; the same key again is the same answer", () => { const b = playedBoard([other(), other({ feature: "gone", state: "merged" })]); return on(b, async (f) => {
  const why = async (p: ReturnType<typeof wait>): Promise<string> => { const r = await p; assert.equal(r.status, "refused"); return (r as { detail: string }).detail; };
  assert.match(await why(wait(f, "a", "factory")), /only a person/); assert.match(await why(wait(f, "b", ME, "gate:retry:3-spec:1")), /at Work plan and at Merge/); assert.match(await why(wait(f, "c", ME, GATE, { ...FOR, feature: "gone" })), /no longer under way/);
  assert.match(await why(wait(f, "d", ME, GATE, { ...FOR, feature: "nobody" })), /not under way in this project/); assert.match(await why(wait(f, "e", ME, GATE, { store: "/me", feature: "retry" })), /cannot wait for itself/);
  b.others = [other({ waitsFor: { store: "/me", feature: "retry", title: "Retry a payment", factory: "shop" } })]; assert.match(await why(wait(f, "g")), /“Vouchers” cannot be waited for: “Vouchers” waits for this feature\. If both waited, neither would go on/); assert.equal(await inNeeds(f), true);
  b.others = [other()]; assert.equal((await wait(f, "h")).status, "applied"); assert.equal((await wait(f, "h")).status, "repeat"); assert.match(await why(wait(f, "i")), /waits already for “Vouchers”/);
}); });
test("one that stands still already can be waited for, until it stands still anew", () => { const still = other({ state: "stands-still", since: 5 }), b = playedBoard([still]); return on(b, async (f) => {
  await wait(f); b.becomes([still]); await new Promise((r) => setTimeout(r, 60)); assert.equal(await inNeeds(f), false); b.becomes([other({ state: "stands-still", since: 6 })]); await until(() => inNeeds(f), "it stopped again");
}); });
test("after a start it waits on, or hears at once what happened meanwhile", () => { const b = playedBoard([other()]); return on(b, async (f, again) => {
  await wait(f); let g = await again(); assert.equal(await inNeeds(g), false); b.others = [other({ state: "merged" })]; g = await again(); await until(() => inNeeds(g), "what happened while it was closed"); assert.equal((await meets(g)).wait!.ended!.what, "merged");
}); });
test("after the other one is merged main comes in, and the planned files that it changed are named", () => { const b = playedBoard([other({ changed: ["src/retry.ts", "src/v.ts"] })]), brought: string[] = []; return on(b, async (f) => {
  await wait(f); b.becomes([other({ state: "merged", changed: ["src/retry.ts", "src/v.ts"] })]); await until(() => inNeeds(f), "the end"); const w = (await meets(f)).wait!;
  assert.deepEqual([w.main, w.changed, brought], [{ commit: "c0", ahead: 9, brought: true, conflicts: [] }, [{ path: "src/retry.ts", task: 2 }], ["retry"]]);
}, { bring: async (_c: unknown, o: { feature: string }) => { brought.push(o.feature); return { commit: "c0", name: "main", asked: null, ahead: 9, conflicts: [], brought: true }; } }); });
test("a file that needs no warning is no meeting any more, until somebody takes that back", () => { const b = playedBoard([other()]); return on(b, async (f) => {
  const set = (path: string, on = true, by = ME) => f.meetAct(null, `q:${path}:${on}`, by, { do: "quiet", path, on }); assert.equal((await meets(f)).with[0]!.files.length, 1); assert.equal((await set("./src/retry.ts")).status, "applied"); assert.equal((await meets(f)).with.length, 0);
  await set("src/retry.ts", false); assert.equal((await meets(f)).with[0]!.files.length, 1); await set("src/"); assert.equal((await meets(f)).with.length, 0); for (const p of ["../x", "/etc/passwd", "**", "", "a/.git/x", "~/x"]) assert.equal((await set(p)).status, "refused", p); assert.equal((await set("a.ts", true, "factory")).status, "refused");
  assert.deepEqual((await events(f, "warning.set")).map((e) => [(e.data as { path: string }).path, (e.data as { on: boolean }).on]), [["src/retry.ts", true], ["src/retry.ts", false], ["src", true]]);
}); });
