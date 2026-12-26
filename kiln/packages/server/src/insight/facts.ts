// r36 T015 to T017 (research R13): what the measures need of a record, entry by entry. PURE: entries go in, facts come out. It only grows, so reading goes on from the last entry.
import type { Event } from "#contracts/events/types.ts";
import { foldTold, isStart, runOf } from "../records.ts";
import type { Returned, StepTold } from "./journey.ts";

export interface GateFact { key: string; /** The gate of the roadmap itself, and of no feature. */ roadmap: boolean; gateId: string; round: number; flow: string; opened: number; openedSeq: number; ended: number | null; endedSeq: number; move: string | null; by: string; /** The whole feature was sent elsewhere while it waited. */ withdrawn: boolean; delegated: boolean; clock: boolean }
export interface StepFact extends StepTold { again: number; role: string | null; model: string | null; verdict: "approve" | "objection" | null; findings: number | null; result: "done" | "failed" | "ended" | null; endedSeq: number; startedSeq: number }
export interface FixFact { at: number; seq: number; n: number; cap: number; pass: number }
export interface AsideFact { key: string; state: "does not apply" | "left out"; at: number; seq: number }
export interface FeatureFacts {
  feature: string; admitted: number | null; admittedSeq: number; flow: string; /** The name of the flow it began with; `flow` tells two versions of one name apart. */ flowName: string; applies: Record<string, boolean>; outcome: "merged" | "given up" | "not admitted" | null; ended: number | null; endedSeq: number; stopped: boolean;
  gates: GateFact[]; asides: AsideFact[]; steps: Map<number, StepFact>; returned: Returned[]; fixes: FixFact[]; armed: { at: number; seq: number; by: string; endedBy: "objection" | "disarmed" | null; endedAt: number | null; endedSeq: number }[];
}
export interface Facts { seq: number; lastAt: number; starts: { at: number; before: number }[]; features: Map<string, FeatureFacts>; /** When the record began to say of steps which role they had. */ rolesSince: number | null }
export const noFacts = (): Facts => ({ seq: 0, lastAt: 0, starts: [], features: new Map(), rolesSince: null });

const at = (e: Event): number => Date.parse(e.time), PERSON = /^human@/;
export function foldFacts(f: Facts, e: Event): void {
  if (e.seq <= f.seq) return; const time = at(e); if (isStart(e) && f.seq > 0) f.starts.push({ at: time, before: f.lastAt }); f.seq = e.seq; f.lastAt = time;
  const run = runOf(e); if (run === null || !/^(gate|unit|walk|lane|tool-approval|delegation)\./.test(e.type)) return;
  let x = f.features.get(run); if (!x) f.features.set(run, x = { feature: run, admitted: null, admittedSeq: 0, flow: "", flowName: "", applies: {}, outcome: null, ended: null, endedSeq: 0, stopped: false, gates: [], asides: [], steps: new Map(), returned: [], fixes: [], armed: [] });
  const d = e.data as Record<string, any>, mine = x.gates.findLast((g) => g.gateId === e.subject), over = (o: FeatureFacts["outcome"]): void => { x.outcome = o; x.ended = time; x.endedSeq = e.seq; };
  foldTold(x.steps as Map<number, StepTold & { again: number }>, e);
  switch (e.type) {
    case "gate.opened": { const roadmap = /^cmd:roadmap-gate:/.test(e.causation ?? ""); x.gates.push({ key: String(d.gateKey), roadmap, gateId: e.subject, round: roadmap ? 1 : Number(e.subject.split(":").at(-1)) || 1, flow: x.flow || String(d.flow ?? ""), opened: time, openedSeq: e.seq, ended: null, endedSeq: 0, move: null, by: "", withdrawn: false, delegated: false, clock: false }); break; }
    case "gate.settled": if (mine) { const by = String(d.decidedBy); Object.assign(mine, { ended: time, endedSeq: e.seq, move: String(d.move), by, delegated: by.startsWith("delegation:"), clock: PERSON.test(by) && time === mine.opened }); } break;
    case "gate.withdrawn": if (mine) Object.assign(mine, { ended: time, endedSeq: e.seq, by: e.actor, withdrawn: true, clock: PERSON.test(e.actor) && time === mine.opened }); break;
    case "gate.not-applicable": x.asides.push({ key: String(d.gate), state: "does not apply", at: time, seq: e.seq }); break;
    case "gate.skipped": x.asides.push({ key: String(d.gate), state: "left out", at: time, seq: e.seq }); break;
    case "gate.became-applicable": x.applies[String(d.gate)] = true; break;
    case "walk.admitted": x.admitted ??= time; x.admittedSeq ||= e.seq; x.flow = String(d.flowDigest ?? d.flow ?? ""); x.flowName = String(d.flow ?? ""); for (const [k, a] of Object.entries((d.applicability ?? {}) as Record<string, { applies: boolean }>)) x.applies[k] = a.applies; break;
    case "walk.returned": x.returned.push({ at: time, from: String(d.from), round: Number.isInteger(d.round) ? Number(d.round) : null, target: String(d.target), recross: (d.recross ?? []) as string[] }); break;
    case "walk.fix-round": x.fixes.push({ at: time, seq: e.seq, n: Number(d.n), cap: Number(d.cap), pass: Number(d.pass) }); break;
    case "walk.completed": over("merged"); break;
    case "walk.left-lane": over("given up"); break;
    case "walk.not-admitted": over("not admitted"); break;
    case "delegation.armed": x.armed.push({ at: time, seq: e.seq, by: String(d.by), endedBy: null, endedAt: null, endedSeq: 0 }); break;
    case "delegation.ended": { const a = x.armed.at(-1); if (a && a.endedBy === null) Object.assign(a, { endedBy: d.reason === "objection" ? "objection" : "disarmed", endedAt: time, endedSeq: e.seq }); break; }
    default: break;
  }
  const s = Number.isInteger(d.unit) ? x.steps.get(d.unit) : undefined; if (!s) return;
  s.role ??= null; s.model ??= null; s.verdict ??= null; s.findings ??= null; s.result ??= null; s.endedSeq ??= 0; s.startedSeq ??= 0;
  if (e.type === "unit.started") { s.startedSeq ||= e.seq; x.stopped = false; }
  if (e.type === "unit.settled" || e.type === "unit.failed" || e.type === "unit.aborted") { s.result = e.type === "unit.settled" ? "done" : e.type === "unit.failed" ? "failed" : "ended"; s.endedSeq = e.seq; if (e.type === "unit.failed") x.stopped = true; }
  if (e.type === "unit.settled" && typeof d.role === "string") { s.role = d.role; s.model = typeof d.model === "string" ? d.model : null; s.verdict = d.verdict ?? null; s.findings = Number.isInteger(d.findings) ? d.findings : null; f.rolesSince ??= time; }
}
