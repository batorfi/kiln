// The owner's private local channel — the server side (FR-045). A Unix-domain socket in a directory this user made safe (0700), the socket itself 0600; NEVER a port: this file is one of the two
// allowed to import node:net, and the network lint holds it to socket PATHS only. The channel carries the port's operations and nothing else; every outcome crosses unchanged.
import type { CommandsView } from "../walk/commands.ts";
import type { StopView, Way } from "../walk/stop.ts";
import type { MeetAct } from "../walk/wait.ts";
import type { MergeAct, MergeView } from "../walk/merge.ts";
import type { CommandSet, LinkHow, RelatedCommand } from "../types.ts";
import type { DraftsApi } from "../gate/answers.ts";
import type { ClarifyApi } from "../gate/clarify.ts";
import type { FeedCommand } from "../feed.ts";
import type { ApplyRefusal, ApplyResult } from "../record/config-apply.ts";
import { isModelChecked, type ModelChecked } from "../record/model-check.ts";
import type { CandidateCommand } from "#contracts/candidate.ts";
import type { RowActCommand, RowActResult } from "../types.ts";
import type { CorrectionCommand } from "../roadmap/corrections.ts";
import type { ConceptCommand, ConceptResult } from "../concept/commands.ts";
import type { BenchPort, FiledAnswer, PromotionInfo, SpacePort } from "../types.ts";
import { existsSync, lstatSync, unlinkSync } from "node:fs";
import net from "node:net";
import { dirname } from "node:path";
import { userInfo } from "node:os";
import { isMainThread } from "node:worker_threads";
import { ensureSafeChannelDir, secureSocketFile, socketProblem } from "./path.ts";
import { ChannelUnsafe, NO_GATES_HERE, type Channel, type CandidateResult, type CommandOutcome, type SpendState, type GateSpec, type GateState, type JSON, type Key, type Move, type NeedsOrder, type NeedsYouItem, type OpenOutcome, type Outcome, type Refusal, type RoadmapRowDocData, type RoadmapVersionDocData } from "../types.ts";
import type { WalkApi } from "../walk/api.ts";
import type { ProposalDecisionResult } from "../record/proposal.ts";
import type { GateBriefResult } from "../walk/full-brief.ts";
import type { EvidenceCost, EvidenceRequestResult } from "../gate/evidence.ts";
import type { PlannerOpinion } from "../gate/opinion.ts";
import type { ArmOutcome, DisarmOutcome } from "../gate/delegation.ts";
import type { HandOverOutcome } from "../gate/hand-over.ts";
import type { DecideRiskyOutcome } from "../tasks/risky-slots.ts";
import type { SteerOutcome } from "../tasks/steer.ts";
import type { StopUnitOutcome } from "../tasks/stop-unit.ts";
import { MAX_LINE, SPACE_OPS, encode, parseRequest, type ChannelReply, type WebDoor } from "./protocol.ts";
const text = (v: unknown): v is string => typeof v === "string" && v.length <= 200;
const amount = (v: unknown): boolean => typeof v === "number" && Number.isFinite(v) && v >= 0;
/** r64: every field it may have, and no other. */
export function isRelatedCommand(v: unknown): v is RelatedCommand {
  if (typeof v !== "object" || v === null) return false;
  const { do: what, ...c } = v as Record<string, unknown>, only = (...names: string[]): boolean => Object.keys(c).every((k) => names.includes(k));
  switch (what) {
    case "accept": case "turn-down": case "bring-back": case "remove": return only("relations") && Array.isArray(c.relations) && c.relations.length <= 200 && c.relations.every((r: unknown) => typeof r === "object" && r !== null && text((r as { key?: unknown }).key) && ((r as { digest?: unknown }).digest === undefined || text((r as { digest?: unknown }).digest)) && Object.keys(r).every((k) => k === "key" || k === "digest"));
    case "undo": return only("decision") && text(c.decision);
    case "look": return only("model", "mostUsd", "all") && text(c.model) && amount(c.mostUsd) && (c.all === undefined || typeof c.all === "boolean");
    case "stop": case "leave": return only("look") && text(c.look);
    case "go-on": return only("look", "mostUsd", "model") && text(c.look) && (c.mostUsd === undefined || amount(c.mostUsd)) && (c.model === undefined || text(c.model));
    case "again": return only("unit") && text(c.unit);
    case "offer": return only("all") && (c.all === undefined || typeof c.all === "boolean");
    default: return false;
  }
}

