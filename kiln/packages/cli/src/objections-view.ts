// r63 T027 (FR-020 to FR-024, design g03): what a judge objects to, with both sides, as a page and the terminal show it.
import type { Objection, ObjectionsDocData } from "#durable/walk/objections.ts";
import { answererAt } from "#durable/walk/objections.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import type { GateKey } from "#contracts/moves.ts";
import { stepsAt } from "#contracts/flow/work.ts";
import { gateName, whoIs } from "#server/in-words.ts";
import type { Shown } from "./place-service.ts";

export interface ObjectionView {
  n: number; /** Its first sentence. */ title: string; /** The rest. Empty when that was all. */ text: string; by: string; gate: string; round: number; state: "open" | "settled" | "accepted"; none?: true;
  answer?: { who: string; state: "changed" | "disagrees"; says: string; same?: true }; looked?: { state: "settled" | "stays"; says?: string }; reason?: { who: string; text: string };
  places?: Objection["places"]; /** As a page can open them, or why it cannot. */ spots?: (Shown | { missing: string })[]; /** The requirement that it is about, and how it stood. */ requirement?: string; unproven?: Objection["unproven"];
}
export interface ObjectionsView { judge: string; writer: string | null; open: ObjectionView[]; done: ObjectionView[]; /** From earlier gates: approved all the same. */ before: ObjectionView[]; /** Approved at earlier gates without a judge's reading. */ unseenThen: { gate: string; parts: string[] }[]; /** The judge can be asked to look again. */ canLook: boolean; looking: boolean; failed: string | null }
const roleName = (r: string): string => r.replace(/-/g, " ");
export function headOf(text: string): { title: string; text: string } {
  const t = text.trim(), m = /^([^\n]{8,140}?[.!?])(?:\s+|$)/.exec(t); if (m) return { title: m[1]!.replace(/\.$/, ""), text: t.slice(m[0].length) };
  const line = t.split("\n")[0]!; return line.length <= 140 ? { title: line, text: t.slice(line.length).trim() } : { title: `${line.slice(0, line.lastIndexOf(" ", 100) > 40 ? line.lastIndexOf(" ", 100) : 100)}…`, text: t };
}
type Shown = { here: Objection[]; over: Objection[]; unseen?: { gate: string; parts: { file: string; title: string }[] }[]; looking?: ObjectionsDocData["looking"]; failed?: string };
/** Null: no judge has worked at this gate, and nothing was approved over at an earlier one. */
export function objectionsOf(evidence: unknown, o: { flow: FlowDefinition; gate: GateKey; me: string }): ObjectionsView | null {
  const e = (evidence as { objections?: Shown } | null)?.objections, steps = stepsAt(o.flow, o.gate) ?? [], judge = steps.find((s) => s.place === "judge"), at = answererAt(o.flow, o.gate); if (!e && !judge) return null;
  const view = (x: Objection): ObjectionView => {
    const w = stepsAt(o.flow, x.gate) ?? [], a = answererAt(o.flow, x.gate);
    return { n: x.n, ...headOf(x.text), by: roleName(x.by), gate: gateName(x.gate, o.flow), round: x.round, state: x.state, ...(x.none ? { none: true as const } : {}), ...(x.answer ? { answer: { who: roleName(a === null ? "writer" : w[a]!.role), state: x.answer.state, says: x.answer.says, ...(x.answer.same ? { same: true as const } : {}) } } : {}), ...(x.looked && !x.none ? { looked: { state: x.looked.state, ...(x.looked.says ? { says: x.looked.says } : {}) } } : {}), ...(x.accepted ? { reason: { who: whoIs(x.accepted.by, o.me), text: x.accepted.reason } } : {}), ...(x.places ? { places: x.places } : {}), ...(x.requirement ? { requirement: x.requirement, unproven: x.unproven } : {}) };
  };
  const here = (e?.here ?? []).map(view), role = judge ? roleName(judge.role) : "judge";
  return { judge: role, writer: at === null ? null : roleName(steps[at]!.role), open: here.filter((x) => x.state === "open"), done: here.filter((x) => x.state !== "open" && !x.none), before: (e?.over ?? []).map(view), unseenThen: (e?.unseen ?? []).map((u) => ({ gate: gateName(u.gate, o.flow), parts: u.parts.map((p) => `${p.file}, ${p.title}`) })), canLook: at !== null, looking: e?.looking !== undefined, failed: e?.failed ?? null };
}
