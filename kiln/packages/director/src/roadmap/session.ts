// `director/src/roadmap/session.ts` (r22 US2, FR-010-013, contracts/shaping-session.md): the planner's own
// questions, the engineer's questions (record-answered or synthesis), and alternative-roadmap requests — each
// an ordinary, one-shot `kiln.unit` (r18's own scheduling mechanism, FR-003, unchanged), never a bespoke
// multi-turn loop. No session-lifecycle state exists (Clarifications) — a session is just this running log,
// read back in event order.
import type { Factory } from "#durable/factory.ts";
import type { TaskCreateOutcome } from "#durable/types.ts";
import { readRoadmapBrief, briefEntryLabels } from "#record/config/roadmap-brief.ts";
import { answerQuestion, isSupportedTemplate, type Answer, type Refusal } from "../questions.ts";
import { draftFromUnitOutput, schedulePlannerUnit, type Draft, type PlannerOutput, type PlannerQuestion } from "../planner.ts";
import { commitAlternativeRequested, commitPlannerAsked, commitSynthesisAnswered } from "../store.ts";
import { allRoadmapRows, produceVersion, rowOwnerOf } from "./versions.ts";
import { setForPlanner, type ApprovedSet } from "./first-draft.ts";
import { featuresNow, proposeRows, readReshape, reshapeInstruction, rowProposals, type PlannerCandidates, type RowProposal } from "./reshape.ts";
import type { CommittedStateSnapshot } from "../checks.ts";

