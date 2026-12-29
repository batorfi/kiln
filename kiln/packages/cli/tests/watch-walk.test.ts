// r69 T030, T031 (FR-018, SC-001, SC-003, SC-005, SC-006): a whole feature with played models: everything that each step did stands in its course, in that order and nothing else; no judge is heard before it has decided; watching changes nothing; and the words of the steps lie in no other file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import type { CourseLine } from "#contracts/course.ts";
import { v2 } from "#contracts/flow/v2.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { buildDiagnosticBundle } from "#server/health/bundle.ts";
import { messageOf } from "#server/insight/export.ts";
import { toolsOf } from "#server/insight/tools-file.ts";
import { partsOf, traceOf } from "#server/insight/trace.ts";
import { featureRecord } from "#server/records.ts";
import { walkTo } from "../../durable/tests/walk/support.ts";
import { turnsIn } from "../../durable/tests/walk/support-child/feature-owner.ts";
import { watchRoom, type Watched } from "./support/watch-room.ts";

const MARK = "ZEBRA-7731", judges = v2.roster.judges as readonly string[];
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n), s = statSync(p, { throwIfNoEntry: false }); return !s || s.isSocket() ? [] : s.isDirectory() ? files(p) : [p]; });
/** What a turn does, and what must stand in its course. */
const does = (role: string, n: number): CourseLine[] => [{ k: "ask", n: 1, most: 20, ms: 60_000, tokens: 1000, model: "played" }, { k: "read", path: `${role}-${n}/one.md`, lines: 3 }, { k: "search", words: `${MARK} ${role}`, found: 2 }, { k: "think", n: 1, add: `${MARK} thought` }, { k: "text", n: 1, add: `${MARK} words` }, { k: "reply", n: 1, ms: 5, think: `${MARK} thought`, text: `${MARK} words`, tokens: 5, usd: 0 }, ...(judges.includes(role) ? [] : [{ k: "change", path: `${role}-${n}/two.md`, lines: [{ is: "new", text: MARK }], more: 1, less: 0 } as CourseLine])];
interface Seen { turns: { role: string; n: number }[]; early: string[]; judged: Set<string> }
async function walk(watched: boolean, then: (w: Watched, s: Seen, dir: string) => Promise<void>): Promise<void> {
  let dir = "", room: Watched | null = null, over = false, looks = 0; const s: Seen = { turns: [], early: [], judged: new Set() };
  await watchRoom({ acts: async ({ role, n, note }) => {
    s.turns.push({ role, n }); for (const l of does(role, n)) note(l); if (watched) await new Promise((r) => setTimeout(r, 100)); if (!room || !judges.includes(role)) return;
    const unit = (await room.steps()).findLast((x) => x.state === "runs")!.unit, all = JSON.stringify([(await room.watch(["--step", String(unit), "--json"])).out, (await room.watch(["--step", String(unit), "--all"])).out, await room.g.now()]); if (all.includes(`${MARK} words`) || all.includes(`${MARK} thought`)) s.early.push(role); assert.match(all, /one\.md/, "what it read is shown"); s.judged.add(role);
  } }, async (w) => {
    dir = join(w.store, ".."); await walkTo(w.f, "retry", "9-pr"); over = true; await then(w, s, dir); assert.ok(!watched || looks > 5, String(looks));
  }, async (w) => { room = w; if (watched) void (async () => { while (!over) { await w.watch(["--once"]).catch(() => {}); looks++; await new Promise((r) => setTimeout(r, 20)); } })(); });
}
let briefs: string[] = [];
test("every read, search, change and command of every step stands in its course, in order; no judge is heard too early; and its words lie in no other file", async () => {
  await walk(false, async (w, s, dir) => {
    briefs = turnsIn(dir).map((t) => `${t.role}\n${t.brief}`); const r = (await featureRecord({ store: w.store, hostDir: w.hostDir, factory: "default", feature: "retry" }))!, counts = new Map<string, number>(); let seen = 0;
    for (const step of r.steps) { const v = JSON.parse((await w.watch(["--step", String(step.unit), "--json"])).out), role = r.steps.find((x) => x.unit === step.unit)!.role!, n = (counts.get(role) ?? 0) + 1; counts.set(role, n); const did = v.course.lines.filter((l: any) => !["begin", "wait", "end", "run", "said", "ran", "decided"].includes(l.k)).map(({ at, held, ...l }: any) => l); assert.deepEqual(did, /* the pieces of a reply are gone once it is there as a whole */ does(role, n).filter((l) => l.k !== "think" && l.k !== "text"), `${role} ${n}`); assert.deepEqual([v.course.lines[0].k, v.course.lines.some((l: any) => l.k === "end")], ["begin", true]); if (judges.includes(role)) assert.ok(v.course.lines.some((l: any) => l.k === "decided"), role); seen++; }
    assert.equal(seen, s.turns.length); assert.ok(seen >= 12, String(seen)); assert.deepEqual(s.early, []); assert.ok(s.judged.size >= 2, [...s.judged].join());
    // FR-018: apart from the courses
    const holds = (d: string): string[] => files(d).filter((f) => readFileSync(f).includes(MARK)); assert.deepEqual(holds(dir).filter((f) => !/\/(turns|commits)\.txt$/.test(f)), []); const kept = holds(w.hostDir); assert.ok(kept.length >= 12); assert.deepEqual(kept.filter((f) => !f.includes("/courses/")), []);
    const now = Date.now(), t = traceOf(r, toolsOf(w.hostDir, "default", "retry", now), "default", now); assert.equal(JSON.stringify(messageOf("default", partsOf(t).map((part) => ({ trace: t, part })))).includes(MARK), false, "nor in what is sent as a trace");
    const shop = new WorkshopStore(join(w.configDir, "workshop")); try { const b = JSON.stringify(buildDiagnosticBundle(w.hostDir, shop, w.configDir, Date.now())); assert.equal(b.includes(MARK), false); assert.equal(b.includes("courses"), false); } finally { shop.close(); }
  });
});
test("the same feature, watched all the time: the same requests with the same words", async () => {
  await walk(true, async (_w, s, dir) => { assert.deepEqual(turnsIn(dir).map((t) => `${t.role}\n${t.brief}`), briefs); assert.deepEqual(s.early, []); });
});
