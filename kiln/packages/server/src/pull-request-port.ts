// `server/src/pull-request-port.ts` (r31, BROWN-5, research.md R3): the REAL `PullRequestApi`
// (`durable/src/types.ts`'s own port), built from `packages/workshop`'s own worktree registry and
// `pull-request.ts` — `server` is allowed to import both `durable` and `workshop` (checks/boundaries.json),
// unlike `cli`, which reaches `workshop` only through `server`'s own re-exports (the SAME reason
// `feed-store.ts` already re-exports `WorkshopStore`). Injected into `openFactory({ pullRequest:
// makeRealPullRequestPort(hostDir, factoryId) })` wherever `kiln owner` actually starts.
import type { PullRequestApi } from "#durable/types.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { openPullRequest, teammateEdits } from "#workshop/pull-request.ts";
import { join } from "node:path";

const OWN_AUTHOR = "kiln";

export function makeRealPullRequestPort(hostDir: string, factoryId: string): PullRequestApi {
  return {
    async open(feature) {
      const store = new WorkshopStore(join(hostDir, "workshop"));
      try {
        const worktree = store.getWorktree(factoryId);
        if (!worktree || worktree.removedAt !== null) return { status: "failed", failureReason: "this factory has no active worktree registered" };
        return await openPullRequest(worktree.path, { title: `KILN: ${feature}`, body: `Opened by KILN's own Merge gate approve for feature "${feature}".` });
      } finally {
        store.close();
      }
    },
    async teammateEdits(_feature, prUrl) {
      const store = new WorkshopStore(join(hostDir, "workshop"));
      try {
        const worktree = store.getWorktree(factoryId);
        if (!worktree || worktree.removedAt !== null) return [];
        return await teammateEdits(worktree.path, prUrl, OWN_AUTHOR);
      } finally {
        store.close();
      }
    },
  };
}