export interface ChannelHandlers {
  ready(): boolean;
  open(key: Key, spec: GateSpec): Promise<OpenOutcome>;
  submit(gateId: string, key: Key, move: Move): Promise<Outcome>;
  state(gateId: string): Promise<GateState>;
  /** r14: the walks of features. */
  walks: WalkApi;
  /** r18 (research R8): a person's accept/reject of a specific, named proposal. */
  decideProposal(key: Key, draftId: string, proposalId: string, decision: "accepted" | "rejected", decidedBy: string): Promise<CommandOutcome<ProposalDecisionResult>>;
  /** r20 (WEB-6): the ten-part brief, `null` when the gate does not exist or is no longer open. */
  brief(gateId: string): Promise<GateBriefResult | null>;
  /** r20 (DIR-6): Needs you, assembled fresh. */
  needs(order?: NeedsOrder): Promise<NeedsYouItem[]>;
  /** r20 (WEB-6): `kiln status`'s own data; `null` when no needs port was injected. */
  workshopStatus(): Promise<JSON | null>;
  /** r20 (US6, T043): what a grant would cost, before anything commits. */
  evidenceCost(gateId: string): Promise<EvidenceCost>;
  /** r20 (US6, T013): the real request/grant. Can take a while (the real unit it schedules) — the caller waits with no timeout, same as `feature.next`. */
  requestEvidence(gateId: string, key: Key, requestedBy: string, model: string, workspace: string): Promise<CommandOutcome<EvidenceRequestResult>>;
  /** r20 (US6, T042): KILN's own opinion, only on explicit request. */
  askOpinion(gateId: string, key: Key, model: string, workspace: string): Promise<{ status: "asked"; opinion: PlannerOpinion } | Refusal>;
  /** r21 GATE-4: arm/disarm the unattended tail. */
  armDelegation(feature: string, specGateId: string, key: Key, by: string, mergeIncluded: boolean): Promise<ArmOutcome>;
  disarmDelegation(feature: string, key: Key, by: string): Promise<DisarmOutcome>;
  /** r39 (PPL-1/HITL-4): the in-workshop hand-over of a gate's own waiting decision. */
  handOver(gateId: string, key: Key, from: string, to: string): Promise<HandOverOutcome>;
  /** r21 HITL-1: a short message to a running work step. */
  drafts: DraftsApi;
  lookAgain(gateId: string, key: Key, by: string): Promise<CommandOutcome<{ role: string }>>;
  clarify: ClarifyApi;
  /** r63 T030: what may be run for this factory, and what came of it at the safe point. */
  commandsOf(feature: string): Promise<CommandsView | null>;
  /** r63 T033: how a feature that stands still goes on, as a person says it. `n` is the number of the stop. */
  goOn(feature: string, key: Key, by: string, n: number, way: Way): Promise<CommandOutcome<{ kind: string }>>;
  stopOf(feature: string): Promise<StopView | null>;
  meetAct(gateId: string | null, key: Key, by: string, act: MeetAct): Promise<CommandOutcome<{ done: string }>>;
  mergeOf(feature: string): Promise<MergeView | null>;
  mergeAct(feature: string, key: Key, by: string, act: MergeAct): Promise<CommandOutcome<{ kind: string }>>;
  allowCommands(feature: string, key: Key, by: string, set: CommandSet): Promise<CommandOutcome<{ digest: string; tried: boolean }>>;
  raiseLimit(key: string, feature: string, toUsd: number, by: string): Promise<CommandOutcome<SpendState>>;
  steer(unit: number, text: string, by: string): Promise<SteerOutcome>;
  stopUnit(unit: number, by: string): Promise<StopUnitOutcome>;
  /** r21 HITL-2: a person's allow/refuse of one waiting risky call. */
  decideRisky(unit: number, callId: string, tool: string, decision: "allow" | "refuse", decidedBy: string): Promise<DecideRiskyOutcome>;
  /** r21 WEB-5: a person's own per-gate-kind notification preference. */
  setNotifyPrefs(person: string, notifyOn: string[]): Promise<{ status: "applied" }>;
  /** r22 (US2-US6): direct row edits/pins, reads, the shaping session's three turns, and the proposal-accept
   * follow-up — each the SAME `Factory` method `kiln roadmap *`/the browser's own routes call in-process. */
  rowAct(command: RowActCommand, by: string): Promise<CommandOutcome<RowActResult> | Refusal>;
  editRoadmapRow(rowId: string, patch: { short?: string; deps?: string[]; pinned?: boolean; serves?: string[] }, by: string): Promise<CommandOutcome<{ rowId: string; versionId: string; result: "pass" | "fail" }> | Refusal>;
  roadmapRows(): Promise<RoadmapRowDocData[]>;
  roadmapVersions(): Promise<RoadmapVersionDocData[]>;
  roadmapDiff(a: RoadmapVersionDocData, b: RoadmapVersionDocData): JSON;
  produceRoadmapVersionAfterProposal(proposalId: string): Promise<CommandOutcome<{ versionId: string; result: "pass" | "fail" }> | Refusal>;
  decideRowProposal(proposalId: string, decision: "accept" | "decline", by: string): Promise<CommandOutcome<{ proposalId: string; decision: "accept" | "decline"; rowId?: string; versionId?: string; result?: "pass" | "fail" }> | Refusal>;
  /** r35 (FR-040 to FR-046): one act on a candidate of this factory. */
  candidate(command: CandidateCommand, by: string): Promise<CommandOutcome<CandidateResult> | Refusal>;
  correction(command: CorrectionCommand, by: string): Promise<CommandOutcome<{ id: string }>>;
  shapeRoadmap(key: string, model: string, workspace: string, tier: string, sessionId: string): Promise<JSON | Refusal>;
  askRoadmap(sessionId: string, question: string, args: Record<string, string>, askedBy: string, model?: string, workspace?: string): Promise<JSON | Refusal>;
  alternativeRoadmap(sessionId: string, request: string, requestedBy: string, model: string, workspace: string, tier: string): Promise<JSON | Refusal>;
  /** r23: the factory wiki — see `durable/src/factory.ts`'s `Factory.wiki*` methods this just forwards to. */
  wikiIngest(sourceSlug: string, sourceContent: string, focus: string | undefined, by: string, promotion?: PromotionInfo): Promise<JSON | Refusal>;
  wikiFile(answer: FiledAnswer, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiLint(by: string): Promise<JSON | Refusal>;
  wikiFindings(): Promise<JSON | Refusal>;
  wikiResolveFinding(findingId: string, resolvedBy: string): Promise<JSON | Refusal>;
  wikiLink(findingId: string, how: LinkHow, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiRelated(key: string, command: RelatedCommand, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  wikiRevert(ingestUnit: string, by: string): Promise<JSON | Refusal>;
  wikiProposeLearning(learningId: string, by: string): Promise<JSON | Refusal>;
  wikiMaturity(page: string, to: string, checkedAgainst: string | undefined, by: string, vault: "factory" | "workshop"): Promise<JSON | Refusal>;
  /** r24: the SAME factory-wiki methods, bound to `knowledge/workshop/` instead — see `durable/src/
   * factory.ts`'s `Factory.wikiWorkshop*` methods this just forwards to. */
  wikiWorkshopIngest(sourceSlug: string, sourceContent: string, focus: string | undefined, by: string, promotion?: PromotionInfo): Promise<JSON | Refusal>;
  wikiWorkshopLint(by: string): Promise<JSON | Refusal>;
  wikiWorkshopRevert(ingestUnit: string, by: string): Promise<JSON | Refusal>;
  feedAct(key: Key, command: FeedCommand, by: string): Promise<JSON>;
  bench: BenchPort;
  /** r43: present only for an explore space. */
  space?: SpacePort;
  conceptRecord(key: Key, command: ConceptCommand, by: string): Promise<CommandOutcome<ConceptResult>>;
  configApply(by: string, dir?: string): Promise<ApplyResult | ApplyRefusal>;
  modelChecked(key: Key, checked: ModelChecked, by: string): Promise<CommandOutcome<any>>;
  webDoor?(): WebDoor | null;
}

export async function startChannel(socketPath: string, handlers: ChannelHandlers): Promise<Channel> {
  const uid = userInfo().uid;
  ensureSafeChannelDir(dirname(socketPath), uid);
  // we hold the store's owner lock, so a socket file already at this path is a corpse of a killed owner — but only if it really is one of ours
  if (existsSync(socketPath)) {
    const problem = socketProblem(lstatSync(socketPath), uid);
    if (problem) throw new ChannelUnsafe(socketPath, `a file already exists there and ${problem}`);
    unlinkSync(socketPath);
  }

  const open = new Set<net.Socket>();
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let buffer = "";
    const gone = new AbortController(); // a request that waits (`feature.next`) ends when this connection does
    socket.on("close", () => gone.abort());
    const send = (r: ChannelReply): void => void (socket.destroyed || socket.write(encode(r)));
    const handle = async (line: string): Promise<void> => {
      const req = parseRequest(line);
      if ("error" in req) return send({ id: req.id, ok: false, error: req.error });
      if (handlers.space ? !SPACE_OPS.includes(req.op) : req.op === "space.run") return send({ id: req.id, ok: false, error: handlers.space ? NO_GATES_HERE : "this is a factory, not an explore space" });
      try {
        switch (req.op) {
          case "space.run": return send({ id: req.id, ok: true, result: await handlers.space!.run(req.command, req.by) });
          case "ping": return send({ id: req.id, ok: true, result: { pong: true, ready: handlers.ready(), pid: process.pid } });
          case "ready": return send({ id: req.id, ok: true, result: { ready: handlers.ready() } });
          case "gate.open": return send({ id: req.id, ok: true, result: await handlers.open(req.key, req.spec) });
          case "gate.move": return send({ id: req.id, ok: true, result: await handlers.submit(req.gateId, req.key, req.move) });
          case "gate.state": return send({ id: req.id, ok: true, result: await handlers.state(req.gateId) });
          case "feature.admit": return send({ id: req.id, ok: true, result: await handlers.walks.admit(req.key, req.feature, req.walk) });
          case "feature.state": return send({ id: req.id, ok: true, result: await handlers.walks.state(req.feature) });
          // waits on an in-process event (never a timer, never a poll) and answers from the store; an owner that closes releases it with an error
          case "feature.move": return send({ id: req.id, ok: true, result: await handlers.walks.move(req.feature, req.key, req.move) });
          case "feature.next": return send({ id: req.id, ok: true, result: await handlers.walks.next(req.feature, req.after, gone.signal) });
          case "proposal.decide": return send({ id: req.id, ok: true, result: await handlers.decideProposal(req.key, req.draftId, req.proposalId, req.decision, req.decidedBy) });
          case "gate.brief": return send({ id: req.id, ok: true, result: await handlers.brief(req.gateId) });
          case "person.needs": return send({ id: req.id, ok: true, result: await handlers.needs(req.order) });
          case "workshop.status": return send({ id: req.id, ok: true, result: await handlers.workshopStatus() });
          case "evidence.cost": return send({ id: req.id, ok: true, result: await handlers.evidenceCost(req.gateId) });
          case "evidence.request": return send({ id: req.id, ok: true, result: await handlers.requestEvidence(req.gateId, req.key, req.requestedBy, req.model, req.workspace) });
          case "gate.opinion": return send({ id: req.id, ok: true, result: await handlers.askOpinion(req.gateId, req.key, req.model, req.workspace) });
          case "delegation.arm": return send({ id: req.id, ok: true, result: await handlers.armDelegation(req.feature, req.specGateId, req.key, req.by, req.mergeIncluded) });
          case "delegation.disarm": return send({ id: req.id, ok: true, result: await handlers.disarmDelegation(req.feature, req.key, req.by) });
          case "gate.hand-over": return send({ id: req.id, ok: true, result: await handlers.handOver(req.gateId, req.key, req.from, req.to) });
          case "feature.go-on": return send({ id: req.id, ok: true, result: await handlers.goOn(req.feature, req.key, req.by, req.n, req.way) });
          case "merge.of": return send({ id: req.id, ok: true, result: await handlers.mergeOf(req.feature) });
          case "merge.act": return send({ id: req.id, ok: true, result: await handlers.mergeAct(req.feature, req.key, req.by, req.act) });
          case "gate.meet": return send({ id: req.id, ok: true, result: await handlers.meetAct(req.gateId, req.key, req.by, req.act) });
          case "stop.of": return send({ id: req.id, ok: true, result: await handlers.stopOf(req.feature) });
          case "commands.of": return send({ id: req.id, ok: true, result: await handlers.commandsOf(req.feature) });
          case "commands.allow": return send({ id: req.id, ok: true, result: await handlers.allowCommands(req.feature, req.key, req.by, req.set) });
          case "gate.look-again": return send({ id: req.id, ok: true, result: await handlers.lookAgain(req.gateId, req.key, req.by) });
          case "gate.clarify": return send({ id: req.id, ok: true, result: req.act === undefined ? await handlers.clarify.of(req.gateId) : await handlers.clarify.act(req.gateId, req.key!, req.by!, req.act) });
          case "gate.draft": return send({ id: req.id, ok: true, result: req.item === undefined ? await handlers.drafts.read(req.gateId, req.by) : await handlers.drafts.save(req.gateId, req.by, req.item) });
          case "feature.limit": return send({ id: req.id, ok: true, result: await handlers.raiseLimit(req.key, req.feature, req.toUsd, req.by) });
          case "unit.stop": return send({ id: req.id, ok: true, result: await handlers.stopUnit(req.unit, req.by) });
          case "unit.steer": return send({ id: req.id, ok: true, result: await handlers.steer(req.unit, req.text, req.by) });
          case "unit.decide-risky": return send({ id: req.id, ok: true, result: await handlers.decideRisky(req.unit, req.callId, req.tool, req.decision, req.decidedBy) });
          case "notify.set-prefs": return send({ id: req.id, ok: true, result: await handlers.setNotifyPrefs(req.person, req.notifyOn) });
          case "roadmap.row.edit": return send({ id: req.id, ok: true, result: await handlers.editRoadmapRow(req.rowId, req.patch, req.by) });
          case "roadmap.row-act": return send({ id: req.id, ok: true, result: await handlers.rowAct(req.command, req.by) });
          case "roadmap.rows.list": return send({ id: req.id, ok: true, result: await handlers.roadmapRows() });
          case "roadmap.versions.list": return send({ id: req.id, ok: true, result: await handlers.roadmapVersions() });
          case "roadmap.versions.diff": return send({ id: req.id, ok: true, result: handlers.roadmapDiff(req.a, req.b) });
          case "roadmap.version.produce-after-proposal": return send({ id: req.id, ok: true, result: await handlers.produceRoadmapVersionAfterProposal(req.proposalId) });
          case "roadmap.row-proposal": return send({ id: req.id, ok: true, result: await handlers.decideRowProposal(req.proposalId, req.decision, req.by) });
          case "roadmap.correction": return send({ id: req.id, ok: true, result: await handlers.correction(req.command, req.by) });
          case "roadmap.candidate": return send({ id: req.id, ok: true, result: await handlers.candidate(req.command, req.by) });
          case "roadmap.shape": return send({ id: req.id, ok: true, result: await handlers.shapeRoadmap(req.key, req.model, req.workspace, req.tier, req.sessionId) });
          case "roadmap.ask": return send({ id: req.id, ok: true, result: await handlers.askRoadmap(req.sessionId, req.question, req.args, req.askedBy, req.model, req.workspace) });
          case "roadmap.alternative": return send({ id: req.id, ok: true, result: await handlers.alternativeRoadmap(req.sessionId, req.request, req.requestedBy, req.model, req.workspace, req.tier) });
          case "wiki.ingest": return send({ id: req.id, ok: true, result: req.vault === "workshop" ? await handlers.wikiWorkshopIngest(req.source, req.sourceContent, req.focus, req.by, req.promotion) : await handlers.wikiIngest(req.source, req.sourceContent, req.focus, req.by, req.promotion) });
          case "wiki.file":
            if (![req.name, req.text, req.digest, req.session, req.by].every((x) => typeof x === "string") || (req.feature !== undefined && typeof req.feature !== "string") || !["factory", "workshop"].includes(req.vault)) return send({ id: req.id, ok: false, error: "bad-request: wiki.file needs name, text, digest, session, by and vault" });
            return send({ id: req.id, ok: true, result: await handlers.wikiFile({ name: req.name, text: req.text, digest: req.digest, session: req.session, ...(req.feature ? { feature: req.feature } : {}) }, req.by, req.vault) });
          case "wiki.lint": return send({ id: req.id, ok: true, result: req.vault === "workshop" ? await handlers.wikiWorkshopLint(req.by) : await handlers.wikiLint(req.by) });
          case "wiki.findings.list": return send({ id: req.id, ok: true, result: await handlers.wikiFindings() });
          case "wiki.finding.resolve": return send({ id: req.id, ok: true, result: await handlers.wikiResolveFinding(req.findingId, req.resolvedBy) });
          case "wiki.link": {
            const how = req.how as Record<string, unknown> | null;
            if (typeof req.findingId !== "string" || typeof req.by !== "string" || !["factory", "workshop"].includes(req.vault) || typeof how !== "object" || how === null || !Object.entries(how).every(([k, v]) => (k === "to" || k === "digest" ? typeof v === "string" : (k === "remove" || k === "undo") && typeof v === "boolean"))) return send({ id: req.id, ok: false, error: "bad-request: wiki.link needs findingId, how, by and vault" });
            return send({ id: req.id, ok: true, result: await handlers.wikiLink(req.findingId, req.how, req.by, req.vault) });
          }
          case "wiki.related":
            if (typeof req.key !== "string" || typeof req.by !== "string" || !["factory", "workshop"].includes(req.vault) || !isRelatedCommand(req.command)) return send({ id: req.id, ok: false, error: "bad-request: wiki.related needs key, command, by and vault" });
            return send({ id: req.id, ok: true, result: await handlers.wikiRelated(req.key, req.command, req.by, req.vault) });
          case "wiki.revert": return send({ id: req.id, ok: true, result: req.vault === "workshop" ? await handlers.wikiWorkshopRevert(req.ingestUnit, req.by) : await handlers.wikiRevert(req.ingestUnit, req.by) });
          case "feed.act": return send({ id: req.id, ok: true, result: await handlers.feedAct(req.key, req.command, req.by) });
          case "concept.record": return send({ id: req.id, ok: true, result: await handlers.conceptRecord(req.key, req.command, req.by) });
          case "web.door": return send({ id: req.id, ok: true, result: handlers.webDoor?.() ?? null });
          case "model.checked":
            if (![req.key, req.by].every((x) => typeof x === "string" && x !== "") || !isModelChecked(req.checked)) return send({ id: req.id, ok: false, error: "bad-request: not the check of a model" });
            return send({ id: req.id, ok: true, result: await handlers.modelChecked(req.key, req.checked, req.by) });
          case "config.apply": return send({ id: req.id, ok: true, result: await handlers.configApply(req.by, req.dir) });
          case "bench.about": return send({ id: req.id, ok: true, result: await handlers.bench.about() });
          case "bench.compare": return send({ id: req.id, ok: true, result: typeof req.feature === "string" && handlers.bench.compare ? await handlers.bench.compare(req.feature) : { refused: "invalid-move", detail: "this factory cannot compare a feature with the concept" } });
          case "bench.move-on": return send({ id: req.id, ok: true, result: handlers.bench.moveOn ? await handlers.bench.moveOn() : { refused: "invalid-move", detail: "this factory does no deep research" } });
          case "bench.start": return send({ id: req.id, ok: true, result: await handlers.bench.start(req.sessionId) });
          case "bench.cancel": return send({ id: req.id, ok: true, result: await handlers.bench.cancel(req.sessionId) });
          case "bench.status": return send({ id: req.id, ok: true, result: await handlers.bench.status(req.sessionId) });
          case "wiki.maturity":
            if (typeof req.page !== "string" || typeof req.to !== "string" || typeof req.by !== "string" || (req.checkedAgainst !== undefined && typeof req.checkedAgainst !== "string")) return send({ id: req.id, ok: false, error: "bad-request: wiki.maturity needs page, to and by" });
            return send({ id: req.id, ok: true, result: await handlers.wikiMaturity(req.page, req.to, req.checkedAgainst, req.by, req.vault === "workshop" ? "workshop" : "factory") });
          case "wiki.propose-learning": return send({ id: req.id, ok: true, result: await handlers.wikiProposeLearning(req.learningId, req.by) });
        }
      } catch (e) {
        send({ id: req.id, ok: false, error: `owner error: ${(e as Error).message}` });
      }
    };
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      if (buffer.length > MAX_LINE) {
        send({ id: null, ok: false, error: "bad-request: line too long" });
        return void socket.destroy();
      }
      let at: number;
      while ((at = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, at);
        buffer = buffer.slice(at + 1);
        if (line.trim() !== "") void handle(line);
      }
    });
    open.add(socket);
    socket.on("close", () => open.delete(socket));
    socket.on("error", () => {
      /* a client that vanished mid-request is not the owner's problem */
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    // r43: made with mode 600, not changed to it afterwards. Killed between the two, an owner left a socket that every later one refused as unsafe. The file is made within this call, so nothing else gets the mask.
    const mask = isMainThread ? process.umask(0o177) : undefined;
    try { server.listen(socketPath, () => resolve()); } finally { if (mask !== undefined) process.umask(mask); }
  });
  try {
    secureSocketFile(socketPath, uid);
  } catch (e) {
    server.close();
    throw e;
  }
  return {
    socketPath,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        // r43 T028: a client that only waits would keep the owner from ending. What was already answered is still sent; a client that is slow to go is cut off.
        for (const socket of open) { socket.end(); setTimeout(() => socket.destroy(), 1000).unref(); }
        try { unlinkSync(socketPath); } catch { /* already gone */ }
      }),
  };
}
