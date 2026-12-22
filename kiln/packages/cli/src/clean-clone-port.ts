// `cli/src/clean-clone-port.ts` (r29, research.md R9): composes `server`'s real `CleanCloneApi` with `scan`'s own
// build/test discovery — `cli` may import `scan`; `server` may not, so the command inventory is handed in.
// The commands are discovered INSIDE the clone, so they describe what is committed, not what the worktree holds.
import type { CleanCloneApi } from "#durable/types.ts";
import { makeRealCleanClonePort } from "#server/clean-clone-port.ts";
import { buildBuildAndTest } from "#scan/profile.ts";

export function makeCleanClonePort(hostDir: string, factoryId: string): CleanCloneApi {
  return makeRealCleanClonePort(hostDir, factoryId, async (repoPath) => {
    const { buildCommands, testCommands } = await buildBuildAndTest(repoPath);
    // `scan` reports `npm run build (tsc -p .)` — the parenthesised script body is for display, not for a shell.
    const runnable = (c: string) => c.replace(/\s+\(.*\)$/s, "");
    return { build: buildCommands.map(runnable), test: testCommands.map(runnable) };
  });
}
