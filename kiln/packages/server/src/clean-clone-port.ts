// `server/src/clean-clone-port.ts` (r29, research.md R9): the REAL `CleanCloneApi` (`durable/src/types.ts`'s own
// port), built from `packages/workshop`'s worktree registry and `clean-clone.ts` — the SAME "server may import
// both durable and workshop" seam `rebase-port.ts` and `pull-request-port.ts` use. The build/test commands are
// discovered by the caller (`cli` may import `scan`; `server` may not) and handed in as `commandsOf`, which is
// given the CLONE's own path so the commands come from what is committed.
import type { CleanCloneApi } from "#durable/types.ts";
import { readSkeletonFile } from "#record/config/skeleton-file.ts";
import { cloneAndRun, headCommit } from "#workshop/clean-clone.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { join } from "node:path";

function worktreeOf(hostDir: string, factoryId: string): string | undefined {
  const store = new WorkshopStore(join(hostDir, "workshop"));
  try {
    const worktree = store.getWorktree(factoryId);
    return worktree && worktree.removedAt === null ? worktree.path : undefined;
  } finally {
    store.close();
  }
}

export function makeRealCleanClonePort(hostDir: string, factoryId: string, commandsOf: (repoPath: string) => Promise<{ build: string[]; test: string[] }>): CleanCloneApi {
  return {
    async head() {
      const path = worktreeOf(hostDir, factoryId);
      return path ? ((await headCommit(path)) ?? null) : null;
    },
    async run(_feature) {
      const worktreePath = worktreeOf(hostDir, factoryId);
      if (!worktreePath) return { commit: "none", steps: [{ name: "build", command: "(none)", ok: false, exitCode: 1, tail: "no worktree is registered for this factory" }] };
      return cloneAndRun(worktreePath, async (clone) => ({ ...(await commandsOf(clone)), thinPath: readSkeletonFile(clone)?.thinPath }));
    },
  };
}
