// The TEST-ONLY child owner. It opens a factory through the seam, runs a SCRIPT of steps given as JSON on argv, prints one `R <json>` line per step, and — when armed — dies by SIGKILL at a named
// kill point, which is what a crash looks like to the store (no handler, no flush, no close). It is the ONE place that reads arming from the environment: the product has no kill switch (research R7).
//   node owner-main.ts --store <dir> --script '<json array of steps>'
// env (r14: HIT_LOG=<file> appends every kill point reached, so a matrix knows how far to go · BROKEN_WALK=1 replaces `kiln.row` with the deliberately weakened walk): SERVE=1 (also serve the private channel, so a separate process can complete gates through it; prints LISTENING) · BROKEN_GATE=1 (replace the decision step with the deliberately half-applying one) · STAY_ALIVE=1 (after the script, wait to be killed) · KILL_AT=<point> · KILL_NTH=<n> (die at the n-th time the point is reached; default 1) · KILL_LOG=<file> · FAULT_AT=<point> · HOLD_AT=<point> HOLD_MS=<n> (delay a step) · CLOCK_OFFSET_MS=<n> · LIBRARY_VERSION=<v> · READY_TIMEOUT_MS=<n> · LANE_MODULE=<file> · WORKERS_MODULE=<file> (r16 T026: exports `createWorkersForTest(laneApi)`; needs LANE_MODULE too — a role unit needs both ports)
// steps: {op:"ready"} (waits for ready; reports how long start-up took) {op:"submitAll",moves:[{gate,key,move}],concurrency?} · {op:"open",key,spec} {op:"submit",gate,key,move} {op:"submitMany",gate,moves:[{key,move}],concurrency?} {op:"state",gate} {op:"createTask",key,kind,input,owner}
//        {op:"inspect",gate?} {op:"tasks"} {op:"early",gate,key,move} (a move BEFORE ready, then the same after) {op:"hold"} (stay alive until killed) {op:"sleep",ms}
import { appendFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { Hooks } from "#durable/hooks.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { v2 } from "#contracts/flow/v2.ts";

const args = process.argv.slice(2);
const arg = (f: string): string | undefined => (args.includes(f) ? args[args.indexOf(f) + 1] : undefined);
const store = arg("--store");
const script = JSON.parse(arg("--script") ?? "[]") as Record<string, any>[];
if (!store) {
  console.error("usage: node owner-main.ts --store <dir> --script <json>");
  process.exit(2);
}

const env = process.env;
const emit = (v: unknown): void => void console.log(`R ${JSON.stringify(v)}`);
const hits = new Map<string, number>();
const hooks: Hooks = {
  at(point) {
    hits.set(point, (hits.get(point) ?? 0) + 1);
    if (env.HIT_LOG) appendFileSync(env.HIT_LOG, `${point}\n`);
    if (env.KILL_AT === point && hits.get(point) === Number(env.KILL_NTH ?? 1)) {
      if (env.KILL_LOG) appendFileSync(env.KILL_LOG, `${point}\n`);
      process.kill(process.pid, "SIGKILL");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10_000); // SIGKILL cannot be caught; make sure nothing after the point runs meanwhile
    }
    if (env.HOLD_AT === point && env.HOLD_UNTIL_FILE) { // held until the test releases it by creating the file (a fixed delay races the test's own process start-up); never longer than 60 s
      const file = env.HOLD_UNTIL_FILE;
      return new Promise<void>((r) => { const until = Date.now() + 60_000; const poll = (): void => (existsSync(file) || Date.now() > until ? r() : void setTimeout(poll, 20)); poll(); });
    }
    if (env.HOLD_AT === point) return new Promise<void>((r) => setTimeout(r, Number(env.HOLD_MS ?? 0)));
  },
  fault(point) {
    if (env.FAULT_AT === point) throw new Error(`injected store failure: ${point}`);
  },
};
const offset = Number(env.CLOCK_OFFSET_MS ?? 0);
let lane: any;
let laneKinds: ((s: any) => any[]) | undefined;
let broken: ((s: any) => any) | undefined;
if (env.BROKEN_GATE) broken = (await import("./broken-gate.ts")).brokenDecision;
let brokenWalk: ((s: any) => any) | undefined;
if (env.BROKEN_WALK) brokenWalk = (await import("./broken-walk.ts")).brokenRow;
if (env.LANE_MODULE) {
  const m = await import(env.LANE_MODULE); // the lane module: `createLane()` returns { api, kinds } — the port goes in as `lane`, its task kind in as an extra kind
  const made = m.createLane();
  lane = made.api;
  laneKinds = made.kinds;
}
let workers: any;
if (env.WORKERS_MODULE) {
  // r16 T026: exports `createWorkersForTest(laneApi)` — needs the SAME lane instance above, so a real-role unit's
  // generation holds a real lease through the real KILN provider, not a bypass.
  // r17 T028/T031: `createWorkers()`'s `runTurn` resolves a role through `config-roster.ts` now, which needs a
  // `kiln.config/` tree loaded in THIS child process (its own module state, separate from the parent test's) —
  // never loaded otherwise, since this process never runs `cli/src/real-workers.ts`'s own startup path.
  loadConfigRoster(fileURLToPath(new URL("../../../../../fixtures/kiln.config-valid", import.meta.url)), v2.roster);
  const m = await import(env.WORKERS_MODULE);
  workers = m.createWorkersForTest(lane);
}
let consumers: any[] | undefined;
if (env.TEST_CONSUMERS) consumers = (await import("./test-consumers.ts")).testConsumers(store, !!env.BROKEN_CONSUMER); // r15: a transactional and an effect consumer, for the backbone proofs
const extra = (s: any): any[] => [...(broken ? [broken(s)] : []), ...(brokenWalk ? [brokenWalk(s)] : []), ...(laneKinds ? laneKinds(s) : [])];

