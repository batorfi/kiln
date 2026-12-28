// r63 T023 (FR-020, FR-023, research R14, R15): what a judge objects to, with a number each, what the author says to it, and whether the judge is content with that. Pure: the walk keeps the list in the commit of each step.
import { sha256Hex } from "../canonical.ts";
import type { GateKey } from "#contracts/moves.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { roleSaid, stepsAt } from "#contracts/flow/work.ts";
import type { Seen, Unseen } from "./seen.ts";
import type { FindingBasis, FindingPlace, GateId, UnitResult } from "../types.ts";

export interface Objection {
  n: number; gate: GateKey; /** In which it was raised. */ round: number; /** The role of the judge. */ by: string; text: string; basis?: FindingBasis[]; places?: FindingPlace[]; /** The requirement that is not proven, and how it stood. */ requirement?: string; unproven?: "failed" | "not-proven";
  /** The judge gave no judgment at all. That is no approval, so it stands here like an objection. */
  none?: true;
  answer?: { state: "changed" | "disagrees"; says: string; round: number; /** It says that it changed something, and the document is what it was. */ same?: true };
  looked?: { state: "settled" | "stays"; says?: string; round: number };
  state: "open" | "settled" | "accepted";
  /** A person approved over it, and said why. */
  accepted?: { by: string; reason: string; gateId: GateId; at: number };
}
export interface ObjectionsDocData {
  feature?: string; list?: Objection[];
  /** By gate: what the judge has read. */
  seen?: Record<string, Seen>;
  /** A person asked the judge to look again, and it has not answered yet. */
  looking?: { gateId: GateId; by: string; at: number };
  /** The last such look came to nothing. */
  failed?: { gateId: GateId; at: number; reason: string };
  /** By gate and round: how often it was asked. */
  asked?: Record<GateId, number>;
  /** By approved gate: the parts that no judge had read as they were approved. */
  unseen?: Record<GateId, Unseen[]>;
}

const LONGEST = 4000, WHY = 1500;
export const openAt = (list: readonly Objection[] | undefined, gate: string): Objection[] => (list ?? []).filter((o) => o.gate === gate && o.state === "open");
/** The author who answers a judge: only where both work on a document at the same gate. */
export function answererAt(flow: FlowDefinition, gate: GateKey): number | null { const steps = stepsAt(flow, gate) ?? [], j = steps.findIndex((s) => s.place === "judge"), a = steps.slice(0, Math.max(j, 0)).findLastIndex((s) => s.place === "author" && s.documents.length > 0); return a < 0 ? null : a; }

const same = (a: string, b: string): boolean => a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();
const said = (line: string, words: string): { n: number; word: string; rest: string } | null => { const m = new RegExp(`^\\W{0,6}O(\\d{1,4})\\W{1,6}(?:I )?(${words})\\b(.*)$`, "i").exec(line.slice(0, LONGEST)); return m ? { n: Number(m[1]), word: m[2]!.toLowerCase(), rest: m[3]!.replace(/^[\s*_`:—–.,-]+/, "").replace(/^because\b[\s:,]*/i, "").replace(/[*_`]+$/, "").trim().slice(0, WHY) } : null; };

