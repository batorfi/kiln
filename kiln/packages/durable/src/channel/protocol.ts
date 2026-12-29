// The owner's channel protocol (contracts/owner-channel.md): newline-delimited JSON, one request per line, replies matched by id. Domain refusals are RESULTS (`ok: true`), exactly the contract's
// vocabulary — nothing is added or renamed in transit; `ok: false` is only for a request that could not be understood.
import type { Way } from "../walk/stop.ts";
import type { MeetAct } from "../walk/wait.ts";
import type { MergeAct } from "../walk/merge.ts";
import type { CommandSet, LinkHow, RelatedCommand } from "../types.ts";
import type { DraftItem } from "../gate/answers.ts";
import type { ClarifyDo } from "../gate/clarify.ts";
import type { FeedCommand } from "../feed.ts";
import type { ApplyRefusal, ApplyResult } from "../record/config-apply.ts";
import type { ModelChecked } from "../record/model-check.ts";
import type { CandidateCommand } from "#contracts/candidate.ts";
import type { RowActCommand } from "../types.ts";
import type { CorrectionCommand } from "../roadmap/corrections.ts";
import type { ConceptCommand, ConceptResult } from "../concept/commands.ts";
import type { CompareReply, FiledAnswer, PromotionInfo } from "../types.ts";
import type { CommandOutcome, FeatureMove, FeatureOutcome, GateSpec, GateState, JSON, Key, Move, NeedsOrder, NeedsYouItem, OpenOutcome, Outcome, Refusal, RoadmapRowDocData, RoadmapVersionDocData, TaskCreateOutcome } from "../types.ts";
import type { WalkInput } from "../walk/input.ts";
import type { WalkView } from "../walk/view.ts";
import type { ProposalDecisionResult } from "../record/proposal.ts";
import type { GateBriefResult } from "../walk/full-brief.ts";
import type { EvidenceCost, EvidenceRequestResult } from "../gate/evidence.ts";
import type { PlannerOpinion } from "../gate/opinion.ts";
// r21 (GATE-4/HITL-1/HITL-2/WEB-5): the five new ops this row adds to the owner's channel.
import type { ArmOutcome, DisarmOutcome } from "../gate/delegation.ts";
import type { DecideRiskyOutcome } from "../tasks/risky-slots.ts";
import type { SteerOutcome } from "../tasks/steer.ts";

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
  | { id: number; op: "gate.opinion"; gateId: string; key: Key; model: string; workspace: string }
  // r21 GATE-4 (contracts/delegation.md): arm/disarm the unattended tail.
  | { id: number; op: "delegation.arm"; feature: string; specGateId: string; key: Key; by: string; mergeIncluded: boolean }
  | { id: number; op: "delegation.disarm"; feature: string; key: Key; by: string }
  | { id: number; op: "gate.hand-over"; gateId: string; key: Key; from: string; to: string }
  // r21 HITL-1 (contracts/steering.md): a short message to a running work step.
  | { id: number; op: "feature.go-on"; feature: string; key: Key; by: string; n: number; way: Way }
  | { id: number; op: "stop.of"; feature: string }
  | { id: number; op: "gate.meet"; gateId: string | null; key: Key; by: string; act: MeetAct }
  | { id: number; op: "merge.of"; feature: string }
  | { id: number; op: "merge.act"; feature: string; key: Key; by: string; act: MergeAct }
  | { id: number; op: "commands.of"; feature: string }
  | { id: number; op: "commands.allow"; feature: string; key: Key; by: string; set: CommandSet }
  | { id: number; op: "gate.clarify"; gateId: string; key?: Key; by?: string; act?: ClarifyDo } // r65: without an act it only reads
  | { id: number; op: "gate.look-again"; gateId: string; key: Key; by: string }
  | { id: number; op: "gate.draft"; gateId: string; by: string; item?: DraftItem } // r63 (FR-013): without an item it only reads
  | { id: number; op: "feature.limit"; key: string; feature: string; toUsd: number; by: string } // r63 (FR-050)
  | { id: number; op: "unit.stop"; unit: number; by: string }
  | { id: number; op: "unit.steer"; unit: number; text: string; by: string }
  // r21 HITL-2 (contracts/risky-action-approval.md): a person's allow/refuse of one waiting risky call.
  | { id: number; op: "unit.decide-risky"; unit: number; callId: string; tool: string; decision: "allow" | "refuse"; decidedBy: string }
  // r21 WEB-5 (contracts/notifications.md): a person's own per-gate-kind notification preference.
  | { id: number; op: "notify.set-prefs"; person: string; notifyOn: string[] }
  // r22 (US2-US6, contracts/roadmap-brief-and-rows.md, shaping-session.md, versions-and-journey-coverage.md):
  // direct row edits/pins, reads, the shaping session's three turns, and the proposal-accept follow-up.
  | { id: number; op: "roadmap.row.edit"; rowId: string; patch: { short?: string; deps?: string[]; pinned?: boolean; serves?: string[]; territory?: string[] }; by: string }
  | { id: number; op: "roadmap.row-act"; command: RowActCommand; by: string }
  | { id: number; op: "roadmap.rows.list" }
  | { id: number; op: "roadmap.versions.list" }
  | { id: number; op: "roadmap.versions.diff"; a: RoadmapVersionDocData; b: RoadmapVersionDocData }
  | { id: number; op: "roadmap.version.produce-after-proposal"; proposalId: string }
  | { id: number; op: "roadmap.shape"; key: string; model: string; workspace: string; tier: string; sessionId: string }
  | { id: number; op: "roadmap.ask"; sessionId: string; question: string; args: Record<string, string>; askedBy: string; model?: string; workspace?: string }
  | { id: number; op: "roadmap.alternative"; sessionId: string; request: string; requestedBy: string; model: string; workspace: string; tier: string }
  // r23 (research.md R10, contracts/ingest.md, query.md, lint-and-curator.md): the factory wiki's own ops —
  // model/workspace resolution happens inside `factory.ts` (services.policy, the fixed vault path), never here.
  // r24 (research.md R13): `vault` selects the factory wiki (default, when omitted) or the workshop wiki —
  // the SAME op, never a second, parallel command tree; `kiln wiki findings`/`finding.resolve` carry no
  // `vault` field (findings are shared per factory, not per vault — notes.md).
  | { id: number; op: "wiki.ingest"; source: string; sourceContent: string; focus?: string; by: string; vault?: "factory" | "workshop"; promotion?: PromotionInfo }
  | ({ id: number; op: "wiki.file"; by: string; vault: "factory" | "workshop" } & FiledAnswer)
  | { id: number; op: "wiki.lint"; by: string; vault?: "factory" | "workshop" }
  | { id: number; op: "wiki.findings.list" }
  | { id: number; op: "wiki.finding.resolve"; findingId: string; resolvedBy: string }
  | { id: number; op: "wiki.link"; findingId: string; how: LinkHow; by: string; vault: "factory" | "workshop" }
  | { id: number; op: "wiki.related"; key: string; command: RelatedCommand; by: string; vault: "factory" | "workshop" }
  | { id: number; op: "wiki.revert"; ingestUnit: string; by: string; vault?: "factory" | "workshop" }
  // r24 T044 (contracts/drift-and-learnings.md §Learnings.4): always factory → workshop, so no `vault` field.
  | { id: number; op: "wiki.maturity"; page: string; to: string; checkedAgainst?: string; by: string; vault?: "factory" | "workshop" }
  | { id: number; op: "wiki.propose-learning"; learningId: string; by: string }
  // r54: one act of the Feed, under the key of the choice. An item's text travels here only when a person sent it to a gate or a step.
  | { id: number; op: "feed.act"; key: Key; command: FeedCommand; by: string }
  // r34 (research.md R2): private sessions, by identifier ONLY — a question or an answer never travels here.
  | { id: number; op: "bench.start" | "bench.cancel" | "bench.status"; sessionId: string }
  | { id: number; op: "bench.about" }
  | { id: number; op: "bench.move-on" } // r67
  | { id: number; op: "bench.compare"; feature: string } // r60: a feature's name, and nothing else
  // r43: a command of an explore space, whose own process has its store open.
  | { id: number; op: "space.run"; command: JSON; by: string }
  // r59: what a person did to the concept set, written by the one process that may write. Names, versions, digests and counts only.
  | { id: number; op: "roadmap.row-proposal"; proposalId: string; decision: "accept" | "decline"; by: string }
  | { id: number; op: "roadmap.correction"; command: CorrectionCommand; by: string }
  | { id: number; op: "roadmap.candidate"; command: CandidateCommand; by: string }
  | { id: number; op: "concept.record"; key: Key; command: ConceptCommand; by: string }
  | { id: number; op: "model.checked"; key: Key; checked: ModelChecked; by: string }
  // r59: records what changed in the factory's own configuration directory. The files are read there; nothing of them travels here.
  | { id: number; op: "web.door" }
  | { id: number; op: "config.apply"; by: string; /** Which tree the caller means; another than the factory's own is refused. */ dir?: string };
