// The owner's channel protocol (contracts/owner-channel.md): newline-delimited JSON, one request per line, replies matched by id. Domain refusals are RESULTS (`ok: true`), exactly the contract's
// vocabulary — nothing is added or renamed in transit; `ok: false` is only for a request that could not be understood.
import type { CommandOutcome, FeatureMove, FeatureOutcome, GateSpec, GateState, JSON, Key, Move, NeedsOrder, NeedsYouItem, OpenOutcome, Outcome, Refusal, TaskCreateOutcome } from "../types.ts";
import type { WalkInput } from "../walk/input.ts";
import type { WalkView } from "../walk/view.ts";
import type { ProposalDecisionResult } from "../record/proposal.ts";
import type { GateBriefResult } from "../walk/full-brief.ts";
import type { EvidenceCost, EvidenceRequestResult } from "../gate/evidence.ts";
import type { PlannerOpinion } from "../gate/opinion.ts";

export type ChannelRequest =
  | { id: number; op: "ping" }
  | { id: number; op: "ready" }
  | { id: number; op: "gate.open"; key: Key; spec: GateSpec }
  | { id: number; op: "gate.move"; gateId: string; key: Key; move: Move }
  | { id: number; op: "gate.state"; gateId: string }
  // r14: the walk of a feature
  | { id: number; op: "feature.admit"; key: Key; feature: string; walk: WalkInput }
  | { id: number; op: "feature.state"; feature: string }
  | { id: number; op: "feature.next"; feature: string; after?: string }
  | { id: number; op: "feature.move"; feature: string; key: Key; move: FeatureMove }
  // r18 (research R8): a person's accept/reject of a specific, named proposal — the only new op this row adds.
  | { id: number; op: "proposal.decide"; key: Key; draftId: string; proposalId: string; decision: "accepted" | "rejected"; decidedBy: string }
  // r20 (WEB-6, research.md R10): the ten-part brief as the owner's own data — `kiln gate brief`'s CLI text rendering (packages/cli/src/brief-text.ts) is built from the SAME result the browser's
  // `GET /gate` route returns, never a second, independently-derived shape.
  | { id: number; op: "gate.brief"; gateId: string }
  // r20 (DIR-6/WEB-6, research.md R10): `kiln needs` / `kiln status` — the same Needs you / workshop-status
  // projections the browser reads in-process, over the channel for a separate CLI process.
  | { id: number; op: "person.needs"; order?: NeedsOrder }
  | { id: number; op: "workshop.status" }
  // r20 (US6, WEB-6, research.md R10): T043's static cost estimate, and T013's real request/grant — the
  // SAME two ops `kiln gate evidence`/the web route use (never a second, independently-derived surface).
  | { id: number; op: "evidence.cost"; gateId: string }
  | { id: number; op: "evidence.request"; gateId: string; key: Key; requestedBy: string; model: string; workspace: string }
  // r20 (US6, T042, BRIEF-6): KILN's own opinion, only on explicit request — never part of `gate.brief`'s own result.
  | { id: number; op: "gate.opinion"; gateId: string; key: Key; model: string; workspace: string };
export type ChannelResult = { pong: true; ready: boolean; pid: number } | { ready: boolean } | OpenOutcome | Outcome | GateState | TaskCreateOutcome | WalkView | FeatureOutcome | CommandOutcome<ProposalDecisionResult> | GateBriefResult | NeedsYouItem[] | EvidenceCost | CommandOutcome<EvidenceRequestResult> | { status: "asked"; opinion: PlannerOpinion } | Refusal | JSON | null;
export type ChannelReply = { id: number | null; ok: true; result: ChannelResult } | { id: number | null; ok: false; error: string };

/** The largest request line the owner will read (a brief is JSON, but not a book). */
export const MAX_LINE = 4 * 1024 * 1024;
export const encode = (v: unknown): string => `${JSON.stringify(v)}\n`;
const OPS = ["ping", "ready", "gate.open", "gate.move", "gate.state", "feature.admit", "feature.state", "feature.next", "feature.move", "proposal.decide", "gate.brief", "person.needs", "workshop.status", "evidence.cost", "evidence.request", "gate.opinion"];

export function parseRequest(line: string): ChannelRequest | { error: string; id: number | null } {
  let v: any;
  try {
    v = JSON.parse(line);
  } catch {
    return { error: "bad-request: not JSON", id: null };
  }
  if (typeof v !== "object" || v === null || !Number.isInteger(v.id)) return { error: "bad-request: no integer id", id: null };
  if (!OPS.includes(v.op)) return { error: `bad-request: unknown op "${String(v.op)}"`, id: v.id };
  return v as ChannelRequest;
}
