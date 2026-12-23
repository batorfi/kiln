// r34 (research.md R9): the bench's one seam to other programs on this machine — `git`, for the notebook's own history and for the commit an excerpt came from, and the transcriber
// the person named themselves. Never a shell: a file name or a note is always one argument, never something to be interpreted.
import { execFileSync } from "node:child_process";

export class LocalCommandError extends Error { override name = "LocalCommandError"; }

/** Without the variables that would point git at some other repository (they are set while a git hook runs). */
const environment = (): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|COMMON_DIR|NAMESPACE|PREFIX)$/.test(k)));

export function runLocal(command: string, args: string[], opts: { cwd?: string; timeoutMs?: number } = {}): string {
  try {
    return execFileSync(command, args, { cwd: opts.cwd, env: environment(), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: opts.timeoutMs ?? 20_000, maxBuffer: 64 * 1024 * 1024 });
  } catch (e) {
    const err = e as { stderr?: string; message: string; code?: string };
    throw new LocalCommandError(err.code === "ENOENT" ? `"${command}" was not found` : `${command} failed: ${(err.stderr || err.message).trim().slice(0, 500)}`);
  }
}

export const git = (cwd: string, ...args: string[]): string => runLocal("git", args, { cwd });
/** Null instead of an error: for questions git answers by failing. */
export function gitOrNull(cwd: string, ...args: string[]): string | null {
  try { return git(cwd, ...args); } catch { return null; }
}

/** Splits a command the way a person writes it — spaces, with "…" and '…' keeping a part together. Nothing else is special. */
export function splitCommand(text: string): string[] {
  const parts = [...text.matchAll(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)].map((m) => m[0].replace(/"([^"]*)"|'([^']*)'/g, (_, a, b) => a ?? b));
  if (parts.length === 0) throw new LocalCommandError("the command is empty");
  return parts;
}