/** r61 (research R3): where a factory serves its data, for the front door of the workshop. Null: it does not serve yet. */
export interface WebDoor { factoryId: string; port: number; secret: string }
export type ChannelResult = WebDoor | JSON | CompareReply | ApplyResult | ApplyRefusal | CommandOutcome<ConceptResult> | { pong: true; ready: boolean; pid: number } | { ready: boolean } | OpenOutcome | Outcome | GateState | TaskCreateOutcome | WalkView | FeatureOutcome | CommandOutcome<ProposalDecisionResult> | GateBriefResult | NeedsYouItem[] | EvidenceCost | CommandOutcome<EvidenceRequestResult> | { status: "asked"; opinion: PlannerOpinion } | ArmOutcome | DisarmOutcome | SteerOutcome | DecideRiskyOutcome | { status: "applied" } | RoadmapRowDocData[] | RoadmapVersionDocData[] | Refusal | JSON | null;
export type ChannelReply = { id: number | null; ok: true; result: ChannelResult } | { id: number | null; ok: false; error: string };

/** The largest request line the owner will read (a brief is JSON, but not a book). */
export const MAX_LINE = 4 * 1024 * 1024;
export const encode = (v: unknown): string => `${JSON.stringify(v)}\n`;
/** r43: everything an explore space answers. The rest needs a factory. */
export const SPACE_OPS: readonly string[] = ["ping", "ready", "space.run", "bench.about", "bench.start", "bench.cancel", "bench.status"];
const OPS = ["unit.stop", "wiki.link", "wiki.related", "roadmap.row-act", "feature.limit", "gate.draft", "gate.look-again", "gate.clarify", "commands.allow", "commands.of", "feature.go-on", "stop.of", "gate.meet", "merge.of", "merge.act", "web.door", "model.checked", "space.run", "bench.compare", "bench.move-on", "config.apply", "concept.record", "roadmap.row-proposal", "roadmap.candidate", "roadmap.correction", "bench.about", "bench.start", "bench.cancel", "bench.status", "ping", "ready", "gate.open", "gate.move", "gate.state", "feature.admit", "feature.state", "feature.next", "feature.move", "proposal.decide", "gate.brief", "person.needs", "workshop.status", "evidence.cost", "evidence.request", "gate.opinion", "delegation.arm", "delegation.disarm", "gate.hand-over", "unit.steer", "unit.decide-risky", "notify.set-prefs", "roadmap.row.edit", "roadmap.rows.list", "roadmap.versions.list", "roadmap.versions.diff", "roadmap.version.produce-after-proposal", "roadmap.shape", "roadmap.ask", "roadmap.alternative", "wiki.ingest", "wiki.file", "wiki.lint", "wiki.findings.list", "wiki.finding.resolve", "wiki.revert", "wiki.propose-learning", "wiki.maturity", "feed.act"];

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
