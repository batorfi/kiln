// r61 T019 to T022, T026, T027 (research R5): what the front door answers by itself, because it is about the workshop and not about one factory: what happened today, what waits, the features of every record, and what happened while a person was away.
// It reads the records and changes nothing in them. The one thing it keeps is where a person's account begins, in the workshop's own database.
import type { NeedsYouItem } from "#durable/types.ts";
import type { Event } from "#contracts/events/types.ts";
import { orderNeeds } from "#durable/needs/order.ts";
import { WorkshopStore, type Visit } from "../feed-store.ts";
import { gateName, inWords, MOVED, whoIs } from "../in-words.ts";
import { hasRecord, entriesOf, eventsSince, featureOfStep, featureRecord, featuresOf, headSeq, isWhole, requestsOf, startedBefore, type FeatureLine, type FeatureRecord } from "../records.ts";
import { factoryAt, momentOf, whyOf, type Asked as Moment } from "../past.ts";
import { toolsOf } from "../insight/tools-file.ts";
import { traceSettings } from "../insight/trace-settings.ts";
import { traceOf } from "../insight/trace.ts";
import { courseDays } from "../insight/course-settings.ts";
import { stepView } from "../insight/step-view.ts";
import type { Factories } from "./factories.ts";
import { ask } from "./pass-on.ts";

export interface AtHandOptions { hostDir: string; /** Who reads: looked up each time, because the settings can change. */ me: () => string; factories: () => Factories; /** What the team asks. */ asked?: () => Asked[]; now?: () => number }
/** So long away that a person is told of it without asking. */
const AWAY_MS = 4 * 3_600_000, MOST_LINES = 50, MOST_TIMES = 40;
export class Unknown extends Error {}
export interface Asked { text: string; about?: string; to: string; since: number }
const names = (id: string): string => encodeURIComponent(id), at = (e: Event): number => Date.parse(e.time);

export interface Need { section: "waiting" | "suggestion" | "worth-knowing"; kind: string; text: string; /** The gate's own question. */ about?: string; factory: string | null; from: string; since: number; held?: true; judged?: true; to: string; decidedBy?: string }
export interface Happened {
  factory: string; name: string; trouble?: string; steps: number; failed: { what: string; feature: string; at: number }[]; decided: { gate: string; gateId: string; feature: string; move: string; by: string; delegated: boolean; at: number }[];
  recovered: { what: string; feature: string; at: number }[]; ended: { feature: string; how: string; at: number }[]; delegationEnded: { feature: string; why: string; at: number }[]; came: { gate: string; feature: string; at: number }[]; left: number; usd: number; times: { at: number; what: string; feature: string | null; seq: number }[]; moreTimes: number;
}

export class AtHand {
  private readonly o: AtHandOptions;
  private readonly now: () => number;
  constructor(o: AtHandOptions) { this.o = o; this.now = o.now ?? Date.now; }
  private store<T>(use: (s: WorkshopStore) => T): T { const s = new WorkshopStore(this.o.hostDir); try { return use(s); } finally { s.close(); } }
  private one(id: string): { id: string; own: string; name: string; store: string } { const f = this.o.factories().places().find((x) => x.id === id); if (!f) throw new Unknown("there is no such factory in this workshop"); return f; }

  // ── being here ──
  private async heads(old: Record<string, number> = {}): Promise<Record<string, number>> {
    const all = await Promise.all(this.o.factories().places().map(async (f): Promise<[string, number] | null> => { try { return [f.store, await headSeq(f.store)]; } catch { return Object.hasOwn(old, f.store) ? [f.store, old[f.store]!] : null; } }));
    return Object.fromEntries(all.filter((x) => x !== null));
  }
  /** A page was opened. The first time, the account begins here. */
  async here(): Promise<Visit> {
    const me = this.o.me(), now = this.now(), old = this.store((s) => s.visit(me));
    if (old && now - old.hereAt < 60_000) return old;
    const v: Visit = old ? { ...old, hereAt: now, awaySince: old.awaySince ?? (now - old.hereAt > AWAY_MS ? old.hereAt : null) } : { seenAt: now, seen: await this.heads(), hereAt: now, awaySince: null };
    this.store((s) => s.setVisit(me, v)); return v;
  }
  /** The account was closed, or something was decided: the next one begins here. `upTo`: what the page showed, so nothing is passed over that came while it was read. */
  async seen(upTo?: { at: number; seen: Record<string, number> }): Promise<void> {
    const me = this.o.me(), now = this.now(), old = this.store((s) => s.visit(me)), heads = await this.heads(old?.seen);
    if (upTo) for (const f of this.o.factories().places()) { const n = upTo.seen[f.id]; if (Number.isSafeInteger(n) && n! >= 0 && heads[f.store] !== undefined) heads[f.store] = Math.min(n!, heads[f.store]!); }
    this.store((s) => s.setVisit(me, { seenAt: upTo && upTo.at > (old?.seenAt ?? 0) ? Math.min(upTo.at, now) : now, seen: heads, hereAt: now, awaySince: null }));
  }

