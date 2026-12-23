// r43 T002: small, real git repositories for the scan's tests.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

export type Files = Record<string, string | Buffer>;
export function put(dir: string, files: Files): void {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
}
export const gitIn = (dir: string, ...args: string[]): string => execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=T", ...args], { cwd: dir, encoding: "utf8", maxBuffer: 1 << 30 });
export function commitAll(dir: string, message = "change"): string {
  gitIn(dir, "add", "-A");
  gitIn(dir, "commit", "-q", "--allow-empty", "-m", message);
  return gitIn(dir, "rev-parse", "HEAD").trim();
}
/** A repository with `files` in one commit, gone afterwards. */
export async function withRepo(files: Files, run: (dir: string, commit: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r43-scan-"));
  try {
    gitIn(dir, "init", "-q");
    put(dir, files);
    await run(dir, commitAll(dir, "init"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
