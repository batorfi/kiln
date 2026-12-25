// r35 T030 (FR-045, data-model.md): which of a person's private work belongs to a candidate of the factory. The link stays here. Others get a total of time and money under a key that means nothing to them.
import { randomBytes } from "node:crypto";
import type { LinkedWork } from "#contracts/candidate.ts";
import { isLive, SpikeError } from "./spike/records.ts";
import type { BenchStore } from "./store.ts";

/** r35 (FR-065): a gate of a feature, whichever round it is in. */
export const gateLink = (feature: string, gateKey: string): string => `gate:${feature}:${gateKey}`;
export const isGate = (to: string): boolean => to.startsWith("gate:");
/** r54: `feed`: the fed item that a candidate came from. */
export type Linked = "note" | "session" | "spike" | "feed";
export interface Link { what: Linked; id: string; to: string; factoryId: string; /** Random: it leads nowhere but here. */ key: string; /** The total that the factory has. */ sent: string | null; at: number }
export const LINK_SCHEMA = `
CREATE TABLE IF NOT EXISTS bench_link (what TEXT NOT NULL, id TEXT NOT NULL, "to" TEXT NOT NULL, factoryId TEXT NOT NULL, key TEXT NOT NULL UNIQUE, sent TEXT, at INTEGER NOT NULL, PRIMARY KEY (what, id, "to"));
`;
type Value = string | number | null;
export class Links {
  readonly #db: { all(sql: string, ...v: Value[]): Record<string, unknown>[]; run(sql: string, ...v: Value[]): number; now(): number };
  constructor(db: Links["#db"]) { this.#db = db; }
  /** Linked twice, it is one link. */
  add(l: Pick<Link, "what" | "id" | "to" | "factoryId">): Link {
    this.#db.run('INSERT INTO bench_link (what, id, "to", factoryId, key, at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING', l.what, l.id, l.to, l.factoryId, randomBytes(16).toString("hex"), this.#db.now());
    return this.all().find((x) => x.what === l.what && x.id === l.id && x.to === l.to)!;
  }
  drop(key: string): void { this.#db.run("DELETE FROM bench_link WHERE key = ?", key); }
  all(to?: string): Link[] { return (this.#db.all("SELECT * FROM bench_link ORDER BY rowid") as unknown as Link[]).filter((l) => to === undefined || l.to === to); }
  setSent(key: string, sent: string): void { this.#db.run("UPDATE bench_link SET sent = ? WHERE key = ?", sent, key); }
}

/** What a person means by an identifier: the note of a research is that research, and the report of a spike is that spike. Fails when there is no such thing. */
export function linkable(store: BenchStore, id: string): { what: Linked; id: string; factoryId: string | null; /** The note that holds its words, if there is one. */ note: string | null } {
  if (id.startsWith("sp-")) { const s = store.spikes.must(id); return { what: "spike", id, factoryId: s.factoryId, note: s.reportNote }; }
  if (id.startsWith("s-")) {
    const s = store.session(id), note = `n-${id.slice(2)}`;
    if (!s || s.kind !== "research") throw new SpikeError(`${id} is no research of yours`);
    return { what: "session", id, factoryId: s.factoryId, note: store.note(note) ? note : null };
  }
  const n = store.note(id), spike = n && store.spikes.reportedIn(id), research = n?.source === "research" ? store.session(`s-${id.slice(2)}`) : undefined;
  if (!n) throw new SpikeError(`"${id}" is no note, research or spike of yours`);
  if (spike) return { what: "spike", id: spike.id, factoryId: spike.factoryId, note: id };
  return research ? { what: "session", id: research.id, factoryId: research.factoryId, note: id } : { what: "note", id, factoryId: null, note: id };
}

/** What linked work took, once it has ended. A note takes no time that KILN knows of. */
export function workOf(store: BenchStore, l: Pick<Link, "what" | "id">): LinkedWork | null {
  const round = (n: number, to: number): number => Math.round(n * to) / to, usd = (ids: string[]): number => round(ids.reduce((n, id) => n + store.spentBy(id).usd, 0), 10_000);
  if (l.what === "spike") {
    const s = store.spikes.spike(l.id);
    return !s || isLive(s) ? null : { kind: "spike", minutes: round(s.usedSeconds / 60, 100), usd: usd([...store.spikes.sessions(s.id), ...store.sessions({ kind: "report" }).filter((x) => x.question === s.id)].map((x) => x.id)) };
  }
  const s = l.what === "session" ? store.session(l.id) : undefined;
  if (!s || !["complete", "stopped", "cancelled"].includes(s.state)) return null;
  const spent = store.spentBy(s.id);
  return s.state !== "complete" && spent.ms === 0 ? null : { kind: "research", minutes: round(spent.ms / 60_000, 100), usd: usd([s.id]) };
}

/** Gives the factory the totals it does not have yet. `tell` answers false when the factory will never take it, and fails when it could not now. */
export async function sendWork(store: BenchStore, factoryId: string, tell: (candidate: string, key: string, work: LinkedWork) => Promise<boolean>): Promise<number> {
  let n = 0;
  for (const l of store.links.all()) {
    if (l.factoryId !== factoryId || l.what === "note" || isGate(l.to)) continue; // time and cost belong to candidates
    const work = workOf(store, l), said = work && JSON.stringify(work);
    if (!work || said === l.sent) continue;
    if (await tell(l.to, l.key, work)) n++;
    store.links.setSent(l.key, said!);
  }
  return n;
}
