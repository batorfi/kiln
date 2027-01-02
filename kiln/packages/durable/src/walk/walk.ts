// The walk's phases (walk-contract §2; data-model §3.2). `kiln.row`'s `walk` form is a state machine whose WHOLE state is its checkpoint:
//
//   admit → admission → pin → work ⇄ (units) → open → decide ─(a person's move)─→ work … → … → done
//
// The owner advances it: after a gate's task ends, the row wakes, reads the STORED move record (never memory), applies the consequence the flow data gives, and opens the next gate under a
// deterministic key — so a kill between the move and the next opening is repaired by the same key coming back as a `repeat`. THE ROW NEVER WRITES A MOVE RECORD and has no path that completes a
// gate: `decide` ends only because the gate task ended. The people's moves are r13's gate contract, unchanged.
import { beginSafePoint, SAFE_POINT } from "./commands.ts";
import { applicability, cap as capOf, flowOf, pageAmong, targetsOf, triage as triageOf, triageProposal } from "#contracts/flow/index.ts";
import type { Applicability, FlowDefinition } from "#contracts/flow/types.ts";
import type { GateKey } from "#contracts/moves.ts";
import { customFlowOf } from "../gate/flow.ts";
import { tryAutoApprove } from "../gate/delegation.ts";
import { openGate } from "../gate/open.ts";
import type { MoveDocData } from "../gate/documents.ts";
import { canonicalJson, plain, sha256Hex } from "../canonical.ts";
import { appendEvent } from "../record/append.ts";
import { appendUnitEvent } from "../record/unit-events.ts";
import { pairOf } from "../record/refs.ts";
import type { Services } from "../services.ts";
import { stepOf, takeFeedQuestions } from "./feed-question.ts";
import { backgroundFor, pinFor, type ConceptPinDocData } from "../concept/pin.ts";
import type { NextState, RunningTask, Runtime } from "../store.ts";
import type { Admit, FeatureCopy, FeatureWorkDocData, JSON, RoadmapRowDocData, TaskId, UnitResult, WorktreeHead } from "../types.ts";
import { admissionBrief, gateBrief } from "./brief.ts";
import { proposeFlow } from "./flow-proposal.ts";
import { isJudge } from "#contracts/roles.ts";
import { walkDoc, type WalkDoc } from "./doc.ts";
import type { WalkInput } from "./input.ts";
import { LIMIT_USD, openSpend } from "../spend.ts";
import { reopen } from "../tasks/roadmap.ts";
import { BUILDER, stepsAt, laterThan } from "#contracts/flow/work.ts";
import { SPEC, type ClarifiedDocData } from "../gate/clarify.ts";
import { hasEntry } from "#contracts/documents/clarify.ts";
import { ownChanged, ownWordsKey, repliesIn, toldOf, type GateAnswersDocData, type OwnWordsDocData } from "../gate/answers.ts";
import { checkedNow, judgesCode, proofNow, proofTold } from "./proof.ts";
import { isCriterion, judgedBy, judgedOf, statesOf, UNSAID, type RequirementState, type RequirementStateDocData } from "./requirements.ts";
import { stopEnded, stopHere, wayOn, type StopKind } from "./stop.ts";
import { approvedToSend, atMerge, MERGE, type MergeDocData } from "./merge.ts";
import { tell, type Told, type ToldTask } from "./told.ts";
import { answererAt, answersIn, forAll, forAuthor, forJudge, look, openAt, repairOf, toAnswer, type ObjectionsDocData } from "./objections.ts";
import { seenOf } from "./seen.ts";
import { gateDocumentKey, keepFiles, lookAt, MORE_TRIES, saidTo, type GateDocumentDocData } from "./document-check.ts";
import { applyFeatureReject, applyMove, ownStep, pinsOf, queueFor, startState, withRev, type Applied, type OutboxIntent, type PinnedState, type WalkState } from "./state.ts";
import type { Tx } from "../store.ts";

export type WalkCheckpoint =
  | { phase: "admit"; round: number; instruction?: string }
  | { phase: "admission"; round: number; gateId: string }
  | { phase: "pin"; admission: { gateId: string; key: string; decidedBy: string; admit: Admit } }
  | { phase: "begin"; w: WalkState; todo: string[] }
  | { phase: "work"; w: WalkState; todo: string[]; unitId?: TaskId; /** r63: the name of that step in the queue. */ step?: string; /** r63 T040: so often was main brought in since the last step. */ main?: number }
  | { phase: "verify"; w: WalkState }
  | { phase: "open"; w: WalkState }
  | { phase: "decide"; w: WalkState; gateId: string; /** r63 T033: the feature was sent away while its document could not be committed. */ uncommitted?: true }
  | /** r63 T039: approved at Merge: the branch is sent and the pull request opened. */ { phase: "send"; w: WalkState; pushed?: true; stopped?: true }
  | /** r63 T040: it stands on the code host, or can go into the local main. */ { phase: "stands"; w: WalkState; n: number }
  | { phase: "halted"; w: WalkState; todo: string[]; /** The step that stopped. */ step?: string; gateId?: string };
export interface WalkResult {
  outcome: "merged" | "not-admitted" | "left-lane";
  approved: string[];
}
type Run = Runtime<any, WalkResult>;
type Task<C extends WalkCheckpoint> = RunningTask<{ feature: string; walk: WalkInput }, C>;

export class UnknownWalkFlowError extends Error {
  override name = "UnknownWalkFlowError";
}

/**
 * r26 (T020, narrowed per the US2 finding — see tasks.md): the flow THIS walk actually runs under — `"v2"`
 * unchanged, or a custom flow resolved fresh against `s.configDir` every call (the same no-process-lifetime-
 * cache discipline `roadmap/brief.ts`/`gate/flow.ts` already follow). Replaces the OLD `FLOW()`'s hardcoded
 * `flowOf("v2")`, called at every one of this file's own phases — this IS what lets a per-feature custom
 * flow actually drive gate ordering, triage, applicability and mitigation caps, not just be recorded as a
 * label on `gate.opened` (`gate/flow.ts`'s own, narrower, gate-open-time-only resolution). Throws, naming the
 * flow, when a custom name does not resolve — `admit`'s own first gate-open attempt never reaches this throw
 * for an UNCONFIGURED name (FR-054's lazy half, input.ts's own comment): `vocabularyOf` already refuses that
 * case by name through `openGate`, before `pin`'s own call here would ever run.
 */
function resolveFlow(walk: WalkInput, configDir: string | undefined): FlowDefinition {
  if (walk.flow === "v1" || walk.flow === "v2") return flowOf(walk.flow);
  const custom = customFlowOf(walk.flow, configDir);
  if (!custom) throw new UnknownWalkFlowError(`walk.flow "${walk.flow}" does not resolve against ${configDir ?? "(no configDir)"}'s configured flows`);
  return custom;
}

/**
 * r26 (FLOW-6, done-right follow-up pass): once admission has pinned a flow (`pin()`'s own `resolveFlow`
 * call, the ONE live read left), every LATER phase reads the FROZEN snapshot `w.pinned.flow` instead of
 * re-resolving the live file — the only way the engine stays immune to a later edit of the gate/flow file,
 * as FLOW-6 itself asks for. `resolveFlow` is still the right call for `admit`/`pin` themselves: nothing is
 * pinned yet when `admit` builds the admission brief, and `pin` is the commit that PRODUCES the snapshot
 * this function then reads back on every later phase. Absent only for a walk whose checkpoint predates this
 * field (an already-pinned, in-flight feature from before this change) — falls back to the live lookup it
 * already used, never a hard failure.
 */
function flowFor(w: WalkState, walk: WalkInput, configDir: string | undefined): FlowDefinition {
  return w.pinned.flow ?? resolveFlow(walk, configDir);
}
const done = (r: WalkResult): NextState<any, WalkResult> => ({ status: "terminal", outcome: { status: "completed", result: r } });
const factoryActor = "factory";
/** Where the worktree is now. A gate never fails, or waits long, because that cannot be read. */
const headOf = async (s: Services): Promise<WorktreeHead | null> => (await s.rebase?.head?.().catch(() => null)) ?? null;

/** One of the reducers' intents as an event: its facts, plus a reference and a digest for each text it names. */
async function emit(tx: Tx, s: Services, feature: string, e: OutboxIntent): Promise<number> {
  const refs = Object.assign({}, ...(e.refs ?? []).map((r) => pairOf(r.prefix, r.locator, r.text)));
  return (await appendEvent(tx, { type: e.type, subject: feature, at: s.now(), actor: e.actor, cause: e.cause, data: { ...e.data, ...refs } })).seq;
}

// ── admit ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export async function admit(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "admit" }>>, run: Run): Promise<void> {
  const { feature, walk } = task.input;
  const { round, instruction } = task.checkpoint;
  const gateId = `gate:${feature}:gate0:${round}`;
  const brief = admissionBrief(resolveFlow(walk, s.configDir), feature, round, walk.facts, walk.triage, instruction, proposeFlow(walk.facts, s.configDir));
  await s.whenReady; // resumed during start-up: the gate API answers not-ready until the owner has converged
  const opened = await openGate(s, `walk:${feature}:open:gate0:${round}`, { gateId, gateKey: "gate0", flow: walk.flow, brief, openedBy: `task:${task.id}`, returnsTo: [], walk: { feature } }, { awaitRegistered: false });
  if (opened.status === "refused") throw new Error(`the admission gate could not be opened: ${opened.reason} ${opened.detail ?? ""}`);
  await s.hooks.at("walk.admit-opened");
  await run.commit(() => ({ status: "waiting", checkpoint: { phase: "admission", round, gateId }, on: [opened.taskId] }));
}

