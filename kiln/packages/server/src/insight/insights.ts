// r36 T017 (FR-018, FR-072, research R13): insights of a workshop or of one factory. It reads records and requests and keeps what it read in memory, so the next look goes on from the last entry. It writes nothing, and nothing in KILN asks it before it acts.
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { fromReader, headOf, readRecord } from "#durable/record/read.ts";
import { gateName, lasting } from "../in-words.ts";
import { hasRecord, isWhole, requestsOf, withReader } from "../records.ts";
import { FULL_FROM, RATE_FROM, type Case, type Group } from "./form.ts";
import { foldFacts, noFacts, type Facts } from "./facts.ts";
import { dotsOf, measure, NOT_MEASURED, type Measure, type Source, type Worked } from "./measures.ts";

export interface Of { id: string; /** As the factory calls itself: its requests to models stand under it. */ own: string; name: string; store: string; running?: boolean }
export interface InsightsOptions { /** Where the requests to models are noted. Null: they are not looked at. */ hostDir: string | null; me: () => string; factories: () => Of[]; now?: () => number }
export class NoSuch extends Error {}
export interface Ask { factory?: string; days?: number }
const DAY = 86_400_000, PART = 100, NAMES = "kiln.roadmap-row", DAYS = new Set([0, 30, 90, 365]);

/** Faults that say who or what decided, and not that an entry is missing or changed. Such a record can be counted. */
const JUDGES = /^stream-(?:silent-approval|delegation-merged|content-key|move-not-in-vocabulary)\b/;
interface Kept { facts: Facts; gates: Map<string, string>; whole: string | null; checked: boolean }
/** Of each store, what was read of it last. */
const kept = new Map<string, Kept>(), busy = new Map<string, Promise<unknown>>();
/** One after the other for each store: two readers would both go on from the same entry. */
async function alone<T>(store: string, run: () => Promise<T>): Promise<T> { const before = busy.get(store) ?? Promise.resolve(), mine = before.catch(() => {}).then(run), end = mine.catch(() => {}); busy.set(store, end); try { return await mine; } finally { if (busy.get(store) === end) busy.delete(store); } }

/** What the measures need of one record. A text: why it cannot be counted. */
async function read(store: string): Promise<{ facts: Facts; names: Map<string, string>; gates: Map<string, string> } | string> {
  if (!hasRecord(store)) return "It has no record yet.";
  return alone(store, () => withReader(store, async (r) => {
    const src = fromReader(r), { next } = await headOf(src), old = kept.get(store); let k: Kept = old && old.facts.seq < next ? old : { facts: noFacts(), gates: new Map(), whole: null, checked: false };
    if (!k.checked) { const bad = (await isWhole(store)).faults.filter((x) => !JUDGES.test(x)); k = { ...k, checked: true, whole: bad.length === 0 ? null : "Its record is not whole: an entry is missing or was changed." }; }
    if (k.whole === null) try { for await (const e of readRecord(src, { from: k.facts.seq + 1 })) foldFacts(k.facts, e); } catch (e) { kept.delete(store); throw e; }
    kept.set(store, k); if (k.whole !== null) return k.whole;
    for (const f of k.facts.features.values()) for (const g of f.gates) if (!k.gates.has(g.key) && gateName(g.key) === g.key) { const flow = (await r.snapshot<{ pinnedFlow?: FlowDefinition }>("kiln.walk", f.feature))?.pinnedFlow; if (flow) for (const x of flow.gates) if (gateName(x.key) === x.key) k.gates.set(x.key, x.name); }
    return { facts: k.facts, gates: k.gates, names: new Map((await r.docs<{ short?: string }>(NAMES)).flatMap((x) => (x.value.short ? [[x.key, x.value.short] as const] : []))) };
  }));
}

/** r36 T037: which flows the features of a record began with, and how often a gate with a condition applied. Null: the record cannot be counted. */
export async function flowsBegun(store: string): Promise<Map<string, { features: number; gates: Map<string, { all: number; applied: number }> }> | null> {
  const out = new Map<string, { features: number; gates: Map<string, { all: number; applied: number }> }>(); if (!hasRecord(store)) return out; const r = await read(store); if (typeof r === "string") return null;
  for (const f of r.facts.features.values()) { if (f.admitted === null) continue; let x = out.get(f.flowName); if (!x) out.set(f.flowName, x = { features: 0, gates: new Map() }); x.features++; for (const [k, yes] of Object.entries(f.applies)) { const g = x.gates.get(k) ?? { all: 0, applied: 0 }; g.all++; if (yes) g.applied++; x.gates.set(k, g); } }
  return out;
}

export class Insights {
  private readonly o: InsightsOptions; private readonly now: () => number;
  constructor(o: InsightsOptions) { this.o = o; this.now = o.now ?? Date.now; }