  // ── what happened ──
  private async happened(f: { id: string; own: string; name: string; store: string }, from: { seq: number } | { time: number }, since: number): Promise<{ what: Happened; last: number }> {
    const me = this.o.me(), out: Happened = { factory: f.id, name: f.name, steps: 0, failed: [], decided: [], recovered: [], ended: [], delegationEnded: [], came: [], left: 0, usd: 0, times: [], moreTimes: 0 };
    const requests = requestsOf(this.o.hostDir, f.own, { since }); out.left = requests.filter((r) => r.left).length; out.usd = requests.reduce((n, r) => n + r.usd, 0);
    let read; try { read = await eventsSince(f.store, from); } catch { return { what: { ...out, trouble: "its record cannot be read now" }, last: "seq" in from ? from.seq : 0 }; }
    const { events, last } = read, begun = new Set<number>(), key = new Map<string, string>(), names = new Map((await featuresOf(f.store, me).catch((): FeatureLine[] => [])).map((l) => [l.feature, l.name]));
    const called = (id: string | null): string => (id === null ? "" : names.get(id) ?? id), before = await startedBefore(f.store, events); let times: Happened["times"] = [];
    for (const e of events) {
      const d = e.data as Record<string, any>, id = e.correlation?.startsWith("run:") ? e.correlation.slice(4) : null, feature = called(id), tell = (what: string): void => { times.push({ at: at(e), what, feature: id, seq: e.seq }); }, gate = /^gate:[^:]+:([^:]+):/.exec(e.subject)?.[1];
      if (gate) key.set(e.subject, gateName(gate));
      switch (e.type) {
        case "unit.started": { const u = Number(d.unit); if (begun.has(u) || before.has(u)) { const what = inWords(String(d.label)); out.recovered.push({ what, feature, at: at(e) }); tell(`KILN went on after a stop: ${what}, for ${feature}`); } begun.add(u); break; }
        case "unit.settled": out.steps++; break;
        case "unit.failed": out.failed.push({ what: inWords(String(d.label)), feature, at: at(e) }); tell(`A step failed: ${inWords(String(d.label))}, for ${feature}`); break;
        case "gate.opened": out.came.push({ gate: key.get(e.subject)!, feature, at: at(e) }); tell(`${key.get(e.subject)} of ${feature} came to you`); break;
        case "gate.settled": { const by = String(d.decidedBy), x = { gate: key.get(e.subject)!, gateId: e.subject, feature, move: MOVED[String(d.move)] ?? String(d.move), by: whoIs(by, me), delegated: by.startsWith("delegation:"), at: at(e) }; out.decided.push(x); tell(`${x.gate} of ${feature}: ${x.by} ${x.move}`); break; }
        case "delegation.ended": { const why = d.reason === "disarmed" ? `${whoIs(String(d.by), me)} ended it` : `an objection at ${gateName(String(d.by))}`; out.delegationEnded.push({ feature, why, at: at(e) }); tell(`The delegation of ${feature} ended: ${why}`); break; }
        case "walk.completed": case "walk.left-lane": case "walk.not-admitted": { const how = e.type === "walk.completed" ? "was merged" : e.type === "walk.left-lane" ? "went back to the roadmap" : "was not admitted"; out.ended.push({ feature, how, at: at(e) }); tell(`${feature} ${how}`); break; }
        default: break;
      }
    }
    out.moreTimes = Math.max(0, times.length - MOST_TIMES); times = times.slice(-MOST_TIMES); out.times = times;
    return { what: out, last };
  }
  async today(): Promise<object> {
    const v = await this.here(), day = new Date(this.now()); day.setHours(0, 0, 0, 0);
    const all = await Promise.all(this.o.factories().places().map((f) => this.happened(f, { time: day.getTime() }, day.getTime())));
    const away = v.awaySince === null ? null : { since: v.awaySince, delegated: (await this.account(v)).factories.reduce((n, h) => n + h.decided.filter((d) => d.delegated).length, 0) };
    return { factories: all.map(({ what: h }) => ({ id: h.factory, name: h.name, ...(h.trouble ? { trouble: h.trouble } : {}), steps: h.steps, gates: h.decided.length, left: h.left, usd: h.usd })), away };
  }
  private async account(v: Visit): Promise<{ since: number; awaySince: number | null; at: number; seen: Record<string, number>; factories: Happened[] }> {
    const now = this.now(), all = await Promise.all(this.o.factories().places().map((f) => this.happened(f, Object.hasOwn(v.seen, f.store) ? { seq: v.seen[f.store]! } : { time: v.seenAt }, v.seenAt)));
    return { since: v.seenAt, awaySince: v.awaySince, at: now, seen: Object.fromEntries(all.map((x) => [x.what.factory, x.last])), factories: all.map((x) => x.what) };
  }
  async comingBack(): Promise<object> {
    const a = await this.account(await this.here()), delegated = a.factories.flatMap((f) => f.decided.filter((d) => d.delegated).map((d) => ({ ...d, factory: f.factory, factoryName: f.name })));
    return { ...a, delegated, needs: await this.needs() };
  }