// ── admission (woken: the admission gate's task ended) ──────────────────────────────────────────────────────────────────────────────────────
export async function admission(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "admission" }>>, run: Run): Promise<void> {
  const { feature } = task.input;
  const { gateId, round } = task.checkpoint;
  await s.hooks.at("walk.admission-read");
  const rec = (await s.store.snapshot<MoveDocData>("kiln.move", gateId))?.record;
  if (!rec) throw new Error("the admission gate's task ended without a move: nothing settles this gate but a person's committed move");
  const { kind, decidedBy, note, admit } = rec.move;
  await run.commit(async (tx) => {
    const wd = await walkDoc(tx, feature);
    wd.openGateId = null;
    if (kind === "approve") {
      // r31 (BROWN-2, research.md R2): gate0's own approve refreshes the baseline, in the SAME commit — the
      // SAME "a task created alongside the decision that needs it" pattern `kiln.archive` already follows below.
      await tx.createTask("kiln.baseline-refresh", { feature } as never, { kind: "factory" });
      return { status: "running", checkpoint: { phase: "pin", admission: { gateId, key: rec.key, decidedBy, admit: admit ?? {} } } };
    }
    if (kind === "reject") {
      wd.status = "not-admitted";
      const ended = await appendEvent(tx, { type: "walk.not-admitted", subject: feature, at: s.now(), actor: decidedBy, cause: rec.key, data: { gate: "gate0", round, ...pairOf("note", { kind: "move", gateId }, note) } });
      await tx.createTask("kiln.archive", { feature, endSeq: ended.seq } as never, { kind: "factory" }); // the walk has ended: its archive is created in the same commit
      return done({ outcome: "not-admitted", approved: [] });
    }
    // revise and the row edits: the proposal is drawn again, with the note as its instruction
    return { status: "running", checkpoint: { phase: "admit", round: round + 1, ...(note ? { instruction: note } : {}) } };
  });
  s.watch.notify(feature);
}

// ── pin: evaluate, ONCE, what the admission decided — and record every outcome in the commit that changes the state ────────────────────────
export async function pin(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "pin" }>>, run: Run): Promise<void> {
  const { feature, walk } = task.input;
  const { admission: adm } = task.checkpoint;
  await s.hooks.at("walk.pin-begin");
  // r26 (FLOW-6, done-right follow-up pass): `plain()` first — a flow loaded from `kiln.config/gates/*.md`
  // (record/src/config/flow-files.ts's own `readGateFile`) carries SOME optional fields set explicitly to
  // `undefined` rather than omitted (e.g. an added gate with no `after`); this object is about to be FROZEN
  // into the row's own checkpoint (`pinned.flow`) and the `kiln.walk` document (`wd.pinnedFlow`) below, both
  // of which the task runtime validates as strict JSON — `plain()` (the SAME JSON round-trip already used to
  // cross a commit boundary elsewhere) drops those `undefined`-valued keys first, exactly as `JSON.stringify`
  // already treats them.
  const flow = plain(resolveFlow(walk, s.configDir));
  const required = (adm.admit.require ?? []) as GateKey[];
  const applic: Partial<Record<GateKey, Applicability>> = {};
  for (const g of flow.gates) if (g.appliesWhen) applic[g.key] = applicability(g, walk.facts, required);
  // triage: the proposal stands unless the person overrode it; the flow's data decides what may be skipped (Concept and Architecture only)
  const requested = walk.triage?.skip && !adm.admit.overrideTriage ? triageProposal(flow) : [];
  const t = triageOf(flow, requested);
  const skip = t.ok ? t.skip : [];
  const skipped: Partial<Record<GateKey, string>> = {};
  for (const k of skip) skipped[k] = walk.triage!.reasoning;
  const c = capOf(flow, adm.admit.fixRounds);
  // r26 (FLOW-6, done-right follow-up pass): `flow` here is `pin`'s own ONE live read — the LAST one for
  // this feature. Frozen into `pinned.flow` (read by every later phase, `walk.ts`'s `flowFor`) and mirrored
  // onto `WalkDoc.pinnedFlow` (read by every reader outside the row task, `gate/flow.ts`'s
  // `pinnedFlowOfGate`) in the SAME commit below — so nothing resolves this feature's flow against the live
  // file again after this point.
  const pinned: PinnedState = { applicability: applic, skipped, required, cap: capChecked(c), overrideTriage: adm.admit.overrideTriage === true, flow };
  const first = nextAfterGate0(flow, pinned);
  const w = { ...startState(flow, pinned, first), fix: { used: 0, ix: 0, verdicts: [] as ("pass" | "fail")[], personRejected: false }, ...(walk.work ? { own: true as const } : {}) };

  // r60 T005 (FR-001): the concept set as it was when the person decided. Read before the commit: a version approved since is left out by its time.
  const decidedAt = (await s.store.snapshot<MoveDocData>("kiln.move", adm.gateId))?.record?.decidedAt ?? s.now();
  const concepts = await pinFor((name, key) => s.store.snapshot(name, key), feature, decidedAt);
  const workspace = walk.script?.real?.workspace, beganAt = workspace ? await s.review?.start(workspace) : undefined;
  const admittedHead = concepts ? (await headOf(s))?.head ?? null : null;

  await run.commit(async (tx) => {
    const wd = await walkDoc(tx, feature);
    if (concepts) {
      Object.assign(await tx.doc("kiln.concept-pin", feature, {}), plain({ ...concepts, admittedHead }));
      await appendEvent(tx, { type: "concept.pinned", subject: feature, at: s.now(), actor: factoryActor, cause: adm.key, data: { feature, versions: concepts.versions } as unknown as JSON });
    }
    wd.status = "active";
    wd.pinnedFlow = flow;
    if (beganAt) wd.beganAt = beganAt;
    await appendEvent(tx, {
      type: "walk.admitted", subject: feature, at: s.now(), actor: adm.decidedBy, cause: adm.key,
      data: { gate: adm.gateId, required, cap: pinned.cap, overrideTriage: pinned.overrideTriage, applicability: Object.fromEntries(Object.entries(applic).map(([k, a]) => [k, { applies: a!.applies, why: a!.why }])), skipped: skip, flow: walk.flow, flowDigest: sha256Hex(canonicalJson(flow)) } as unknown as JSON,
    });
    for (const [k, a] of Object.entries(applic) as [GateKey, Applicability][]) {
      if (a.applies) continue;
      await appendEvent(tx, { type: "gate.not-applicable", subject: feature, at: s.now(), actor: factoryActor, cause: `walk:${feature}:pin`, data: { gate: k, reason: (({ text: _t, ...facts }) => facts)(a.reason as unknown as Record<string, unknown>) as unknown as JSON } });
    }
    for (const k of skip) await appendEvent(tx, { type: "gate.skipped", subject: feature, at: s.now(), actor: factoryActor, cause: `walk:${feature}:pin`, data: { gate: k, ...pairOf("reasoning", { kind: "triage", feature }, walk.triage!.reasoning) } });
    await s.hooks.at("walk.pin-after-write");
    return { status: "running", checkpoint: { phase: walk.work ? "begin" : "work", w, todo: queueFor(flow, w) } };
  });
  await s.hooks.at("walk.pin-committed");
  s.watch.notify(feature);
}
/** The cap the admission carried was judged (0–3) when the move was made; a refusal here means the stored move and the flow disagree, which is a fault, not a default to fall back on. */
function capChecked(c: ReturnType<typeof capOf>): number {
  if (!c.ok) throw new Error(`the admission's fix-round cap is not valid for this flow: ${c.refusal}`);
  return c.cap;
}
function nextAfterGate0(flow: FlowDefinition, pinned: PinnedState): GateKey {
  const p = pinsOf(pinned);
  const dropped = new Set<GateKey>([...p.notApplicable, ...p.skipped]);
  const first = flow.gates.find((g) => g.key !== "gate0" && !dropped.has(g.key));
  if (!first) throw new Error("the flow has no gate to open after the Roadmap gate");
  return first.key;
}

// ── a feature-level move waiting for the walk (recorded while no gate was open, or left by a withdrawn gate): applied BEFORE anything else, and the step that was running is ignored ──────────────
/** If a feature-level move is pending, applies it in ONE commit (clearing it) and returns true; the caller then ends its phase. */
export async function consumePending(s: Services, feature: string, w: WalkState, walk: WalkInput, run: Run): Promise<boolean> {
  const peek = await s.store.snapshot<WalkDoc>("kiln.walk", feature);
  if (!peek?.pending) return false;
  const flow = flowFor(w, walk, s.configDir), peekMerge = await s.store.snapshot<MergeDocData>("kiln.merge", feature);
  await run.commit(async (tx) => {
    const wd = await walkDoc(tx, feature);
    const f = wd.pending;
    if (!f) throw new Error("the pending feature-level move vanished: only the row consumes it");
    const out = applyFeatureReject(flow, w, { feature, key: f.key, decidedBy: f.move.decidedBy, target: f.move.target, note: f.move.note, gateId: f.gateId });
    wd.pending = null;
    wd.openGateId = null;
    if (peekMerge?.standing) delete (await tx.doc<MergeDocData>("kiln.merge", feature, {})).standing;
    for (const e of out.outbox) await emit(tx, s, feature, e);
    await s.hooks.at("walk.consume-after-write");
    return { status: "running", checkpoint: { phase: "work", w: out.w, todo: out.todo } };
  });
  await s.hooks.at("walk.consume-committed");
  s.watch.notify(feature);
  return true;
}

