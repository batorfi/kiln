// `packages/workshop/src/clean-clone.ts` (r29, research.md R9, spec FR-023..FR-026): "nothing is accepted that only
// works in the factory's worktree." Clones the repository's COMMITTED history into a fresh temporary directory
// (so an uncommitted file, a stray build artefact or an installed global the worktree happens to have cannot make
// a build pass), runs the build, the tests and the skeleton's declared thin path in that clone, and always
// removes the clone. Shells to the system's own `git` binary against a LOCAL path only — no remote is ever
// contacted — the SAME precedent as `worktree.ts`/`rebase.ts` (checks/network-allowlist.json).
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const TAIL_BYTES = 2048;

export interface CleanCloneCommands {
  build: string[];
  test: string[];
  /** The skeleton's declared end-to-end command; absent means the skeleton declared none. */
  thinPath?: string;
}
export interface CleanCloneStepResult {
  name: "build" | "test" | "thin-path";
  command: string;
  ok: boolean;
  exitCode: number;
  tail: string;
}

const tail = (s: string): string => (s.length > TAIL_BYTES ? s.slice(s.length - TAIL_BYTES) : s);

export async function headCommit(repoPath: string): Promise<string | undefined> {
  try {
    return (await run("git", ["rev-parse", "HEAD"], { cwd: repoPath })).stdout.trim() || undefined;
  } catch {
    return undefined;
  }
}

async function runStep(name: CleanCloneStepResult["name"], command: string, cwd: string, timeoutMs: number): Promise<CleanCloneStepResult> {
  try {
    const { stdout, stderr } = await run("/bin/sh", ["-c", command], { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 });
    return { name, command, ok: true, exitCode: 0, tail: tail(`${stdout}${stderr}`) };
  } catch (e) {
    const err = e as { code?: number | string; stdout?: string; stderr?: string; killed?: boolean; message: string };
    return { name, command, ok: false, exitCode: typeof err.code === "number" ? err.code : 1, tail: tail(`${err.stdout ?? ""}${err.stderr ?? ""}${err.killed ? "\n(timed out)" : ""}` || err.message) };
  }
}

/** `resolve` is handed the CLONE's own path, so the commands are discovered from what is actually committed, not from the worktree. Never throws on a failing step. */
export async function cloneAndRun(repoPath: string, resolve: (clonePath: string) => Promise<CleanCloneCommands>, opts: { timeoutMs?: number } = {}): Promise<{ commit: string; steps: CleanCloneStepResult[] }> {
  const timeoutMs = opts.timeoutMs ?? 10 * 60_000;
  const commit = await headCommit(repoPath);
  if (!commit) return { commit: "none", steps: [{ name: "build", command: "git rev-parse HEAD", ok: false, exitCode: 1, tail: "nothing committed" }] };
  const scratch = await mkdtemp(join(tmpdir(), "kiln-clean-clone-"));
  try {
    const clone = join(scratch, "clone");
    try {
      await run("git", ["clone", "--quiet", repoPath, clone]);
    } catch (e) {
      return { commit, steps: [{ name: "build", command: "git clone", ok: false, exitCode: 1, tail: (e as Error).message }] };
    }
    const cmds = await resolve(clone);
    const planned: { name: CleanCloneStepResult["name"]; command: string }[] = [
      ...cmds.build.map((command) => ({ name: "build" as const, command })),
      ...cmds.test.map((command) => ({ name: "test" as const, command })),
    ];
    const steps: CleanCloneStepResult[] = [];
    if (planned.length === 0) steps.push({ name: "test", command: "(none)", ok: false, exitCode: 1, tail: "no build or test command could be discovered in the clone" });
    let broken = steps.length > 0;
    for (const p of planned) {
      if (broken) steps.push({ ...p, ok: false, exitCode: 1, tail: "not run" });
      else {
        const r = await runStep(p.name, p.command, clone, timeoutMs);
        steps.push(r);
        broken = !r.ok;
      }
    }
    if (cmds.thinPath === undefined) steps.push({ name: "thin-path", command: "(none)", ok: false, exitCode: 1, tail: broken ? "not run" : "no kiln.skeleton.yaml thin_path declared" });
    else if (broken) steps.push({ name: "thin-path", command: cmds.thinPath, ok: false, exitCode: 1, tail: "not run" });
    else steps.push(await runStep("thin-path", cmds.thinPath, clone, timeoutMs));
    return { commit, steps };
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
