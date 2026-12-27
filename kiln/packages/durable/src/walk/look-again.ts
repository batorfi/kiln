// r63 T026 (FR-024): a person can change a document that a judge has read. They may approve it without another reading. KILN says which parts the judge has not seen, keeps that with the approval, and lets the person ask the judge to look again.
// The second look is a task of its own: the gate stays open while it runs, a crash loses nothing, and a judgment that comes after the person decided changes nothing.
import { partsOf } from "#contracts/documents/parts.ts";
import { isActor } from "#contracts/events/grammar.ts";
import { stepsAt } from "#contracts/flow/work.ts";
import { plain } from "../canonical.ts";
import { Refuse, runCommand } from "../commands.ts";
import { applied, draftKey, type GateDraftDocData } from "../gate/answers.ts";
import { gateExists, type GateDocData, type MoveDocData } from "../gate/documents.ts";
import { featureOfGateId, pinnedFlowOfGate } from "../gate/flow.ts";
import { appendEvent } from "../record/append.ts";
import { appendUnitEvent } from "../record/unit-events.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind } from "../store.ts";
import { refused, type CommandOutcome, type GateId, type JSON, type Key, type TaskId, type UnitResult } from "../types.ts";
import type { GateKey } from "#contracts/moves.ts";
import { walkDoc } from "./doc.ts";
import type { GateDocumentDocData } from "./document-check.ts";
import { answererAt, look, type ObjectionsDocData } from "./objections.ts";
import { seenOf, unseenIn, type Seen } from "./seen.ts";
import type { WalkInput } from "./input.ts";
import type { WalkState } from "./state.ts";
import { materialOf, ownStepFor } from "./walk.ts";

/** How often a person can ask at one gate and round. */
export const LOOKS_AGAIN = 3;
interface LookInput { feature: string; gateId: GateId; gate: GateKey; round: number; role: string; unit: Record<string, JSON>; given: JSON; seen: Seen }
type LookCheckpoint = { phase: "ask" } | { phase: "take"; unitId: TaskId };

export async function askAgain(s: Services, gateId: GateId, key: Key, by: string): Promise<CommandOutcome<{ role: string }>> {
  if (!isActor(by) || !/^human@/.test(by)) return refused("not-authorized", { detail: "only a person asks a judge to look again" });
  const feature = featureOfGateId(gateId), g = await s.store.snapshot<GateDocData>("kiln.gate", gateId), doc = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId); if (!feature || !gateExists(g)) return refused("unknown-gate");
  const known = await s.store.snapshot<{ requestHash?: string }>("kiln.command", key), flow = await pinnedFlowOfGate(s, g, gateId), gate = g.gateKey as GateKey, n = flow ? (stepsAt(flow, gate) ?? []).findIndex((x) => x.place === "judge") : -1;
  if (!s.work || !flow || !doc?.files || answererAt(flow, gate) === null) return refused("invalid-move", { detail: "no judge reads a document at this gate" });
  const role = stepsAt(flow, gate)![n]!.role, row = known?.requestHash ? undefined : (await s.store.tasks({ kind: "kiln.row" })).find((t) => t.status !== "terminal" && (t.input as { feature?: string }).feature === feature && (t.checkpoint as { phase?: string; gateId?: string } | undefined)?.gateId === gateId);
  if (!known?.requestHash && !row) return refused("stale", { detail: "this gate is decided" });
  if (s.health?.shouldHold(feature)) return refused("invalid-move", { detail: "this feature is held just now, by a budget that is used up or a rule in health.yaml: `kiln needs` says which" });
  let input: LookInput | null = null;
  if (row) try {
    const w = (row.checkpoint as unknown as { w: WalkState }).w, walk = (row.input as unknown as { walk: WalkInput }).walk, round = w.rounds[gate]!, d = await s.store.snapshot<GateDraftDocData>("kiln.gate-draft", draftKey(gateId, by)), now = [...applied(doc.files, d), ...(doc.drawings ?? [])], before = (await s.store.snapshot<ObjectionsDocData>("kiln.objections", feature))?.seen?.[gate];
    const changed = unseenIn(before, now).map((u) => { const p = u.gone ? undefined : (u.file.endsWith(".html") ? [] : partsOf(now.find((f) => f.name === u.file)!.text)).find((x) => x.key === u.part); return `${u.file}, ${u.title}${p ? ` now says:\n${p.text}` : u.gone ? " was taken out." : " is another one now. Read the file again."}`; }).join("\n\n");
    const own = await ownStepFor(s, feature, walk, { ...w, rounds: { ...w.rounds, [gate]: round - 1 } }, flow, `again.${n}`, changed), more = await materialOf(s, feature, own, flow, gate);
    input = { feature, gateId, gate, round, role, given: plain(own.told.given) as unknown as JSON, seen: seenOf(now), unit: plain({ label: `again:${gate}:${round}`, steps: 1, role: own.role, model: own.model, workspace: own.workspace, needsLane: true, feature, ...(own.roleVersion !== undefined ? { roleVersion: own.roleVersion } : {}), told: own.told.text, ...more }) as unknown as Record<string, JSON> };
  } catch (e) { return refused("invalid-move", { detail: `the judge cannot be asked: ${(e as Error).message.slice(0, 300)}` }); }
  return runCommand(s, key, "judge.look-again", { gateId, by }, async (tx) => {
    const m = await tx.doc<MoveDocData>("kiln.move", gateId, { record: null }); if (m.record || m.withdrawn || !input) throw new Refuse(refused("stale", { detail: "this gate is decided" }));
    const o = await tx.doc<ObjectionsDocData>("kiln.objections", feature, { feature, list: [] }), asked = o.asked?.[gateId] ?? 0;
    if (o.looking?.gateId === gateId) throw new Refuse(refused("invalid-move", { detail: `the ${role.replace(/-/g, " ")} is looking just now` }));
    if (asked >= LOOKS_AGAIN) throw new Refuse(refused("invalid-move", { detail: `the ${role.replace(/-/g, " ")} looked again ${LOOKS_AGAIN} times at this gate; decide, or send the work back` }));
    o.asked = { ...plain(o.asked ?? {}), [gateId]: asked + 1 }; o.looking = { gateId, by, at: s.now() }; if (o.failed?.gateId === gateId) delete o.failed;
    await tx.createTask("kiln.look-again", input as unknown as JSON, { kind: "factory" });
    await appendEvent(tx, { type: "judge.asked-again", subject: gateId, at: s.now(), actor: by, cause: key, data: { feature, gate, round: input.round, role } });
    return { role };
  }, by);
}

