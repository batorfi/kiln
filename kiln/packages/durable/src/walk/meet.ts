// r66 (FR-001, FR-004, FR-007, research R1, R3): where this factory's features are and which files they change, told to the board of this machine, and what the others there have in common with them.
// A row is made anew from the record and the copy each time something changed, so nothing has to be kept in step. It holds up no walk: what fails here is said nowhere but in "not known", and the next change tells it again.
import { foldersOf, meetings, over, type BoardState, type MeetingFile, type MeetsWith, type OnBoard, type PlannedFile } from "#contracts/meetings.ts";
import { buildTasks, pathIn } from "#contracts/documents/tasks.ts";
import { isMarkedRestricted } from "#record/config/restricted.ts";
import { canonicalJson, plain, sha256Hex } from "../canonical.ts";
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import type { FeatureCopy, FeatureWorkDocData, MeetsDocData, TellRow, WaitDocData } from "../types.ts";
import { buildKey, type BuildDocData } from "../tasks/build-task.ts";
import { OVER, type WalkDoc } from "./doc.ts";
import type { MergeDocData } from "./merge.ts";
import type { WalkState } from "./state.ts";
import type { StopDocData } from "./stop.ts";
import { foundOf, MERGE_GATE, togetherOf, type Found, type Together } from "./pairs.ts";
import { standsWaiting } from "./wait.ts";

export const PLAN = "4-plan", BUILD = "5-checkpoint", DESIGN = "2-architecture";
/** The paths that a design names in its text. */
const named = (text: string): string[] => [...new Set(text.split(/\s+/).flatMap((w) => { const p = pathIn(w); return p === null ? [] : [p]; }))].slice(0, 200);
const stateOf = (w: WalkDoc, stop: StopDocData | undefined, m: MergeDocData | undefined, waits: boolean): BoardState => {
  if ((OVER as readonly string[]).includes(w.status ?? "")) return m?.merged || (w.status === "done" && !m) ? "merged" : w.status === "failed" && stop?.way?.kind !== "end" ? "failed" : "dropped";
  return stop?.standing && !stop.way && !w.pending ? "stands-still" : waits || (m?.standing && !w.pending) ? "waits" : "working";
};
/** The row of one feature that KILN builds. Null: it has no copy, so it changes nothing. */
export async function rowOf(s: Services, feature: string): Promise<TellRow | null> {
  const doc = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature), w = await s.store.snapshot<WalkDoc>("kiln.walk", feature); if (!doc?.place || !w?.status || !s.work) return null;
  const copy = doc as FeatureCopy, stop = await s.store.snapshot<StopDocData>("kiln.stop", feature), m = await s.store.snapshot<MergeDocData>("kiln.merge", feature);
  const row = (await s.store.tasks({ kind: "kiln.row" })).filter((t) => (t.input as { feature?: string }).feature === feature).at(-1), now = (row?.checkpoint as { w?: WalkState } | undefined)?.w;
  const gates = w.pinnedFlow?.gates ?? [], building = !w.openGateId && now?.build !== undefined && !now.build.done && !now.build.aside,
    cursor = w.openGateId?.split(":")[2] ?? (building ? BUILD : now?.cursor) ?? gates[0]?.key ?? "", /* the build stands before the gate that reads its code; for people it is Implementation */ at = gates.findIndex((g) => g.key === cursor), of = (key: string): number => gates.findIndex((g) => g.key === key);
  const state = stateOf(w, stop, m, Boolean(w.openGateId)), built = at > of(BUILD) && now?.build?.done === true && !now.build.aside;
  const build = now?.build ? await s.store.snapshot<BuildDocData>("kiln.build", buildKey(feature, now.build.n)) : undefined, items = build?.items ?? [], doing = items.findIndex((i) => i.state !== "committed" && i.state !== "held");
  const names = s.work.list ? (await s.work.list(copy, copy.documents)).filter((n) => n.endsWith(".md")).map((n) => `${copy.documents}/${n}`) : [], texts = new Map((await s.work.read?.(copy, names) ?? []).map((f) => [f.path.slice(copy.documents.length + 1), f.text]));
  // a plan counts from the moment it stands at its gate; one from before the feature was sent back to its design does not
  const tasks = at >= of(PLAN) ? buildTasks(texts.get("tasks.md") ?? "") : [], planned: PlannedFile[] = tasks.flatMap((t, i) => t.files.map((path) => ({ path, task: { n: i + 1, title: t.title, built: items.find((x) => x.id === t.id && x.state === "committed")?.endedAt ?? null } })));
  if (tasks.length === 0 && at >= of(DESIGN)) planned.push(...named(`${texts.get("plan.md") ?? ""}\n${texts.get("design.md") ?? ""}`).map((path) => ({ path, task: null })));
  const has = !over(state) && at >= of(BUILD) && s.work.since ? await s.work.since(copy, copy.base) : null, closed = [...texts.values()].some(isMarkedRestricted), g = w.openGateId;
  return {
    feature, title: closed ? null : doc.name ?? feature, branch: copy.branch, head: has?.head ?? null, base: copy.base, baseName: copy.baseName, documents: copy.documents, gate: cursor, gateName: gates[at]?.name ?? cursor, place: at + 1, places: gates.length,
    round: g ? Number(g.split(":").at(-1)) : (now?.rounds[cursor as never] as number | undefined ?? 0) + 1, state, task: cursor === BUILD && doing >= 0 ? doing + 1 : null, of: cursor === BUILD && items.length > 0 ? items.length : null, built,
    planned: closed ? planned.map((p) => ({ path: p.path, task: p.task && { ...p.task, title: null } })) : planned, changed: has?.files ?? [], began: doc.begunAt ?? 0, since: m?.merged?.at ?? s.now(), at: s.now(),
  };
}

