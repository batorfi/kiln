// r69 (specs/054-a-live-view-into-each-step, FR-001 to FR-012, FR-015): one step as a person looks at it: what it is, what it was given, how much of its limits is used, what a person said to it, and its course from a place on.
// The browser and the terminal ask here, so both show the same. It reads and changes nothing, and no model is asked for it.
import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import type { Kept } from "#contracts/course.ts";
import { isJudge } from "#contracts/roles.ts";
import { roleSaid } from "#contracts/flow/work.ts";
import { flowOf } from "#contracts/flow/index.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import type { SpendDocData } from "#durable/spend.ts";
import { gateName, whoIs } from "../in-words.ts";
import { featureRecord, withReader, type FeatureRecord, type StepLine } from "../records.ts";
import { courseOf, coursePath, type CoursePart } from "./course.ts";

/** What of its limits a step has used. A warning stands from four fifths on. */
export interface Used { used: number; most: number; near: boolean }
export const NEAR = 0.8;
const used = (n: number, most: number): Used => ({ used: n, most, near: most > 0 && n >= most * NEAR });

/** What stands in the course as a whole, without its words. It is read on from where it was, because it is asked for each second. */
interface Sum {
  begun: number | null; label: string | null; role: string | null; model: string | null; judge: boolean; decided: boolean; end: { at: number; how: string } | null;
  ask: { at: number; n: number; most: number; ms: number; tokens: number | null } | null; replies: number; letters: number; quiet: boolean;
  waits: { for: string; at: number; ms?: number } | null; read: Set<string>; reads: number; searches: number; changes: Set<string>; found: Set<string>; runs: { text: string; at: number } | null; ran: { text: string; exit: number | null; at: number } | null;
  /** What it writes just now: into which file, and the last words of it. */ says: { does: "thinks" | "writes" | "says"; path: string | null; tail: string; words: number; at: number } | null; last: number;
}
const fresh = (): Sum => ({ begun: null, label: null, role: null, model: null, judge: false, decided: false, end: null, ask: null, replies: 0, letters: 0, quiet: false, waits: null, read: new Set(), reads: 0, searches: 0, changes: new Set(), found: new Set(), runs: null, ran: null, says: null, last: 0 });
const TAIL = 240, wordsIn = (t: string): number => t.split(/\s+/).filter(Boolean).length;
function add(s: Sum, l: Kept): void {
  s.last = l.at; const says = (does: "thinks" | "writes" | "says", path: string | null, text: string, words = wordsIn(text)): void => { s.waits = null; const same = s.says?.does === does && s.says.path === path; s.says = { does, path, tail: ((same ? s.says!.tail : "") + text).slice(-TAIL), words: (same ? s.says!.words : 0) + words, at: same ? s.says!.at : l.at }; };
  switch (l.k) {
    case "begin": Object.assign(s, { label: l.label, role: l.role, model: l.model, judge: l.judge, end: null, waits: null, says: null, runs: null }); s.begun ??= l.at; break;
    case "wait": s.waits = { for: l.for, at: l.at, ...(l.ms ? { ms: l.ms } : {}) }; s.says = null; break;
    case "ask": s.ask = { at: l.at, n: l.n, most: l.most, ms: l.ms, tokens: l.tokens }; s.letters = 0; s.waits = null; s.says = null; break;
    case "think": case "text": s.letters += l.add.length; says(l.k === "think" ? "thinks" : "says", null, l.add); break;
    case "file": s.letters += l.add.length; says("writes", l.path, l.add); break;
    case "sign": { const w = l.words ?? 0; s.says = { does: l.does, path: l.path ?? null, tail: "", words: w, at: s.says?.does === l.does ? s.says.at : l.at }; if (w > 0) s.letters = w * 6; break; }
    case "reply": s.replies = Math.max(s.replies, l.n); s.says = null; s.letters = 0; if (l.quiet) s.quiet = true; break;
    case "read": s.reads++; if (l.path) s.read.add(l.path); if (l.restricted) s.quiet = true; break;
    case "search": s.searches++; for (const f of l.files ?? []) s.found.add(f); break;
    case "change": if (l.path) s.changes.add(l.path); break;
    case "run": s.runs = { text: l.text, at: l.at }; break;
    case "ran": s.runs = null; s.ran = { text: l.text, exit: l.exit, at: l.at }; break;
    case "decided": s.decided = true; break;
    case "end": s.end = { at: l.at, how: l.how }; s.waits = null; s.says = null; s.runs = null; break;
    default: break;
  }
}
const sums = new Map<string, { size: number; inode: number; sum: Sum }>(), MOST_SUMS = 40;
/** Null: nothing was written about it. */
function sumOf(hostDir: string, factory: string, feature: string, unit: number): Sum | null {
  const file = coursePath(hostDir, factory, feature, unit); let fd: number; try { fd = openSync(file, "r"); } catch { sums.delete(file); return null; }
  try {
    const st = fstatSync(fd); let k = sums.get(file); if (!k || k.inode !== st.ino || k.size > st.size) k = { size: 0, inode: st.ino, sum: fresh() };
    if (st.size > k.size) {
      const buf = Buffer.alloc(st.size - k.size), got = readSync(fd, buf, 0, buf.length, k.size), end = buf.subarray(0, got).lastIndexOf(10) + 1;
      for (const t of buf.subarray(0, end).toString("utf8").split("\n")) { if (t === "") continue; try { add(k.sum, JSON.parse(t) as Kept); } catch { /* half a line, from a stop in the middle of it */ } } k.size += end;
    }
    sums.delete(file); sums.set(file, k); if (sums.size > MOST_SUMS) sums.delete(sums.keys().next().value!); return k.sum;
  } catch { return null; } finally { closeSync(fd); }
}