// ── begin (r63): the copy of the project and its branch, once ────────────────────────────────────────────────────────────────────────────────
/** An owner without the port cannot work on such a feature. It does nothing, and the next owner goes on from here. */
async function withoutPort(run: Run): Promise<void> { if (!run.signal.aborted) await new Promise<void>((r) => run.signal.addEventListener("abort", () => r(), { once: true })); }
export async function begin(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "begin" }>>, run: Run): Promise<void> {
  const { feature, walk } = task.input, own = walk.work!, { w, todo } = task.checkpoint;
  if (!s.work) return withoutPort(run);
  let copy: FeatureCopy;
  try { copy = await s.work.begin(feature, own.title); } catch (e) {
    if (run.signal.aborted) return;
    const why = (e as Error).message.slice(0, 300);
    await run.commit(async (tx) => {
      await appendEvent(tx, { type: "feature.not-begun", subject: feature, at: s.now(), actor: factoryActor, cause: own.admission.key, data: { feature, reason: why } });
      Object.assign(await walkDoc(tx, feature), { status: "failed", openGateId: null });
      await reopen(tx, own.factory);
      return { status: "terminal", outcome: { status: "failed", message: `the feature could not begin: ${why}` } };
    });
    s.watch.notify(feature);
    return;
  }
  await s.hooks.at("feature.copy-made");
  if (run.signal.aborted) return;
  await run.commit(async (tx) => {
    (await walkDoc(tx, feature)).beganAt = copy.base;
    await openSpend(tx, feature, own.limitUsd ?? LIMIT_USD);
    Object.assign(await tx.doc<FeatureWorkDocData>("kiln.feature-work", feature, {}), plain({ feature, name: own.title, ...copy, roles: own.roles, limitUsd: own.limitUsd ?? LIMIT_USD, begunAt: s.now(), begunBy: own.admission.decidedBy }));
    await appendEvent(tx, { type: "feature.begun", subject: feature, at: s.now(), actor: own.admission.decidedBy, cause: own.admission.key, data: { feature, gate: own.admission.gateId, base: copy.base, limitUsd: own.limitUsd ?? LIMIT_USD } });
    return { status: "running", checkpoint: { phase: "work", w, todo } };
  });
  await s.hooks.at("feature.begun");
  s.watch.notify(feature);
}

/** What a person sent with the move that made this round, as far as this step has to deal with it: what is about its own document, and for the first writer also what is about a document of another gate. */
async function sentTo(s: Services, w: WalkState, flow: FlowDefinition, name: string): Promise<GateAnswersDocData | null> {
  const a = await s.store.snapshot<GateAnswersDocData>("kiln.gate-answers", w.instruction!.from); if (!a?.gateId) return null;
  const steps = (stepsAt(flow, w.cursor) ?? []).filter((x) => x.place !== "judge" && x.documents.length > 0), step = ownStep(flow, w.cursor, name), here = new Set(steps.flatMap((x) => x.documents)), author = steps.find((x) => x.place === "author") ?? steps[0], is = (x: { file: string }): boolean => (here.has(x.file) ? !!step?.documents.includes(x.file) : step !== null && step === author);
  return { ...a, comments: a.comments?.filter(is), words: a.words?.filter(is), answers: a.answers?.filter(is) };
}
/** What the person said when they rejected the last round of the gate where the walk is now, and sent the work to an earlier one. The writers there got it as their note; whoever writes here again needs it too. Null: that round ended in another way. */
async function rejectedHere(s: Services, feature: string, w: WalkState): Promise<{ round: number; text: string } | null> {
  const round = w.rounds[w.cursor] ?? 0, id = gateDocumentKey(feature, w.cursor, round); if (round === 0 || w.instruction?.from === id) return null;
  const move = (await s.store.snapshot<MoveDocData>("kiln.move", id))?.record?.move; if (move?.kind !== "reject") return null;
  const about = ((await s.store.snapshot<GateAnswersDocData>("kiln.gate-answers", id))?.comments ?? []).map((c) => `- ${c.file}, ${c.title}: ${c.text}`); return { round, text: [move.note?.trim() ?? "", ...about].filter(Boolean).join("\n") };
}
/** What a person said at the gates that judge the code, whenever they sent the work back since it was last agreed how to build it. The judge of another gate, or of a later round, would else raise again what they have settled. The note of the last move is not in it: that one is told by itself. */
async function saidBefore(s: Services, feature: string, flow: FlowDefinition, w: WalkState): Promise<{ text: string; digest: string } | null> {
  const safe = flow.gates.findIndex((g) => g.restorePoint), move = async (gate: GateKey, round: number) => ({ id: gateDocumentKey(feature, gate, round), d: await s.store.snapshot<MoveDocData>("kiln.move", gateDocumentKey(feature, gate, round)) }), all: { at: number; text: string }[] = []; let since = 0;
  for (const g of flow.gates.slice(0, safe + 1)) if (w.approved[g.key]) since = Math.max(since, (await move(g.key, w.approved[g.key]!.round)).d?.record?.decidedAt ?? 0);
  for (const g of flow.gates.slice(safe + 1)) for (let r = 1; r <= (w.rounds[g.key] ?? 0); r++) {
    const { id, d } = await move(g.key, r), kind = d?.record?.move.kind, at = d?.record?.decidedAt ?? d?.withdrawn?.at ?? 0; if (id === w.instruction?.from || at < since || !(d?.withdrawn || (kind && kind !== "approve" && !(kind === "revise" && (stepsAt(flow, g.key) ?? []).some((x) => x.place === "author"))))) continue;
    const about = ((await s.store.snapshot<GateAnswersDocData>("kiln.gate-answers", id))?.comments ?? []).map((c) => `- ${c.file}, ${c.title}: ${c.text}`), says = [(d.record?.move.note ?? d.withdrawn?.note ?? "").trim(), ...about].filter(Boolean).join("\n"); if (says) all.push({ at, text: `${g.name}, round ${r}:\n${says}` });
  }
  if (all.length === 0) return null; const text = all.sort((a, b) => a.at - b.at).map((x) => x.text).join("\n\n"); return { text, digest: sha256Hex(text) };
}
/** What the next step of such a feature runs with, and what it is told. Everything is read before the commit that makes the step. */
export async function ownStepFor(s: Services, feature: string, walk: WalkInput, w: WalkState, flow: FlowDefinition, name: string, changed?: string, build?: ToldTask & { model?: string }, force?: { model?: string; hint?: string }): Promise<{ role: string; model: string; roleVersion?: number; workspace: string; told: Told; writes: string[]; hooks: string[] | null }> {
  const doc = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature), copy = doc as FeatureCopy, step = ownStep(flow, w.cursor, name), role = step?.role ?? BUILDER, bound = doc?.roles?.[role];
  if (!doc?.place) throw new Error("the record does not say where the copy of this feature is");
  if (!bound) throw new Error(`no model is set for the role ${role}`);
  const gates = flow.gates.slice(0, flow.gates.findIndex((g) => g.key === w.cursor)).filter((g) => w.approved[g.key]), folder = copy.documents;
  const approved = gates.flatMap((g) => (stepsAt(flow, g.key) ?? []).flatMap((x) => x.documents.map((d) => ({ path: `${folder}/${d}`, gate: g.name, round: w.approved[g.key]!.round }))));
  const drawn = async (gate: GateKey, round: number): Promise<string[]> => ((stepsAt(flow, gate) ?? []).some((x) => x.drawings) ? ((await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateDocumentKey(feature, gate, round)))?.drawings ?? []).map((d) => d.path) : []);
  for (const x of gates) approved.push(...(await drawn(x.key, w.approved[x.key]!.round)).map((path) => ({ path, gate: x.name, round: w.approved[x.key]!.round })));
  const here = [...(stepsAt(flow, w.cursor) ?? []).flatMap((x) => x.documents.map((d) => `${folder}/${d}`)), ...(await drawn(w.cursor, (w.rounds[w.cursor] ?? 0) + 1))], g = flow.gates.find((x) => x.key === w.cursor)!;
  const row = (await s.store.snapshot<RoadmapRowDocData>("kiln.roadmap-row", feature)) ?? {}, words = [walk.work!.title, ...(row.short && row.short !== walk.work!.title ? [row.short] : []), ...(w.instruction?.note ? [w.instruction.note] : [])].join("\n\n");
  const answers = w.instruction && step && step.place !== "judge" ? await sentTo(s, w, flow, name) : null, answering = name.startsWith("answer."), told_ = answers ? toldOf(answers) : undefined, sent = told_ && answering ? { ...told_, comments: "", answers: "", numbers: [] } : told_;
  // the worker gets what is still open at the gate that sent the work back: a repair answers it, a task of a new build only knows of it
  const list = (await s.store.snapshot<ObjectionsDocData>("kiln.objections", feature))?.list, open = openAt(list, step === null ? repairOf(w) : w.cursor).filter((o) => !o.none), proof = step?.place === "judge" && judgesCode(flow, w) && s.work!.since && s.work!.commands ? (await proofNow(s, feature, copy)).proof : null, objections = step === null ? (build?.of === null ? forAuthor(open.filter((o) => o.requirement !== UNSAID)) : undefined) : step?.place === "judge" ? forJudge(open) : step && answererAt(flow, w.cursor) !== null ? forAuthor(answering ? toAnswer(list, w.cursor, (w.rounds[w.cursor] ?? 0) + 1) : open) : undefined, over = forAll(list);
  const said: string[] = []; for (const x of gates) { const a = await s.store.snapshot<GateAnswersDocData>("kiln.gate-answers", gateDocumentKey(feature, x.key, w.approved[x.key]!.round)); const note = (await s.store.snapshot<MoveDocData>("kiln.move", gateDocumentKey(feature, x.key, w.approved[x.key]!.round)))?.record?.move.note?.trim(), all = [...(note ? [`- ${note}`] : []), ...(a?.move === "approve" ? a.comments ?? [] : []).map((c) => `- ${c.file}, ${c.title}: ${c.text}`), ...(a?.move === "approve" ? a.answers ?? [] : []).map((q) => `- ${q.file}, the question “${q.asks}” is answered: ${q.text}`)]; if (all.length > 0) said.push(`${x.name}:\n${all.join("\n")}`); }
  const remarks = said.length > 0 ? { text: said.join("\n\n"), digest: sha256Hex(said.join("\n\n")) } : undefined;
  const prove = proof && w.cursor === "7-verification" ? judgedOf((await s.work!.read?.(copy, [`${folder}/spec.md`]))?.[0]?.text ?? "") : [];
  const checked = step?.place === "author" && w.approved["7-verification"] && judgesCode(flow, w) && s.work!.since ? await checkedNow(s, feature, copy) : null;
  const judges = step?.place === "judge" && judgesCode(flow, w), before = judges ? await saidBefore(s, feature, flow, w) : null, oldTests = judges && step.oldTests && s.work!.oldTests ? await s.work!.oldTests(copy) : null;
  const back = step && step.place !== "judge" && !answering ? await rejectedHere(s, feature, w) : null;
  const clear = step && !answering ? ((await s.store.snapshot<ClarifiedDocData>("kiln.clarified", ownWordsKey(feature, w.cursor)))?.list ?? []).map((x) => `- ${x.asks} → ${x.answer}`).join("\n") : "", clarified = clear ? { text: clear, digest: sha256Hex(clear) } : undefined;
  const rules = step?.rules && s.work!.rules ? await s.work!.rules(copy) : [];
  const known = step?.knows && s.work!.known ? await s.work!.known(feature, [walk.work!.title, row.short, row.readinessNote, ...(w.instruction?.note ? [w.instruction.note] : [])].filter(Boolean).join("\n"), bound.model) : [];
  const material = await s.work!.prepare({ place: copy.place, branch: copy.branch, base: copy.base, baseName: copy.baseName, documents: folder }, { documents: [...new Set([...approved.map((a) => a.path), ...here])], ...(step?.command ? { command: step.command } : {}), words });
  const told = tell({ title: walk.work!.title, row, gate: { key: g.key, name: g.name, question: g.question, round: (w.rounds[w.cursor] ?? 0) + 1 }, step, folder, branch: copy.branch, approved, material, ...(build ? { task: build } : {}), ...(force?.hint ? { hint: force.hint } : {}), ...(clarified ? { clarified } : {}), ...(changed ? { changed } : {}), ...(objections ? { objections } : {}), ...(answering ? { answering } : {}), ...(over ? { over } : {}), ...(remarks ? { remarks } : {}), ...(proof ? { proof: proofTold(proof) } : {}), ...(checked ? { checked } : {}), ...(before ? { before } : {}), ...(oldTests ? { oldTests } : {}), ...(rules.length > 0 ? { rules } : {}), ...(known.length > 0 ? { known } : {}), ...(back?.text ? { back } : {}), ...(prove.length > 0 ? { prove: { ids: prove.map((x) => x.id), commands: (proof!.runs ?? []).map((x) => x.text) } } : {}), ...(w.instruction && !answering ? { note: { from: w.instruction.from, text: w.instruction.note } } : {}), ...(w.faulty?.step === name ? { faulty: w.faulty.said } : {}), ...(sent ? { sent } : {}), ...(step === null && build?.of !== null && open.length > 0 && (!build || w.instruction?.from.startsWith("gate:")) ? { judged: { verdict: "objection", findings: open.map((o) => ({ text: o.text, basis: o.basis ?? [] })) } } : {}), ...(step !== null && w.lastVerdict && !objections && !answering && step?.place !== "judge" && w.lastVerdict.gate === w.cursor ? { judged: w.lastVerdict } : {}) });
  return { role, ...bound, ...(build?.model ?? force?.model ? { model: (build?.model ?? force?.model)! } : {}), workspace: copy.place, told, writes: [...(build?.files ?? []).map((f) => (f.includes("/") ? f : `/${f}`)), ...(step?.documents ?? []).map((d) => `${folder}/${d}`), ...(step?.drawings ? [`${folder}/${step.drawings}/**`] : []), ...(material.command?.writes ?? []), ...(step?.project && s.work!.papers ? (await s.work!.papers(copy)).map((p) => (p.path.includes("/") ? p.path : `/${p.path}`)) : [])], hooks: material.command ? material.command.hooks : [] };
}