  /** r63 T044: where each feature of each factory is, as the factory itself says it. One that does not run or does not answer is not in it. */
  async flows(): Promise<object> {
    const f = this.o.factories(), all = await Promise.all(f.places().map(async ({ id }) => { const to = f.behind(id), now = to && (await ask<{ features?: { feature: string; name: string; track?: object; gate?: { gateId: string } | null; limit?: { spentUsd: number; limitUsd: number } | null }[] }>(to, "/now")); return Array.isArray(now?.features) ? { id, features: now.features.filter((x) => x.track).slice(0, 5).map((x) => ({ feature: x.feature, name: x.name, track: x.track, gateId: x.gate?.gateId ?? null, cost: x.limit ? { spentUsd: x.limit.spentUsd, limitUsd: x.limit.limitUsd } : null })), more: Math.max(0, now.features.length - 5) } : null; }));
    return { factories: all.filter((x) => x !== null) };
  }

  // ── what waits ──
  async needs(): Promise<{ items: Need[]; /** Factories that run and do not answer, and those that do not run. */ silent: { id: string; name: string; why: string }[]; factories: { id: string; name: string }[]; order: string }> {
    const f = this.o.factories(), places = f.places(), me = this.o.me(), silent: { id: string; name: string; why: string }[] = [], found: { item: NeedsYouItem; of: { id: string; name: string } }[] = [], shared = new Set<string>();
    await Promise.all(places.map(async (p) => {
      const to = f.behind(p.id); if (!to) { silent.push({ id: p.id, name: p.name, why: "is not running: what waits there is not on this list" }); return; }
      const items = await ask<NeedsYouItem[]>(to, "/needs"); if (!Array.isArray(items)) { silent.push({ id: p.id, name: p.name, why: "does not answer now: what waits there is not on this list" }); return; }
      for (const item of items) if (typeof item?.headline === "string") found.push({ item, of: p });
    }));
    found.sort((a, b) => places.findIndex((p) => p.id === a.of.id) - places.findIndex((p) => p.id === b.of.id));
    const by = new Map<NeedsYouItem, { id: string; name: string }>(); for (const x of found) by.set(x.item, x.of);
    const names_ = new Map<string, Map<string, string>>(); await Promise.all(places.filter((p) => found.some((x) => x.of.id === p.id)).map(async (p) => { names_.set(p.id, new Map((await featuresOf(p.store).catch((): FeatureLine[] => [])).map((l) => [l.feature, l.name]))); }));
    const items = orderNeeds(found.map((x) => x.item)).flatMap((i): Need[] => { const of = by.get(i)!, n = needOf(i, of, names_.get(of.id) ?? new Map(), me); if (n.factory === null) { const k = JSON.stringify([n.kind, n.text, n.to, n.since]); if (shared.has(k)) return []; shared.add(k); } return [n]; });
    let asked: Asked[] = []; try { asked = this.o.asked?.() ?? []; } catch { /* a team space that cannot be read keeps no gate from being seen */ }
    items.push(...asked.map((a): Need => ({ section: "waiting", kind: "team", factory: null, from: "Team", ...a })));
    return { items, silent: silent.sort((a, b) => a.name.localeCompare(b.name)), factories: places.map(({ id, name }) => ({ id, name })), order: "what it stops, then how long it waits" };
  }

