// The `kiln.rebase` task (r31, BROWN-8, research.md R4): created at the two defined points — before the
// Implementation gate, before the Merge gate opens its own pull request — the SAME "a task created alongside
// the decision that needs it" pattern `kiln.archive`/`kiln.baseline-refresh`/`kiln.pull-request-open` already
// follow. Lives in `durable` (not `workshop`, which actually runs the `git rebase`): its own body is just
// "call the injected port, commit the result" — no `workshop` import needed here, the SAME port-inversion
// `BaselineApi`/`PullRequestApi` already use.
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind } from "../store.ts";

export interface RebaseInput {
  feature: string;
  point: "pre-implementation" | "pre-pull-request";
}
type RebaseCheckpoint = { phase: "run" };

export function rebaseKind(s: Services): TaskKind<RebaseInput, RebaseCheckpoint, { outcome: string }> {
  return defineKilnTask<RebaseInput, RebaseCheckpoint, { outcome: string }>({
    name: "kiln.rebase",
    version: 1,
    initial: () => ({ phase: "run" }),
    phases: {
      run: async (task, run) => {
        const { feature, point } = task.input;
        try {
          if (!s.rebase) {
            await run.commit(() => ({ status: "terminal", outcome: { status: "completed", result: { outcome: "skipped-no-port" } } }));
            return;
          }
          const result = await s.rebase.rebase(feature, point);
          await run.commit(async (tx) => {
            const drifted = result.outcome === "drifted" ? result.drifted : result.outcome === "conflict" ? result.conflicted : [];
            await appendEvent(tx, { type: "rebase.completed", subject: feature, at: s.now(), actor: "system", cause: `rebase:${feature}:${point}`, data: { point, outcome: result.outcome, drifted } });
            return { status: "terminal", outcome: { status: "completed", result: { outcome: result.outcome } } };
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