/** What a step reads beside its task: what the product is meant to be, and for a judge what the feature changed. */
export async function materialOf(s: Services, feature: string, own: { role: string; workspace: string }, flow: FlowDefinition, gate: GateKey): Promise<{ background?: unknown; review?: unknown }> {
  const background = await backgroundFor((name, key) => s.store.snapshot(name, key), feature, gate), review = s.review && isJudge(own.role, flow.roster) ? await s.review.materialFor(feature, own.workspace, (await s.store.snapshot<WalkDoc>("kiln.walk", feature))?.beganAt ?? null) : undefined;
  return { ...(background ? { background } : {}), ...(review ? { review } : {}) };
}

/** It is merged: the walk ends as it does without a code host. */
export async function finished(tx: Tx, s: Services, task: Task<Extract<WalkCheckpoint, { phase: "stands" }>>, by: string, cause: string): Promise<NextState<any, WalkResult>> {
  const { feature, walk } = task.input, approved = Object.keys(task.checkpoint.w.approved), endSeq = await emit(tx, s, feature, { type: "walk.completed", actor: by, cause, data: { approved } });
  Object.assign(await walkDoc(tx, feature), { status: "done", openGateId: null }); await reopen(tx, walk.work!.factory); await tx.createTask("kiln.archive", { feature, endSeq } as never, { kind: "factory" }); return done({ outcome: "merged", approved });
}
/** The feature is over without a merge. */
export async function endedHere(tx: Tx, task: Task<WalkCheckpoint>, message: string): Promise<NextState<any, WalkResult>> { Object.assign(await walkDoc(tx, task.input.feature), { status: "failed", openGateId: null }); await reopen(tx, task.input.walk.work!.factory); return { status: "terminal", outcome: { status: "failed", message } }; }
type Back = Omit<Extract<WalkCheckpoint, { phase: "halted" }>, "phase">;
/** r63 T033 (FR-043): it stands still and says why, in the commit of what else has to be written. A person says how it goes on. */
async function halt(tx: Tx, s: Services, task: Task<WalkCheckpoint>, flow: FlowDefinition, back: Back, kind: StopKind, why: string): Promise<NextState<any, WalkResult>> {
  const step = back.step === undefined ? null : ownStep(flow, back.w.cursor, back.step), gate = flow.gates.find((g) => g.key === back.w.cursor)?.name ?? back.w.cursor;
  await stopHere(tx, s, task.input.feature, `task:${task.id}`, { gate: back.w.cursor, kind, what: step ? `${gate}: ${step.does}` : gate, why, role: step?.role ?? "", ways: ["again", ...(step ? ["model" as const] : []), ...(kind === "document" ? ["self" as const] : []), "end"] });
  return { status: "running", checkpoint: { phase: "halted", ...back } };
}
export async function halted(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "halted" }>>, run: Run): Promise<void> {
  const feature = task.input.feature, { w, todo, step, gateId } = task.checkpoint, way = await wayOn(s, feature, run.signal); if (way === null || run.signal.aborted) return;
  await run.commit(async (tx) => {
    await stopEnded(tx, feature); if (way !== "moved" && way !== "ready" && way.kind === "end") return endedHere(tx, task, "a person ended the feature where it stood");
    if (gateId !== undefined) return { status: "running", checkpoint: { phase: "decide", w, gateId, ...(way === "moved" ? { uncommitted: true } : {}) } };
    const { force: _, ...rest } = w; if (way === "moved" || way === "ready" || step === undefined) return { status: "running", checkpoint: { phase: "work", w: rest, todo: step === undefined || way !== "moved" ? todo : [step, ...todo] } };
    if (way.kind === "self") return { status: "running", checkpoint: { phase: "work", w: { ...rest, ...(rest.faulty ? { faulty: { ...rest.faulty, tries: MORE_TRIES } } : {}) }, todo, step } }; // only looked at again: no model writes over the person's own work
    const hint = "hint" in way ? way.hint : undefined; return { status: "running", checkpoint: { phase: "work", w: { ...rest, ...(way.kind === "model" || hint ? { force: { step, ...(way.kind === "model" ? { model: way.model } : {}), ...(hint ? { hint } : {}) } } : {}) }, todo: [step, ...todo] } };
  }); s.watch.notify(feature);
}
/** A step that KILN could not begin or end. The feature stops and says why. */
async function notMade(s: Services, task: Task<WalkCheckpoint>, gate: string, reason: string, run: Run, back: Back): Promise<void> {
  const why = reason.slice(0, 300), feature = task.input.feature;
  await run.commit(async (tx) => {
    await appendEvent(tx, { type: "step.not-made", subject: feature, at: s.now(), actor: factoryActor, cause: `task:${task.id}`, data: { feature, gate, reason: why } });
    return halt(tx, s, task, flowFor(back.w, task.input.walk, s.configDir), back, "step", reason);
  });
  s.watch.notify(feature);
}

