// `server/src/pull-request-port.ts` (r31, BROWN-5, research.md R3): the REAL `PullRequestApi`
// (`durable/src/types.ts`'s own port), built from `packages/workshop`'s own worktree registry and
// `pull-request.ts` — `server` is allowed to import both `durable` and `workshop` (checks/boundaries.json),
// unlike `cli`, which reaches `workshop` only through `server`'s own re-exports (the SAME reason
// `feed-store.ts` already re-exports `WorkshopStore`). Injected into `openFactory({ pullRequest:
// makeRealPullRequestPort(hostDir, factoryId) })` wherever `kiln owner` actually starts.
import type { PullRequestApi } from "#durable/types.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { spikeRefusal } from "#workshop/spike-guard.ts";
import { branchProtected, openPullRequest, postReview, queuePosition, requiredChecks, teammateEdits } from "#workshop/pull-request.ts";
import { join } from "node:path";

const OWN_AUTHOR = "kiln";

/** Every method here needs the SAME factory-owned worktree path; opened and closed fresh each call, the SAME
 * discipline `open`/`teammateEdits` already followed before the three r39 methods joined them. */
function withWorktree<T>(hostDir: string, factoryId: string, fallback: T, run: (worktreeDir: string) => Promise<T>): Promise<T> {
  const store = new WorkshopStore(join(hostDir, "workshop"));
  const worktree = store.getWorktree(factoryId);
  if (!worktree || worktree.removedAt !== null) {
    store.close();
    return Promise.resolve(fallback);
  }
  return run(worktree.path).finally(() => store.close());
}

export function makeRealPullRequestPort(hostDir: string, factoryId: string): PullRequestApi {
  return {
    async open(feature) {
      return withWorktree(hostDir, factoryId, { status: "failed", failureReason: "this factory has no active worktree registered" } as const, (dir) => openPullRequest(dir, { title: `KILN: ${feature}`, body: `Opened by KILN's own Merge gate approve for feature "${feature}".` }));
    },
    async spikeCode(_feature) {
      return withWorktree(hostDir, factoryId, null, (dir) => spikeRefusal(dir));
    },
    async teammateEdits(_feature, prUrl) {
      return withWorktree(hostDir, factoryId, [], (dir) => teammateEdits(dir, prUrl, OWN_AUTHOR));
    },
    async postReview(_feature, prUrl, _approval) {
      return withWorktree(hostDir, factoryId, { status: "failed", failureReason: "this factory has no active worktree registered" } as const, (dir) => postReview(dir, prUrl));
    },
    async requiredChecks(_feature, prUrl) {
      return withWorktree(hostDir, factoryId, [], (dir) => requiredChecks(dir, prUrl));
    },
    async queuePosition(_feature, prUrl) {
      return withWorktree(hostDir, factoryId, "no-queue" as const, (dir) => queuePosition(dir, prUrl));
    },
  };
}

/** r35 (FR-022): whether the server says that a branch is protected. Null: it cannot be asked. */
export const mainIsProtected = (repo: string, branch: string): Promise<boolean | null> => branchProtected(repo, branch);
