// `kiln.unit` — one step of a feature (CORE-2). A SHELL with scripted work (research R8): each invocation does the next scripted step, then commits its checkpoint; the RESULT is committed once, at the
// end. A kill mid-step re-runs that step from the last checkpoint, and because nothing but the checkpoint and the final result is ever stored, a half-done step never commits its result (CORE-4).
// The step's duration (`stepMs`) is WORK a kill can interrupt — it is not a durable timer and settles nothing.
//
// r16 T019: a unit whose spec names a `role` replaces the `stepMs` stand-in with a real conversation turn, through
// the workers port (`s.workers`, `#durable/types.ts`'s `WorkersApi` — durable cannot import workers, the same
// inversion as the lane). Everything AROUND that call — the commit/checkpoint shape, the lane acquire/hold/release,
// the kill-point hooks, the release-on-error below — is exactly what a scripted unit already uses, unchanged.
//
// r16 T023: `runTurn` now returns `{kind:"continue"}` after EACH tool call (never the whole conversation at once), so
// the commit below happens once per tool call, exactly as it already does once per scripted step — a kill between
// two tool calls can only lose work that was never committed (CORE-4, now proven for a real generation too).
//
// Found at code review, fixed: a real role's lane lease is held ACROSS every round of its own conversation, not
// re-acquired and released per round. Releasing on `turn.kind === "continue"` (as a scripted step always does, by
// design — r13) would fire a REAL `residency.unload()` after every single tool call and a REAL `residency.load()`
// before the next, since release()'s unload is no longer free once a residency manager is wired in (T013): a
// multi-round conversation would pay a full model unload/reload cycle between every round for no reason, and was
// the dominant, confirmed cause of this row's own extreme live-walk timings. `acquire()` has NO self-reacquire
// guard — a task calling it while it already holds the lease (`s.lane!.holds(task.id)`) would queue behind itself
// and deadlock, since nothing ever sets `holder` back to null to let the queue drain. So BOTH sides changed
// together: skip `acquire()` when already held, and skip `release()` while a real conversation is still mid-way
// (`turn.kind === "continue"`) — the lease is acquired once per unit, held for the unit's own whole conversation,
// and released exactly once, when it is actually done or errors. The scripted path is completely untouched: it
// never holds a role's checkpoint shape, so `holds()` is never true for it, and its per-step acquire/release stays
// exactly as r13 built it.
//
// r16 T025: a generation that exceeds its tier's timeout rejects `runTurn`'s promise with `GenerationTimeoutError`
// (research R6) — `run.signal.aborted` is still false for this (it is a SEPARATE signal from the factory's own close
// signal), so the existing `catch` block below already takes the right path with no special case: the lane is
// released (held && !aborted) and the error propagates uncaught, which is exactly how the pinned library turns an
// uncaught phase error into the task's own `unit.failed` outcome (unit-events.ts) — never a gate, never a clock
// (constitution V, FR-008): only this ONE step fails, and the gate it belonged to is left exactly as any other
// failed step leaves it, waiting for a person.
import { resolve } from "node:path";
import { appendEvent } from "../record/append.ts";
import { appendUnitEvent } from "../record/unit-events.ts";
import { correlationOfTask } from "../record/runs.ts";
import { readConcepts } from "../concept/documents.ts";
import { pagesOf, sourceOf } from "../concept/pin.ts";
import { decisionForCall, waitForDecision } from "./risky-slots.ts";
import { courseFor } from "./course.ts";
import { judgeRole, popSteer, wordsRead } from "./steer.ts";
import { stopAsked, stoppable, stoppedBy } from "./stop-unit.ts";
import { AT_LIMIT, purseFor, spendOf, untilRaised } from "../spend.ts";
import { WRITING_TOOLS } from "#contracts/tools.ts";
import { isPathOutsideTerritory } from "./territory.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind } from "../store.ts";
import { plain } from "../canonical.ts";
import type { ArtifactRef, RiskyDecisionDocData, TurnResult, UnitCheckpoint, UnitResult } from "../types.ts";
import type { UnitSpec } from "./validate.ts";