// ── work: the scripted units of the cursor gate's next round, one at a time ──────────────────────────────────────────────────────────────────
export async function work(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "work" }>>, run: Run): Promise<void> {
  const { todo, unitId } = task.checkpoint;
  let w = task.checkpoint.w, report = "", result: Partial<UnitResult> & { state?: string } = {};
  if (unitId !== undefined) {
    const [o] = await run.outcomes([unitId]);
    if (o.status !== "completed") {
      const why = o.status === "failed" ? o.message : (o.reason ?? "");
      await run.commit(async (tx) => {
        // the walk ends here and no gate opens, so the record has to say it: without this event a person waits for a gate that never comes (an aborted unit has written its own)
        if (o.status === "failed") {
          const label = ((await tx.task(unitId))?.input as { label?: string } | undefined)?.label ?? `step:${w.cursor}`;
          await appendUnitEvent(tx, s, "unit.failed", { unit: unitId, label, owner: task.id, actor: `task:${task.id}`, cause: `task:${unitId}`, correlation: `run:${task.input.feature}`, reason: why });
        }
        if (task.input.walk.work) return halt(tx, s, task, flowFor(w, task.input.walk, s.configDir), { w, todo, ...(task.checkpoint.step !== undefined ? { step: task.checkpoint.step } : {}) }, "step", why || `the step ended ${o.status}`);
        Object.assign(await walkDoc(tx, task.input.feature), { status: "failed", openGateId: null });
        if (task.input.walk.work) await reopen(tx, task.input.walk.work.factory);
        return { status: "terminal", outcome: { status: "failed", message: `the unit ${unitId} of gate ${w.cursor} ended ${o.status}${why ? `: ${why}` : ""}` } };
      });
      s.watch.notify(task.input.feature);
      return;
    }
    // r21 (GATE-4, research.md R1): a real judge unit's own structured verdict, captured the moment it settles —
    // the ONE place this fact exists (the committed event carries no result data at all). Overwrites whatever
    // was there before; absent for every non-judge or scripted unit, exactly as before this row.
    report = String((o.result as UnitResult | undefined)?.results?.at(-1) ?? "");
    const verdict = (o.result as { verdict?: "approve" | "objection"; note?: string } | undefined)?.verdict;
    const named = (o.result as UnitResult | undefined)?.findings, lookedAt = task.input.walk.work ? (await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", task.input.feature))?.place : task.input.walk.script?.real?.workspace;
    const findings = named?.some((f) => f.places) && lookedAt && s.review?.placed ? await s.review.placed(lookedAt, named) : named; // r44: looked up now, in the code that was judged
    result = { ...((o.result as UnitResult | undefined) ?? {}), ...(findings === undefined ? {} : { findings }) };
    if (verdict) w = { ...w, lastVerdict: { verdict, note: (o.result as { note?: string }).note, ...(findings === undefined ? {} : { findings }), ...(w.own ? { gate: w.cursor } : {}) } };
  }
  if (unitId !== undefined && result.state === "ended") { await run.commit((tx) => endedHere(tx, task, "a person ended the feature where it stood")); s.watch.notify(task.input.feature); return; }
  if (unitId !== undefined && task.checkpoint.step === "workers" && result.state === "done" && w.build) w = { ...w, build: { ...w.build, done: true } };
  const flow = flowFor(w, task.input.walk, s.configDir);
  // a feature-level move wins over whatever step this was: the finished step's result is ignored (spec FR-023) and the walk goes back
  if (await consumePending(s, task.input.feature, w, task.input.walk, run)) return;
  if (task.input.walk.work && !s.work && (todo.length > 0 || unitId !== undefined)) return withoutPort(run);
  if (task.input.walk.work && unitId !== undefined && task.checkpoint.step !== undefined && ownStep(flow, w.cursor, task.checkpoint.step)?.place === "judge") return judged(s, task, w, flow, task.checkpoint.step, result, run);
  if (task.input.walk.work && s.work?.read && task.checkpoint.step !== undefined && ownStep(flow, w.cursor, task.checkpoint.step)?.documents.length) { if (await checked(s, task, w, flow, task.checkpoint.step, report, run)) return; if (run.signal.aborted) return; }
  // r63 T040 (R13): in front of the Merge gate main is brought in, and the commands run at the commit that a person will approve
  if (task.input.walk.work && s.work?.host && w.cursor === MERGE && unitId === undefined) try { if (await atMerge(s, task, run)) return; } catch (e) { if (run.signal.aborted) return; return notMade(s, task, w.cursor, `main could not be brought in: ${(e as Error).message}`, run, { w, todo }); }
  if (todo.length === 0) {
    // Verification runs its bounded automatic fix rounds before the gate opens for a person
    const next = flow.gates.find((g) => g.key === w.cursor)?.mitigationCap ? "verify" : "open";
    await run.commit(() => ({ status: "running", checkpoint: { phase: next, w } }));
    return;
  }
  // r63 T032: back in front of the build, the code of the attempt before does not stay in the way. It stays readable
  if (task.input.walk.work && s.work?.setAside && w.build && !w.build.aside && beforeBuild(flow, w)) {
    const at = await buildAt(s, task.input.feature, w.build.n); if (at.copy && at.from) try { await s.work.setAside(at.copy, { to: at.from, name: `${task.input.feature}-${w.build.n}`, ...(await publishedOf(s, task.input.feature)) }); } catch (e) { if (run.signal.aborted) return; return notMade(s, task, w.cursor, `the code that was built could not be set aside: ${(e as Error).message}`, run, { w, todo }); }
    await s.hooks.at("feature.set-aside"); if (run.signal.aborted) return; await run.commit(() => ({ status: "running", checkpoint: { phase: "work", w: { ...w, build: { ...w.build!, aside: true } }, todo } })); return;
  }
  const [role, ...rest] = todo;
  // r63 T048: what was gathered before the writer began still stands when the person wrote only about the writer's document. It is looked at and kept for the new round, and no model is paid for it again
  if (task.input.walk.work && s.work?.read && !w.faulty && w.force?.step !== role && ownStep(flow, w.cursor, role)?.place === "before" && w.instruction?.from.split(":")[2] === w.cursor && !w.instruction.note.trim()) {
    const about = await sentTo(s, w, flow, role); if (about && !about.comments?.length) { await run.commit(() => ({ status: "running", checkpoint: { phase: "work", w, todo: rest, step: role } })); return; }
  }
  if (task.input.walk.work && s.work?.commitTask && ownStep(flow, w.cursor, role) === null) return build(s, task, w, flow, role, rest, run);
  // r63 T034: a judge of the code reads what the commands said at this commit. Where nobody ran them there yet, KILN does it first
  if (task.input.walk.work && s.work?.run && s.work.since && s.work.commands && ownStep(flow, w.cursor, role)?.place === "judge" && judgesCode(flow, w)) {
    const copy = (await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", task.input.feature)) as FeatureCopy; let at: Awaited<ReturnType<typeof proofNow>>; try { at = await proofNow(s, task.input.feature, copy); } catch (e) { if (run.signal.aborted) return; return notMade(s, task, w.cursor, `the state of the copy could not be read: ${(e as Error).message}`, run, { w, todo }); }
    if (!at.proof) {
      const red = (await s.store.snapshot<{ red?: string[] }>("kiln.build", `${task.input.feature}:${w.build!.n}`))?.red ?? [];
      await run.commit(async (tx) => { const id = await tx.createTask("kiln.proof", plain({ feature: task.input.feature, commit: at.commit, red }) as unknown as JSON, { kind: "task", taskId: task.id }); return { status: "waiting", checkpoint: { phase: "work", w, todo, unitId: id }, on: [id] }; }); s.watch.notify(task.input.feature); return;
    }
  }
  const round = (w.rounds[w.cursor] ?? 0) + 1;
  const stepMs = task.input.walk.script?.stepMs;
  // r16 T038: `role` here is the unit-role NAME (unitRoles()'s "author"/"check"/"judge", or a fix-round's "workers"/"judge") —
  // not the real conversation's role resolved by #workers/config-roster.ts. `script.real` maps the former to the latter; absent, every
  // unit is created exactly as before this field existed (byte-identical scripted stand-in).
  let own: Awaited<ReturnType<typeof ownStepFor>> | undefined;
  if (task.input.walk.work) try { own = await ownStepFor(s, task.input.feature, task.input.walk, w, flow, role, undefined, undefined, w.force?.step === role ? w.force : undefined); } catch (e) {
    if (run.signal.aborted) return;
    return notMade(s, task, w.cursor, (e as Error).message, run, { w, todo: rest, step: role });
  }
  const real = own ?? task.input.walk.script?.real;
  const realBinding = own ?? task.input.walk.script?.real?.roles[role];
  // r60 T007 (FR-001, FR-010): read when the step is made, so a version adopted later reaches the steps after it and never one that runs
  const more = realBinding ? await materialOf(s, task.input.feature, { role: realBinding.role, workspace: real!.workspace }, flow, w.cursor) : {};
  await run.commit(async (tx) => {
    const label = `${role.replace(/\.\d+$/, "")}:${w.cursor}:${round}`;
    // r31 (BROWN-3, research.md R1): read once, at unit-creation time — the roadmap row sharing this
    // feature's own id (the established convention: a feature's name is the roadmap row it was admitted
    // from) — and threaded in as plain data (`UnitSpec.territory`), never a live lookup inside `unit.ts`'s
    // own hot path.
    const territory = realBinding ? (await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", task.input.feature, {})).territory : undefined, bounds = own && own.writes.length > 0 ? own.writes : territory; // r63: whoever writes documents writes only those
    const step = realBinding ? stepOf(w.cursor, role.replace(/\.\d+$/, "")) : undefined, waiting = step ? await takeFeedQuestions(tx, step, task.input.feature) : undefined; // r54: a scripted step reads nothing, so it uses up no question
    const id = await tx.createTask(
      "kiln.unit",
      {
        label, steps: 1, ...(stepMs ? { stepMs } : {}), ...(waiting && waiting.asked.length > 0 ? { asked: waiting.asked } : {}),
        ...(realBinding ? { role: realBinding.role, model: realBinding.model, workspace: real!.workspace, needsLane: true, feature: task.input.feature, ...(realBinding.roleVersion !== undefined ? { roleVersion: realBinding.roleVersion } : {}), ...(bounds !== undefined ? { territory: bounds } : {}), ...(own && own.writes.length > 0 ? { writesOnly: true } : {}), ...(own ? { told: own.told.text } : {}), ...more } : {}),
      } as unknown as JSON,
      { kind: "task", taskId: task.id },
    );
    await appendUnitEvent(tx, s, "unit.queued", { unit: id, label, owner: task.id, actor: `task:${task.id}`, cause: `task:${task.id}`, correlation: `run:${task.input.feature}` });
    if (own) await appendEvent(tx, { type: "step.told", subject: task.input.feature, at: s.now(), actor: factoryActor, cause: `task:${id}`, data: { unit: Number(id), feature: task.input.feature, gate: w.cursor, role: own.role, given: own.told.given, ...(own.hooks?.length ? { hooksLeftOut: own.hooks } : {}), ...(own.hooks === null ? { hooksUnread: true } : {}) } as unknown as JSON });
    await waiting?.read(id, s.now(), `task:${task.id}`);
    return { status: "waiting", checkpoint: { phase: "work", w, todo: rest, unitId: id, ...(own ? { step: role } : {}) }, on: [id] };
  });
  await s.hooks.at("walk.unit-created");
}

const safeRound = (flow: FlowDefinition, w: WalkState): number => w.rounds[flow.gates.find((g) => g.restorePoint)?.key ?? SAFE_POINT] ?? 0;
const beforeBuild = (flow: FlowDefinition, w: WalkState): boolean => flow.gates.findIndex((g) => g.key === w.cursor) <= flow.gates.findIndex((g) => g.restorePoint);
const publishedOf = async (s: Services, feature: string): Promise<{ published?: true }> => ((await s.store.snapshot<MergeDocData>("kiln.merge", feature))?.pushed ? { published: true } : {});
async function buildAt(s: Services, feature: string, n: number): Promise<{ copy: FeatureCopy | null; from: string | null }> { const c = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature); return { copy: c?.place ? (c as FeatureCopy) : null, from: (await s.store.snapshot<{ from?: string }>("kiln.build", `${feature}:${n}`))?.from ?? null }; }
/** r63 T032: the build is a task of its own (tasks/build-task.ts), which makes the steps. Once the plan is built, "workers" is a repair; "rebuild" begins again at the safe point. */
async function build(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "work" }>>, w: WalkState, flow: FlowDefinition, role: string, rest: string[], run: Run): Promise<void> {
  const feature = task.input.feature, had = w.build, round = safeRound(flow, w), current = had && !had.aside && had.round === round ? had : undefined, again = role === "rebuild" && had !== undefined && !had.aside, repair = current?.done === true && !again;
  const next = repair ? { ...current!, repairs: (current!.repairs ?? 0) + 1 } : current && !again ? current : { n: (had?.n ?? 0) + 1, round }, from = again ? (await buildAt(s, feature, had!.n)).from : null;
  const w2: WalkState = { ...w, build: next }, published = again ? await publishedOf(s, feature) : {};
  await run.commit(async (tx) => {
    const id = await tx.createTask("kiln.build", plain({ feature, n: next.n, walk: task.input.walk, w: w2, flow, ...(repair ? { repair: { id: `R${next.repairs}`, gate: repairOf(w) } } : {}), ...(again && from ? { aside: { to: from, name: `${feature}-${had!.n}`, ...published } } : {}) }) as unknown as JSON, { kind: "task", taskId: task.id });
    return { status: "waiting", checkpoint: { phase: "work", w: w2, todo: rest, unitId: id, step: "workers" }, on: [id] };
  });
  await s.hooks.at("walk.unit-created"); s.watch.notify(feature);
}

/** r63 T016 (FR-011): the document that the step wrote. With a fault the same step is made again, with the list; after that the feature stops, and no gate opens with half a document. True: the walk goes on from the commit made here. */
async function checked(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "work" }>>, w: WalkState, flow: FlowDefinition, name: string, report: string, run: Run): Promise<boolean> {
  const feature = task.input.feature, step = ownStep(flow, w.cursor, name)!, round = (w.rounds[w.cursor] ?? 0) + 1, doc = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature);
  if (!doc?.place) return false; // the next step says it
  const { faults, fine, files, drawings } = await lookAt({ read: (c, p) => s.work!.read!(c, p), ...(s.work!.list ? { list: (c: FeatureCopy, f: string) => s.work!.list!(c, f) } : {}), ...(s.work!.papers ? { papers: (c: FeatureCopy) => s.work!.papers!(c) } : {}) }, doc as FeatureCopy, step, name, w.instruction?.from.split(":")[2] === w.cursor || (await rejectedHere(s, feature, w)) !== null), tries = w.faulty?.step === name ? w.faulty.tries : 0, again = faults.length > 0 && tries < MORE_TRIES, { faulty: _, ...clean } = w;
  const own = await s.store.snapshot<OwnWordsDocData>("kiln.own-words", ownWordsKey(feature, w.cursor)), before = await latestFiles(s, feature, w.cursor, round), sent = w.instruction && !name.startsWith("answer.") ? await sentTo(s, w, flow, name) : null, mine = new Set(sent?.comments?.map((c) => c.n));
  const clear = (await s.store.snapshot<ClarifiedDocData>("kiln.clarified", ownWordsKey(feature, w.cursor)))?.list ?? [], spec = files.find((f) => f.name === SPEC)?.text, gone = spec === undefined ? [] : clear.filter((x) => !hasEntry(spec, x)).map((x) => ({ asks: x.asks, answer: x.answer }));
  await s.hooks.at("feature.document-read");
  if (run.signal.aborted) return true;
  await run.commit(async (tx) => {
    await appendEvent(tx, { type: "document.checked", subject: feature, at: s.now(), actor: factoryActor, cause: `task:${task.checkpoint.unitId ?? task.id}`, data: { feature, gate: w.cursor, round, files: [...step.documents, ...files.filter((f) => f.was !== undefined).map((f) => f.name)], faults: faults.length, kinds: [...new Set(faults.map((f) => f.kind))], again } });
    if (sent && mine.size > 0) {
      const a = await tx.doc<GateAnswersDocData>("kiln.gate-answers", w.instruction!.from, {}), now = repliesIn(report, plain(a.comments ?? []).filter((c) => mine.has(c.n))); a.comments = plain(a.comments ?? []).map((c) => { const r = now.find((x) => x.n === c.n)?.reply; return r ? { ...c, reply: r } : c; });
      if (faults.length === 0) a.answeredAt = s.now();
    }
    if (step.place === "author" && answererAt(flow, w.cursor) !== null) {
      const d = await tx.doc<ObjectionsDocData>("kiln.objections", feature, { feature, list: [] }), asked = openAt(d.list, w.cursor).filter((o) => !o.none).length;
      if (asked > 0) { const r = answersIn(report, plain(d.list!), { gate: w.cursor, round, changed: [...files, ...(drawings ?? [])].some((f) => before.get(f.name) !== f.text) }); d.list = plain(r.list); if (faults.length === 0) await appendEvent(tx, { type: "objections.answered", subject: feature, at: s.now(), actor: factoryActor, cause: `task:${task.checkpoint.unitId ?? task.id}`, data: { feature, gate: w.cursor, asked, changed: r.changed, disagrees: r.disagrees, silent: r.silent } }); }
    }
    if (faults.length === 0) {
      const changed = ownChanged(own, files), all = sent ? plain((await tx.doc<GateAnswersDocData>("kiln.gate-answers", w.instruction!.from, {})).comments ?? []).filter((c) => mine.has(c.n)) : [], as = (x: string): number => all.filter((c) => c.reply?.state === x).length;
      if (all.length > 0 || changed.length > 0) await appendEvent(tx, { type: "comments.replied", subject: feature, at: s.now(), actor: factoryActor, cause: `task:${task.checkpoint.unitId ?? task.id}`, data: { feature, gate: w.cursor, asked: all.length, changed: as("changed"), kept: as("kept"), silent: all.filter((c) => !c.reply).length, wordsChanged: changed.length } });
      const d = await tx.doc<GateDocumentDocData>("kiln.gate-document", gateDocumentKey(feature, w.cursor, round), {}), others = plain(d.ownChanged ?? []).filter((c) => !files.some((f) => f.name === c.file)); d.ownChanged = [...others, ...changed]; if (gone.length > 0) d.clarifiedMissing = gone; else delete d.clarifiedMissing; if (w.instruction) d.after = w.instruction.from;
    }
    if (faults.length === 0) { await keepFiles(tx, { feature, gate: w.cursor, round, files, ...(drawings ? { drawings } : {}), fine, tries, at: s.now() }); return { status: "running", checkpoint: { phase: "work", w: clean, todo: task.checkpoint.todo } }; }
    if (again) return { status: "running", checkpoint: { phase: "work", w: { ...clean, faulty: { step: name, tries: tries + 1, said: saidTo(faults) } }, todo: [name, ...task.checkpoint.todo] } };
    await keepFiles(tx, { feature, gate: w.cursor, round, files, fine: [], tries, at: s.now() }); (await tx.doc<GateDocumentDocData>("kiln.gate-document", gateDocumentKey(feature, w.cursor, round), {})).faults = plain(faults) as never;
    return halt(tx, s, task, flow, { w: { ...clean, faulty: { step: name, tries: 0, said: saidTo(faults) } }, todo: task.checkpoint.todo, step: name }, "document", `${step.documents.join(" and ")} still ${faults.length === 1 ? "has a fault" : `have ${faults.length} faults`} after ${MORE_TRIES + 1} tries: ${faults.slice(0, 5).map((f) => f.says).join("; ").slice(0, 700)}`);
  });
  s.watch.notify(feature); return true;
}

