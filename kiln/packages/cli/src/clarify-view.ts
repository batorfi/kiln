// r65 T017 (FR-002, FR-010, FR-012, contracts/clarify.md): a clarification as a person sees it, in the page and in the terminal: who asks, what is open now, and what each answer changed.
import { pieces, type Piece } from "#contracts/documents/compare.ts";
import type { ClarifyDo, ClarifyState, ClarifyView } from "#durable/gate/clarify.ts";
import type { SpendState } from "#durable/types.ts";
import { whoIs } from "#server/in-words.ts";
import { Fault } from "./confirm.ts";

export interface ClarifyAnswerShown {
  n: number; asks: string; text: string; suggested: boolean; who: string; state: "writing" | "written" | "entry-only" | "taken-back"; why: string | null;
  parts: { key: string; title: string; pieces: Piece[] }[]; proposals: { part: string; title: string; pieces: Piece[]; state: "open" | "taken" | "kept" }[];
}
export interface ClarifyShown {
  /** Null: it can be started now. */
  why: string | null; model: string | null; place: string | null; same: boolean; /** In dollars. Null: the feature has no limit. */ left: number | null; limit: number | null; runsLeft: number; most: number;
  now: {
    state: ClarifyState; /** An answer is being taken back, and none is written in. */ back: boolean; nth: number; change: number; model: string; how: string | null; clear: string[]; open: string[];
    question: { n: number; asks: string; why: string; options: string[]; suggested: number; because: string } | null; failed: { reason: "model" | "limit" | "unreadable"; says: string } | null; answers: ClarifyAnswerShown[];
  } | null;
}
export function clarifyShown(v: ClarifyView, spend: SpendState | null, me: string): ClarifyShown {
  const n = v.now;
  return { why: v.why, model: v.asks?.model ?? null, place: v.asks ? (v.asks.where === "local" ? "on this machine" : "elsewhere") : null, same: v.asks?.same === true, left: v.left, limit: spend?.limitUsd ?? null, runsLeft: v.runsLeft, most: v.most, now: n && {
    state: n.state, back: n.state === "writing" && !n.answers.some((a) => a.state === "writing"), nth: n.nth, change: n.change, model: n.model, how: n.how ?? null, clear: n.clear, open: n.open,
    question: n.question && { n: n.question.n, asks: n.question.asks, why: n.question.why, options: n.question.options, suggested: n.question.suggested, because: n.question.because }, failed: n.failed ? { reason: n.failed.reason, says: n.failed.says } : null,
    answers: n.answers.map((a) => ({ n: a.n, asks: a.asks, text: a.text, suggested: a.suggested, who: whoIs(a.by, me), state: a.state, why: a.why ?? null, parts: a.parts.map((p) => ({ key: p.key, title: p.title, pieces: pieces(p.before ?? "", p.after) })), proposals: a.proposals.map((p) => ({ part: p.part, title: p.title, pieces: pieces(p.mine, p.text), state: p.state })) })) } };
}
/** What a page sends, looked at before the factory sees it. */
export function clarifyDo(a: Record<string, unknown>): ClarifyDo {
  const n = (): number => { if (!Number.isSafeInteger(a.n)) throw new Fault(400, "say which answer"); return a.n as number; }, str = (k: string, most: number): string => { const v = a[k]; if (typeof v !== "string" || v.trim() === "" || v.length > most) throw new Fault(400, `${k} is missing, or too long`); return v; };
  switch (a.do) {
    case "start": return { do: "start", model: str("model", 200) };
    case "answer": return a.suggested === true ? { do: "answer", n: n(), suggested: true } : { do: "answer", n: n(), text: str("text", 1000) };
    case "stop": case "again": return { do: a.do };
    case "take-back": return { do: "take-back", n: n() };
    case "proposal": if (typeof a.take !== "boolean") throw new Fault(400, "say whether to take it"); return { do: "proposal", n: n(), part: str("part", 2000), take: a.take };
    default: throw new Fault(400, "KILN does not know this act");
  }
}
