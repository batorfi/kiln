// r66 T022 (FR-009 to FR-015, research R6, R10): while a feature stands at Merge, KILN tries it together with each other one whose code is written, one after another. The gate opens before and waits for nothing; a decision ends what still runs.
// No trial is a step of the walk. What is still to be tried is seen from the commits each time anew, so after a crash or a new start nothing has to be taken up again: it looks, and tries what has no result.
import { over, type OnBoard } from "#contracts/meetings.ts";
import { plain } from "../canonical.ts";
import { runCommand } from "../commands.ts";
import type { MoveDocData } from "../gate/documents.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { refused, type CommandOutcome, type FeatureCopy, type FeatureWorkDocData, type Key, type PairDocData, type PairPlace, type PairTrial, type TellRow, type TrialEnd } from "../types.ts";
import type { WalkDoc } from "./doc.ts";
import { proofKey, type ProofDocData } from "./proof.ts";
import { rowOf } from "./meet.ts";

export const MERGE_GATE = "9-pr";
/** One pair is tried anew at most so often, when a commit of the two or main is another one now. A person can ask for it at once. */
export const AGAIN_MS = 10 * 60_000;
type Ref = { store: string; feature: string };
const same = (a: Ref, b: Ref): boolean => a.store === b.store && a.feature === b.feature, idOf = (r: Ref): string => JSON.stringify([r.store, r.feature]), ALL = "all";
const equal = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
/** Those whose code is written and that are not in main yet. */
const written = (all: readonly OnBoard[], me: Ref): OnBoard[] => all.filter((o) => o.built && !over(o.state) && o.head !== null && !same(o, me)).sort((a, b) => a.began - b.began);
/** What fits alone, tried once together. Two features are a pair already. */
const fitting = (others: readonly OnBoard[], d: PairDocData, heads: (o: OnBoard) => [string, string, string]): OnBoard[] => { const fit = others.filter((o) => { const t = d.trials?.find((x) => same(x.other, o)); return t?.state === "fits" && equal(t.heads, heads(o)); }); return fit.length < 2 ? [] : fit; };

