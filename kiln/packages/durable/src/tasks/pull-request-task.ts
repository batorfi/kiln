// The `kiln.pull-request-open` task (r31, BROWN-5, research.md R3): created in the SAME commit as the Merge
// gate's own `approve` settling (`walk/walk.ts`'s `decide()`, when `gate === "9-pr"`) — the SAME "a task
// created alongside the decision that needs it" pattern `kiln.archive`/`kiln.baseline-refresh` already follow.
// Lives in `durable` (not `workshop`, which actually implements the `gh pr create` call): its own body is just
// "call the injected port, commit the result" — no `workshop` import needed here at all, the SAME
// port-inversion `BaselineApi` already uses.
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind } from "../store.ts";
import type { PullRequestDocData } from "../types.ts";

export interface PullRequestOpenInput {
  feature: string;
}
type PullRequestOpenCheckpoint = { phase: "run" };

export function pullRequestOpenKind(s: Services): TaskKind<PullRequestOpenInput, PullRequestOpenCheckpoint, { opened: boolean }> {
  return defineKilnTask<PullRequestOpenInput, PullRequestOpenCheckpoint, { opened: boolean }>({
    name: "kiln.pull-request-open",
    version: 1,
    initial: () => ({ phase: "run" }),
    phases: {
      run: async (task, run) => {
        const { feature } = task.input;
        try {
          if (!s.pullRequest) {
            await run.commit(() => ({ status: "terminal", outcome: { status: "completed", result: { opened: false } } }));
            return;
          }
          const result = await s.pullRequest.open(feature);
          await run.commit(async (tx) => {
            if (result.status === "opened") {
              // R5: the real URL goes in the doc, never in the event's own data (a forbidden remote/endpoint key).
              const doc = await tx.doc<PullRequestDocData>("kiln.pull-request", feature, {});
              doc.url = result.url;
              doc.openedAt = s.now();
              await appendEvent(tx, { type: "pull-request.opened", subject: feature, at: s.now(), actor: "system", cause: `pull-request-open:${feature}`, data: { rowId: feature, recordRef: feature } });
            }
            // "no-remote" and "failed" commit nothing of their own — "no-remote" is the ordinary, non-error
            // direct-commit case (2026-12-22 clarification); "failed" is surfaced to a person through the
            // Merge gate's own brief reading this task's outcome, never a silent swallow.
            return { status: "terminal", outcome: { status: "completed", result: { opened: result.status === "opened" } } };
          });
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          await run.commit(() => ({ status: "terminal", outcome: { status: "failed", message } }));
        }
      },
    },
    abort: async (_task, run) => {
      await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } }));
    },
  });
}
