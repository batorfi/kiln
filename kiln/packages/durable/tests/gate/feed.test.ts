// r54 T012, T013 (R4, R11): what a person sends from their Feed to a gate or to a step, and takes back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { startOwner } from "#durable/owner.ts";
import type { LaneApi, TurnInput, WorkersApi } from "#durable/types.ts";
import { openReader } from "#durable/library/open.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { drive } from "../walk/support.ts";

const ANNA = "human@anna", held = new Set<number>();
const lane: LaneApi = { async acquire(step) { held.add(step); return { holder: step, since: 1 }; }, async release(step) { held.delete(step); }, holds: (step) => held.has(step) };
async function withFactory(run: (f: Factory, seen: TurnInput[], store: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k54-feed-")), seen: TurnInput[] = [], store = join(dir, "s");
  const workers: WorkersApi = { runTurn: async (i) => { seen.push(i); return { kind: "done", result: { label: i.role, results: ["done"] } }; } };
  const owner = await startOwner({ store, lane, workers }), f = owner.factory;
  try { await f.ready; await run(f, seen, store); } finally { await owner.stop().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
type Out = { status?: string; reason?: string; detail?: string; is?: string };
const act = async (f: Factory, key: string, command: Parameters<Factory["feedAct"]>[1]) => (await f.feedAct(key, command, ANNA)) as Out;
const real = { workspace: "/tmp/none", roles: { author: { role: "planner", model: "m" }, judge: { role: "verifier", model: "m" } } };
const walk = { flow: "v2" as const, facts: { paths: ["src/a.ts"], labels: [], journeys: [] }, script: { real } };
const events = async (store: string) => { const r = await openReader(store); try { return await collect(readRecord(fromReader(r))); } finally { await r.close(); } };
const types = async (store: string): Promise<string[]> => (await events(store)).map((e) => e.type).filter((t) => t.startsWith("feed."));
const fed = async (f: Factory, gateId: string) => ((await f.brief(gateId)) as unknown as { evidence: { fromFeed: { text?: string; title?: string; attachedBy: string }[] } }).evidence.fromFeed;

test("evidence stands at the gate with its text and its person, starts no judge, and goes with its text when it is taken back", () => withFactory(async (f, seen, store) => {
  await f.walks.admit("a1", "fast", walk);
  const at = await f.walks.next("fast"), gateId = at.openGate!.gateId, turns = seen.length;
  const attach = { do: "attach", gateId, itemId: "i1", title: "A measurement", text: "PHRASE 1.2 GB" } as const;
  assert.equal((await act(f, "c1", attach)).status, "applied"); assert.equal((await act(f, "c1", attach)).status, "repeat");
  assert.match((await act(f, "c2", attach)).detail!, /at this gate already/);
  assert.deepEqual((await fed(f, gateId)).map((x) => [x.title, x.text, x.attachedBy]), [["A measurement", "PHRASE 1.2 GB", ANNA]]);
  assert.equal(seen.length, turns, "no judge and no other step was asked");
  assert.equal((await act(f, "c1", { do: "state", place: "gate-evidence", target: gateId })).is, "there");
  assert.equal((await act(f, "c1", { do: "detach", gateId, itemId: "i1" })).status, "applied"); assert.equal((await act(f, "c1", { do: "detach", gateId, itemId: "i1" })).status, "repeat");
  assert.deepEqual(await fed(f, gateId), []);
  assert.equal((await act(f, "c1", { do: "state", place: "gate-evidence", target: gateId })).is, "gone");
  assert.equal((await act(f, "c3", attach)).status, "applied", "it can be put there again");
  const client = await connect(channelSocketPath(store));
  try { const p = (await client.feedAct("look", { do: "places" }, ANNA)) as unknown as { gates: { id: string }[]; steps: string[] }; assert.ok(p.gates.some((g) => g.id === gateId)); assert.deepEqual(p.steps, ["specify", "plan", "verify"]); } finally { client.close(); }
  await drive(f, "fast", (_g, n) => (n === 0 ? { kind: "approve" } : undefined));
  assert.equal((await act(f, "c3", { do: "detach", gateId, itemId: "i1" })).reason, "stale", "it was decided with it"); assert.equal((await act(f, "c3", { do: "state", place: "gate-evidence", target: gateId })).is, "used");
  assert.equal((await act(f, "c4", { ...attach, itemId: "i2" })).reason, "stale");
  assert.equal((await act(f, "c5", { ...attach, gateId: "gate:nope:4-plan:1" })).reason, "unknown-gate");
  assert.match((await act(f, "c6", { ...attach, text: " " })).detail!, /no text/); assert.match((await act(f, "c7", { ...attach, text: "x".repeat(100_001) })).detail!, /at most 100000/);
  assert.deepEqual(await types(store), ["feed.evidence-attached", "feed.evidence-taken-back", "feed.evidence-attached"]);
  assert.ok(!JSON.stringify(await events(store)).includes("PHRASE"), "no event holds a word of it");
}));

test("a question waits for its step, is read once by the first that fits, and by nobody after it was taken back", () => withFactory(async (f, seen, store) => {
  assert.equal((await act(f, "q1", { do: "ask", step: "plan", feature: null, text: "What about PHRASE breaks?" })).status, "applied");
  assert.equal((await act(f, "q2", { do: "ask", step: "plan", feature: null, text: "never mind" })).status, "applied");
  assert.equal((await act(f, "q2", { do: "unask", step: "plan" })).status, "applied");
  assert.equal((await act(f, "q3", { do: "ask", step: "plan", feature: "other", text: "x" })).reason, "unknown-target");
  assert.match((await act(f, "q4", { do: "ask", step: "deploy", feature: null, text: "x" })).detail!, /specify, plan, verify/); assert.match((await act(f, "q5", { do: "ask", step: "plan", feature: null, text: "x".repeat(20_001) })).detail!, /at most 20000/);
  assert.equal((await act(f, "q6", { do: "ask", step: "verify", feature: null, text: "Was it tried with two?" })).status, "applied");
  for (const feature of ["one", "two"]) { await f.walks.admit(`a-${feature}`, feature, walk); await drive(f, feature); }
  const got = seen.filter((i) => i.asked).map((i) => [i.row, i.role, i.asked!.map((a) => a.text)]);
  assert.deepEqual(got, [["one", "planner", ["What about PHRASE breaks?"]], ["one", "verifier", ["Was it tried with two?"]]]);
  assert.equal((await act(f, "q1", { do: "state", place: "step-question", target: "plan" })).is, "used");
  assert.match((await act(f, "q1", { do: "unask", step: "plan" })).detail!, /read it already/);
  assert.equal((await types(store)).filter((t) => t === "feed.question-read").length, 2);
  assert.ok(!JSON.stringify(await events(store)).includes("PHRASE"));
}));
