// r34 T012/T013 (research.md R2, R3; FR-010, FR-036): private sessions as durable tasks — what the factory learns, what a kill costs, and who gets the lane.
import { test } from "node:test";
import { codeOf, LONGEST_REPLY } from "#bench/session-task.ts";
import assert from "node:assert/strict";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import type { Purse, TurnInput, TurnResult } from "#durable/types.ts";
import type { BenchDeps } from "#bench/session-task.ts";
import { filesContaining } from "./support/leak.ts";
import { until, wait, withBed, type Bed } from "./support/factory.ts";

const Q = "PRIVATE why do zebra leases expire";
const A = "PRIVATE because the giraffe clock drifts";
const T = "PRIVATE text of the okapi note";
const E = "PRIVATE provider error repeating the request";

/** A model that calls a tool `calls` times and then answers. */
const script = (calls: number, seen: TurnInput[] = []) => async (input: TurnInput): Promise<TurnResult> => {
  seen.push(input);
  const log = input.checkpoint.toolCalls ?? [];
  input.onUsage?.({ requestedModel: input.model, servedModel: input.model, provider: "p", locality: "local", tokens: { input: 1, output: 1 }, costUsd: 0.5, ms: 1000 });
  if (log.length >= calls) return { kind: "done", result: { label: input.role, results: [...log.map((c) => c.result), A] } };
  return { kind: "continue", checkpoint: { ...input.checkpoint, toolCalls: [...log, { id: `c${log.length}`, name: "read-source", arguments: { ref: T }, replaySafe: true, executed: true, result: `${T} ${log.length}`, isError: false, round: log.length }], round: log.length } };
};
function session(bed: Bed, extra: Partial<BenchDeps> = {}) {
  const answers: string[] = [];
  const stopped: string[] = [];
  const { id } = bed.bench.createSession({ kind: "ask", factoryId: "alpha", question: Q });
  const deps: Partial<BenchDeps> = { handlers: { ask: { prepare: (s) => ({ role: "notebook-keeper", model: "m", brief: s.question! }), finish: (_s, a) => { answers.push(a); }, stopped: (_s, c) => { stopped.push(c); } } }, ...extra };
  return { id, deps, answers, stopped, state: () => bed.bench.session(id)!.state, ended: () => until("the session ended", () => ["complete", "stopped", "cancelled"].includes(bed.bench.session(id)!.state)) };
}
const outcome = async (f: { tasks: { list(): Promise<{ kind: string; status: string; outcome?: unknown }[]> } }) => {
  await until("the task ended", async () => (await f.tasks.list()).some((t) => t.kind === "kiln.bench" && t.status === "terminal"));
  return (await f.tasks.list()).find((t) => t.kind === "kiln.bench")!.outcome;
};

test("a session runs to its answer; the model sees the question; the factory's store holds none of it", () => withBed(async (bed) => {
  const s = session(bed);
  const seen: TurnInput[] = [];
  const { f, lane } = await bed.open({ script: script(3, seen), deps: s.deps });
  assert.deepEqual(await f.bench.start(s.id), { sessionId: s.id, status: "started" });
  assert.deepEqual(await f.bench.start(s.id), { sessionId: s.id, status: "repeat" });
  assert.deepEqual(await outcome(f), { status: "completed", result: { sessionId: s.id, status: "complete" } });
  assert.deepEqual(s.answers, [A]);
  assert.equal(seen.length, 4);
  assert.ok(seen.every((i) => i.brief === Q && i.noFallback === true && i.inputs.length === 0 && i.factoryId === "alpha"));
  assert.equal(lane.log.length, 2, "with nobody waiting, the lane is taken once and given back once");
  assert.deepEqual({ ...bed.bench.spentBy(s.id) }, { ms: 4000, usd: 2 });
  for (const phrase of [Q, A, T]) {
    assert.deepEqual(filesContaining(phrase, [bed.storeDir]), []);
    assert.ok(filesContaining(phrase, [bed.home]).length > 0, "and the search would have found it");
  }
}));

// r56 found it with questions: without a limit the provider holds back the price of the longest reply there could be
test("every private session names its longest reply, and one that names its own keeps it", () => withBed(async (bed) => {
  for (const [own, sent] of [[undefined, LONGEST_REPLY], [900, 900]] as const) {
    const s = session(bed), seen: TurnInput[] = [];
    const { f } = await bed.open({ script: script(1, seen), deps: { handlers: { ask: { prepare: (x) => ({ role: "notebook-keeper", model: "m", brief: x.question!, ...(own ? { longestReply: own } : {}) }), finish: () => {} } } } });
    await f.bench.start(s.id); await s.ended(); assert.deepEqual(seen.map((i) => i.longestReply), [sent, sent]); await f.close();
  }
}));