  // ── the records ──
  async records(q: { factory?: string; outcome?: string; text?: string; from?: number }): Promise<object> {
    const me = this.o.me(), all = this.o.factories().places(), asked = q.factory ? [this.one(q.factory)] : all, trouble: { id: string; name: string }[] = [], text = (q.text ?? "").trim().toLowerCase();
    const of = (await Promise.all(asked.map(async (f) => { try { return (await featuresOf(f.store, me)).map((l) => ({ ...l, factory: f.id, factoryName: f.name })); } catch { trouble.push({ id: f.id, name: f.name }); return []; } }))).flat();
    const usd = new Map<string, number>(); for (const f of asked) for (const r of requestsOf(this.o.hostDir, f.own)) { const k = `${f.id} ${r.feature}`; usd.set(k, (usd.get(k) ?? 0) + r.usd); }
    const open = new Set(["under way", "waits", "stopped"]), fits = of.filter((l) => (!q.outcome || (q.outcome === "under way" ? open.has(l.outcome) : l.outcome === q.outcome)) && (!text || l.name.toLowerCase().includes(text) || l.feature.toLowerCase().includes(text)))
      .sort((a, b) => Number(!open.has(a.outcome)) - Number(!open.has(b.outcome)) || (b.ended ?? b.began) - (a.ended ?? a.began)), from = q.from ?? 0;
    return { features: fits.slice(from, from + MOST_LINES).map((l) => ({ ...l, usd: usd.get(`${l.factory} ${l.feature}`) ?? 0 })), found: fits.length, all: of.length, older: from + MOST_LINES < fits.length ? from + MOST_LINES : null, trouble, factories: all.map(({ id, name }) => ({ id, name })) };
  }
  async feature(id: string, feature: string, entry?: number): Promise<object> {
    const f = this.one(id), running = this.o.factories().behind(f.id) !== null, then = entry === undefined ? null : await momentOf(f.store, { entry }), r = await featureRecord({ store: f.store, feature, factory: f.own, hostDir: this.o.hostDir, me: this.o.me(), running, ...(then ? { then: { entry: then.entry, at: then.at } } : {}) }); if (!r) throw new Unknown(then ? "this feature had not begun at that moment" : "the record of this factory has no such feature");
    return { ...r, ...(then ? { moment: { entry: then.entry, at: then.at } } : {}), factory: f.id, factoryName: f.name, running };
  }
  /** r36: when each part of it was. Of the past, as it was then. */
  async trace(id: string, feature: string, entry?: number): Promise<object> {
    const r = await this.feature(id, feature, entry) as FeatureRecord & { moment?: { at: number } }, own = this.one(id).own, now = r.moment?.at ?? this.now(), tools = toolsOf(this.o.hostDir, own, feature, this.now());
    return { ...traceOf(r, { ...tools, uses: tools.uses.filter((u) => u.at + u.ms <= now) }, own, now), then: r.moment !== undefined, keepDays: traceSettings(this.o.hostDir, own).keepDays };
  }
  /** r69: one step as it goes, and as it went. `after`: where the last answer ended. */
  async step(id: string, unit: number, feature?: string, after?: number): Promise<object> {
    const f = this.one(id), running = this.o.factories().behind(f.id) !== null, name = feature ?? (Number.isSafeInteger(unit) ? await featureOfStep(f.store, unit) : null), v = name === null ? null : await stepView({ store: f.store, hostDir: this.o.hostDir, factory: f.own, feature: name, unit, ...(after === undefined ? {} : { after }), me: this.o.me(), running, now: this.now() });
    if (!v) throw new Unknown("this factory has no such step"); return { ...v, factory: f.id, factoryName: f.name, running, keepDays: courseDays(this.o.hostDir, f.own) };
  }
  // ── the past (r36) ──
  /** A factory after an entry, or at a time. */
  async at(id: string, q: Moment): Promise<object> { const f = this.one(id); return { ...await factoryAt(f.store, q, this.o.me()), factory: f.id, factoryName: f.name }; }
  why(id: string, entry: number): Promise<object> { return whyOf(this.one(id).store, entry, this.o.me()); }
  /** Every factory at its own last entry before that time (FR-033). One whose record cannot be read is named and hides no other. */
  async allAt(time: number): Promise<object> {
    if (!Number.isSafeInteger(time)) throw new RangeError("say a time"); const me = this.o.me();
    const factories = await Promise.all(this.o.factories().places().map(async ({ id, name, store }) => { try { const p = await factoryAt(store, { time }, me); return { id, name, entry: p.moment?.entry ?? null, written: p.written, does: p.features.filter((f) => f.outcome !== "waits").map(({ feature, name, now, since }) => ({ feature, name, now, since })), waits: p.features.filter((f) => f.outcome === "waits").map(({ feature, name, now, since }) => ({ feature, name, now, since })), again: p.again }; } catch { return { id, name, trouble: hasRecord(store) ? "its record cannot be read now" : "it has no record yet" }; } }));
    return { time, factories: factories.sort((a, b) => a.name.localeCompare(b.name)) };
  }
  entries(id: string, o: { feature?: string; before?: number }): Promise<object> { return entriesOf(this.one(id).store, { ...o, me: this.o.me() }); }
  async whole(id: string, feature?: string): Promise<object> { const v = await isWhole(this.one(id).store, feature); return { ok: v.ok, examined: v.examined, faults: v.faults.slice(0, 20), more: Math.max(0, v.faults.length - 20) }; }
}