  private async work(q: Ask): Promise<{ w: Worked; from: number; to: number; days: number; left: { id: string; name: string; why: string }[]; counted: { id: string; name: string }[]; all: { id: string; name: string }[] }> {
    const all = this.o.factories(), asked = q.factory ? all.filter((f) => f.id === q.factory) : all; if (q.factory && asked.length === 0) throw new NoSuch("there is no such factory in this workshop"); const days = q.days ?? 90; if (!DAYS.has(days)) throw new RangeError("days is 30, 90, 365, or 0 for all");
    const left: { id: string; name: string; why: string }[] = [], sources: Source[] = [], to = this.now(), from = days === 0 ? 0 : to - days * DAY;
    await Promise.all(asked.map(async (f, i) => { let r; try { r = await read(f.store); } catch { r = "Its record cannot be read now."; } if (typeof r === "string") left.push({ id: f.id, name: f.name, why: r }); else sources[i] = { id: f.id, name: f.name, ...r, requests: this.o.hostDir === null ? [] : requestsOf(this.o.hostDir, f.own), ...(f.running === undefined ? {} : { running: f.running }) }; }));
    const counted = sources.filter(Boolean); return { w: measure(counted, { from, to }, this.o.me()), from, to, days, left: left.sort((a, b) => a.name.localeCompare(b.name)), counted: counted.map(({ id, name }) => ({ id, name })), all: all.map(({ id, name }) => ({ id, name })) };
  }
  /** All of it, for the page and the command. Cases stand in it only where there are too few for a number. */
  async all(q: Ask = {}): Promise<object & { measures: Measure[] }> {
    const { w, from, to, days, left, counted, all } = await this.work(q), dots = dotsOf(w.merged);
    return {
      measures: [...w.all.values()].map((m) => m.measure), begun: w.begun, decided: w.decided, used: w.used, compared: w.compared, own: w.own, notMeasured: NOT_MEASURED, from, to, days, left, counted, factories: all, limits: { rate: RATE_FROM, full: FULL_FROM },
      dots: dots?.map((c) => ({ factory: c.factory, factoryName: c.factoryName, feature: c.feature, name: c.name, at: c.at, value: c.value })) ?? null, few: w.begun.all < RATE_FROM ? w.features : null,
      costly: [...(w.all.get("spent")!.cases.get("all") ?? [])].sort((a, b) => b.value! - a.value!).slice(0, 5).map((c) => ({ factory: c.factory, feature: c.feature, name: c.name, value: c.value })),
    };
  }
  /** What is behind one number: exactly the cases that it counts. */
  async cases(q: Ask & { measure: string; group: string; which?: string; from?: number }): Promise<object> {
    const { w, days, counted, to } = await this.work(q), which = q.which ?? "all"; if (!["all", "hits", "rest"].includes(which)) throw new RangeError("which is all, hits or rest");
    const own = q.measure === "own", used = q.measure === "used", made = own || used ? undefined : w.all.get(q.measure); if (!own && !used && !made) throw new NoSuch("there is no such measure");
    const every: Case[] | undefined = own ? w.ownCases : used ? w.usedCases.get(q.group) : made!.cases.get(q.group); if (!every) throw new NoSuch("there is no case of this in this time");
    const fits = every.filter((c) => which === "all" || (c.hit === true) === (which === "hits")).sort((a, b) => b.at - a.at), at = q.from ?? 0, group: Group | undefined = own ? w.own : made?.measure.groups.find((g) => g.key === q.group), { groups: _groups, ...said } = made?.measure ?? { groups: [] };
    return { measure: used ? { id: "used", tab: "models", name: "Requests", means: "Each request that ended is one case.", doesNotSay: "Not what was asked.", kind: "value", unit: "usd", of: "request", since: null, leftOut: [] } : own ? { id: "own", tab: "gates", name: "Your own decisions", means: "Each gate that you decided is one case, with how long it waited for you.", doesNotSay: "Only you see this. KILN shows no figures about other people.", kind: "value", unit: "ms", of: "decision", since: null, leftOut: [] } : said,
      group, which, found: fits.length, every: every.length, cases: fits.slice(at, at + PART), more: at + PART < fits.length ? at + PART : null, days, counted, to };
  }
  /** For the brief of a gate (FR-020): how it usually goes there, in sentences. Only for information. `here`: what was counted, as "workshop". Null: no person has decided there yet. */
  async gate(key: string, here = "workshop"): Promise<{ says: string[]; measure: string; group: string } | { says: null }> {
    const { w } = await this.work({ days: 0 }), of = (id: string): Group | undefined => w.all.get(id)!.measure.groups.find((g) => g.key === key), wait = of("gate-wait"), back = of("gate-back"), name = back?.name ?? wait?.name; if (!name) return { says: null };
    const says: string[] = []; if (wait && "middle" in wait) says.push(`${name} in this ${here} waits ${lasting(wait.middle)} (the middle of ${wait.cases} cases${wait.form === "rate" ? ", a small sample" : ""}).`);
    if (back && "hits" in back) says.push(`${says.length ? "It" : name} sent work back in ${back.hits} of ${back.cases} cases.`); else if (back?.form === "list" && !says.length) says.push(`${name} was decided ${back.cases === 1 ? "once" : `${back.cases} times`} in this ${here} so far: ${back.list.map((c) => `${c.name}, ${c.what}`).join("; ")}.`);
    return says.length ? { says, measure: back ? "gate-back" : "gate-wait", group: key } : { says: null };
  }
}
