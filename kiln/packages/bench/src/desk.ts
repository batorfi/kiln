// r34 (research.md R9, R13): a person's bench, opened — the private store and the notebook of one workshop, and whose they are. What the command line and the running factory both use.
//
// The private store is in the workshop's own host directory. The notebook is where first run made one (`<config>/notebook`) if others cannot read it there, else beside the store.
import { existsSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { readWorkshopConfig } from "#record/config/read.ts";
import { Notebook, type SharedPlace } from "./notebook.ts";
import { BenchStore } from "./store.ts";

export class DeskError extends Error { override name = "DeskError"; }

export interface DeskOptions {
  hostDir: string;
  configDir: string;
  /** Who is asking. Default: the workshop's owner. */
  by?: string;
  vaults: Partial<Record<"factory" | "workshop", string>>;
  now?: () => number;
}
export interface Desk { store: BenchStore; notebook: Notebook; owner: string; hostDir: string; workshopLog: string; teamSpace: string }

/** FR-010: a bench has one owner. A workshop with no settings yet belongs to whoever uses it first. */
export function openDesk(o: DeskOptions): Desk {
  const store = new BenchStore(o.hostDir, { now: o.now });
  try {
    const named = readWorkshopConfig(o.configDir)?.owner;
    const owner = (typeof named === "string" && named !== "" ? named : undefined) ?? store.setting("owner") ?? o.by ?? userInfo().username;
    if (o.by !== undefined && actorFor(o.by) !== actorFor(owner)) throw new DeskError(`this bench is ${owner}'s: notes and research here are private to them`);
    if (store.setting("owner") !== owner) store.setSetting("owner", owner);
    const teamSpace = join(o.hostDir, "team-space");
    const shared: SharedPlace[] = [
      ...(o.vaults.factory ? [{ path: o.vaults.factory, what: "the factory's knowledge" }] : []),
      ...(o.vaults.workshop ? [{ path: o.vaults.workshop, what: "the workshop's knowledge" }] : []),
      { path: teamSpace, what: "the team space" },
      { path: join(o.configDir, "factories"), what: "the factories" },
      { path: join(o.configDir, "workshop"), what: "the workshop's own records" },
    ];
    const made = join(o.configDir, "notebook");
    const notebook = new Notebook(store, { defaultFolders: [...(existsSync(made) ? [made] : []), join(o.hostDir, "notebook")], shared, now: o.now });
    return { store, notebook, owner, hostDir: o.hostDir, workshopLog: join(o.hostDir, "events.jsonl"), teamSpace };
  } catch (e) {
    store.close();
    throw e;
  }
}