/** One thing that waits, in words, with the page where it is decided. A terminal command says nothing to a reader of a page. */
export function needOf(i: NeedsYouItem, of: { id: string; name: string }, called: Map<string, string>, me: string): Need {
  const inF = (page: string): string => `/f/${names(of.id)}/${page}`, section = i.about?.kind === "feed" ? "suggestion" : i.section === "waiting-on-you" ? "waiting" : i.section === "suggestions" ? "suggestion" : "worth-knowing";
  const text = i.headline.replace(/\s*\(kiln [^)]*\)$/, "").replace(/: kiln [a-z -]+$/, ""), feature = i.blocks !== null ? called.get(i.blocks) : undefined;
  const base = { section, text: feature && i.blocks !== null ? text.replaceAll(i.blocks, feature) : text, factory: of.id as string | null, from: of.name, since: i.waitingSince, ...(i.held ? { held: true } : {}), ...(i.through === "judged" ? { judged: true } : {}) } as Need;
  const as = (kind: string, to: string, more: Partial<Need> = {}): Need => ({ ...base, kind, to, ...more }), workshop = { factory: null, from: "Workshop" };
  if (i.proposalId) return as("team", inF(`concepts#/proposal/${names(i.proposalId)}`), { factory: null, from: "Team" });
  if (i.conceptId) return as("concept", inF(`concepts#/c/${names(i.conceptId)}/shared`));
  if (i.bench) return as("bench", inF(`bench#/spike/${names(i.bench.spike)}`), { ...workshop, from: "Your bench", about: i.bench.about });
  if (i.gateId) {
    const m = /^gate:([^:]+):([^:]+):/.exec(i.gateId), name = m ? called.get(m[1]!) ?? m[1]! : "", gate = m ? gateName(m[2]!) : "";
    if (section === "waiting") return as("gate", inF(`gate#/${names(i.gateId)}`), { text: m?.[2] === "gate0" ? (m[1] === of.id ? `Is the roadmap of ${of.name} right?` : `May ${name} begin?`) : `Is ${name} good enough to go on?`, about: gate });
    const how = /: ([a-z+-]+)$/.exec(i.headline)?.[1] ?? "", who = i.decidedBy ? whoIs(i.decidedBy, me) : "";
    return as("decided", inF(`feature#/${names(m?.[1] ?? "")}`), { text: `${gate} of ${name}: ${who ? `${who} ` : ""}${MOVED[how] ?? how}`, ...(who ? { decidedBy: who } : {}) });
  }
  switch (i.about?.kind) {
    case "risky": return as("command", inF(""), { about: "The step stands until you allow or refuse it" });
    case "stopped": return as("stopped", inF(`feature#/${names(i.blocks ?? "")}`), { text: `${feature ?? i.blocks} has stopped`, about: `The step “${inWords(/the step (\S+) failed/.exec(i.headline)?.[1] ?? "")}” failed` });
    case "halted": return as("stopped", inF(""), { text: `${feature ?? i.blocks} stands still. How does it go on?`, about: i.about.what });
    case "merge": return as("gate", inF(""), { text: `${feature ?? i.blocks}: shall it be merged?`, about: i.about.what });
    case "limit": return as("stopped", inF(""), { text: `${feature ?? i.blocks} has reached its limit of cost`, about: "Nothing more is sent until you raise it" });
    case "feed": return as("feed", `/feed#/item/${names(i.about.itemId)}`, workshop);
    case "policy": return as("rule", "/policy", workshop);
    case "correction": return as("correction", inF("roadmap"));
    case "differences": return as("differences", inF("concepts#/differences"));
    default: return as("other", inF(""));
  }
}
