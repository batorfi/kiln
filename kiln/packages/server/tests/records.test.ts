// r61 T019 (FR-025, research R5, R6): a feature from its record alone, with real walks: running, stopped, archived, and with its archive gone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import { entriesOf, eventsSince, featureRecord, featuresOf, isWhole } from "#server/records.ts";
import { drive, INTERFACE, PLAIN } from "../../durable/tests/walk/support.ts";

const ME = "human@anna";
async function place(run: (x: { store: string; hostDir: string; open(): Promise<Factory>; read(feature: string): Promise<any> }) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k61-rec-")), store = join(dir, "s"), hostDir = join(dir, "host"), all: Factory[] = []; mkdirSync(hostDir);
  try { await run({ store, hostDir, open: async () => { const f = await openFactory({ store }); all.push(f); await f.ready; return f; }, read: (feature) => featureRecord({ store, feature, factory: "shop", hostDir, me: ME }) }); }
  finally { for (const f of all) await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
const spent = (hostDir: string, d: object): void => appendFileSync(join(hostDir, "events.jsonl"), `${JSON.stringify({ seq: 1, type: "model.request-settled", subject: "factory:shop", time: "2026-12-25T10:00:00.000Z", actor: "system", data: { role: "worker", servedModel: "big", provider: "p", locality: "remote", factory: "shop", row: "billing", tokens: { input: 5, output: 7 }, costUsd: 0.25, mismatch: false, ...d } })}\n`);

test("a feature under way: each gate with its decider, its note and where it was sent, each step, and what left the machine", () => place(async ({ store, hostDir, open, read }) => {
  const f = await open(); await f.walks.admit("a1", "billing", PLAIN); let sent = false;
  await drive(f, "billing", (g) => { if (g.gateKey === "3-spec" && !sent) { sent = true; return { kind: "reject", decidedBy: ME, target: "1-concept", note: "the limit is missing" } as never; } if (g.gateKey === "4-plan") return undefined; return { kind: "approve", decidedBy: g.gateKey === "2-architecture" ? "human@mara" : ME }; });
  spent(hostDir, {}); spent(hostDir, { locality: "local", costUsd: 0 }); spent(hostDir, { factory: "other" }); spent(hostDir, { row: "else" });
  const x = await read("billing"); assert.equal(x.line.outcome, "waits"); assert.equal(x.line.now, "waits at Work plan"); assert.equal(x.archive, null);
  const back = x.gates.find((g: any) => g.move === "rejected"); assert.deepEqual([back.name, back.by, back.target, back.note, back.round], ["Specification", "you", "Concept", "the limit is missing", 1]);
  assert.deepEqual(x.gates.filter((g: any) => g.name === "Specification").map((g: any) => g.round), [1, 2]); assert.ok(x.gates.some((g: any) => g.by === "mara")); assert.equal(x.gates.at(-1).state, "waits");
  assert.ok(x.steps.some((s: any) => s.what === "writes: Specification" && s.state === "done")); assert.equal(x.usd, 0.25); assert.deepEqual(x.requests.map((r: any) => r.place), ["elsewhere", "on this machine"]);
  assert.doesNotMatch(JSON.stringify({ ...x, gates: x.gates.map((g: any) => ({ ...g, gateId: 0, gateKey: 0 })) }), /human@|"author:/);
  assert.equal(await read("nobody"), null); const [line] = await featuresOf(store, ME); assert.deepEqual(line!.decided.map((d) => d.by).sort(), ["mara", "you"]); assert.equal(line!.gateId, x.gates.at(-1).gateId);
}));
test("the Roadmap gate that the factory opens itself is at round 1, though its name ends in the number of its task", () => place(async ({ open, read }) => {
  const f = await open(); for (let i = 0; i < 4; i++) await f.walks.admit(`a${i}`, `other-${i}`, PLAIN);
  await f.tasks.create("first-roadmap-gate:shop", "kiln.roadmap", { factory: "shop" }, { kind: "factory" }); let x: any; for (let i = 0; i < 100 && !x?.gates?.length; i++) { await new Promise((r) => setTimeout(r, 50)); x = await read("shop"); }
  const g = x.gates[0]; assert.ok(Number(g.gateId.split(":").at(-1)) > 1); assert.equal(g.round, 1); assert.equal((await f.brief(g.gateId) as any).orientation.round, 1);
}));

test("the list goes on from where it was read, also over a restart, and says the same as reading it all again", () => place(async ({ store, open, read }) => {
  let f = await open(); await f.walks.admit("a1", "one", PLAIN); await drive(f, "one", (g) => (g.gateKey === "3-spec" ? undefined : { kind: "approve" })); const before = await featuresOf(store); assert.equal(before.length, 1);
  await f.close(); assert.deepEqual(await featuresOf(store), before, "no owner is needed"); assert.ok((await read("one")).gates.length > 2);
  f = await open(); await drive(f, "one"); await f.walks.admit("a2", "two", INTERFACE); await drive(f, "two", (g) => (g.gateKey === "gate0" ? undefined : {}));
  const now = await featuresOf(store); assert.deepEqual(now.map((l) => [l.feature, l.outcome]), [["two", "waits"], ["one", "merged"]]); assert.equal(now[1]!.decided.reduce((n, d) => n + d.gates, 0), (await read("one")).gates.filter((g: any) => g.state === "decided").length);
}));
test("a finished feature keeps its notes and steps in the archive, and says so when that file is gone or was changed", () => place(async ({ store, open, read }) => {
  const f = await open(); await f.walks.admit("a1", "billing", PLAIN); let n = 0; await drive(f, "billing", (g) => (g.gateKey === "1-concept" && n++ === 0 ? { kind: "revise", note: "say for whom" } : {}));
  for (let i = 0; i < 400 && !(await withReader(store, async (r) => (await r.tasks({ kind: "kiln.row" })).length === 0)) && !(await featuresOf(store))[0]?.archived; i++) await new Promise((r) => setTimeout(r, 25));
  const whole = await read("billing"); assert.equal(whole.line.outcome, "merged"); assert.equal(whole.archive.trouble, null); assert.equal(whole.gates.find((g: any) => g.move === "asked for a revision").note, "say for whom");
  const file = join(store, "archive", readdirSync(join(store, "archive")).find((x) => x.endsWith(".kiln-archive"))!);
  writeFileSync(file, "{}\n"); assert.match((await read("billing")).archive.trouble, /not the one that was written/); rmSync(file);
  const less = await read("billing"); assert.match(less.archive.trouble, /is gone/); assert.equal(less.gates.length, whole.gates.length); assert.equal(less.gates.find((g: any) => g.move === "asked for a revision").note, undefined); assert.equal(less.steps.length, whole.steps.length);
}));
test("the entries one by one, the check of the whole record, and what came since", () => place(async ({ store, open }) => {
  const f = await open(); await f.walks.admit("a1", "billing", PLAIN); await drive(f, "billing", (g) => (g.gateKey === "7-verification" ? undefined : { decidedBy: ME }));
  const seen: number[] = []; let before: number | undefined, last = 0; do { const p = await entriesOf(store, before === undefined ? {} : { before }); last = p.last; seen.push(...p.entries.map((e) => e.seq)); before = p.older ?? undefined; } while (before !== undefined);
  assert.deepEqual(seen, Array.from({ length: last }, (_, i) => last - i)); assert.ok((await entriesOf(store, { feature: "billing" })).entries.every((e) => e.feature === "billing"));
  const v = await isWhole(store); assert.deepEqual(v.faults, []); assert.equal(v.ok, true); assert.equal(v.examined, last);
  assert.equal((await eventsSince(store, { seq: last - 3 })).events.length, 3); assert.equal((await eventsSince(store, { time: 0 })).events.length, last); assert.equal((await eventsSince(store, { time: Date.now() + 60_000 })).events.length, 0);
}));
