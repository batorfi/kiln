// `server/src/rebase-port.ts` (r31, BROWN-8, research.md R4): the REAL `RebaseApi`
// (`durable/src/types.ts`'s own port), built from `packages/workshop`'s own worktree registry and
// `rebase.ts` — the SAME "server is allowed to import both durable and workshop" seam
// `pull-request-port.ts` already uses.
import type { RebaseApi } from "#durable/types.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { rebaseAt } from "#workshop/rebase.ts";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
import { join } from "node:path";

const run = promisify(execFile);

/** The repository's own current base tip — `origin/HEAD`'s target when a real remote is configured (kept in
 * sync by whichever remote this worktree's own repo points at), else the local `main`/`master`, whichever
 * exists; a worktree with neither is a setup error this port surfaces as a thrown rejection, not a silent
 * no-op (unlike an absent remote, which `hasRealRemote`-gated code elsewhere treats as ordinary). */
async function baseRefOf(worktreeDir: string): Promise<string> {
  try {
    const out = (await run("git", ["symbolic-ref", "refs/remotes/origin/HEAD"], { cwd: worktreeDir })).stdout.trim();
    if (out) return out.replace(/^refs\/remotes\//, "");
  } catch {
    // no real remote, or no origin/HEAD recorded — fall through to a local branch guess
  }
  for (const candidate of ["main", "master"]) {
    try {
      await run("git", ["rev-parse", "--verify", candidate], { cwd: worktreeDir });
      return candidate;
    } catch {
      // try the next candidate
    }
  }
  throw new Error(`${worktreeDir} has neither origin/HEAD nor a local main/master to rebase onto`);
}

export function makeRealRebasePort(hostDir: string, factoryId: string): RebaseApi {
  return {
    async rebase(_feature, _point) {
      const store = new WorkshopStore(join(hostDir, "workshop"));
      try {
        const worktree = store.getWorktree(factoryId);
        if (!worktree || worktree.removedAt !== null) return { outcome: "clean" };
        const baseRef = await baseRefOf(worktree.path);
        return await rebaseAt(worktree.path, baseRef);
      } finally {
        store.close();
      }
    },
    async head() {
      const store = new WorkshopStore(join(hostDir, "workshop"));
      try {
        const worktree = store.getWorktree(factoryId);
        if (!worktree || worktree.removedAt !== null) return null;
        // The rebase of an opened Merge gate may still run: until it has ended, HEAD is somewhere on the way.
        const underWay = (await Promise.all(["rebase-merge", "rebase-apply"].map((x) => run("git", ["rev-parse", "--path-format=absolute", "--git-path", x], { cwd: worktree.path })))).map((x) => x.stdout.trim());
        for (let i = 0; underWay.some((x) => existsSync(x)); i++) { if (i === 50) return null; await new Promise((r) => setTimeout(r, 100)); }
        const at = async (ref: string): Promise<string> => (await run("git", ["rev-parse", "--verify", `${ref}^{commit}`], { cwd: worktree.path })).stdout.trim();
        return { head: await at("HEAD"), base: await baseRefOf(worktree.path).then(at).catch(() => null) };
      } catch {
        return null; // it is said where the comparison is listed; a gate does not fail for it
      } finally {
        store.close();
      }
    },
  };
}
