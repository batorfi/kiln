// r64 (research R2, R8): one short request to the model that links, as a unit of its own. The same key is the same unit: after a kill its answer is found again and nothing is asked twice.
import type { Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import { AT_LIMIT } from "#durable/spend.ts";
import { KeeperFailed } from "../keeper.ts";

export class Closing extends Error { override name = "Closing"; }
export class AtLimit extends Error { override name = "AtLimit"; }
export interface Request { key: string; step: "list" | "judge"; model: string; workspace: string; told: string; /** The look that pays. */ look?: string; /** Is told the number of the unit. */ made?: (id: number) => void }
/** It waits as long as it takes: a feature may hold the lane before it. */
export async function askUnit(f: Pick<Factory, "tasks">, storeDir: string, r: Request, signal?: AbortSignal): Promise<string> {
  for (let n = 1; ; n++) {
    try { return await once(f, storeDir, n === 1 ? r : { ...r, key: `${r.key}~${n}` }, signal); } catch (e) { if (!(e instanceof Before)) throw e; } // it failed before this call: a new one takes its place
  }
}
class Before extends Error {}
async function once(f: Pick<Factory, "tasks">, storeDir: string, r: Request, signal?: AbortSignal): Promise<string> {
  const made = await f.tasks.create(r.key, "kiln.unit", { label: `wiki-related-${r.step}`, steps: 1, needsLane: true, model: r.model, role: "page-linker", workspace: r.workspace, told: r.told, ...(r.look ? { feature: r.look, atLimit: "end" } : {}) }, { kind: "factory" });
  let id: number;
  // the pages may have changed since a unit with this key was made. Its answer still counts, because each quote is looked for in the pages as they are when it is checked
  if (made.status === "refused") { const first = made.reason === "key-conflict" ? (await withReader(storeDir, (s) => s.snapshot<{ outcome?: { id?: number } }>("kiln.command", r.key)))?.outcome?.id : undefined; if (first === undefined) throw new KeeperFailed(`the request could not be made: ${made.detail ?? made.reason}`); id = first; } else id = made.id;
  r.made?.(id);
  const ended = made.status !== "created" && (await f.tasks.list()).find((t) => t.id === id);
  if (ended && ended.status === "terminal" && ended.outcome?.status !== "completed") throw new Before();
  for (let wait = 25; ; wait = Math.min(500, wait * 1.5)) {
    if (signal?.aborted) throw new Closing("the factory is closing");
    const unit = (await f.tasks.list()).find((t) => t.id === id);
    if (unit?.status === "terminal") {
      if (unit.outcome?.status !== "completed") { const why = unit.outcome?.message ?? unit.outcome?.reason ?? "the request did not finish"; throw why.includes(AT_LIMIT) ? new AtLimit(why) : new KeeperFailed(why); }
      const said = (unit.outcome.result as { results?: unknown[] } | undefined)?.results?.at(-1);
      if (typeof said !== "string") throw new KeeperFailed("the model gave no answer");
      return said;
    }
    await new Promise((r) => setTimeout(r, wait));
  }
}
