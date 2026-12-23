// The `kiln.baseline-refresh` task (r31, BROWN-2, research.md R2): created in the SAME commit as gate0's own
// `approve` settling (`walk/walk.ts`'s `admission()`, `kind === "approve"` branch) — the SAME "create a task in
// the SAME commit that decides it is needed" pattern `kiln.archive` already follows for a walk's own end. Never
// in `CREATABLE` (`tasks/index.ts`) — like `kiln.archive`, this task is never created from outside, only as a
// side effect of an existing commit. Lives in `durable` (not `scan`, unlike `kiln.scan`): its own execution
// (shelling out, 3 runs per command) needs no `scan` import — only the test-command INVENTORY does, and that
// crosses the boundary through the injected `Services.baseline` port (`types.ts`'s `BaselineApi`), the same
// port-inversion `decisionFor`/`workers`/`health`/`team` already use.
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind } from "../store.ts";
import type { BaselineDocData } from "../types.ts";
import { runBaseline } from "./baseline.ts";

export interface BaselineRefreshInput {
  feature: string;
}
type BaselineRefreshCheckpoint = { phase: "run" };

export function baselineRefreshKind(s: Services): TaskKind<BaselineRefreshInput, BaselineRefreshCheckpoint, { refreshed: boolean }> {
  return defineKilnTask<BaselineRefreshInput, BaselineRefreshCheckpoint, { refreshed: boolean }>({
    name: "kiln.baseline-refresh",
    version: 1,
    initial: () => ({ phase: "run" }),
    phases: {
      run: async (task, run) => {
        const { feature } = task.input;
        try {
          if (!s.baseline) {
            // absent port: never acting, the same discipline every other optional Services port documents for itself
            await run.commit(() => ({ status: "terminal", outcome: { status: "completed", result: { refreshed: false } } }));
            return;
          }
          const inv = await s.baseline.inventory();
          const result = await runBaseline(inv.repoPath, inv);
          await run.commit(async (tx) => {
            const doc = await tx.doc<BaselineDocData>("kiln.baseline", "baseline", {});
            doc.commit = result.commit;
            doc.refreshedAt = s.now();
            doc.tests = result.tests;
            doc.buildWarnings = result.buildWarnings;
            doc.lintFindings = result.lintFindings;
            doc.untestedAreas = result.untestedAreas;
            const testsPassing = result.tests.filter((t) => t.status === "passing").length;
            const testsFailing = result.tests.filter((t) => t.status === "failing").length;
            const testsFlaky = result.tests.filter((t) => t.status === "flaky").length;
            const testsTimedOut = result.tests.filter((t) => t.status === "timed-out").length;
            await appendEvent(tx, {
              type: "baseline.refreshed",
              subject: "factory",
              at: s.now(),
              actor: "system",
              cause: `baseline-refresh:${feature}`,
              data: { commit: result.commit, testsPassing, testsFailing, testsFlaky, ...(testsTimedOut > 0 ? { testsTimedOut } : {}) },
            });
            return { status: "terminal", outcome: { status: "completed", result: { refreshed: true } } };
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