export interface Word { entry: number; text: string; by: string; at: number; readAt: number | null; /** Before which reply. */ reply: number | null; state: "waits" | "read" | "not read" }
export interface Limits { replies: Used | null; /** Of the reply that is under way. `since`: when it was asked for. */ time: (Used & { since: number }) | null; /** About so many tokens: four letters are counted for one. */ tokens: Used | null; money: (Used & { /** What requests under way can still cost at most. */ open: number; stopped: boolean }) | null }
export interface StepView {
  factory?: string; feature: string; featureName: string; unit: number; what: string; gate: { key: string; name: string; round: number | null; gateId: string | null; state: string | null } | null;
  role: string | null; /** "kiln": KILN itself, and no model. */ kiln: boolean; model: string | null; place: string | null; judge: boolean; decided: boolean;
  state: StepLine["state"]; reason: string | null; stoppedBy: string | null; began: number | null; ended: number | null; again: number; given: { kind: string; name: string; version?: number }[];
  tries: { unit: number; state: StepLine["state"]; reason: string | null; now: boolean }[]; limits: Limits; words: Word[]; canSay: boolean; canStop: boolean;
  /** What it does just now, for a line. Never a judge's words. */ now: { does: string; path: string | null; since: number; tail: string; words: number; for?: string; /** When it asks again. */ again?: number } | null;
  numbers: { replies: number; read: number; searches: number; changed: number; notOpened: string[]; usd: number; usdAll: number };
  /** It has read something restricted, so its words are not shown while it works. */ quiet: boolean; /** What a judge found, once it has decided. */ findings: string[];
  /** Something works for it just now: the step, or a command that KILN runs for it. */ works: boolean;
  course: CoursePart;
}
/** The tasks of the factory that run commands without a model. */
const RUNS_ITSELF = ["kiln.build", "kiln.proof", "kiln.safe-point"];
/** A step that builds is told by its task, as on the page Now: "Task 5 of 11: ask the bank for the last result". */
async function taskOf(store: string, feature: string, label: string): Promise<string | null> {
  const id = /^workers:[^:]+:([A-Za-z]+\d+)$/.exec(label)?.[1]; if (!id) return null;
  return withReader(store, async (s) => { let said: string | null = null; for (let n = 1; ; n++) { const items = (await s.snapshot<{ items?: { id: string; title: string; kind: string }[] }>("kiln.build", `${feature}:${n}`))?.items; if (!items) return said; const i = items.findIndex((x) => x.id === id); if (i >= 0) said = `${items[i]!.kind === "repair" ? "Repair" : "Task"} ${i + 1} of ${items.length}: ${items[i]!.title.replaceAll("`", "")}`; } });
}
export interface StepAsked { store: string; hostDir: string; factory: string; feature: string; unit: number; after?: number; me?: string; running?: boolean; now?: number; /** It was read already. */ record?: FeatureRecord; /** Only what stands beside the course. */ brief?: true }
/** Null: this feature has no such step. */
export async function stepView(q: StepAsked): Promise<StepView | null> {
  const now = q.now ?? Date.now(), r = q.record ?? (await featureRecord({ store: q.store, feature: q.feature, factory: q.factory, hostDir: q.hostDir, ...(q.me === undefined ? {} : { me: q.me }), running: q.running ?? true, now })); if (!r) return null;
  const sum = sumOf(q.hostDir, q.factory, q.feature, q.unit), line = r.steps.find((s) => s.unit === q.unit); if (!line && !(sum?.role === "kiln")) return null;
  const { flow, steered, spend, own, found } = await withReader(q.store, async (s) => ({ flow: (await s.snapshot<{ pinnedFlow?: FlowDefinition }>("kiln.walk", q.feature))?.pinnedFlow ?? flowOf("v2"), steered: await s.snapshot<{ entries: { text: string; by: string; at: number; readAt?: number; reply?: number }[] }>("kiln.steer", String(q.unit)), spend: await s.snapshot<SpendDocData>("kiln.spend", q.feature), found: line?.state === "done" && sum?.judge ? ((await s.tasks({ kind: "kiln.unit" })).find((t) => Number(t.id) === q.unit)?.outcome as { result?: { findings?: { text: string }[] | null } } | undefined)?.result?.findings ?? [] : [], own: line ? undefined : (await Promise.all(RUNS_ITSELF.map((kind) => s.tasks({ kind })))).flat().find((t) => Number(t.id) === q.unit) }));
  const kiln = !line, role = kiln ? null : line!.role ?? sum?.role ?? null, judge = role !== null && (isJudge(role, flow.roster) || sum?.judge === true), decided = judge && line?.state === "done";
  // what KILN runs itself is no step of the record. It is over once its task is
  const over = kiln && (own === undefined || own.status === "terminal"), state: StepLine["state"] = line ? line.state : over ? "done" : "runs", ended = line ? line.ended : over ? sum!.last : null, /** A command for a step runs after the step has ended. */ command = Boolean(sum?.runs) && (line ? !over : true), runs = q.running !== false && (state === "runs" || state === "waits its turn" || command);
  const label = r.labels.get(q.unit) ?? "", mine = r.requests.filter((x) => x.unit === q.unit), tries = kiln ? [] : r.steps.filter((s) => r.labels.get(s.unit) === label), gateKey = line?.gate ?? /^[a-z]+:([^:]+)/.exec(label)?.[1] ?? null, at = line?.began ?? sum?.begun ?? now;
  const gates = r.gates.filter((g) => g.gateKey === gateKey), gate = gates.find((g) => (g.ended ?? Infinity) >= at) ?? null, key = gateKey !== null && flow.gates.some((g) => g.key === gateKey) ? gateKey : null;
  const open = Object.values(spend?.reserved ?? {}).filter((x) => Number(x.unit) === q.unit).reduce((n, x) => n + x.usd, 0), spent = (spend?.spentUsd ?? 0) + Object.values(spend?.reserved ?? {}).reduce((n, x) => n + x.usd, 0), asks = runs && sum?.ask && sum.replies < sum.ask.n && !sum.waits ? sum.ask : null;
  const limits: Limits = {
    replies: sum?.ask ? used(runs ? sum.ask.n : Math.max(sum.replies, sum.ask.n), sum.ask.most) : null, time: asks ? { ...used(now - asks.at, asks.ms), since: asks.at } : null, tokens: asks?.tokens ? used(Math.round(sum!.letters / 4), asks.tokens) : null,
    money: spend?.limitUsd === undefined ? null : { ...used(Math.round(spent * 1e6) / 1e6, spend.limitUsd), open: Math.round(open * 1e6) / 1e6, stopped: Boolean(spend.stopped) },
  };
  const says = sum?.says, closed = judge && !decided, doing: StepView["now"] = !runs || !sum ? null : sum.runs ? { does: "runs", path: sum.runs.text, since: sum.runs.at, tail: "", words: 0 } : sum.waits ? { does: "waits", for: sum.waits.for, path: null, since: sum.waits.at, tail: "", words: 0, ...(sum.waits.ms ? { again: sum.waits.at + sum.waits.ms } : {}) } : closed ? (asks ? { does: "judges", path: null, since: asks.at, tail: "", words: 0 } : null) : says ? { does: says.does, path: says.path, since: says.at, tail: says.tail, words: says.words } : asks ? { does: "thinks", path: null, since: asks.at, tail: "", words: 0 } : null;
  const words = (steered?.entries ?? []).map((e, entry): Word => ({ entry, text: e.text, by: whoIs(e.by, q.me), at: e.at, readAt: e.readAt ?? null, reply: e.reply ?? null, state: e.readAt !== undefined ? "read" : ended === null ? "waits" : "not read" }));
  const course: CoursePart = q.brief ? { lines: [], next: 0, more: false, held: closed, state: sum ? "there" : "none", until: null } : courseOf(q.hostDir, { factory: q.factory, feature: q.feature, unit: q.unit, judge, decided, ended, ...(q.after === undefined ? {} : { after: q.after }), now });
  return {
    feature: q.feature, featureName: r.name, unit: q.unit, what: (await taskOf(q.store, q.feature, label)) ?? line?.what ?? (sum!.label === "kiln:proof" ? "runs the commands for the judge" : sum!.label === "kiln:safe-point" ? "tries the commands before anything is built" : "runs commands"),
    gate: key === null ? null : { key, name: gateName(key, flow), round: gate?.round ?? null, gateId: gate?.gateId ?? null, state: gate?.state ?? null },
    role: role === null ? null : roleSaid(role), kiln, model: line?.model ?? sum?.model ?? null, place: mine.at(-1)?.place ?? (sum?.ask?.tokens ? "elsewhere" : null), judge, decided, state, reason: line?.reason ?? null, stoppedBy: line?.stoppedBy ?? null, began: line?.began ?? sum?.begun ?? null, ended, again: line?.again ?? 0, given: line?.given ?? [],
    tries: tries.map((s) => ({ unit: s.unit, state: s.state, reason: s.reason ?? null, now: s.unit === q.unit })), limits, words, quiet: sum?.quiet === true, findings: decided ? found.map((f) => String(f.text)) : [], works: runs, canSay: q.running !== false && state === "runs" && !kiln && !judge, canStop: runs && (!kiln || (command && sum!.label?.startsWith("kiln:build") === true)), now: doing,
    numbers: { replies: sum?.replies ?? 0, read: sum?.read.size ?? 0, searches: sum?.searches ?? 0, changed: sum?.changes.size ?? 0, notOpened: sum && !closed ? [...sum.found].filter((f) => !sum.read.has(f) && !sum.changes.has(f)).slice(0, 20) : [], usd: mine.reduce((n, x) => n + x.usd, 0), usdAll: r.requests.filter((x) => tries.some((s) => s.unit === x.unit)).reduce((n, x) => n + x.usd, 0) },
    course,
  };
}
/** What works for a feature now, the newest last: a step of a model, or the step for which KILN runs a command, or what KILN runs itself. */
export async function atWork(o: { store: string; hostDir: string; factory: string; record: FeatureRecord }): Promise<number[]> {
  const r = o.record, steps = r.steps.filter((s) => s.state === "runs" || s.state === "waits its turn").map((s) => s.unit); if (steps.length > 0) return steps;
  const own = (await withReader(o.store, async (s) => (await Promise.all(RUNS_ITSELF.map((kind) => s.tasks({ kind })))).flat())).filter((t) => t.status !== "terminal" && ((t.input as { feature?: string } | null)?.feature === r.feature)).map((t) => Number(t.id));
  return [...r.steps.slice(-1).map((s) => s.unit), ...own].filter((unit) => own.length > 0 && Boolean(sumOf(o.hostDir, o.factory, r.feature, unit)?.runs));
}
