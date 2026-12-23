// r34: a real factory (store, lane, channel) with the bench in it and a scripted model — for every bench test that needs a session to run.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory, type FactoryOptions } from "#durable/factory.ts";
import type { Hooks } from "#durable/hooks.ts";
import type { LaneApi, TurnInput, TurnResult } from "#durable/types.ts";
import { createBench, type BenchDeps } from "#bench/session-task.ts";
import { BenchStore } from "#bench/store.ts";

export const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export async function until(what: string, ok: () => boolean | Promise<boolean>, ms = 5000): Promise<void> {
  for (const end = Date.now() + ms; Date.now() < end; await wait(10)) if (await ok()) return;
  throw new Error(`timed out waiting until ${what}`);
}

/** The lane's behaviour (ordinary first, background when free) without its package: `bench` may not import `lane`. The real one is tested in packages/lane and in packages/cli. */
export function smallLane(): LaneApi & { log: string[] } {
  type W = { step: number; background: boolean; grant(): void; off: boolean };
  const log: string[] = [];
  const queue: W[] = [];
  let holder: number | null = null;
  const pump = (): void => {
    if (holder !== null) return;
    const live = queue.filter((w) => !w.off);
    const w = live.find((x) => !x.background) ?? live[0];
    queue.splice(0, queue.length, ...live.filter((x) => x !== w));
    if (w) { holder = w.step; log.push(`+${w.step}`); w.grant(); }
  };
  return {
    log,
    acquire: (step, o = {}) => new Promise((resolve, reject) => {
      const w: W = { step, background: o.background === true, off: false, grant: () => resolve({ holder: step, since: 0 }) };
      o.signal?.addEventListener("abort", () => { w.off = true; reject(new Error("aborted")); }, { once: true });
      queue.push(w);
      pump();
    }),
    release: async (step) => { if (holder !== step) throw new Error(`task ${step} does not hold the lane`); holder = null; log.push(`-${step}`); pump(); },
    holds: (step) => holder === step,
    contended: (step) => holder === step && queue.some((w) => !w.background && !w.off),
  };
}

export interface Bed {
  home: string;
  storeDir: string;
  bench: BenchStore;
  open(opts: { script: (input: TurnInput) => Promise<TurnResult>; hooks?: Hooks; deps?: Partial<BenchDeps>; factory?: Partial<FactoryOptions> }): Promise<{ f: Factory; lane: ReturnType<typeof smallLane> }>;
}
export async function withBed(run: (bed: Bed) => Promise<void>): Promise<void> {
  const root = mkdtempSync(join(tmpdir(), "k34bed-"));
  const [home, storeDir] = [join(root, "home"), join(root, "factory")];
  const bench = new BenchStore(home);
  const opened: Factory[] = [];
  try {
    await run({
      home, storeDir, bench,
      open: async ({ script, hooks, deps, factory }) => {
        const lane = smallLane();
        const module = createBench({ store: bench, handlers: {}, ...deps });
        const f = await openFactory({ store: storeDir, lane, workers: { runTurn: script }, tasks: module.kinds, bench: module.port, hooks, factoryId: "alpha", ...factory });
        opened.push(f);
        await f.ready;
        return { f, lane };
      },
    });
  } finally {
    for (const f of opened) await f.close().catch(() => {});
    bench.close();
    rmSync(root, { recursive: true, force: true });
  }
}
