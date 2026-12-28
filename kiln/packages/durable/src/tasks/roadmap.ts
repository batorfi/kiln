// `kiln.roadmap` — holds THE ROADMAP GATE (CORE-2, constitution VI). It opens gate0 through the same gate API as every other gate and waits on its gate task; it settles with the person's move.
// It has NO delegation field, by construction: its input is exactly `{factory}` (anything else is refused by `tasks.create`, see validate.ts), and no code path here settles the gate.
// Opening is keyed by the task's own id, so a kill between "gate opened" and "task parked" re-runs into a `repeat`, never a second gate.
import { openGate } from "../gate/open.ts";
import { appendEvent } from "../record/append.ts";
import { walkDoc } from "../walk/doc.ts";
import type { OwnWork } from "../walk/input.ts";
import type { MoveDocData } from "../gate/documents.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind, type Tx } from "../store.ts";
import type { JSON, RoadmapRowDocData, TaskId } from "../types.ts";
import type { RoadmapInput } from "./validate.ts";

type RoadmapCheckpoint = { phase: "open" } | { phase: "decide"; gateId: string; gateTaskId: TaskId };
type RoadmapResult = { gateId: string; moveKind: string; key: string; /** r63: the feature that began. */ began?: string };

/** r63: while no feature is under way, the factory's Roadmap gate waits. It opens again in the commit that ends the one before, or the feature. */
export const reopen = async (tx: Tx, factory: string): Promise<void> => { await tx.createTask("kiln.roadmap", { factory } as unknown as JSON, { kind: "factory" }); };

export function roadmapKind(s: Services): TaskKind<RoadmapInput, RoadmapCheckpoint, RoadmapResult> {
  return defineKilnTask<RoadmapInput, RoadmapCheckpoint, RoadmapResult>({
    name: "kiln.roadmap",
    version: 1,
    initial: () => ({ phase: "open" }),
    phases: {
      open: async (task, run) => {
        const gateId = `gate:${task.input.factory}:gate0:${task.id}`;
        await s.whenReady; // gone on with during start-up, the gate would answer that it is not ready, and this task would fail with its gate still waiting (found 2026-12-26)
        const opened = await openGate(s, `roadmap-gate:${task.id}`, { gateId, gateKey: "gate0", flow: "v2", brief: { kind: "roadmap", factory: task.input.factory }, openedBy: `task:${task.id}` }, { awaitRegistered: false });
        if (opened.status === "refused") throw new Error(`the Roadmap gate could not be opened: ${opened.reason} ${opened.detail ?? ""}`);
        await run.commit(() => ({ status: "waiting", checkpoint: { phase: "decide", gateId, gateTaskId: opened.taskId }, on: [opened.taskId] }));
      },
      decide: async (task, run) => {
        const move = (await s.store.snapshot<MoveDocData>("kiln.move", task.checkpoint.gateId))?.record;
        if (!move) throw new Error("the Roadmap gate's task ended without a move: nothing settles this gate but a person's committed move");
        const { gateId } = task.checkpoint, base = { gateId, moveKind: move.move.kind, key: move.key }, id = move.move.kind === "approve" ? move.move.admit?.row : undefined;
        if (!s.work || (move.move.kind === "approve" && id === undefined)) { await run.commit(() => ({ status: "terminal", outcome: { status: "completed", result: base } })); return; }
        // r63 (R1): what the person approved is made in the commit that ends this gate, so a crash makes it neither twice nor not at all
        await s.hooks.at("feature.row-begin");
        const now = id === undefined ? undefined : await s.work.start();
        await run.commit(async (tx) => {
          if (id !== undefined && now) {
            const row = await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", id, {}), wd = await walkDoc(tx, id);
            if (wd.admittedBy === undefined && !row.dropped) {
              wd.admittedBy = `roadmap:${gateId}`;
              const work: OwnWork = { factory: task.input.factory, title: row.short || id, roles: now.roles, admission: { gateId, key: move.key, decidedBy: move.move.decidedBy, admit: move.move.admit ?? {} }, ...(move.move.admit?.limitUsd !== undefined ? { limitUsd: move.move.admit.limitUsd } : {}) };
              await tx.createTask("kiln.row", { feature: id, walk: { flow: "v2", facts: { paths: row.territory ?? [], labels: [], journeys: [] }, work } } as unknown as JSON, { kind: "factory" });
              await tx.createTask("kiln.baseline-refresh", { feature: id } as never, { kind: "factory" }); // as when a command begins one
              await s.hooks.at("feature.row-after-write");
              return { status: "terminal", outcome: { status: "completed", result: { ...base, began: id } } };
            }
            await appendEvent(tx, { type: "feature.not-begun", subject: id, at: s.now(), actor: "factory", cause: move.key, data: { feature: id, reason: row.dropped ? "it was dropped from the roadmap" : "it had begun already" } }); // by a person or a command, between the decision and now
          }
          await reopen(tx, task.input.factory);
          return { status: "terminal", outcome: { status: "completed", result: base } };
        });
      },
    },
    abort: async (_task, run) => {
      await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }));
    },
  });
}
