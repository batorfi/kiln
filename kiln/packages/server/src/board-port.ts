// `server/src/board-port.ts` (r66, research R1, R2): the other features of this machine, as a factory sees them. `cli` may not import `workshop`; this layer may, as for `copies-port.ts`.
import { setTimeout as sleep } from "node:timers/promises";
import type { OnBoard } from "#contracts/meetings.ts";
import type { OthersApi, PairTrial } from "#durable/types.ts";
import { Board, projectOf, type Project } from "#workshop/board.ts";

export { Board, projectOf } from "#workshop/board.ts";
const LOOKS_MS = 2000;
/** `store` as the list of factories has it. The board is opened when it is first needed. */
export function othersOn(o: { hostDir: string; store: string; factory: string; repo: string; looksMs?: number }): OthersApi & { close(): void } {
  let board: Board | null = null, project: Promise<Project> | null = null; const at = (): Board => (board ??= new Board(o.hostDir)), me = (feature: string) => ({ store: o.store, feature });
  const ours = (): Promise<Project> => (project ??= projectOf(o.repo).catch((e: Error) => { project = null; throw e; }));
  return {
    tell: async (rows, all) => { if (all) project = null; const p = await ours(); at().tell(o.store, rows.map((r): Omit<OnBoard, "store" | "waitsFor"> => ({ ...r, factory: o.factory, project: p.id, projectName: p.name, repo: o.repo })), all); }, // at a start the project may have got another address
    see: async () => { const p = await ours(); return { store: o.store, factory: o.factory, project: p.id, projectName: p.name, all: at().all(p.id), quiet: at().quiet(p.id).map((q) => q.path) }; },
    wait: async (feature, other) => at().wait(me(feature), other), unwait: async (feature) => at().unwait(me(feature)),
    changed: async (signal) => { const was = at().changes(); while (!signal.aborted && at().changes() === was) await sleep(o.looksMs ?? LOOKS_MS, undefined, { signal }).catch(() => {}); },
    quiet: async (path, on, by) => at().setQuiet((await ours()).id, path, on, by),
    found: async (feature, trial) => at().putResult({ project: (await ours()).id, by: me(feature), other: { store: trial.other.store, feature: trial.other.feature }, at: trial.at, result: trial }),
    foundBy: async (feature) => at().resultsOf(me(feature)).filter((r) => r.by.store !== o.store || r.by.feature !== feature).map((r) => ({ by: r.by, trial: r.result as PairTrial })),
    close: () => { board?.close(); board = null; },
  };
}
