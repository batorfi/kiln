// r69 T013, T014 (FR-012, FR-013): a person stops a step at any moment, the lane is free after it, and the record names them; and a word says when it was read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CourseLine } from "#contracts/course.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, Refusal, TurnInput, TurnResult } from "#durable/types.ts";

/** The only feature that a step made from outside may name. Where it leads does not matter here. */
const LOOK = "look:0123456789ab";
type Turn = (i: TurnInput) => Promise<TurnResult>;
const lane = (open = true): LaneApi & { held: Set<number>; waits: number } => { const held = new Set<number>(), l = { held, waits: 0, async acquire(step: number, o: { signal?: AbortSignal }) { if (!open) { l.waits++; await new Promise((_, no) => o.signal!.addEventListener("abort", () => { l.waits--; no(new Error("aborted")); }, { once: true })); } held.add(step); return { holder: step, since: Date.now() }; }, async release(step: number) { held.delete(step); }, holds: (step: number) => held.has(step) }; return l as never; };
const until = async (what: () => unknown): Promise<void> => { for (let i = 0; i < 150; i++) { if (await what()) return; await new Promise((r) => setTimeout(r, 15)); } throw new Error("it did not come"); };
const made = (r: unknown): number => { const id = (r as { id?: number }).id; if (id === undefined) throw new Error(JSON.stringify(r)); return id; };
const statusOf = async (f: Factory, id: number): Promise<string | undefined> => (await f.inspect()).tasks.find((t) => t.id === id)?.status;
interface Trial { f: Factory; lane: ReturnType<typeof lane>; lines: (CourseLine & { held?: true })[]; begin(role?: string): Promise<number>; ended(id: number): Promise<{ status: string; reason?: string }>; open(): Promise<Factory> }
async function trial(turn: Turn, run: (t: Trial) => Promise<void>, o: { closed?: boolean } = {}): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k69-stop-")), l = lane(!o.closed), lines: Trial["lines"] = [], open = (): Promise<Factory> => openFactory({ store: join(dir, "s"), lane: l, workers: { runTurn: turn }, courses: { note: (_s, x) => { lines.push(x); } } });
  const t: Trial = { f: await open(), lane: l, lines, open, begin: async (role = "worker") => made(await t.f.tasks.create("u1", "kiln.unit", { label: "one", steps: 1, needsLane: true, model: "m1", role, workspace: "/tmp", feature: LOOK, atLimit: "end" } as never, { kind: "factory" })),
    ended: async (id) => { await until(async () => (await statusOf(t.f, id)) === "terminal"); return (await t.f.inspect()).tasks.find((x) => x.id === id)!.outcome as never; } };
  try { await t.f.ready; await run(t); } finally { await t.f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
const hang: Turn = (i) => new Promise((_, no) => i.signal.addEventListener("abort", () => no(new Error("aborted")), { once: true }));
const events = async (f: Factory, type: string) => (await f.inspect()).outbox.filter((e) => e.type === type);

test("in the middle of a reply: it ends at once, named, with the lane free", async () => trial(hang, async (t) => {
  const id = await t.begin(); await until(() => t.lane.held.has(id)); assert.equal((await t.f.stopUnit(id, "human@anna")).status, "accepted"); const o = await t.ended(id); assert.equal(o.status, "aborted"); assert.equal(t.lane.held.size, 0);
  const e = await events(t.f, "unit.stop-asked"); assert.equal(e.length, 1); assert.equal(e[0]!.actor, "human@anna"); assert.equal((await events(t.f, "unit.aborted")).length, 1); assert.deepEqual(t.lines.filter((l) => l.k === "end").map((l) => [l.how, l.by]), [["stopped", "human@anna"]]);
}));
test("while it waits for the lane", async () => trial(hang, async (t) => { const id = await t.begin(); await until(() => t.lane.waits === 1); await t.f.stopUnit(id, "human@anna"); assert.equal((await t.ended(id)).status, "aborted"); assert.equal(t.lane.waits, 0); assert.equal(t.lane.held.size, 0); }, { closed: true }));
test("while a person is asked whether it may", async () => {
  const call = { id: "c", name: "write-file", arguments: { path: "x" } }; await trial(async (i) => ({ kind: "awaiting-approval", checkpoint: { ...i.checkpoint, awaitingDecision: call }, call }), async (t) => { const id = await t.begin(); await until(() => t.lines.some((l) => l.k === "wait" && l.for === "person")); await t.f.stopUnit(id, "human@anna"); assert.equal((await t.ended(id)).status, "aborted"); assert.equal(t.lane.held.size, 0); });
});
test("a worker that gives an empty answer when it is broken off is stopped, and not done", async () => trial(async (i) => { await hang(i).catch(() => {}); return { kind: "done", result: { label: "worker", results: [""] } }; }, async (t) => { const id = await t.begin(); await until(() => t.lane.held.has(id)); await t.f.stopUnit(id, "human@anna"); assert.equal((await t.ended(id)).status, "aborted"); }));
test("a judge can be stopped, and has decided nothing", async () => trial(hang, async (t) => { const id = await t.begin("code-reviewer"); await until(() => t.lane.held.has(id)); await t.f.stopUnit(id, "human@anna"); assert.equal((await t.ended(id)).status, "aborted"); assert.ok(!t.lines.some((l) => l.k === "decided")); }));
test("twice, by nobody, a step that is over, and one that is not there", async () => {
  let go!: () => void; const wait = new Promise<void>((r) => (go = r));
  await trial(async () => { await wait; return { kind: "done", result: { label: "worker", results: ["ok"] } }; }, async (t) => {
    const id = await t.begin(); await until(() => t.lane.held.has(id)); assert.equal(((await t.f.stopUnit(id, "factory")) as Refusal).reason, "not-authorized"); assert.equal((await events(t.f, "unit.stop-asked")).length, 0); go(); await t.ended(id);
    const late = (await t.f.stopUnit(id, "human@anna")) as Refusal; assert.equal(late.reason, "invalid-move"); assert.match(late.detail ?? "", /nothing to stop/); assert.equal(((await t.f.stopUnit(999, "human@anna")) as Refusal).reason, "invalid-move");
  });
  await trial(hang, async (t) => { const id = await t.begin(); await until(() => t.lane.held.has(id)); await Promise.all([t.f.stopUnit(id, "human@anna"), t.f.stopUnit(id, "human@ben")]); await t.ended(id); assert.equal((await events(t.f, "unit.stop-asked")).length, 1); });
});
test("closing the factory is no stop: the step goes on in the next one", async () => {
  let turns = 0; await trial((i) => { turns++; return turns === 1 ? hang(i) : Promise.resolve({ kind: "done", result: { label: "worker", results: ["ok"] } }); }, async (t) => { const id = await t.begin(); await until(() => turns === 1); await t.f.close(); t.lane.held.clear(); t.f = await t.open(); await t.f.ready; assert.equal((await t.ended(id)).status, "completed"); assert.equal((await events(t.f, "unit.aborted")).length, 0); assert.equal(t.lines.filter((l) => l.k === "begin").length, 2); });
});
test("a word says when it was read and before which reply, and stays where it was said", async () => {
  const seen: (readonly { text: string; reply: number }[] | undefined)[] = [], took: (string | undefined)[] = []; let n = 0, go!: () => void; const wait = new Promise<void>((r) => (go = r));
  await trial(async (i) => { n++; if (n === 1) await wait; seen.push(i.words); took.push(await i.steerNext?.(n)); return n < 3 ? { kind: "continue", checkpoint: { ...i.checkpoint, round: n - 1 } } : { kind: "done", result: { label: "worker", results: ["ok"] } }; }, async (t) => {
    const id = await t.begin(); await until(() => n === 1); await t.f.steer(id, "use the settings", "human@anna"); go(); await t.ended(id); assert.deepEqual(took, ["use the settings", undefined, undefined]); assert.deepEqual(seen, [[], [{ text: "use the settings", reply: 1 }], [{ text: "use the settings", reply: 1 }]]);
    const e = await events(t.f, "unit.word-read"); assert.deepEqual(e.map((x) => x.data), [{ unit: id, word: 0, reply: 1 }]); assert.ok(t.lines.some((l) => l.k === "word" && l.entry === 0 && l.n === 1));
  });
});
test("what a judge says is marked, and what it looks at is not", async () => {
  for (const [role, held] of [["code-reviewer", true], ["worker", undefined]] as const) await trial(async (i) => { i.note!({ k: "text", n: 1, add: "words" }); i.note!({ k: "read", path: "a.ts", lines: 1 }); return { kind: "done", result: { label: role, results: ["ok"], ...(held ? { verdict: "approve" as const } : {}) } }; }, async (t) => { await t.ended(await t.begin(role)); assert.equal(t.lines.find((l) => l.k === "text")!.held, held); assert.equal(t.lines.find((l) => l.k === "read")!.held, undefined); assert.equal(t.lines.some((l) => l.k === "decided"), held === true); });
});