export interface TogetherOne extends Partial<PairTrial> { other: PairTrial["other"]; title: string | null; gateName: string; /** `runs` since `began`; `waits`: it is tried next, or again. */ now: "runs" | "waits" | "done"; began?: number; /** One of the commits is another one now. */ old?: true }
export interface Together { can: boolean; trials: TogetherOne[]; all?: PairDocData["all"] & { old?: true }; allRuns?: number }
/** For the gate: each other feature whose code is written, with what is known of both. */
export async function togetherOf(s: Services, feature: string, row: TellRow, all: readonly OnBoard[]): Promise<Together> {
  const store = all.find((o) => o.feature === feature && o.branch === row.branch)?.store ?? "", copy = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature), api = s.work?.together, others = written(all, { store, feature }); if (!api || !copy?.place) return { can: false, trials: [] };
  const main = await api.main(copy as FeatureCopy), d = plain((await s.store.snapshot<PairDocData>("kiln.pair", feature)) ?? {}) as PairDocData, runs = s.pairs?.running(feature), heads = (o: OnBoard): [string, string, string] => [row.head ?? "", o.head!, main];
  const trials = others.map((o): TogetherOne => { const t = d.trials?.find((x) => same(x.other, o)), old = t !== undefined && !equal(t.heads, heads(o)), now = runs?.what === idOf(o) ? { now: "runs" as const, began: runs.began } : { now: t && !s.pairs?.asked(feature, idOf(o)) ? "done" as const : "waits" as const }; return { ...(t ?? {}), other: { store: o.store, feature: o.feature, factory: o.factory }, title: o.title, gateName: o.gateName, ...now, ...(old ? { old: true as const } : {}) }; });
  const is = d.all && [row.head ?? "", main, ...others.filter((o) => d.all!.features.includes(idOf(o))).map((o) => o.head!)];
  return { can: true, trials, ...(d.all && d.all.features.length > 1 ? { all: { ...d.all, ...(equal(d.all.heads, is ?? []) ? {} : { old: true as const }) } } : {}), ...(runs?.what === ALL ? { allRuns: runs.began } : {}) };
}
/** What another feature found at its Merge gate and this one has to follow. */
export interface Found { by: { store: string; feature: string; factory: string }; title: string | null; gateName: string; merged: boolean; trial: PairTrial }
export async function foundOf(s: Services, feature: string, row: TellRow, all: readonly OnBoard[]): Promise<Found[]> {
  const out: Found[] = []; for (const { by, trial } of (await s.work!.others!.foundBy(feature))) {
    const o = all.find((x) => same(x, by)); if (!o || o.state === "dropped" || o.state === "failed" || !["lines", "fails"].includes(trial.state) || out.some((x) => same(x.by, by))) continue;
    if (o.state === "merged" && row.head !== trial.heads[1]) continue; // it has gone on since, with main in it, and its own commands say how it is
    out.push({ by: { store: o.store, feature: o.feature, factory: o.factory }, title: o.title, gateName: o.gateName, merged: o.state === "merged", trial });
  } return out;
}
/** r66 T023 (FR-015): for the worker who repairs what fails since the other feature is in main. Only with the same command: another failure has another cause. */
export async function toldOfPair(s: Services, feature: string, failing: readonly string[]): Promise<string | null> {
  const others = s.work?.others; if (!others || failing.length === 0) return null; const all = (await others.see()).all, out: string[] = [];
  for (const { by, trial: t } of await others.foundBy(feature)) {
    const o = all.find((x) => same(x, by)); if (o?.state !== "merged" || t.state !== "fails" || !failing.includes(t.command ?? "")) continue; const name = o.title === null ? "Another feature" : `"${o.title}"`;
    out.push(`${name} is in main now. Before it was merged, KILN tried both together: \`${t.command}\` failed with both, and passed without the other one.`, ...(t.places ?? []).map((p) => (p.changedBy === "this" ? `- ${name} ${p.gone ? "took away" : "changed"} \`${p.name}\` (${p.at.file}:${p.at.line}), and this feature uses it in ${p.usedAt.file}:${p.usedAt.line}.` : `- This feature ${p.gone ? "took away" : "changed"} \`${p.name}\` (${p.at.file}:${p.at.line}), and ${name} uses it in ${p.usedAt.file}:${p.usedAt.line}.`)), ...(t.says ? ["The end of what it said then:", t.says.slice(-3000)] : []));
  } return out.length > 0 ? out.join("\n") : null;
}

