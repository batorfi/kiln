// `record/src/config/diff-facts.ts` (r26 T011, research.md R4): the real, deterministic `DiffFacts` behind
// an added gate's own `applies_when` — a real `git diff --name-status` against a feature's own base ref, read
// with the SAME `execFile("git", …)` seam `workshop/src/worktree.ts` and `knowledge/src/vault.ts` already use.
// NOT in `contracts`: `contracts` does no I/O (`kiln check boundaries`'s own `boundary-contracts-io` rule) — a
// real git diff needs both `node:child_process` and the worktree's filesystem, so the computation lives here;
// only the `DiffFacts` SHAPE itself (data, no I/O) stays in `contracts/src/flow/types.ts`.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { extname } from "node:path";
import type { DiffFacts } from "#contracts/flow/types.ts";

const run = promisify(execFile);

const DEPENDENCY_MANIFESTS = new Set(["package.json", "pyproject.toml", "Cargo.toml", "go.mod"]);
const LOCKFILES = new Set(["package-lock.json", "pnpm-lock.yaml", "yarn.lock", "Cargo.lock", "go.sum"]);

export class DiffFactsError extends Error {
  override name = "DiffFactsError";
}

/** Computes `DiffFacts` for the diff between `baseRef` and the worktree's current state, in `worktreeDir`. */
export async function diffFactsOf(baseRef: string, worktreeDir: string): Promise<DiffFacts> {
  const nameStatus = await gitOutput(worktreeDir, ["diff", "--name-status", baseRef]);
  const paths = nameStatus
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => l.split("\t").pop()!.trim());

  const numstat = await gitOutput(worktreeDir, ["diff", "--numstat", baseRef]);
  let changedLines = 0;
  for (const line of numstat.split("\n")) {
    if (line.trim() === "") continue;
    const [added, removed] = line.split("\t");
    changedLines += (Number(added) || 0) + (Number(removed) || 0);
  }

  const basenames = paths.map((p) => p.split("/").pop()!);
  const fileTypesChanged = [...new Set(paths.map((p) => extname(p)).filter((e) => e !== ""))];

  return {
    dependencyChanged: basenames.some((b) => DEPENDENCY_MANIFESTS.has(b)),
    lockfileChanged: basenames.some((b) => LOCKFILES.has(b)),
    fileTypesChanged,
    changedLines,
  };
}

async function gitOutput(cwd: string, args: string[]): Promise<string> {
  try {
    const { stdout } = await run("git", args, { cwd });
    return stdout;
  } catch (e) {
    throw new DiffFactsError(`git ${args.join(" ")} failed in ${cwd}: ${(e as Error).message}`);
  }
}