/** The text of each document of this gate before this step: of this round, or of the one before. */
async function latestFiles(s: Services, feature: string, gate: GateKey, round: number): Promise<Map<string, string>> { for (const n of [round, round - 1]) { const d = n > 0 ? await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateDocumentKey(feature, gate, n)) : undefined; if (d?.files) return new Map([...d.files, ...(d.drawings ?? [])].map((f) => [f.name, f.text])); } return new Map(); }
/** r63 T023 (FR-020, FR-023): what a judge said. Its objections are kept with a number; where an author works at the same gate, they answer once and the judge looks once more. Without a verdict the record says so. */
async function judged(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "work" }>>, now: WalkState, flow: FlowDefinition, name: string, result: Partial<UnitResult>, run: Run): Promise<void> {
  const feature = task.input.feature, step = ownStep(flow, now.cursor, name)!, round = (now.rounds[now.cursor] ?? 0) + 1, author = answererAt(flow, now.cursor);
  // r63 T035: at Verification the judgment is about each requirement, at the commit that was judged
  const copy = now.cursor === "7-verification" && judgesCode(flow, now) && result.verdict && s.work?.since && s.work.commands && s.work.read ? ((await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature)) as FeatureCopy) : null;
  let at: { commit: string; states: RequirementState[] } | null = null; if (copy) try { const p = await proofNow(s, feature, copy), [spec] = await s.work!.read!(copy, [`${copy.documents}/spec.md`]), states = spec ? statesOf(spec.text, result, p.proof) : []; if (states.length > 0) at = { commit: p.commit, states }; } catch (e) { if (run.signal.aborted) return; return notMade(s, task, now.cursor, `the state of the requirements could not be read: ${(e as Error).message}`, run, { w: now, todo: task.checkpoint.todo, step: name }); }
  await s.hooks.at("feature.judge-read");
  if (run.signal.aborted) return;
  await run.commit(async (tx) => {
    const d = await tx.doc<ObjectionsDocData>("kiln.objections", feature, { feature, list: [] }), r = look(plain(d.list ?? []), { gate: now.cursor, round, by: step.role }, at ? judgedBy(at.states, plain(d.list ?? []), now.cursor, result) : result), again = author !== null && result.verdict !== undefined && !name.startsWith("again.") && toAnswer(r.list, now.cursor, round).length > 0;
    d.feature = feature; d.list = plain(r.list);
    if (at) {
      Object.assign(await tx.doc<RequirementStateDocData>("kiln.requirement-state", `${feature}:${at.commit}`, {}), plain({ feature, commit: at.commit, gate: now.cursor, round, list: at.states, at: s.now() })); const n = (x: string): number => at!.states.filter((y) => y.state === x).length;
      await appendEvent(tx, { type: "requirements.judged", subject: feature, at: s.now(), actor: factoryActor, cause: `task:${task.checkpoint.unitId ?? task.id}`, data: { feature, gate: now.cursor, round, commit: at.commit, proven: n("proven"), failed: n("failed"), notProven: n("not-proven"), criteria: at.states.filter((x) => isCriterion(x.id)).length, forPerson: n("for-person") } });
    }
    const read = author !== null && result.verdict ? (await tx.doc<GateDocumentDocData>("kiln.gate-document", gateDocumentKey(feature, now.cursor, round), {})) : undefined; if (read?.files) d.seen = { ...plain(d.seen ?? {}), [now.cursor]: seenOf(plain([...read.files, ...(read.drawings ?? [])])) };
    await appendEvent(tx, { type: "judge.answered", subject: feature, at: s.now(), actor: factoryActor, cause: `task:${task.checkpoint.unitId ?? task.id}`, data: { feature, gate: now.cursor, round, role: step.role, verdict: result.verdict ?? "none", raised: r.raised, settled: r.settled, stays: r.stays, again } });
    const { lastVerdict, ...rest } = now, w = result.verdict ? { ...rest, ...(lastVerdict ? { lastVerdict } : {}) } : rest;
    return { status: "running", checkpoint: { phase: "work", w, todo: [...(again ? [`answer.${author}`, `again.${/\d+$/.exec(name)![0]}`] : []), ...task.checkpoint.todo] } };
  });
  s.watch.notify(feature);
}