/** One look of a judge. What it says nothing about stays, unless it approves: then nothing has to change. */
export function look(before: readonly Objection[], at: { gate: GateKey; round: number; by: string }, r: Pick<UnitResult, "verdict" | "note" | "findings" | "earlier">): { list: Objection[]; raised: number; settled: number; stays: number } {
  const { round, gate, by } = at; let n = Math.max(0, ...before.map((o) => o.n)), settled = 0, stays = 0;
  const raise = (o: Pick<Objection, "text" | "basis" | "places" | "none" | "requirement" | "unproven">): Objection => ({ n: ++n, gate, round, by, ...o, text: o.text.trim().slice(0, LONGEST), state: "open" });
  if (!r.verdict) {
    const old = openAt(before, gate); stays = old.filter((o) => !o.none).length;
    return { list: old.some((o) => o.none) ? before.map((o) => (old.includes(o) && o.none ? { ...o, round } : o)) : [...before, raise({ text: `The ${roleSaid(by)} gave no judgment.`, none: true })], raised: 0, settled, stays };
  }
  const words = new Map<number, { state: "settled" | "stays"; says?: string }>();
  for (const line of (r.note ?? "").split("\n")) { const m = said(line, "settled|stays"); if (m) words.set(m.n, { state: m.word as "settled" | "stays", ...(m.rest ? { says: m.rest } : {}) }); }
  for (const e of r.earlier ?? []) words.set(e.n, { state: e.state, ...(e.why?.trim() ? { says: e.why.trim().slice(0, WHY) } : {}) });
  const found = r.verdict === "objection" ? (r.findings ?? []) : [];
  const list = before.map((o): Objection => {
    if (o.gate !== gate || o.state !== "open") return o;
    if (o.none) return { ...o, state: "settled", looked: { state: "settled", round } };
    const w = words.get(o.n) ?? { state: r.verdict === "approve" ? ("settled" as const) : ("stays" as const) }, state = found.some((f) => same(f.text, o.text)) ? "stays" : w.state; // said again is not settled
    if (state === "settled") settled++; else stays++;
    return { ...o, state: state === "settled" ? "settled" : "open", looked: { ...w, state, round } };
  });
  const fresh = found.filter((f, i) => !list.some((o) => o.gate === gate && o.state !== "settled" && same(o.text, f.text)) && found.findIndex((x) => same(x.text, f.text)) === i).map((f) => raise({ text: f.text, basis: f.basis, ...(f.places ? { places: f.places } : {}), ...(f.requirement ? { requirement: f.requirement, unproven: f.unproven } : {}) }));
  // it objects, and names nothing that could be answered: then its own words are the objection
  if (r.verdict === "objection" && fresh.length === 0 && stays === 0) fresh.push(raise({ text: r.note?.trim() || `The ${roleSaid(by)} objects and does not say to what.` }));
  return { list: [...list, ...fresh], raised: fresh.length, settled, stays };
}
/** The gate whose findings a repair is about. */
export const repairOf = (w: { instruction?: { from: string }; lastVerdict?: { gate?: string }; cursor: string }): string => /^gate:[^:]+:([^:]+):/.exec(w.instruction?.from ?? "")?.[1] ?? w.lastVerdict?.gate ?? w.cursor;
/** What the author has to answer in this round before the judge looks again. */
export const toAnswer = (list: readonly Objection[] | undefined, gate: string, round: number): Objection[] => openAt(list, gate).filter((o) => !o.none && o.answer?.round !== round);

/** The author's answers, from its last message: `O2: changed — …` or `O2: I disagree, because …`. Whoever disagrees has to say why. */
export function answersIn(report: string, list: readonly Objection[], at: { gate: string; round: number; changed: boolean }): { list: Objection[]; changed: number; disagrees: number; silent: number } {
  const words = new Map<number, Objection["answer"]>(), asked = openAt(list, at.gate).filter((o) => !o.none);
  for (const line of report.split("\n")) { const m = said(line, "changed|disagree"); if (m && !words.has(m.n) && (m.word === "changed" || m.rest !== "")) words.set(m.n, { state: m.word === "changed" ? "changed" : "disagrees", says: m.rest, round: at.round, ...(m.word === "changed" && !at.changed ? { same: true } : {}) }); }
  const as = (x: string): number => asked.filter((o) => words.get(o.n)?.state === x).length;
  return { list: list.map((o) => (asked.includes(o) && words.has(o.n) ? { ...o, answer: words.get(o.n) } : o)), changed: as("changed"), disagrees: as("disagrees"), silent: asked.filter((o) => !words.has(o.n)).length };
}

