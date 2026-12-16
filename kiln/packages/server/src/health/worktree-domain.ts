// r27 (research.md R10, WORK-6): the watcher's own bench/worktree domain tick — the FIRST caller of
// `workshop/src/worktree.ts`'s `orphanedWorktrees` (r25, UNCHANGED, written with zero callers until this row).
import { orphanedWorktrees } from "#workshop/worktree.ts";
import type { HealthCheck } from "./watcher.ts";

export const worktreeDomainCheck: HealthCheck = {
  domain: "bench",
  run: (store) =>
    orphanedWorktrees(store).map((w) => ({
      domain: "bench",
      conditionKey: "orphaned-worktree",
      subject: `factory:${w.factoryId}`,
      headline: `factory "${w.factoryId}"'s worktree was never cleaned up`,
      severity: "warning",
      whyItMatters: "an abandoned worktree keeps using disk and holds a checkout outside the record, after its own factory is already retired",
      evidence: { factoryId: w.factoryId, path: w.path, createdAt: w.createdAt },
      likelyCause: "the factory was retired without removing its own worktree first",
      suggestedAction: `remove the worktree at ${w.path}`,
      directorAction: null,
      clearsWhen: "the worktree is removed (workshop.worktree-removed)",
      brokenGuarantee: false,
    })),
};