// ── verify: Verification's automatic fix rounds (GATE-6, spec FR-032) — bounded by the pinned cap, never a person's move, never a settlement ──────────────────────────────────────────────────────
/**
 * The scripted verifier gives its next verdict. While it is `fail` and fewer than `cap` rounds have run — and no person has rejected yet (no more automatic rounds after that) — the factory runs a round: a
 * worker fixes, the same verifier checks again. Each round is ONE entry (`mitigate`, by the factory) in the same commit as the checkpoint that starts it, keyed by its own number: a kill neither loses nor
 * repeats a round. When the verdict is `pass` or the rounds are used up, the gate opens for a person with the cap, the rounds used and the verdicts in its brief.
 */
export async function verify(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "verify" }>>, run: Run): Promise<void> {
  const { feature, walk } = task.input;
  const { w } = task.checkpoint;
  if (await consumePending(s, feature, w, walk, run)) return;
  // r63 (R15): a feature of its own follows what the verifier really said. No verdict is no approval, and there is nothing to repair by: a person looks at it
  const verdict = walk.work ? (w.lastVerdict?.gate !== w.cursor ? null : w.lastVerdict.verdict === "objection" ? "fail" : "pass") : ((walk.verifier ?? [])[w.fix.ix] ?? "pass");
  const fix = { ...w.fix, ix: w.fix.ix + 1, verdicts: verdict ? [...w.fix.verdicts, verdict] : w.fix.verdicts };
  if (verdict === "fail" && !w.fix.personRejected && w.fix.used < w.pinned.cap) {
    const n = w.fix.used + 1;
    const pass = (w.rounds[w.cursor] ?? 0) + 1;
    await s.hooks.at("walk.fix-round-begin");
    await run.commit(async (tx) => {
      await appendEvent(tx, { type: "walk.fix-round", subject: feature, at: s.now(), actor: factoryActor, cause: `walk:${feature}:fix:${pass}:${n}`, data: { kind: "mitigate", n, cap: w.pinned.cap, verdict, pass } });
      return { status: "running", checkpoint: { phase: "work", w: { ...w, fix: { ...fix, used: n } }, todo: ["workers", "judge"] } };
    });
    await s.hooks.at("walk.fix-round-committed");
    return;
  }
  await run.commit(() => ({ status: "running", checkpoint: { phase: "open", w: { ...w, fix } } }));
}

// ── open: the cursor gate's next round, bound to the feature, under a deterministic key ──────────────────────────────────────────────────────
export async function open(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "open" }>>, run: Run): Promise<void> {
  const { feature, walk } = task.input;
  const base = task.checkpoint.w;
  const flow = flowFor(base, walk, s.configDir);
  const gate = base.cursor;
  const round = (base.rounds[gate] ?? 0) + 1;
  const w = { ...withRev(flow, base, gate, round, (walk.script?.sameContent ?? []).includes(gate)), rounds: { ...base.rounds, [gate]: round } };
  const gateId = `gate:${feature}:${gate}:${round}`;
  await s.hooks.at("walk.gate-opening");
  await s.whenReady;
  const opened = await openGate(s, `walk:${feature}:open:${gate}:${round}`, {
    gateId, gateKey: gate, flow: walk.flow, brief: gateBrief(flow, feature, w, gate, round), openedBy: `task:${task.id}`, returnsTo: targetsOf(flow, gate, pinsOf(w.pinned)), walk: { feature }, knownFlow: flow,
  }, { awaitRegistered: false });
  if (opened.status === "refused") {
    // a feature-level move was recorded between the last look and this opening: the opening is refused (no gate), and the walk applies the move instead
    if (opened.reason === "stale" && /feature-moved/.test(opened.detail ?? "") && (await consumePending(s, feature, base, walk, run))) return;
    throw new Error(`gate ${gateId} could not be opened: ${opened.reason} ${opened.detail ?? ""}`);
  }
  await s.hooks.at("walk.gate-opened");
  // r21 (GATE-4, research.md R2): synchronous, right here — before the walk itself ever yields past this
  // point, so nothing else can have observed this gate as open-and-undecided yet. A no-op when no delegation
  // is armed, this gate isn't in its scope, or the judge hasn't yet produced a verdict this round.
  await tryAutoApprove(s, feature, gateId, gate, opened.gate.briefRef, w.lastVerdict, flow);
  const judged = flow.gates.find((x) => x.key === gate)?.judge !== undefined;
  await run.commit(async (tx) => {
    // r21 T013: mirrored into `kiln.walk` only for a judged gate — the same scope `tryAutoApprove` just
    // used above, so a stateless brief read (full-brief.ts) can show the real verdict with no staleness
    // risk beyond the one already accepted for delegation itself (doc.ts's own comment on this field).
    if (judged) {
      const wd = await walkDoc(tx, feature);
      wd.lastVerdict = w.lastVerdict ?? null;
    }
    // r31 (BROWN-8, research.md R4): rebase at its two defined points, in the SAME commit as this gate's own
    // opening — drift in the feature's own touched files is shown in the NEXT brief (BROWN-8's own text),
    // never retroactively in the brief already computed above for THIS round.
    if (gate === "5-checkpoint") await tx.createTask("kiln.rebase", { feature, point: "pre-implementation" } as never, { kind: "factory" });
    if (gate === SAFE_POINT && walk.work && s.work?.run) await beginSafePoint(tx, s, feature, gateId);
    if (gate === "9-pr" && !(walk.work && s.work?.host)) await tx.createTask("kiln.rebase", { feature, point: "pre-pull-request" } as never, { kind: "factory" });
    // r29 (GREEN-5, research.md R9): a flow that asks for it (the foundation flow) is verified from a clean clone,
    // created in the SAME commit that opens Verification — a standard flow never creates this task.
    if (gate === "7-verification" && flow.verifyFromCleanClone) await tx.createTask("kiln.clean-clone-verify", { feature } as never, { kind: "factory" });
    return { status: "waiting", checkpoint: { phase: "decide", w: { ...w, prelude: [] }, gateId }, on: [opened.taskId] };
  });
}

