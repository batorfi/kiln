// r61 T008 (research R4): which factories there are, which of them run, and what each one does now. An owner says that it serves, or is tried once when the front door starts. The connection to it stays open, and its end is the end of the owner. Nothing here asks at intervals.
import { existsSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { STORE_FILE } from "#durable/library/open.ts";
import { gateName, inWords } from "../in-words.ts";
import { fold, newReadModel, type OpenGate, type ReadModel } from "../read-model.ts";
import { ask, follow, type Behind } from "./pass-on.ts";

export interface Known { id: string; name: string; store: string }
/** `stopped` and `asks` (r63): no gate waits, and a feature stands still, or something else of it needs a person: a merge, or a higher limit. */
export type State = "working" | "waiting" | "stopped" | "asks" | /** r66: all that stands there waits for another feature. */ "held" | "idle" | "not running" | "cannot be read";
export interface FactoryNow { id: string; name: string; state: State; /** One line, in words. */ doing: string | null; gates: (OpenGate & { name: string })[]; /** What waits on the person here, gates among it. Null: not known. */ waits: number | null }
interface Entry extends Known { /** It said so itself. */ sure?: boolean; /** As the factory calls itself. `id` can differ, so that each has an address. */ own: string; behind: Behind | null; model: ReadModel; waits: number | null; stands: "stopped" | "asks" | null; end: (() => void) | null; going: Promise<boolean> | null }

const same = (a: string, b: string): boolean => { const real = (p: string): string => { try { return realpathSync(p); } catch { return resolve(p); } }; return real(a) === real(b); };
export class Factories {
  private readonly entries = new Map<string, Entry>();
  private readonly list: () => Known[];
  private readonly changed: () => void;
  private readonly turned: () => void;
  private closed = false;
  constructor(o: { /** The factories of the workshop, as they are registered. */ list: () => Known[]; changed: () => void; /** An owner began or ended. */ turned?: () => void }) { this.list = o.list; this.changed = o.changed; this.turned = o.turned ?? (() => {}); this.take(this.list()); }

  /** Reads the list again. One that is not on it any more stays as long as it runs. */
  refresh(): void { let now: Known[]; try { now = this.list(); } catch { return; } this.take(now); } // it cannot be read at this moment: what was known stays
  private take(now: Known[]): void {
    for (const k of now) { const e = this.at(k.store) ?? this.add(k); if (e.id !== k.id && !this.entries.has(k.id)) { this.entries.delete(e.id); e.id = k.id; this.entries.set(k.id, e); } e.name = k.name; }
    for (const e of [...this.entries.values()]) if (!e.behind && !e.going && !now.some((k) => same(k.store, e.store))) this.entries.delete(e.id);
  }
  private at(store: string): Entry | undefined { return [...this.entries.values()].find((e) => same(e.store, store)); }
  private add(k: Known): Entry {
    let id = k.id; for (let n = 2; this.entries.has(id); n++) id = `${k.id}-${n}`; // two factories can have one name: each still has an address
    const e: Entry = { ...k, id, own: k.id, behind: null, model: newReadModel(), waits: null, stands: null, end: null, going: null }; this.entries.set(id, e); return e;
  }
  /** An owner says that it serves. */
  async up(k: Known): Promise<boolean> { this.refresh(); const e = this.at(k.store) ?? this.add(k), ok = await this.reach(e); if (!ok) this.refresh(); this.changed(); return ok; }
  /** Every factory once: owners that were there before the front door. */
  async tryAll(): Promise<void> { await Promise.all([...this.entries.values()].map((e) => this.reach(e))); this.changed(); }

  private reach(e: Entry): Promise<boolean> { return (e.going ??= this.begin(e).finally(() => { e.going = null; })); }
  private async begin(e: Entry): Promise<boolean> {
    if (this.closed) return false;
    let client;
    try { client = await connect(channelSocketPath(e.store), { timeoutMs: 5000 }); } catch { return false; } // nobody is there
    let door; try { door = await client.webDoor(); } catch { door = null; }
    if (!door || this.closed) { client.close(); return false; } // it does not serve yet, and says so itself when it does
    e.end?.();
    if (typeof door.factoryId === "string" && door.factoryId !== "") { e.own = door.factoryId; e.sure = true; } // the name under which its requests are noted and its settings stand
    const behind = { port: door.port, secret: door.secret }; let asking: NodeJS.Timeout | null = null, over = false;
    const count = (): void => { asking ??= setTimeout(() => { asking = null; void ask<{ section: string; held?: boolean; about?: { kind?: string } }[]>(behind, "/needs").then((items) => { if (over || !Array.isArray(items)) return; const mine = items.filter((i) => i.section === "waiting-on-you" && !i.held), kinds = new Set(mine.map((i) => i.about?.kind)); e.waits = mine.length; e.stands = kinds.has("halted") || kinds.has("stopped") ? "stopped" : kinds.has("merge") || kinds.has("limit") ? "asks" : null; this.changed(); }); }, 100).unref(); };
    const stream = follow(behind, {
      snapshot: (s) => { const from = s as { factory: ReadModel["factory"]; lastSeq?: number }; if (!Array.isArray(from.factory.openGates) || !Array.isArray(from.factory.running)) throw new Error("not a snapshot that is known here"); e.model = newReadModel(); e.model.factory = from.factory; e.model.lastSeq = from.lastSeq ?? 0; count(); this.changed(); },
      event: (x) => { fold(e.model, x); count(); this.changed(); },
      ended: () => stop(),
    });
    const stop = (): void => { if (over) return; over = true; if (asking) clearTimeout(asking); stream.stop(); client.close(); if (e.behind === behind) { e.behind = null; e.end = null; e.waits = null; e.stands = null; e.model = newReadModel(); if (!this.closed) { this.refresh(); this.changed(); this.turned(); } } };
    e.behind = behind; e.end = stop;
    void client.ended.then(stop);
    this.turned();
    return true;
  }

  /** Every factory with the place of its record, whether it runs or not. */
  places(): { id: string; own: string; sure: boolean; name: string; store: string }[] { return [...this.entries.values()].map(({ id, own, sure, name, store }) => ({ id, own, sure: sure === true, name, store })); }
  has(id: string): boolean { return this.entries.has(id); }
  behind(id: string): Behind | null { return this.entries.get(id)?.behind ?? null; }
  /** The factory that a page without one means: the one used last, or the first that runs. */
  usual(last: string | null): string | null { const all = [...this.entries.values()]; return (last !== null && this.entries.has(last) && (this.behind(last) || !all.some((e) => e.behind)) ? last : (all.find((e) => e.behind) ?? all[0])?.id) ?? null; }
  now(): FactoryNow[] {
    return [...this.entries.values()].map((e): FactoryNow => {
      const { openGates, running } = e.model.factory, gates = openGates.map((g) => ({ ...g, name: gateName(g.gateKey) })), step = running.at(-1);
      if (!e.behind) return { id: e.id, name: e.name, state: existsSync(join(e.store, STORE_FILE)) ? "not running" : "cannot be read", doing: null, gates: [], waits: null };
      return { id: e.id, name: e.name, state: gates.some((g) => !g.held) || running.some((r) => r.awaitingApproval) ? "waiting" : e.stands === "stopped" ? "stopped" : step ? "working" : e.stands ? e.stands : gates.length > 0 ? "held" : "idle", doing: step ? (step.awaitingApproval ? "waits for your yes to a command" : `${inWords(step.label)}${step.feature ? `, for ${step.feature}` : ""}`) : null, gates, waits: e.waits };
    });
  }
  close(): void { this.closed = true; for (const e of this.entries.values()) e.end?.(); }
}