interface Next { feature: string; gateId: string; copy: FeatureCopy; main: string; row: TellRow; others: OnBoard[]; what: string; by: string | null }
export class Pairs {
  private busy: Promise<void> | null = null; private poke: AbortController | null = null; private again_ = false; private ended = false; private told = false; private readonly s: Services;
  private now: { feature: string; gateId: string; what: string; began: number | null; stop: AbortController } | null = null;
  /** What a person wants tried once more, and who. Kept in memory: after a new start they can ask again. */
  private readonly wants = new Map<string, string>();
  constructor(s: Services) { this.s = s; }
  running(feature: string): { what: string; began: number } | null { const n = this.now; return n?.feature === feature && n.began !== null ? { what: n.what, began: n.began } : null; }
  asked(feature: string, what: string): boolean { return this.wants.has(`${feature}\n${what}`); }
  /** Something changed in this factory: look anew, and end a trial whose gate is decided. */
  look(): void {
    if (this.ended || !this.s.work?.others || !this.s.work.together) return; this.again_ = true; this.poke?.abort(); const n = this.now; if (n) void this.open(n.feature).then((g) => { if (g !== n.gateId) n.stop.abort(new Error("the gate is decided")); }, () => {});
    this.busy ??= new Promise<void>((r) => { setImmediate(r); }).then(() => this.run()).catch(() => {}).finally(() => { this.busy = null; if (this.again_ && !this.ended) this.look(); });
  }
  /** The Merge gate of a feature, while it waits for a decision. */
  private async open(feature: string): Promise<string | null> { const g = (await this.s.store.snapshot<WalkDoc>("kiln.walk", feature))?.openGateId; return g?.split(":")[2] === MERGE_GATE && !(await this.s.store.snapshot<MoveDocData>("kiln.move", g))?.record ? g : null; }
  private async run(): Promise<void> {
    // an end between the record and the board: the other feature hears of it now. The board keeps what is newer
    if (!this.told) { for (const d of await this.s.store.docs<PairDocData>("kiln.pair")) for (const t of plain(d.value.trials ?? []) as PairTrial[]) await this.s.work!.others!.found(d.key, t).catch(() => {}); this.told = true; }
    while (!this.ended) {
      this.again_ = false; const poke = (this.poke = new AbortController()), gates = (await this.s.store.docs<WalkDoc>("kiln.walk")).filter((d) => d.value.openGateId?.split(":")[2] === MERGE_GATE).map((d) => d.key), open: string[] = []; for (const f of gates) if (await this.open(f)) open.push(f); if (open.length === 0) { if (this.again_) continue; return; }
      const changed = this.s.work!.others!.changed(poke.signal); let wait = Infinity, next: Next | null = null; // begun before the board is read, so that no change falls in between
      try { for (const f of open) { const n = await this.next(f); if (typeof n === "number") wait = Math.min(wait, n); else { next = n; break; } } } catch { wait = 30_000; /* the board or the copy cannot be read just now */ }
      if (next) { await this.trial(next); poke.abort(); await changed; continue; }
      const timer = wait === Infinity ? undefined : setTimeout(() => poke.abort(), Math.max(50, wait)); timer?.unref(); if (this.again_ || this.ended) poke.abort(); await changed; clearTimeout(timer);
    }
  }
  /** What is tried next for this feature, or how long nothing is. */
  private async next(feature: string): Promise<Next | number> {
    const s = this.s, gateId = await this.open(feature), copy = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature), row = gateId && copy?.place ? await rowOf(s, feature) : null; if (!gateId || !row?.head) return Infinity;
    const see = await s.work!.others!.see(), others = written(see.all, { store: see.store, feature }), main = await s.work!.together!.main(copy as FeatureCopy), d = plain((await s.store.snapshot<PairDocData>("kiln.pair", feature)) ?? {}) as PairDocData, base = { feature, gateId, copy: copy as FeatureCopy, main, row };
    const heads = (o: OnBoard): [string, string, string] => [row.head!, o.head!, main]; let wait = Infinity;
    const due = (t: { gate?: string; at: number } | undefined, isOld: boolean): boolean => { if (!t) return true; if (!isOld) return false; const left = t.gate !== gateId ? 0 : t.at + AGAIN_MS - s.now(); if (left > 0) wait = Math.min(wait, left); return left <= 0; };
    for (const wanted of [true, false]) for (const o of others) { const what = idOf(o), by = this.wants.get(`${feature}\n${what}`), t = d.trials?.find((x) => same(x.other, o)); if (wanted ? by !== undefined : due(t, t !== undefined && !equal(t.heads, heads(o)))) return { ...base, others: [o], what, by: by ?? null }; }
    const fit = fitting(others, d, heads); if (fit.length > 1 && due(d.all, d.all !== undefined && !equal(d.all.heads, [row.head, main, ...fit.map((o) => o.head!)]))) return { ...base, others: fit, what: ALL, by: null };
    return wait;
  }
  private async trial(n: Next): Promise<void> {
    const s = this.s, stop = new AbortController(), me = (this.now = { feature: n.feature, gateId: n.gateId, what: n.what, began: null as number | null, stop }); if ((await this.open(n.feature)) !== n.gateId || this.ended) { this.now = null; return; }
    let r: TrialEnd; try {
      const proof = await s.store.snapshot<ProofDocData>("kiln.proof", proofKey(n.feature, n.row.head!)), red = (proof?.runs ?? []).filter((x) => x.exit !== 0).map((x) => x.text);
      r = await s.work!.together!.try(n.copy, { head: n.row.head!, main: n.main, others: n.others.map((o) => ({ repo: o.repo, head: o.head!, title: o.title })), red, signal: stop.signal, began: () => { me.began = s.now(); s.watch.notify(n.feature); } });
    } catch (e) { if (stop.signal.aborted) { this.now = null; return; } r = { state: "not-tried", why: `it could not be tried: ${(e as Error).message}`.slice(0, 300), ms: 0 }; }
    await s.hooks.at("pair.tried"); const { places, ...end } = r, at = s.now(), o = n.others[0]!, others = n.others.map((x) => (x.title === null ? "restricted" : x.feature)), taskAt = (planned: TellRow["planned"], file: string): number | null => planned.find((p) => p.path === file)?.task?.n ?? null;
    const both = (places ?? []).map((p): PairPlace => { const [by, uses] = p.by === "this" ? [n.row.planned, o.planned] : [o.planned, n.row.planned]; return { name: p.name, changedBy: p.by, gone: p.gone, at: { ...p.at, task: taskAt(by, p.at.file) }, usedAt: { ...p.used, task: taskAt(uses, p.used.file) } }; });
    const trial: PairTrial = plain({ ...end, other: { store: o.store, feature: o.feature, factory: o.factory }, title: o.title, heads: [n.row.head!, o.head!, n.main], gate: n.gateId, at, ...(both.length > 0 ? { places: both } : {}) });
    try {
      await s.store.commit(async (tx) => {
        const m = await tx.doc<MoveDocData>("kiln.move", n.gateId, { record: null }); if (m.record || m.withdrawn) return; const d = await tx.doc<PairDocData>("kiln.pair", n.feature, {});
        if (n.what === ALL) d.all = plain({ ...end, at, gate: n.gateId, features: n.others.map(idOf), titles: n.others.map((x) => x.title), heads: [n.row.head!, n.main, ...n.others.map((x) => x.head!)] }); else d.trials = [...plain(d.trials ?? []).filter((x) => !same(x.other, o)), trial];
        await appendEvent(tx, { type: "pair.tried", subject: n.feature, at, actor: "factory", cause: n.gateId, data: { feature: n.feature, others, heads: [n.row.head!, ...n.others.map((x) => x.head!)], main: n.main, state: r.state, ms: Math.round(r.ms), by: n.by } });
      });
      await s.hooks.at("pair.recorded"); this.wants.delete(`${n.feature}\n${n.what}`); if (n.what !== ALL) await s.work!.others!.found(n.feature, trial).catch(() => {});
    } finally { this.now = null; s.watch.notify(n.feature); }
  }
  async again(gateId: string, feature: string, key: Key, by: string, other?: Ref): Promise<CommandOutcome<{ done: string }>> {
    const s = this.s; if (!s.work?.together || !s.work.others) return refused("invalid-move", { detail: "KILN cannot try features together here" }); if (gateId.split(":")[2] !== MERGE_GATE) return refused("invalid-move", { detail: "features are tried together at Merge" });
    if ((await s.store.snapshot<{ requestHash?: string }>("kiln.command", key))?.requestHash === undefined) {
      if ((await this.open(feature)) !== gateId) return refused("stale", { detail: "this gate is decided" }); const see = await s.work.others.see(), all = written(see.all, { store: see.store, feature }), which = other === undefined ? all : all.filter((o) => same(o, other));
      if (which.length === 0) return refused("invalid-move", { detail: other === undefined ? "no other feature of this project is past Implementation" : "that feature is not past Implementation" }); if (which.some((o) => this.now?.feature === feature && this.now.what === idOf(o))) return refused("stale", { detail: "KILN tries them already" });
      for (const o of which) this.wants.set(`${feature}\n${idOf(o)}`, by);
    }
    const out = await runCommand(s, key, "pair.again", { gateId, by, ...(other ? { other: { store: other.store, feature: other.feature } } : {}) }, async () => ({ done: "again" }), by); s.watch.notify(feature); this.look(); return out;
  }
  async end(): Promise<void> { this.ended = true; this.poke?.abort(); this.now?.stop.abort(new Error("the owner is closing")); await this.busy; }
}