// ── decide (woken: the gate's task ended): the STORED record says how — a person's move, or a feature-level withdrawal ─────────────────────────────────────────────────────────────────────────────
export async function decide(s: Services, task: Task<Extract<WalkCheckpoint, { phase: "decide" }>>, run: Run): Promise<void> {
  const { feature, walk } = task.input;
  const { w, gateId } = task.checkpoint;
  const flow = flowFor(w, walk, s.configDir);
  const doc = await s.store.snapshot<MoveDocData>("kiln.move", gateId);
  const rec = doc?.record ?? null;
  if (walk.work && !s.work) return withoutPort(run);
  await s.hooks.at("walk.settled-read");
  if (!rec && !doc?.withdrawn) throw new Error(`the gate ${gateId} ended without a move: nothing settles a gate but a person's committed move`);
  const gate = w.cursor;
  const round = w.rounds[gate]!;
  const merging = gate === "9-pr" && rec?.move.kind === "approve" && (await s.store.snapshot<ConceptPinDocData>("kiln.concept-pin", feature))?.versions !== undefined, approved = merging ? await headOf(s) : null;
  // r63 (FR-015): the person's words and answers stand in the copy before anybody goes on from it. Done again after a crash it writes the same
  let kept: { commit: string; made: boolean; files?: string[] } | null = null, names: string[] = [];
  if (rec && walk.work && s.work?.write) {
    const a = await s.store.snapshot<GateAnswersDocData>("kiln.gate-answers", gateId), copy = await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature);
    const shown = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId), read = rec.move.kind === "approve" ? (a?.files ?? shown?.files) && [...(a?.files ?? shown!.files!), ...(shown?.drawings ?? [])] : a?.words?.length || a?.answers?.length ? a.files : undefined; // approved is what was read, also when the file was changed since
    if (read && copy?.place) await s.work.write(copy as FeatureCopy, read.map((f) => ({ path: f.path, text: f.text })));
    const besides = (shown?.files ?? []).filter((f) => f.was !== undefined).map((f) => f.path);
    await s.hooks.at("feature.answers-written");
    if (run.signal.aborted) return;
    // FR-017: what was approved is one commit on the feature's branch, before the next step reads it
    names = rec.move.kind === "approve" ? ((await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId))?.files ?? []).map((f) => f.name) : [];
    if (names.length > 0 && copy?.place && s.work.commit && !task.checkpoint.uncommitted) try { kept = await s.work.commit(copy as FeatureCopy, { feature, title: walk.work.title, gate: flow.gates.find((g) => g.key === gate)!.name, step: gateId, ...(besides.length > 0 ? { besides } : {}), without: laterThan(flow, gate) }); } catch (e) { if (run.signal.aborted) return; return notMade(s, task, gate, `the approved document could not be committed: ${(e as Error).message}`, run, { w, todo: [], gateId }); }
    if (kept) await s.hooks.at("feature.document-committed");
    if (run.signal.aborted) return;
  }
  // What a writer changed in the project's own documents was shown here and not approved. At an earlier gate nobody shows it, so it goes back. The record keeps it, and what somebody changed since then stays
  if (walk.work && s.work?.putBack && s.work.read && (rec ? rec.move.kind === "reject" && rec.move.target !== undefined && ![gate, "same-gate"].includes(rec.move.target) : true)) {
    const shown = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId), theirs = (shown?.files ?? []).filter((f) => f.was !== undefined), copy = theirs.length > 0 ? await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature) : undefined;
    if (copy?.place) { const known = new Set([...theirs, ...((await s.store.snapshot<GateAnswersDocData>("kiln.gate-answers", gateId))?.files ?? [])].map((f) => f.digest)), back = (await s.work.read(copy as FeatureCopy, theirs.map((f) => f.path))).filter((f) => known.has(f.digest)).map((f) => f.path); if (back.length > 0) await s.work.putBack(copy as FeatureCopy, back); if (run.signal.aborted) return; }
  }
  const copyNow = gate === MERGE && s.work?.host && s.work.since && !kept ? ((await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature)) as FeatureCopy) : null, at = copyNow?.place ? (await s.work!.since!(copyNow, null)).head : undefined;
  // the promise of design g01g: UI review was left out at the beginning, and comes in when the code changed a page. A walk that KILN builds itself looks at the files; any other was told
  let built = walk.built;
  const could = rec?.move.kind === "approve" && walk.work && s.work?.since && w.build ? flow.gates.slice(flow.gates.findIndex((g) => g.key === gate) + 1).find((g) => g.appliesWhen?.diff?.includes("ui_files_changed") && w.pinned.applicability[g.key]?.applies === false) : undefined;
  if (could) {
    const copy = (await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", feature)) as FeatureCopy | undefined;
    if (copy?.place) try { built = { ...built, ui_files_changed: pageAmong((await s.work!.since!(copy, copy.base)).files.filter((f) => !f.startsWith(`${copy.documents}/`)), could.appliesWhen!.paths) !== undefined }; } catch (e) { if (run.signal.aborted) return; return notMade(s, task, gate, `the changed files could not be read: ${(e as Error).message}`, run, { w, todo: [], gateId }); }
    if (run.signal.aborted) return;
  }
  await run.commit(async (tx) => {
    if (kept) {
      const fw = await tx.doc<FeatureWorkDocData>("kiln.feature-work", feature, {}); fw.commits = { ...plain(fw.commits ?? {}), [gateId]: kept.commit };
      await appendEvent(tx, { type: "document.committed", subject: feature, at: s.now(), actor: factoryActor, cause: rec!.key, data: { feature, gate, round, commit: kept.commit, files: kept.files ?? names } });
    }
    const wd = await walkDoc(tx, feature);
    wd.openGateId = null;
    let out: Applied | null = null;
    if (rec) {
      // what the stored move means for the walk — a pure function of (flow data, state, the record): a restarted row recomputes exactly what a killed one was about to do
      out = applyMove(flow, w, { gate, round, gateId, kind: rec.move.kind, note: rec.move.note, target: rec.move.target, decidedBy: rec.move.decidedBy, key: rec.key }, built, feature);
    }
    // r63 T039 (FR-036): the approval sends it and merges nothing, so the walk goes on
    const sends = walk.work !== undefined && s.work?.host !== undefined && rec?.move.kind === "approve" && out?.end?.outcome === "merged"; if (sends) { out = { ...out!, outbox: out!.outbox.filter((e) => e.type !== "walk.completed") }; delete out.end; }
    const f = wd.pending;
    if (f) {
      // a feature-level move that arrived while this gate's own move was being committed (or that withdrew the gate): applied AFTER the gate's own outcome — unless the walk has just ended
      wd.pending = null;
      if (!out || !out.end) {
        const next = applyFeatureReject(flow, out ? out.w : w, { feature, key: f.key, decidedBy: f.move.decidedBy, target: f.move.target, note: f.move.note, gateId: f.gateId });
        out = out ? { w: next.w, todo: next.todo, outbox: [...out.outbox, ...next.outbox] } : next;
      } else {
        // the person's own move ended the walk, so there is nothing to send back: the feature-level move was accepted but cannot act. Say so in the same commit, never silently.
        await appendEvent(tx, { type: "walk.move-ignored", subject: feature, at: s.now(), actor: f.move.decidedBy, cause: f.key, data: { target: f.move.target, ...pairOf("note", { kind: "feature-move", feature, key: f.key }, f.move.note), why: `walk-ended-${out.end.outcome}` } });
      }
    }
    if (!out) throw new Error(`the gate ${gateId} was withdrawn but no feature-level move is waiting for the walk`);
    let endSeq = 0;
    for (const e of out.outbox) {
      const seq = await emit(tx, s, feature, e);
      if (e.type === "walk.completed" || e.type === "walk.left-lane") endSeq = seq;
    }
    if (out.end) {
      wd.status = out.end.status;
      if (walk.work) await reopen(tx, walk.work.factory);
      // r31 (BROWN-5, research.md R3): the Merge gate's own approve, in the SAME commit as the walk's own
      // end — the SAME "a task created alongside the decision that needs it" pattern as `kiln.archive` below.
      if (gate === "9-pr" && rec?.move.kind === "approve") {
        await tx.createTask("kiln.pull-request-open", { feature } as never, { kind: "factory" });
        // r60 T043 (research.md R11): which commit was approved. What was built is compared with the concept afterwards, and nothing waits for that.
        if (merging) (await tx.doc<ConceptPinDocData>("kiln.concept-pin", feature, {})).merged = { head: approved?.head ?? null, base: approved?.base ?? null, at: s.now() };
        // r39 (TEAM-6, research.md R7): created unconditionally, the SAME "a task created alongside the
        // decision that needs it" pattern as `kiln.pull-request-open` right above — the task's own `run`
        // phase (never this commit) decides whether there is anything real to mirror.
        await tx.createTask("kiln.pull-request-review", { feature } as never, { kind: "factory" });
      }
      await tx.createTask("kiln.archive", { feature, endSeq } as never, { kind: "factory" }); // the walk has ended: its archive is created in the same commit (a walk that ends has one, and only one that ends does)
      await s.hooks.at("walk.consume-after-write");
      return done({ outcome: out.end.outcome, approved: Object.keys(out.w.approved) });
    }
    if (sends && !f) { await approvedToSend(tx, s, feature, { gateId, commit: kept?.commit ?? at!, by: rec!.move.decidedBy }); await s.hooks.at("walk.consume-after-write"); return { status: "running", checkpoint: { phase: "send", w: out.w } }; }
    await s.hooks.at("walk.consume-after-write");
    return { status: "running", checkpoint: { phase: "work", w: out.w, todo: out.todo } };
  });
  await s.hooks.at("walk.consume-committed");
  s.watch.notify(feature);
}