test("an error's text stays private: the factory gets a code, the lane is given back, the cost is counted", () => withBed(async (bed) => {
  const cases = [["ModelUnavailableError", "model-unavailable"], ["EgressBlockedError", "egress-blocked"], ["GenerationTimeoutError", "timeout"], ["TypeError", "internal"]];
  let name = "";
  const usage = { requestedModel: "m", servedModel: "m", provider: "p", locality: "local" as const, tokens: { input: 1, output: 1 }, costUsd: 0.5, ms: 10 };
  const first = session(bed);
  const { f, lane } = await bed.open({ script: async (i) => { i.onUsage?.(usage); throw Object.assign(new Error(E), { name }); }, deps: first.deps });
  for (const [error, code] of cases) {
    name = error;
    const { id } = bed.bench.createSession({ kind: "ask", factoryId: "alpha", question: Q });
    await f.bench.start(id);
    await until("stopped", async () => (await f.bench.status(id) as { status: string }).status === "stopped");
    assert.deepEqual(await f.bench.status(id), { sessionId: id, status: "stopped", stopCode: code });
    assert.match(bed.bench.session(id)!.errorDetail!, /provider error/);
    assert.equal(bed.bench.spentBy(id).usd, 0.5);
  }
  await until("every task ended", async () => (await f.tasks.list()).filter((t) => t.kind === "kiln.bench").every((t) => t.outcome?.status === "completed"));
  await until("the lane is free", () => lane.log.filter((l) => l.startsWith("-")).length === cases.length);
  assert.deepEqual(first.stopped, cases.map((c) => c[1]));
  assert.deepEqual(filesContaining(E, [bed.storeDir]), []);
}));

test("r59: a model that does not answer at its address is named as that, not as something unknown", async () => {
  const e = await fetch("http://127.0.0.1:1/").then(() => null, (x: unknown) => x);
  assert.equal(codeOf(e), "model-unavailable");
  assert.equal(codeOf(new TypeError("x is not a function")), "internal");
});

for (const [point, asked] of [["bench.reply-received", 4], ["bench.round-saved", 3], ["bench.round-committed", 3], ["bench.finished-privately", 3]] as const) {
  test(`interrupted at ${point}: the session finishes after a restart, and only a reply that was not saved is asked again`, () => withBed(async (bed) => {
    const s = session(bed);
    const seen: TurnInput[] = [];
    let letGo = () => {};
    let hits = 0;
    const at = (p: string) => (p === point && hits++ === (point === "bench.finished-privately" ? 0 : 1) ? new Promise<void>((r) => { letGo = r; }) : undefined);
    const one = await bed.open({ script: script(2, seen), deps: s.deps, hooks: { at, fault() {} } });
    await one.f.bench.start(s.id);
    await until("the point is reached", () => hits > (point === "bench.finished-privately" ? 0 : 1));
    const closing = one.f.close();
    await wait(20);
    letGo();
    await closing;
    const two = await bed.open({ script: script(2, seen), deps: s.deps });
    assert.deepEqual(await outcome(two.f), { status: "completed", result: { sessionId: s.id, status: "complete" } });
    assert.equal(seen.length, asked);
    assert.deepEqual(new Set(s.answers), new Set([A]));
    assert.equal(bed.bench.spentBy(s.id).usd, 1.5, "a saved round is paid for once");
  }));
}

test("ordinary work that starts waiting gets the lane after the reply in progress, and the session then carries on", () => withBed(async (bed) => {
  const s = session(bed);
  let letGo = () => {};
  const base = script(3);
  let n = 0;
  const { f, lane } = await bed.open({ script: async (i) => { if (n++ === 1) await new Promise<void>((r) => { letGo = r; }); return base(i); }, deps: s.deps });
  await f.bench.start(s.id);
  await until("the second reply is in progress", () => n === 2);
  let served = false;
  const feature = lane.acquire(9999).then(() => { served = true; });
  await wait(30);
  assert.equal(served, false, "a reply is never cut short for this");
  letGo();
  await feature;
  assert.equal(n, 2, "nothing more was asked before giving way");
  assert.equal(s.state(), "waiting");
  await lane.release(9999);
  await s.ended();
  assert.equal(s.state(), "complete");
}));