type MeetMet = NonNullable<MeetsDocData["met"]>[string];
/** The other feature, as `kiln.meets` names it. */
export const meetKey = (o: { store: string; feature: string }): string => sha256Hex(canonicalJson([o.store, o.feature])).slice(0, 16);
/** One other feature, and what both change. */
export interface MeetsOne extends Pick<OnBoard, "store" | "feature" | "factory" | "title" | "gate" | "gateName" | "place" | "places" | "state" | "task" | "of" | "built"> { files: MeetingFile[]; folders: string[] }
export interface Meets { known: boolean; /** Of this gate: what it waits for, or how that ended, and where the other one is now. */ wait?: WaitDocData & { now: Pick<OnBoard, "gate" | "gateName" | "place" | "places" | "state" | "since"> | null }; /** With how many others, and when. */ compared: number; at: number; with: MeetsOne[]; /** Files and folders of this project that need no warning. */ quiet?: string[]; /** At Merge: what came of trying them together. */ together?: Together; /** What others found together with this feature. */ found?: Found[] }
const one = (m: MeetsWith): MeetsOne => { const o = m.other; return { store: o.store, feature: o.feature, factory: o.factory, title: o.title, gate: o.gate, gateName: o.gateName, place: o.place, places: o.places, state: o.state, task: o.task, of: o.of, built: o.built, files: m.meeting.files, folders: m.meeting.folders }; };
/** What this feature has in common with each other one, as the board says now. Those with a common file come first; one with nothing in common is only counted. */
export async function meetsOf(s: Services, feature: string): Promise<Meets> {
  const unknown = { known: false, compared: 0, at: s.now(), with: [] }, others = s.work?.others; if (!others) return unknown;
  const row = await rowOf(s, feature), see = row && await others.see(); if (!row || !see) return unknown;
  const all = meetings({ ...row, store: see.store, factory: see.factory, projectName: see.projectName, project: see.project, repo: "", waitsFor: null }, see.all, see.quiet);
  const g = (await s.store.snapshot<WalkDoc>("kiln.walk", feature))?.openGateId, w = g ? await s.store.snapshot<WaitDocData>("kiln.wait", g) : undefined, to = w?.for && see.all.find((o) => o.store === w.for!.store && o.feature === w.for!.feature);
  const wait = w?.for && w.ended?.what !== "decided" ? { ...plain(w), now: to ? { gate: to.gate, gateName: to.gateName, place: to.place, places: to.places, state: to.state, since: to.since } : null } : null;
  const together = g?.split(":")[2] === MERGE_GATE ? await togetherOf(s, feature, row, see.all) : null, found = await foundOf(s, feature, row, see.all);
  return { known: true, ...(see.quiet.length > 0 ? { quiet: see.quiet } : {}), ...(wait ? { wait } : {}), ...(together ? { together } : {}), ...(found.length > 0 ? { found } : {}), compared: all.length, at: s.now(), with: all.filter((m) => m.meeting.files.length + m.meeting.folders.length > 0).sort((a, b) => b.meeting.files.length - a.meeting.files.length).map(one) };
}
/** At the Roadmap gate: what is under way in this project, also in this factory. */
export interface UnderWay extends Pick<OnBoard, "store" | "feature" | "factory" | "title" | "gate" | "gateName" | "state" | "task" | "of"> { folders: string[] }
export async function underWay(s: Services): Promise<{ known: boolean; features: UnderWay[] }> {
  const others = s.work?.others; if (!others) return { known: false, features: [] };
  return { known: true, features: (await others.see()).all.filter((o) => !over(o.state)).map((o) => ({ store: o.store, feature: o.feature, factory: o.factory, title: o.title, gate: o.gate, gateName: o.gateName, state: o.state, task: o.task, of: o.of, folders: o.title === null ? [] : foldersOf(o) })) };
}
/** Into the record: a meeting that is new or has other files, and one that is over. Once for each set of files. */
async function record(s: Services, feature: string): Promise<void> {
  const now = await meetsOf(s, feature); if (!now.known) return;
  const gate = (await s.store.snapshot<WalkDoc>("kiln.walk", feature))?.openGateId ?? null, met = Object.fromEntries(now.with.filter((m) => m.files.length > 0).map((m): [string, MeetMet] => [meetKey(m), { files: m.files.map((f) => f.path).slice(0, 200), other: m.title === null ? null : m.feature, factory: m.factory }]));
  const was = (await s.store.snapshot<MeetsDocData>("kiln.meets", feature))?.met ?? {}, bare = (m: MeetMet | undefined): string => { const { at: _, ...rest } = plain(m ?? {}) as Partial<MeetMet>; return canonicalJson(rest); };
  if (Object.keys(was).length === Object.keys(met).length && Object.keys(met).every((k) => was[k] && bare(was[k]) === bare(met[k]))) return;
  await s.store.commit(async (tx) => {
    const d = await tx.doc<MeetsDocData>("kiln.meets", feature, {}), before = plain(d.met ?? {}); d.met = plain(Object.fromEntries(Object.entries(met).map(([k, m]) => [k, { ...m, at: before[k]?.at ?? s.now() }])));
    for (const [k, m] of Object.entries(met)) if (!before[k] || bare(before[k]) !== bare(m)) await appendEvent(tx, { type: "features.met", subject: feature, at: s.now(), actor: "factory", cause: "board", data: { feature, gate, ...m } });
    for (const [k, m] of Object.entries(before)) if (!met[k]) await appendEvent(tx, { type: "features.parted", subject: feature, at: s.now(), actor: "factory", cause: "board", data: { feature, other: m.other, factory: m.factory } });
  });
}
/** Tells the board of each feature that changed, one after another and never in the way of a walk. All of them at the start. */
export class Teller {
  private readonly due = new Set<string>(); private all = true; private busy: Promise<void> | null = null; private ended = false; private readonly s: Services;
  constructor(s: Services) { this.s = s; }
  begin(): void { this.s.watch.heard = (feature) => { this.due.add(feature); this.go(); this.s.pairs?.look(); }; this.go(); }
  private go(): void { // it hears of a change inside the call that made it
    if (this.busy || this.ended || !this.s.work?.others) return; this.busy = new Promise<void>((r) => { setImmediate(r); }).then(() => this.run()).catch(() => {}).finally(() => { this.busy = null; }); }
  private async run(): Promise<void> {
    while (!this.ended && (this.all || this.due.size > 0)) {
      const all = this.all, now = all ? (await this.s.store.docs<FeatureWorkDocData>("kiln.feature-work")).map((d) => d.key) : [...this.due]; this.due.clear(); this.all = false;
      try {
        const others = this.s.work!.others!, see = await others.see(), rows: TellRow[] = [];
        for (const f of now) { const r = await rowOf(this.s, f); if (!r) continue; const was = see.all.find((o) => o.store === see.store && o.feature === f); rows.push(was ? { ...r, ...(was.state === r.state && was.gate === r.gate && was.round === r.round ? { since: was.since } : {}), ...(over(r.state) ? { changed: was.changed, planned: was.planned, head: was.head } : {}) } : r); }
        await others.tell(rows, all); for (const r of rows) await this.s.waits?.alone(r.feature, async () => { const g = (await this.s.store.snapshot<WalkDoc>("kiln.walk", r.feature))?.openGateId; if (!g || !standsWaiting(await this.s.store.snapshot<WaitDocData>("kiln.wait", g))) await others.unwait(r.feature); });
        this.s.waits?.look(); for (const r of rows) if (!over(r.state)) await record(this.s, r.feature); else if (Object.keys((await this.s.store.snapshot<MeetsDocData>("kiln.meets", r.feature))?.met ?? {}).length > 0) await this.s.store.commit(async (tx) => { (await tx.doc<MeetsDocData>("kiln.meets", r.feature, {})).met = {}; });
      } catch (e) { this.all ||= all; for (const f of now) this.due.add(f); throw e; } // the next change tries it again
    }
  }
  /** This one now, also where another one is due first. */
  async now(feature: string): Promise<void> { const r = await rowOf(this.s, feature); if (r) await this.s.work!.others!.tell([r]); }
  /** When all that is due was told. For tests, and for an end that leaves nothing behind. */
  async told(): Promise<void> { while (this.busy) await this.busy; }
  async end(): Promise<void> { this.ended = true; this.s.watch.heard = null; await this.told(); }
}