export function lookAgainKind(s: Services): TaskKind<LookInput, LookCheckpoint, { looked: boolean }> {
  const done = (looked: boolean) => ({ status: "terminal", outcome: { status: "completed", result: { looked } } }) as const;
  return defineKilnTask<LookInput, LookCheckpoint, { looked: boolean }>({
    name: "kiln.look-again", version: 1, initial: () => ({ phase: "ask" }),
    phases: {
      ask: async (task, run) => {
        const { feature, gate, role, unit, given } = task.input;
        await run.commit(async (tx) => {
          const id = await tx.createTask("kiln.unit", unit as unknown as JSON, { kind: "task", taskId: task.id });
          await appendUnitEvent(tx, s, "unit.queued", { unit: id, label: String(unit.label), owner: task.id, actor: `task:${task.id}`, cause: `task:${task.id}`, correlation: `run:${feature}` });
          await appendEvent(tx, { type: "step.told", subject: feature, at: s.now(), actor: "factory", cause: `task:${id}`, data: { unit: Number(id), feature, gate, role, given } as unknown as JSON });
          return { status: "waiting", checkpoint: { phase: "take", unitId: id }, on: [id] };
        });
      },
      take: async (task, run) => {
        const { feature, gateId, gate, round, role, seen, unit } = task.input, { unitId } = task.checkpoint as { unitId: TaskId }, [o] = await run.outcomes([unitId]), result = o!.status === "completed" ? (o!.result as unknown as Partial<UnitResult>) : null;
        const findings = result?.findings?.some((f) => f.places) && s.review?.placed ? await s.review.placed(String(unit.workspace), result.findings) : result?.findings;
        await run.commit(async (tx) => {
          const d = await tx.doc<ObjectionsDocData>("kiln.objections", feature, { feature, list: [] }), m = await tx.doc<MoveDocData>("kiln.move", gateId, { record: null }); if (d.looking?.gateId === gateId) delete d.looking;
          if (m.record || m.withdrawn) return done(false); // the person decided first
          if (!result) {
            const why = o!.status === "failed" ? o!.message : ((o as { reason?: string }).reason ?? "it was stopped"); d.failed = { gateId, at: s.now(), reason: why.slice(0, 300) };
            if (o!.status === "failed") await appendUnitEvent(tx, s, "unit.failed", { unit: unitId, label: String(unit.label), owner: task.id, actor: `task:${task.id}`, cause: `task:${unitId}`, correlation: `run:${feature}`, reason: why });
            return done(false);
          }
          const r = look(plain(d.list ?? []), { gate, round, by: role }, { ...result, ...(findings === undefined ? {} : { findings }) }); d.list = plain(r.list); if (result.verdict) d.seen = { ...plain(d.seen ?? {}), [gate]: seen };
          if (result.verdict) (await walkDoc(tx, feature)).lastVerdict = plain({ verdict: result.verdict, ...(result.note !== undefined ? { note: result.note } : {}), ...(findings === undefined ? {} : { findings }) });
          await appendEvent(tx, { type: "judge.answered", subject: feature, at: s.now(), actor: "factory", cause: `task:${unitId}`, data: { feature, gate, round, role, verdict: result.verdict ?? "none", raised: r.raised, settled: r.settled, stays: r.stays, again: false } });
          return done(true);
        });
        s.watch.notify(feature);
      },
    },
    abort: async (_task, run) => { await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } })); },
  });
}
