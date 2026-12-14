// r25 (WORK-6's own "overlap between factories detected and surfaced"): pairwise-compares every active
// factory's own changed-file set (its worktree branch, diffed against `main`) against every other's, and
// records a `workshop.overlap-detected` signal wherever two factories touch the same file. Scope note (see
// `worktree.ts`'s own header): since this pass builds a branch PER FACTORY, not yet per feature, the
// "feature" label each signal carries is that factory's own branch name — a placeholder until the deferred
// per-feature-branch half of WORK-6 exists; `OverlapSignal.featureA/B.feature` will then carry the real
// feature id instead.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import type { OverlapSignal, WorkshopStore } from "./store.ts";

const run = promisify(execFile);

async function changedFiles(repoRoot: string, branch: string, base = "main"): Promise<string[]> {
  try {
    const { stdout } = await run("git", ["diff", "--name-only", `${base}...${branch}`], { cwd: repoRoot });
    return stdout.split("\n").filter((l) => l.trim() !== "");
  } catch {
    return []; // the branch has no commits of its own yet (or no longer exists) — nothing to compare
  }
}

export async function detectOverlaps(repoRoot: string, hostDir: string, store: WorkshopStore, now: () => number = Date.now): Promise<OverlapSignal[]> {
  const active = store.listFactories().filter((f) => f.status === "active");
  const byFactory = new Map<string, string[]>();
  for (const f of active) {
    const worktree = store.getWorktree(f.factoryId);
    if (!worktree || worktree.removedAt !== null) continue;
    byFactory.set(f.factoryId, await changedFiles(repoRoot, `kiln/${f.factoryId}`));
  }

  const detected: OverlapSignal[] = [];
  const ids = [...byFactory.keys()];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const idA = ids[i]!;
      const idB = ids[j]!;
      const filesA = byFactory.get(idA)!;
      const filesB = new Set(byFactory.get(idB)!);
      const shared = filesA.filter((f) => filesB.has(f));
      if (shared.length === 0) continue;
      const featureA = { factoryId: idA, feature: `kiln/${idA}` };
      const featureB = { factoryId: idB, feature: `kiln/${idB}` };
      const signal = store.recordOverlap(featureA, featureB, shared, now());
      appendEvent(join(hostDir, "events.jsonl"), { type: "workshop.overlap-detected", subject: `overlap:${idA}:${idB}`, actor: "system", data: { featureA, featureB, files: shared } }, now);
      detected.push(signal);
    }
  }
  return detected;
}