/** What a worker says when its report has nothing in it, word for word as `kiln.config/agents/worker.md` asks. */
export const NOTHING_TO_ADD = "Nothing to add.";
/** A report as a person reads it: without the answers to objections, which stand at the objections. Empty: there is no remark. */
export function remarkIn(report: string): string {
  const kept = report.split("\n").filter((l) => !said(l, "changed|disagree")).join("\n").replace(/(?:^|\n)\s*(?:#{1,6} [^\n]*|\*\*[^*\n]+\*\*:?)\s*$/, "").trim(), bare = (x: string): string => x.replace(/[\s*_`".]+/g, "").toLowerCase();
  return bare(kept) === bare(NOTHING_TO_ADD) ? "" : kept;
}

export interface ToldObjections { text: string; numbers: number[]; digest: string }
const heard = (o: Objection): string => (!o.answer ? "The author has not answered it." : `The author: ${o.answer.state === "changed" ? "changed" : "I disagree"}${o.answer.says ? ` — ${o.answer.says}` : ""}${o.answer.same ? " (KILN: the document was not changed)" : ""}`);
const toldAs = (some: readonly Objection[], one: (o: Objection) => string): ToldObjections | undefined => { if (some.length === 0) return undefined; const text = some.map(one).join("\n\n"); return { text, numbers: some.map((o) => o.n), digest: sha256Hex(text) }; };
export const forAuthor = (some: readonly Objection[]): ToldObjections | undefined => toldAs(some, (o) => `O${o.n}. ${o.text}${o.places?.length ? `\nAt: ${o.places.map((p) => `${p.file}${p.from ? `:${p.from}` : ""}`).join(", ")}` : ""}${o.answer ? `\nYou said: ${o.answer.state === "changed" ? "changed" : "I disagree"}${o.answer.says ? ` — ${o.answer.says}` : ""}` : ""}${o.looked?.state === "stays" ? `\nThe judge: it stays${o.looked.says ? ` — ${o.looked.says}` : ""}` : ""}`);
export const forJudge = (some: readonly Objection[]): ToldObjections | undefined => toldAs(some, (o) => `O${o.n}. ${o.text}\n${heard(o)}`);
/** What a person approved although a judge objected: decided, and nobody has to raise it again. */
export const forAll = (list: readonly Objection[] | undefined): ToldObjections | undefined => toldAs((list ?? []).filter((o) => o.state === "accepted" && !o.none), (o) => `O${o.n}. ${o.text}\nThe person: ${o.accepted!.reason}`);

// ── r63 T024 (FR-021): a person can approve over an objection, and says why ───────────────────────────────────────────────────────────────────
export interface Accept { n: number; reason: string }
const MOST_REASON = 2000;
/** Whether the list can be read at all. What is open is asked afterwards. */
export function acceptsFault(v: unknown): string | null {
  if (!Array.isArray(v) || v.length > 1000) return "accepts is a list of the objections that you approve over";
  for (const a of v as (Partial<Accept> | null)[]) { if (!a || Object.keys(a).some((k) => k !== "n" && k !== "reason") || !Number.isInteger(a.n) || a.n! < 1) return "each entry of accepts has the number of an objection and a reason"; if (typeof a.reason !== "string" || a.reason.trim() === "") return `say why you approve over objection O${a.n}`; if (a.reason.length > MOST_REASON) return `a reason can have at most ${MOST_REASON} letters`; }
  return new Set(v.map((a: Accept) => a.n)).size === v.length ? null : "accepts names an objection twice";
}
/** What stands against this decision. `sent`: the work goes back. Then the person names only the objections that they do not share: nobody has to deal with those, and the others go to the author. */
export function notAccepted(list: readonly Objection[] | undefined, gate: string, accepts: readonly Accept[] | undefined, sent = false): string | null {
  const open = openAt(list, gate), missing = open.filter((o) => !accepts?.some((a) => a.n === o.n)), more = (accepts ?? []).filter((a) => !open.some((o) => o.n === a.n)), names = (x: { n: number }[]): string => x.map((o) => `O${o.n}`).join(", ");
  if (missing.length > 0 && !sent) return `objections-open: ${missing.length === 1 ? "one objection is" : `${missing.length} objections are`} open (${names(missing)}); say why you approve all the same, for ${missing.length === 1 ? "it" : "each one"}`;
  return more.length > 0 ? `${names(more)} ${more.length === 1 ? "is" : "are"} not open at this gate` : null;
}
/** In the commit of the move. */
export const accepted = (list: readonly Objection[], gate: string, accepts: readonly Accept[], at: { by: string; gateId: GateId; at: number }): Objection[] => list.map((o) => { const a = o.gate === gate && o.state === "open" ? accepts.find((x) => x.n === o.n) : undefined; return a ? { ...o, state: "accepted", accepted: { by: at.by, reason: a.reason.trim(), gateId: at.gateId, at: at.at } } : o; });