test("cancel reaches a session that waits for the lane and one in the middle of a reply", () => withBed(async (bed) => {
  const s = session(bed);
  const { f, lane } = await bed.open({ script: (i) => new Promise((_r, reject) => i.signal.addEventListener("abort", () => reject(new Error(E)))), deps: s.deps });
  await f.bench.start(s.id);
  await until("it runs", () => s.state() === "running");
  const second = bed.bench.createSession({ kind: "ask", factoryId: "alpha" }).id;
  await f.bench.start(second);
  await until("it waits", () => bed.bench.session(second)!.state === "waiting");
  assert.deepEqual(await f.bench.cancel(second), { sessionId: second, status: "cancelled" });
  assert.deepEqual(await f.bench.cancel(s.id), { sessionId: s.id, status: "cancelled" });
  await until("both tasks ended", async () => (await f.tasks.list()).filter((t) => t.kind === "kiln.bench" && t.status === "terminal").length === 2);
  await until("the lane is free", () => lane.log.length === 2);
  assert.deepEqual(s.stopped, ["cancelled", "cancelled"], "each session is told once, so that it can keep what it found");
  assert.match((await f.bench.start(s.id) as { detail: string }).detail, /cancelled/);
}));

test("a cap that is reached stops the session before another request is made", () => withBed(async (bed) => {
  const s = session(bed, { capReached: () => (bed.bench.spentToday().ms >= 2000 ? "cap-time" : null) });
  const seen: TurnInput[] = [];
  const { f } = await bed.open({ script: script(9, seen), deps: s.deps });
  await f.bench.start(s.id);
  assert.deepEqual(await outcome(f), { status: "completed", result: { sessionId: s.id, status: "stopped", stopCode: "cap-time" } });
  assert.equal(seen.length, 2);
}));

test("shortened history is what the model sees, never what is kept", () => withBed(async (bed) => {
  const s = session(bed);
  s.deps.handlers!.ask!.prepare = () => ({ role: "r", model: "m", brief: Q, shorten: (c) => ({ ...c, toolCalls: c.toolCalls?.map((e) => ({ ...e, result: "[shortened]" })) }) });
  const seen: TurnInput[] = [];
  const { f } = await bed.open({ script: script(3, seen), deps: s.deps });
  await f.bench.start(s.id);
  await outcome(f);
  assert.deepEqual(seen[2].checkpoint.toolCalls!.map((c) => c.result), ["[shortened]", "[shortened]"]);
  assert.deepEqual((bed.bench.round(s.id, 2)!.turn as { checkpoint: { toolCalls: { result: string }[] } }).checkpoint.toolCalls.map((c) => c.result), [`${T} 0`, `${T} 1`, `${T} 2`]);
}));

test("r67: a step of a deep research pays from its purse, and stops with `limit` when the next request could cost too much", () => withBed(async (bed) => {
  const purse: Purse = { reserve: async () => null, settle: async () => {} }, given: (Purse | undefined)[] = [], stopped: string[] = [];
  const { id } = bed.bench.createSession({ kind: "deep", factoryId: "alpha", question: Q });
  const { f } = await bed.open({
    script: async (input) => { given.push(input.purse); if ((await input.purse!.reserve(1)) === null) throw Object.assign(new Error("no room"), { name: "SpendStoppedError" }); throw new Error("not reached"); },
    deps: { handlers: { deep: { prepare: () => ({ role: "deep-researcher", model: "m", brief: Q, purse }), finish: () => {}, stopped: (_s, c) => { stopped.push(c); } } } },
  });
  assert.deepEqual(await f.bench.start(id), { sessionId: id, status: "started" }, "it needs no plan of its own: the research has one");
  assert.deepEqual(await outcome(f), { status: "completed", result: { sessionId: id, status: "stopped", stopCode: "limit" } });
  assert.equal(given[0], purse);
  assert.deepEqual([stopped, bed.bench.session(id)!.stopCode], [["limit"], "limit"]);
}));

test("start refuses: unknown, another factory's, unconfirmed research, a factory without a bench — also over the channel", () => withBed(async (bed) => {
  const s = session(bed);
  s.deps.handlers!.research = s.deps.handlers!.ask;
  const { f } = await bed.open({ script: script(0), deps: s.deps });
  const detail = async (id: string) => (await f.bench.start(id) as { detail?: string }).detail ?? "";
  assert.match(await detail("s-none"), /no session/);
  assert.match(await detail(bed.bench.createSession({ kind: "ask", factoryId: "beta" }).id), /belongs to factory "beta"/);
  assert.match(await detail(bed.bench.createSession({ kind: "research", factoryId: "alpha", question: Q }).id), /not confirmed/);
  assert.match(await detail(bed.bench.createSession({ kind: "tend", factoryId: "alpha" }).id), /cannot run/);
  await f.serve();
  const client = await connect(channelSocketPath(bed.storeDir));
  try {
    assert.deepEqual(await client.bench.start(s.id), { sessionId: s.id, status: "started" });
    await s.ended();
    assert.deepEqual(await client.bench.status(s.id), { sessionId: s.id, status: "complete" });
    assert.match((await client.bench.cancel(s.id) as { detail: string }).detail, /complete/);
  } finally {
    client.close();
  }
}));
