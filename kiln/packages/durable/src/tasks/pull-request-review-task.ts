// The `kiln.pull-request-review` task (r39, TEAM-6, research.md R7): created unconditionally alongside
// `kiln.pull-request-open` in the SAME commit as the Merge gate's own `approve` settling (`walk/walk.ts`'s
// `consume()`) — never gated on team-space data INSIDE that commit (a local file read, but still I/O this
// codebase's own commit-time discipline keeps out of a `store.commit` callback). The gating happens here,
// in the task's own `run` phase, which already runs outside any transaction: nothing to mirror (no team space,
// no open pull request yet, or no `required-review` request signed through KILN) commits no event at all —
// the SAME "ordinary, non-error, no second mechanism" shape `pull-request-task.ts`'s own `"no-remote"` case
// follows.
import { appendEvent } from "../record/append.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type TaskKind } from "../store.ts";
import type { PullRequestDocData } from "../types.ts";

export interface PullRequestReviewInput {
  feature: string;
}
type PullRequestReviewCheckpoint = { phase: "run" };

export function pullRequestReviewKind(s: Services): TaskKind<PullRequestReviewInput, PullRequestReviewCheckpoint, { posted: boolean }> {
  return defineKilnTask<PullRequestReviewInput, PullRequestReviewCheckpoint, { posted: boolean }>({
    name: "kiln.pull-request-review",
    version: 1,
    initial: () => ({ phase: "run" }),
    phases: {
      run: async (task, run) => {
        const { feature } = task.input;
        try {
          if (!s.pullRequest || !s.team) {
            await run.commit(() => ({ status: "terminal", outcome: { status: "completed", result: { posted: false } } }));
            return;
          }
          const pr = await s.store.snapshot<PullRequestDocData>("kiln.pull-request", feature);
          const requests = pr?.url ? await s.team.requestsFor(feature) : null;
          const approved = requests?.find((r) => r.kind === "required-review" && !r.revoked && r.decision === "approve");
          if (!pr?.url || !approved) {
            await run.commit(() => ({ status: "terminal", outcome: { status: "completed", result: { posted: false } } }));
            return;
          }
          const result = await s.pullRequest.postReview(feature, pr.url, { by: approved.to, decision: "approve" });
          await run.commit(async (tx) => {
            await appendEvent(tx, { type: "pull-request.review-posted", subject: feature, at: s.now(), actor: "system", cause: `pull-request-review:${feature}`, data: { rowId: feature, posted: result.status === "posted", ...(result.status === "failed" ? { failureReason: result.failureReason } : {}) } });
            return { status: "terminal", outcome: { status: "completed", result: { posted: result.status === "posted" } } };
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