const t0 = performance.now(); // start-up is timed from here: before the factory is opened
let factory: Factory;
try {
  factory = await openFactory({ store, hooks, consumers, now: () => Date.now() + offset, tasks: extra, lane, workers, installedLibraryVersion: env.LIBRARY_VERSION, readyTimeoutMs: env.READY_TIMEOUT_MS ? Number(env.READY_TIMEOUT_MS) : undefined });
} catch (e) {
  console.log(`ERR ${(e as Error).name} ${(e as Error).message}`);
  process.exit(1);
}
console.log("STARTED");
if (env.SERVE) {
  await factory.serve();
  console.log("LISTENING");
}

async function step(s: Record<string, any>): Promise<void> {
  switch (s.op) {
    case "open": return emit(await factory.gates.open(s.key, s.spec));
    case "submit": return emit(await factory.gates.submit(s.gate, s.key, s.move));
    case "state": return emit(await factory.gates.state(s.gate));
    case "createTask": return emit(await factory.tasks.create(s.key, s.kind, s.input, s.owner));
    case "inspect": return emit(await factory.inspect(s.gate));
    case "tasks": return emit(await factory.tasks.list());
    case "createMany": { // the same keyed creation, many times at once: {key,kind,input,owner,count,concurrency?}
      const results: unknown[] = new Array(s.count);
      let next = 0;
      await Promise.all(Array.from({ length: s.concurrency ?? s.count }, async () => { for (;;) { const i = next++; if (i >= s.count) return; results[i] = await factory.tasks.create(s.key, s.kind, s.input, s.owner); } }));
      return emit(results);
    }
    case "sleep": return void (await new Promise((r) => setTimeout(r, s.ms)));
    case "submitMany": {
      const moves = s.moves as { key: string; move: unknown }[];
      const results: unknown[] = new Array(moves.length);
      let next = 0;
      await Promise.all(Array.from({ length: s.concurrency ?? moves.length }, async () => {
        for (;;) {
          const i = next++;
          if (i >= moves.length) return;
          results[i] = await factory.gates.submit(s.gate, moves[i].key, moves[i].move as never);
        }
      }));
      return emit(results);
    }
    case "early": {
      const before = await factory.gates.submit(s.gate, s.key, s.move); // possibly before ready: not-ready is the honest answer
      await factory.ready;
      return emit({ before, after: await factory.gates.submit(s.gate, s.key, s.move) });
    }
    case "ready": return emit(await factory.ready.then(() => ({ ready: true, readyMs: Math.round(performance.now() - t0) }), (e: Error) => ({ ready: false, error: e.message, readyMs: Math.round(performance.now() - t0) })));
    case "submitAll": {
      const t = performance.now();
      const moves = s.moves as { gate: string; key: string; move: unknown }[];
      const results: unknown[] = new Array(moves.length);
      let next = 0;
      await Promise.all(Array.from({ length: s.concurrency ?? 20 }, async () => { for (;;) { const i = next++; if (i >= moves.length) return; results[i] = await factory.gates.submit(moves[i].gate, moves[i].key, moves[i].move as never); } }));
      return emit({ results, ms: Math.round(performance.now() - t), sinceStartMs: Math.round(performance.now() - t0) });
    }
    case "hold": return void (await new Promise(() => {}));
    default: throw new Error(`unknown step ${String(s.op)}`);
  }
}
try {
  for (const s of script) {
    if (s.op !== "early" && s.op !== "ready") await factory.ready;
    await step(s);
  }
  await factory.ready.catch(() => {});
  emit({ reports: factory.reports.length }); // before DONE: the harness may kill the child the moment it reads DONE
  console.log("DONE");
  if (env.STAY_ALIVE) await new Promise(() => {}); // the harness kills it (SIGKILL) so the store is judged as a crash leaves it
  await factory.close();
} catch (e) {
  console.log(`ERR ${(e as Error).name} ${(e as Error).message}`);
  await factory.close().catch(() => {});
  process.exit(1);
}
