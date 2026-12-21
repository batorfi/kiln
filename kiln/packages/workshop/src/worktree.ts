// r25 (WORK-6, data-model.md §1.2): one KILN-managed worktree per factory — created once, when the factory
// registers, removed only when the factory retires. The SAME `execFile`("git", …)` seam `knowledge/src/vault.ts`
// already uses for its own git operations (no new npm dependency: `git` is already a hard prerequisite). Scope
// note (an honest, deliberate narrowing — see research.md's own finding entry): WORK-6 also names a
// branch-PER-FEATURE lifecycle ("cut at admission", removed after merge or tagged abandoned) — that half ties
// into the existing feature-admission path (`durable`'s own walk/admission code), a separate, deeper
// integration than this row's own worktree-per-factory piece; left for a later pass rather than built partway.
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { promisify } from "node:util";
import { appendEvent } from "#durable/record/simple-log.ts";
import { join } from "node:path";
import type { WorktreeRecord, WorkshopStore } from "./store.ts";

const run = promisify(execFile);

export class WorktreeGitError extends Error {
  override name = "WorktreeGitError";
}

async function git(repoRoot: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run("git", args, { cwd: repoRoot });
    return stdout;
  } catch (e) {
    throw new WorktreeGitError(`git ${args.join(" ")} failed in ${repoRoot}: ${(e as Error).message}`);
  }
}

/** Adds a new worktree at `path` for `factoryId` (a fresh branch, named after the factory itself — the
 * per-FEATURE branch WORK-6 also names is this row's own deferred half, see this file's header) and records
 * it, committing `workshop.worktree-created`.
 *
 * Found during implementation (r28, US "Polish," FR-002/SC-005): idempotent for a RESUMED call at the same
 * `factoryId`/`path` — a `kiln init` killed partway through its own first-factory step, then rerun, would
 * otherwise hit `git worktree add`'s own "already exists" failure outright, with no way to ever complete
 * that step again. When the store already records this exact worktree AND the directory is still really
 * there, this returns the existing record without touching git or re-emitting the event a second time
 * (`workshop.worktree-created` is a plain JSONL append, never deduplicated the way the SQLite-backed store's
 * own `INSERT OR REPLACE` already is) — a genuinely different path/factoryId still goes through `git
 * worktree add` exactly as before; this never papers over a REAL conflict. */
export async function createFactoryWorktree(repoRoot: string, hostDir: string, store: WorkshopStore, factoryId: string, path: string, now: () => number = Date.now): Promise<WorktreeRecord> {
  const existing = store.getWorktree(factoryId);
  if (existing && existing.path === path && existing.removedAt === null && existsSync(path)) return existing;
  await git(repoRoot, ["worktree", "add", "-b", `kiln/${factoryId}`, path]);
  const record = store.createWorktree(factoryId, path, now());
  appendEvent(join(hostDir, "events.jsonl"), { type: "workshop.worktree-created", subject: `factory:${factoryId}`, actor: "system", data: { factoryId, path } }, now);
  return record;
}

/** Removes `factoryId`'s own worktree (only ever called on retirement — WORK-6: "the factory removes its
 * worktree only when retired") and commits `workshop.worktree-removed`. A no-op, never an error, when the
 * factory never had one. */
export async function removeFactoryWorktree(repoRoot: string, hostDir: string, store: WorkshopStore, factoryId: string, now: () => number = Date.now): Promise<void> {
  const existing = store.getWorktree(factoryId);
  if (!existing || existing.removedAt !== null) return;
  await git(repoRoot, ["worktree", "remove", "--force", existing.path]);
  store.removeWorktree(factoryId, now());
  appendEvent(join(hostDir, "events.jsonl"), { type: "workshop.worktree-removed", subject: `factory:${factoryId}`, actor: "system", data: { factoryId, path: existing.path } }, now);
}

/** Health's own orphan check (WORK-6: "Health flags orphans"): a worktree this store still has as live, but
 * whose factory is no longer active — a factory retired without its worktree being cleaned up by the SAME
 * path `removeFactoryWorktree` always uses. */
export function orphanedWorktrees(store: WorkshopStore): WorktreeRecord[] {
  const retired = new Set(store.listFactories().filter((f) => f.status === "retired").map((f) => f.factoryId));
  return store.listWorktrees().filter((w) => w.removedAt === null && retired.has(w.factoryId));
}
