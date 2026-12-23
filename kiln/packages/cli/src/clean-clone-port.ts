// `cli/src/clean-clone-port.ts` (r29, research.md R9): composes `server`'s real `CleanCloneApi` with `scan`'s own
// build/test discovery — `cli` may import `scan`; `server` may not, so the command inventory is handed in.
// The commands are discovered INSIDE the clone, so they describe what is committed, not what the worktree holds.
import type { CleanCloneApi } from "#durable/types.ts";
import { makeRealCleanClonePort } from "#server/clean-clone-port.ts";
import { buildBuildAndTest, runnable } from "#scan/profile.ts";
import { onDisk } from "#scan/source.ts";

export function makeCleanClonePort(hostDir: string, factoryId: string): CleanCloneApi {
  return makeRealCleanClonePort(hostDir, factoryId, async (repoPath) => {
    const { buildCommands, testCommands } = await buildBuildAndTest(onDisk(repoPath));
    return { build: buildCommands.map(runnable), test: testCommands.map(runnable) };
  });
}
