// r35 T014, T018 (FR-008, FR-009, FR-011, FR-030): one command of a spike, run and recorded, whoever asked for it. It is saved as begun before anything starts, so it is never begun twice by itself.
import type { BenchStore } from "../store.ts";
import { secretIn } from "../notebook.ts";
import { endGroup, runInSpike } from "./command.ts";
import { isLive, SpikeError, type Command, type Spike } from "./records.ts";
import { changedSince, save } from "./worktree.ts";

const LOOK_MS = 300;
/** The commands that this very process runs now. */
const mine = new Set<string>();
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch (e) { return (e as NodeJS.ErrnoException).code === "EPERM"; } };

/** What KILN was running when it was ended: its leftovers are stopped, and it becomes *interrupted*. */
export async function recover(store: BenchStore, spike: Spike): Promise<void> {
  for (const c of store.spikes.commands(spike.id)) {
    if (c.state !== "running" || mine.has(c.id) || (c.runner !== null && c.runner !== process.pid && alive(c.runner))) continue;
    if (c.pid !== null && spike.folder) await endGroup(spike.folder, c.pid);
    if (store.spikes.command(c.id)!.state === "running") store.spikes.interrupt(c.id);
  }
}
/** Files that changed since a command last ran, so that the person knows how much of what they allowed is new. */
export async function changedCount(store: BenchStore, s: Spike): Promise<number> {
  const last = store.spikes.commands(s.id).filter((c) => c.startedAt !== null && c.commit !== null).at(-1);
  return (await changedSince(s.folder!, last?.commit ?? s.base)).length;
}

export interface Around {
  /** Variables of KILN's own environment that the person named for it. */
  variables?: string[];
  signal?: AbortSignal;
  /** Whether other work of KILN goes on now. Null: nobody can tell. */
  busy?(): boolean | null | Promise<boolean | null>;
  most?: number;
}
export interface Ran { command: Command; /** Too large to be kept in the branch. */ leftOut: string[] }
export async function runRecorded(store: BenchStore, id: string, o: Around = {}): Promise<Ran> {
  const records = store.spikes, asked = records.mustCommand(id), spike = records.must(asked.spikeId);
  if (!isLive(spike) || !spike.folder) throw new SpikeError(`spike ${spike.id} is ${spike.state}`);
  const look = async (): Promise<boolean | null> => (o.busy ? await o.busy() : null);
  const { commit, leftOut } = await save(spike.folder, spike.branch, spike.id, "spike: before a command");
  let busy = await look();
  records.begin(id, commit, busy);
  mine.add(id);
  const end = new AbortController(), stop = o.signal ? AbortSignal.any([o.signal, end.signal]) : end.signal;
  let looking = false;
  const timer = setInterval(() => {
    if (records.command(id)?.stopAsked) end.abort();
    if (looking || busy === true) return;
    looking = true;
    void look().then((b) => { if (b !== null) busy = busy === true || b; }, () => { /* not known, then */ }).finally(() => { looking = false; });
  }, LOOK_MS);
  try {
    const r = await runInSpike(asked.text, { folder: spike.folder, repo: spike.repo, branch: spike.branch, variables: o.variables, ms: asked.minutes * 60_000, ...(o.most ? { most: o.most } : {}), signal: stop, onStart: (pid) => records.setPid(id, pid) });
    if (r.ended === "stopped" && !end.signal.aborted && (asked.sessionId === null || store.session(asked.sessionId)?.state !== "cancelled")) { records.interrupt(id); throw new SpikeError("KILN was closed while the command ran"); }
    const command = records.finish(id, {
      state: r.ended === "stopped" ? "stopped" : r.ended === null && r.exit === 0 ? "done" : "failed",
      because: r.ended === "time" ? `it took longer than ${asked.minutes} minute${asked.minutes === 1 ? "" : "s"}` : r.ended === "stopped" ? "you stopped it" : r.ended === "not-started" ? `it could not be started: ${r.why}` : null,
      ms: r.ms, exit: r.exit, output: r.output, outputCut: r.cut, secretFlag: secretIn(r.output), busy, moved: r.moved, left: r.left,
    });
    return { command, leftOut };
  } catch (e) {
    if (records.command(id)?.state === "running") records.interrupt(id); // something went wrong around it, and what it did is not known
    throw e;
  } finally {
    clearInterval(timer);
    mine.delete(id);
  }
}