export function unitKind(s: Services): TaskKind<UnitSpec, UnitCheckpoint, UnitResult> {
  return defineKilnTask<UnitSpec, UnitCheckpoint, UnitResult>({
    name: "kiln.unit",
    version: 1,
    initial: () => ({ phase: "work", done: 0, results: [] }),
    phases: {
      work: async (task, run) => {
        const { label, steps, stepMs, needsLane, model, hold, role, workspace, inputs, roleVersion, territory, writesOnly, background, asked, feature, review, told, atLimit } = task.input;
        const i = task.checkpoint.done;
        if (task.checkpoint.started !== true) {
          // r15: the unit's first step is recorded in its own commit (the event and the flag together), before any work: a kill re-enters here and finds the flag or the event, never one without the other
          // r17 T051: `roleVersion` (null for a scripted unit, or a role-bound one created with no resolved
          // version at all — see validate.ts's own UnitSpec.roleVersion comment) is this step's `unit.started`
          // commit's only new field, read from this unit's OWN input, never re-derived.
          await run.commit(async (tx) => {
            await appendUnitEvent(tx, s, "unit.started", { unit: task.id, label, owner: (await tx.task(task.id))?.owner ?? null, actor: `task:${task.id}`, cause: `task:${task.id}`, roleVersion: role ? (roleVersion ?? null) : null });
            return { status: "running", checkpoint: { ...task.checkpoint, started: true } };
          });
          return;
        }
        await s.hooks.at("unit.step-begin");
        const note = role && feature !== undefined ? courseFor(s, { feature, unit: task.id, label, role, model, judge: judgeRole(s, role) }) : undefined; // r69
        const alreadyHeld = needsLane === true && s.lane!.holds?.(task.id) === true;
        // r69: a person can stop a step with a role at any moment. `signal` ends then, or when the factory closes; `by` tells the two apart
        const stop = role ? stoppable(s, task.id, run.signal) : null, signal = stop?.signal ?? run.signal;
        const stopped = async (by: string, held: boolean): Promise<void> => {
          if (held) await s.lane!.release(task.id);
          await run.commit(async (tx) => { await appendUnitEvent(tx, s, "unit.aborted", { unit: task.id, label, owner: (await tx.task(task.id))?.owner ?? null, actor: `task:${task.id}`, cause: `task:${task.id}` }); return { status: "terminal", outcome: { status: "aborted", reason: stoppedBy(by) } }; });
          note?.({ k: "end", how: "stopped", by });
        };
        const asked_ = role ? await stopAsked(s, task.id) : null; if (asked_) { stop!.done(); return stopped(asked_, alreadyHeld); }
        try {
        if (needsLane && !alreadyHeld) {
          // the generation (scripted or, with a role, real) runs only while the unit holds the lane; a lease the previous process left behind was released at start, so a redone step simply asks again.
          // A real role's unit may already hold the lease from a prior round (we no longer release between rounds, below) — asking again would queue behind itself and deadlock, since nothing would ever
          // free the lane to grant its own repeated request.
          note?.({ k: "wait", for: "model" });
          try {
            await s.lane!.acquire(task.id, { model, hold, signal, cause: `task:${task.id}/step:${i}` });
          } catch (e) {
            if (run.signal.aborted) return; // the factory is closing while this step waited: nothing is committed
            const by = stop?.by(); if (by) return stopped(by, false);
            throw e;
          }
        }
        let held = needsLane === true;
        try {
          let releaseNow = true;
          if (role) {
            // the real generation and any tool calls it makes — all of it, this row's own scope (T018/T019): a
            // kill mid-generation redoing this whole call is exactly the gap US2 (T023-T027) closes next
            // r21 (HITL-1/HITL-2, research.md R4/R5): `steerNext`/`decisionFor` are durable reads `workers`
            // cannot make itself (it cannot import durable) — injected here, the SAME shape `probe`/`complete`
            // already use. A loop, not a single call: `"awaiting-approval"` pauses (never executing the call
            // blind), waits in-memory for a delivered decision, then re-asks with the SAME checkpoint, which
            // `runTurn`'s own branch 0 resolves without ever re-proposing a fresh call.
            let checkpoint = task.checkpoint;
            let turn: TurnResult;
            // r63 (FR-050): only a feature with a limit of its own has a purse
            const purse = feature !== undefined && (await spendOf(s, feature)) ? purseFor(s, feature, task.id, atLimit === "end") : undefined;
            const judges = judgeRole(s, role);
            for (;;) {
              try { turn = await s.workers!.runTurn({
                unit: task.id, role, model: model!, workspace: workspace!,
                inputs: (inputs ?? []).map((ref): ArtifactRef => ({ ref })),
                checkpoint, signal,
                // r69 (R8): a word is noted with the reply that took it, and stands at its place in every later request of this step. It used to be told once and be gone with the next reply
                words: await wordsRead(s, task.id),
                steerNext: async (reply) => { const w = await popSteer(s, task.id, reply); if (w) note?.({ k: "word", entry: w.entry, n: reply }); return w?.text; },
                ...(feature !== undefined && !feature.startsWith("look:") && !judges ? { tellsLeft: true } : {}),
                ...(purse ? { purse } : {}),
                ...(note ? { note } : {}),
                decisionFor: (callId) => decisionForCall(s, task.id, callId),
                // r31 (BROWN-3, research.md R1): the SAME per-call closure-injection shape as `decisionFor`
                // above — `territory` was threaded in once, at unit-creation time (`walk/walk.ts`), never read
                // live here.
                isOutsideTerritory: (toolName, args) => WRITING_TOOLS.includes(toolName) && isPathOutsideTerritory(territory, String((args as { path?: unknown }).path ?? "")),
                ...(writesOnly && territory ? { writesOnly: territory } : {}),
                // r39 (TEAM-4, research.md R2): a THIRD per-call trigger, this one reaching the live `s.team`
                // port (never a plain pre-threaded value like `territory` above, since a claim can be made or
                // released by another workshop at any time) — absent `s.team` (no team space joined) means
                // never blocked, the SAME "absent degrades to never acting" discipline every other optional
                // port here documents.
                isBlockedByClaim: async (toolName, args) => {
                  if (!WRITING_TOOLS.includes(toolName) || !s.team) return false;
                  const path = String((args as { path?: unknown }).path ?? "");
                  const overlap = await s.team.overlapFor([path]);
                  return overlap.some((o) => o.blocking);
                },
                // r33 (T032, data-model.md §7/§8): `s.factoryId` is already populated unconditionally
                // (services.ts) — forwarded here so `checkEgress`'s own factory lookup and
                // `model.request-settled`'s own durable-spend scoping are both reachable from a real running
                // factory, not only from a test harness that sets it by hand. Found missing while building
                // this row's own US5: `factoryId` was added to `workers`'s own `TurnInput` in US4 but never
                // actually forwarded from here.
                factoryId: s.factoryId,
                row: feature ?? role,
                ...(asked ? { asked } : {}),
                ...(told !== undefined && !review ? { brief: told } : {}),
                ...(review ? { brief: told === undefined ? review.text : `${told}\n\n${review.text}`, judgeContextAllowlist: new Set(review.files.map((f) => resolve(workspace!, f))) } : {}),
                // r60 T007: the words behind the pinned versions, read from the knowledge base for this request alone
                ...(background && s.concepts ? { background: async (maxChars: number, elsewhere: boolean) => s.concepts!.background({ pages: pagesOf(background.versions, await readConcepts((name, key) => s.store.snapshot(name, key), sourceOf(background))), requirements: background.requirements }, maxChars, elsewhere) } : {}),
              }); } catch (e) {
                if (stop!.by() || !purse?.refusedNow()) throw e;
                if (atLimit === "end") throw new Error(AT_LIMIT);
                // the limit: nothing was sent and nothing is lost. The step gives the lane back, waits for a person, and asks again with the same checkpoint
                if (held) { await s.lane!.release(task.id); held = false; }
                note?.({ k: "wait", for: "money" });
                await untilRaised(s, feature!, signal);
                if (run.signal.aborted) return;
                if (stop!.by()) return stopped(stop!.by()!, false);
                if (needsLane) { await s.lane!.acquire(task.id, { model, hold, signal, cause: `task:${task.id}/step:${i}/limit-raised` }); held = true; }
                continue;
              }
              if (run.signal.aborted) return; // the factory is closing: nothing is committed
              if (stop!.by()) return stopped(stop!.by()!, held);
              if (turn.kind !== "awaiting-approval") break;
              const freshPause = checkpoint.awaitingDecision === undefined; // false only on a restart resuming the SAME still-waiting call
              checkpoint = turn.checkpoint;
              if (freshPause) {
                await run.commit(async (tx) => {
                  const correlation = await correlationOfTask(tx, (await tx.task(task.id))?.owner ?? null);
                  await appendEvent(tx, { type: "tool-approval.requested", subject: `unit:${task.id}`, at: s.now(), actor: `task:${task.id}`, cause: `task:${task.id}`, correlation, data: { unit: task.id, tool: turn.call.name, callId: turn.call.id } });
                  const path = turn.call.arguments.path; if (feature !== undefined && typeof path === "string" && isPathOutsideTerritory(territory, path)) { const d = await tx.doc<RiskyDecisionDocData>("kiln.risky-decision", String(task.id), {}); d.outside = [...plain(d.outside ?? []), { callId: turn.call.id, path }]; } // r63: with a person's yes the file belongs to the commit of the task
                  return { status: "running", checkpoint };
                });
              }
              // a gate never holds the lane while it waits on a person; the same discipline applies here —
              // this could be a long wait, and the model is not running during it.
              if (held) {
                await s.lane!.release(task.id);
                held = false;
              }
              note?.({ k: "wait", for: "person" });
              await waitForDecision(s, task.id, turn.call.id, signal);
              if (run.signal.aborted) return;
              if (stop!.by()) return stopped(stop!.by()!, false);
              if (needsLane) {
                await s.lane!.acquire(task.id, { model, hold, signal, cause: `task:${task.id}/step:${i}/risky-resume` });
                held = true;
              }
            }
            await s.hooks.at("unit.step-after-work"); // the work is done and NOT yet recorded: a kill here redoes it
            if (turn.kind === "done" && turn.result.outOfRounds !== undefined) throw new Error(`it had not finished after ${turn.result.outOfRounds} replies`); // r63 (R16): it used to count as done
            if (turn.kind === "done") await s.hooks.at("unit.pre-result-commit"); // r16 T026: the generation is finished, its result not yet committed
            await run.commit(async (tx) => {
              if (turn.kind === "continue") return { status: "running", checkpoint: turn.checkpoint };
              const { verdict, findings } = turn.result; // r36: only their number goes into the record; null is a list that could not be read
              await appendUnitEvent(tx, s, "unit.settled", { unit: task.id, label, owner: (await tx.task(task.id))?.owner ?? null, actor: `task:${task.id}`, cause: `task:${task.id}`, ended: { role, ...(model ? { model } : {}), ...(verdict ? { verdict } : {}), ...(findings ? { findings: findings.length } : {}) } });
              return { status: "terminal", outcome: { status: "completed", result: turn.result } };
            });
            if (turn.kind === "done" && note) { if (judges) note({ k: "decided", verdict: turn.result.verdict ?? null }); note({ k: "end", how: "done" }); }
            if (turn.kind === "continue") {
              await s.hooks.at("unit.tool-call-committed"); // r16 T026: this one tool call's result just committed, before the model's next turn
              releaseNow = false; // hold the lease for the next round of this SAME unit's conversation — see the file header
            }
          } else {
            // the scripted work of step i — pure in its inputs, so redoing it after a kill gives the same answer
            if (stepMs) await new Promise<void>((resolve) => {
              const t = setTimeout(resolve, stepMs);
              run.signal.addEventListener("abort", () => { clearTimeout(t); resolve(); }, { once: true });
            });
            if (run.signal.aborted) return; // the factory is closing: nothing is committed
            await s.hooks.at("unit.step-after-work"); // the work is done and NOT yet recorded: a kill here redoes it
            const results = [...task.checkpoint.results, `${label}:${i}`];
            await run.commit(async (tx) => {
              if (i + 1 < steps) return { status: "running", checkpoint: { phase: "work", done: i + 1, results, started: true } };
              await appendUnitEvent(tx, s, "unit.settled", { unit: task.id, label, owner: (await tx.task(task.id))?.owner ?? null, actor: `task:${task.id}`, cause: `task:${task.id}` });
              return { status: "terminal", outcome: { status: "completed", result: { label, results } } };
            });
          }
          await s.hooks.at("unit.step-committed");
          if (held && releaseNow) {
            await s.lane!.release(task.id);
            held = false;
          }
        } catch (e) {
          const by = stop?.by(); if (by) return await stopped(by, held);
          // a step that fails while it holds the lane gives it back: otherwise the lease would stay recorded for a task that is no longer running, and every later step would wait for it
          if (held && !run.signal.aborted) await s.lane!.release(task.id).catch(() => {});
          if (!run.signal.aborted) note?.({ k: "end", how: "failed", why: (e as Error).message.slice(0, 500) });
          throw e;
        }
        } finally { stop?.done(); }
      },
    },
    abort: async (task, run) => {
      await run.commit(async (tx) => {
        await appendUnitEvent(tx, s, "unit.aborted", { unit: task.id, label: task.input.label, owner: (await tx.task(task.id))?.owner ?? null, actor: `task:${task.id}`, cause: `task:${task.id}` });
        return { status: "terminal", outcome: { status: "aborted" } };
      });
    },
  });
}