async function until<T>(cond: () => Promise<T | undefined>, what: string, tries = 400): Promise<T> {
  for (let i = 0; i < tries; i++) {
    const v = await cond();
    if (v !== undefined) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

/** research.md R10: the REAL mechanism for a model's own conversation to emit this shape does not exist yet
 * (a pre-existing, inherited gap, not this row's to close) — scheduling and reading back are built at the
 * SAME level of abstraction `director/src/planner.ts`'s own `runPlannerUnit` already operates at. */
async function settledOutput(f: Factory, unitId: number): Promise<PlannerOutput | PlannerQuestion | Spoken> {
  const unit = await until(async () => {
    const found = (await f.tasks.list()).find((t) => t.id === unitId);
    return found?.status === "terminal" ? found : undefined;
  }, `unit ${unitId} to settle`, 24_000); // r60: ten minutes, as for the first roadmap: a real planner is not done in ten seconds
  if (!unit.outcome || unit.outcome.status !== "completed") throw new Error(`roadmap shaping unit ${unitId} did not complete: ${JSON.stringify(unit.outcome)}`);
  return unit.outcome.result as unknown as PlannerOutput | PlannerQuestion | Spoken;
}

/** What a conversation with a real model ends in: words. */
interface Spoken { label: string; results: string[] }
const isSpoken = (o: PlannerOutput | PlannerQuestion | Spoken): o is Spoken => Array.isArray((o as Spoken).results) && !("kind" in o);
/** r60 T018 (FR-006): its words as proposals that wait for a person, or as a question. */
async function fromWords(f: Factory, storeDir: string, unitId: number, o: Spoken, set?: ApprovedSet, candidates?: PlannerCandidates): Promise<{ kind: "proposals"; proposals: RowProposal[] } | { kind: "asked"; text: string } | Refusal> {
  const read = readReshape(o.results.at(-1) ?? "", await allRoadmapRows(storeDir), await featuresNow(storeDir), set?.requirements ?? [], candidates?.ids);
  if ("wrong" in read) return { refused: "invalid-move", detail: read.wrong };
  if ("question" in read) return { kind: "asked", text: read.question };
  const out = await proposeRows(f.commands, storeDir, `unit-${unitId}`, read.rows, { kind: "planner", unit: unitId });
  return out.status === "refused" ? { refused: "invalid-move", detail: out.detail ?? out.reason } : { kind: "proposals", proposals: out.result.proposals };
}
/** What the planner reads: the approved set where there is one, the rows as they are, and the form of its answer. */
const asked = async (storeDir: string, set?: ApprovedSet, request?: string, candidates?: PlannerCandidates): Promise<string> => [...(set ? [setForPlanner(set)] : []), reshapeInstruction(await allRoadmapRows(storeDir), await featuresNow(storeDir), set, request, (await rowProposals(storeDir)).filter((p) => p.state === "open"), candidates)].join("\n\n");

function isQuestion(output: PlannerOutput | PlannerQuestion): output is PlannerQuestion {
  return typeof (output as PlannerQuestion).text === "string" && !("kind" in output);
}

/** contracts/roadmap-brief-and-rows.md + checks.ts's own `CommittedStateSnapshot`, built fresh from the
 * CURRENT `kiln.roadmap-row` set (never cached from an earlier read) — research.md R3. */
export async function currentSnapshot(storeDir: string): Promise<CommittedStateSnapshot> {
  const rows = await allRoadmapRows(storeDir);
  const ids = rows.map((r) => r.id).filter((id): id is string => typeof id === "string");
  return { roles: new Set(), rows: new Set(ids), rowOwner: rowOwnerOf(rows) };
}

/** "The planner asks"/"Alternatives": schedules a roadmap-proposal planner step, its `inputs` naming the
 * CURRENT brief file — read by the model through its own existing `read-file` tool, never resolved here
 * (`ArtifactRef`'s own "never the referenced content itself", `workers/src/conversation.ts`). */
export async function scheduleRoadmapProposalUnit(f: Factory, key: string, model: string, workspace: string, extraInput?: string): Promise<TaskCreateOutcome> {
  const inputs = ["kiln.config/roadmap-brief.md", ...(extraInput ? [extraInput] : [])];
  return f.tasks.create(key, "kiln.unit", { label: "planner", steps: 1, needsLane: true, model, workspace, role: "planner", inputs }, { kind: "factory" });
}

export type ShapeResult = { kind: "question"; sessionId: string } | { kind: "draft"; draft: Draft } | { kind: "proposals"; proposals: RowProposal[] };

/** The full "ask the planner" path, end to end: schedule, wait, then either commit the question (validating
 * `citesBriefEntries` against the CURRENT brief first — a dangling citation is refused, never silently
 * committed) or check+commit a real draft (r18's `draftFromUnitOutput`, unmodified). */
export async function runRoadmapShapeUnit(f: Factory, storeDir: string, configDir: string, key: string, model: string, workspace: string, tier: string, sessionId: string, approved?: ApprovedSet, candidates?: PlannerCandidates): Promise<ShapeResult | Refusal> {
  const created = await scheduleRoadmapProposalUnit(f, key, model, workspace, await asked(storeDir, approved, undefined, candidates)); // r59 (FR-070): the approved concept set, where there is one
  if (created.status === "refused") return created;
  const unitId = (created as { id: number }).id;
  const output = await settledOutput(f, unitId);
  if (isSpoken(output)) {
    const r = await fromWords(f, storeDir, unitId, output, approved, candidates);
    if (!("kind" in r) || r.kind === "proposals") return r;
    await commitPlannerAsked(f.commands, sessionId, r.text, []);
    return { kind: "question", sessionId };
  }
  if (isQuestion(output)) {
    const known = new Set(briefEntryLabels(readRoadmapBrief(configDir)));
    const dangling = output.citesBriefEntries.filter((e) => !known.has(e));
    if (dangling.length > 0) return { refused: "invalid-move", detail: `the planner's question cites brief entr${dangling.length === 1 ? "y" : "ies"} that do not exist: ${dangling.join(", ")}` };
    await commitPlannerAsked(f.commands, sessionId, output.text, output.citesBriefEntries);
    return { kind: "question", sessionId };
  }
  const snapshot = await currentSnapshot(storeDir);
  const draft = await draftFromUnitOutput(f, String(unitId), tier, output, snapshot);
  return { kind: "draft", draft };
}

/** contracts/shaping-session.md "The engineer asks back": a supported template answers instantly, with no
 * commit (r18 FR-043, unchanged, research.md R6); anything else schedules a synthesis planner step. */
export async function ask(f: Factory, storeDir: string, sessionId: string, question: string, args: Record<string, string>, askedBy: string, model?: string, workspace?: string): Promise<{ kind: "template"; answer: Answer | Refusal } | { kind: "synthesis-scheduled"; unit: number } | Refusal> {
  if (isSupportedTemplate(question)) {
    return { kind: "template", answer: await answerQuestion(storeDir, question, args) };
  }
  if (!model || !workspace) return { refused: "missing-argument", detail: `"${question}" is not a supported template (${["state", "order", "history", "cause"].join(", ")}) — a synthesis question needs --model and --workspace` };
  const created = await scheduleRoadmapProposalUnit(f, `roadmap-ask:${sessionId}:${Date.now()}`, model, workspace, `Question: ${question}`);
  if (created.status === "refused") return created;
  const unitId = (created as { id: number }).id;
  const output = await settledOutput(f, unitId);
  const answerText = isSpoken(output) ? (output.results.at(-1) ?? "") : isQuestion(output) ? output.text : JSON.stringify(output);
  await commitSynthesisAnswered(f.commands, sessionId, answerText, askedBy);
  return { kind: "synthesis-scheduled", unit: unitId };
}

/** contracts/shaping-session.md "Alternatives": the cost is shown BEFORE anything runs (FR-012), the request
 * itself is recorded, then a fully separate, independently checked draft/version is produced — never merged
 * into or replacing whatever the engineer already has in front of them. */
export async function requestAlternative(f: Factory, storeDir: string, sessionId: string, request: string, requestedBy: string, model: string, workspace: string, tier: string, charterText: string | null = null, approved?: ApprovedSet, candidates?: PlannerCandidates): Promise<{ draft: Draft; versionId: string; result: "pass" | "fail" } | { kind: "proposals"; proposals: RowProposal[] } | Refusal> {
  await commitAlternativeRequested(f.commands, sessionId, request, requestedBy, 1);
  const key = `roadmap-alternative:${sessionId}:${Date.now()}`;
  const created = await scheduleRoadmapProposalUnit(f, key, model, workspace, await asked(storeDir, approved, request, candidates));
  if (created.status === "refused") return created;
  const unitId = (created as { id: number }).id;
  const output = await settledOutput(f, unitId);
  if (isSpoken(output)) {
    const r = await fromWords(f, storeDir, unitId, output, approved, candidates);
    return "kind" in r && r.kind === "asked" ? { refused: "invalid-move", detail: `the planner asked a question instead of proposing something: ${r.text}` } : r as Exclude<typeof r, { kind: "asked" }>;
  }
  if (isQuestion(output)) return { refused: "invalid-move", detail: "an alternative request's planner step asked a question instead of producing a draft" };
  const snapshot = await currentSnapshot(storeDir);
  const draft = await draftFromUnitOutput(f, String(unitId), tier, output, snapshot);
  // the alternative's own version re-checks the CURRENT rows (never a hypothetical future state built from
  // the draft's own `appliedChanges` — `DraftAppliedChange` names only a `targetRef`, no new content field;
  // actually APPLYING one is the same unresolved mechanism research.md R10 already documents as inherited,
  // not this row's to close) — tagged by this draft, so it is still its own separate, addressable version.
  const version = await produceVersion(f.commands, storeDir, { kind: "draft", draftId: draft.draftId }, "director", charterText);
  if (version.status === "refused") return version;
  return { draft, versionId: version.result.versionId, result: version.result.result };
}
