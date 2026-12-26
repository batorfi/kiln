// r43 T027 (FR-006, research.md R7): what the KILN processes of one machine tell each other about the model they use. Each keeps one small file in `<host dir>/lane/`: whether feature or gate work waits for a model or uses
// one, and which models it has loaded. An explore space looks there before every reply and waits, so feature work waits for one reply at most. A process that is gone is not waited for.
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import type { LaneApi } from "#durable/types.ts";

export interface LaneFile {
  pid: number;
  /** The factory's or the space's name. */
  name: string;
  /** Feature or gate work waits for a model, or uses one. A space never says so. */
  work: boolean;
  /** Models it loaded, or is loading now. */
  models: string[];
  at: number;
}
export interface HostLane {
  work(busy: boolean): void;
  models(names: string[]): void;
  /** The other KILN processes that are alive. */
  others(): LaneFile[];
  /** Models left loaded by processes that are gone, and by nobody alive. Their files are removed with `forget`. */
  abandoned(): string[];
  forget(): void;
  /** Whether another process has feature or gate work now. */
  mustWait(): boolean;
  close(): void;
}
/** A file that nobody has renewed for this long is not waited for, even if a process with its number exists: numbers are used again. */
const STALE_MS = 90_000, RENEW_MS = 15_000;

const alive = (pid: number): boolean => {
  try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; }
};
const isLaneFile = (v: unknown): v is LaneFile => {
  const f = v as LaneFile | null;
  return typeof f === "object" && f !== null && Number.isInteger(f.pid) && f.pid > 0 && typeof f.name === "string" && typeof f.work === "boolean" && typeof f.at === "number" && Array.isArray(f.models) && f.models.every((m) => typeof m === "string");
};

export function openHostLane(hostDir: string, name: string, o: { now?: () => number; pid?: number } = {}): HostLane {
  const now = o.now ?? Date.now, dir = join(hostDir, "lane"), own = `${o.pid ?? process.pid}-${randomUUID().slice(0, 8)}.json`;
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const state: LaneFile = { pid: o.pid ?? process.pid, name, work: false, models: [], at: now() };
  let closed = false;
  const write = (): void => {
    if (closed) return;
    state.at = now();
    const partial = join(dir, `.${own}`);
    writeFileSync(partial, JSON.stringify(state), { mode: 0o600 });
    renameSync(partial, join(dir, own)); // a reader sees the old file or the new one
  };
  write();
  const renew = setInterval(() => { try { write(); } catch { /* the folder is gone: there is nobody to tell */ } }, RENEW_MS);
  renew.unref();
  const read = (): { file: string; entry: LaneFile }[] => {
    const out: { file: string; entry: LaneFile }[] = [];
    let names: string[];
    try { names = readdirSync(dir); } catch { return out; }
    for (const file of names) {
      if (file === own || !/^\d+-\w+\.json$/.test(file)) continue;
      try { const entry: unknown = JSON.parse(readFileSync(join(dir, file), "utf8")); if (isLaneFile(entry)) out.push({ file, entry }); } catch { /* just removed, or not ours */ }
    }
    return out;
  };
  const others = (): LaneFile[] => read().map((r) => r.entry).filter((e) => alive(e.pid));
  return {
    work(busy) { if (state.work !== busy) { state.work = busy; write(); } },
    models(names) { state.models = [...names]; write(); },
    others,
    abandoned() {
      const used = new Set(others().flatMap((e) => e.models));
      return [...new Set(read().filter((r) => !alive(r.entry.pid)).flatMap((r) => r.entry.models))].filter((m) => !used.has(m) && !state.models.includes(m));
    },
    forget() { for (const r of read()) if (!alive(r.entry.pid)) rmSync(join(dir, r.file), { force: true }); },
    mustWait: () => others().some((e) => e.work && now() - e.at < STALE_MS),
    close() { if (closed) return; closed = true; clearInterval(renew); rmSync(join(dir, own), { force: true }); },
  };
}

/** Resolves when no other process has feature or gate work. `parked` runs once, if there is anything to wait for. */
export async function giveWay(host: HostLane, o: { signal?: AbortSignal; everyMs?: number; parked?: () => Promise<void> } = {}): Promise<{ waited: boolean }> {
  if (!host.mustWait()) return { waited: false };
  await o.parked?.();
  while (host.mustWait()) {
    if (o.signal?.aborted) throw o.signal.reason ?? new Error("aborted");
    await new Promise<void>((resolve) => {
      const done = (): void => { clearTimeout(t); o.signal?.removeEventListener("abort", done); resolve(); };
      const t = setTimeout(done, o.everyMs ?? 500);
      o.signal?.addEventListener("abort", done, { once: true });
    });
  }
  return { waited: true };
}

/** r44 T022: a factory's lane whose background work also waits for the feature and gate work of the other factories of this machine, and gives the lane back to it after the reply in progress. */
export const behindOthers = (api: LaneApi, host: HostLane, everyMs?: number): LaneApi => ({
  ...api,
  acquire: async (step, o) => { if (o?.background) await giveWay(host, { ...(o.signal ? { signal: o.signal } : {}), ...(everyMs ? { everyMs } : {}) }); return api.acquire(step, o); },
  contended: (step) => api.contended?.(step) === true || (api.holds?.(step) === true && host.mustWait()),
});
