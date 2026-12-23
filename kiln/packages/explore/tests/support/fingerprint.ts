// r43 T018 (SC-001): everything about a repository that KILN could have changed, so that before and after can be compared. Times of last reading are left out: any reader changes them.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { lstatSync, readdirSync, readFileSync, readlinkSync } from "node:fs";
import { join, relative } from "node:path";

export interface Fingerprint { files: Record<string, string>; git: Record<string, string> }

export function fingerprint(repo: string): Fingerprint {
  const files: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of readdirSync(dir).sort()) {
      const path = join(dir, name), st = lstatSync(path, { bigint: true });
      const content = st.isSymbolicLink() ? `-> ${readlinkSync(path)}` : st.isFile() ? createHash("sha256").update(readFileSync(path)).digest("hex") : "folder";
      files[relative(repo, path)] = [content, st.mode, st.ino, st.nlink, st.size, st.mtimeNs, st.ctimeNs].join(" ");
      if (st.isDirectory()) walk(path);
    }
  };
  walk(repo);
  // GIT_OPTIONAL_LOCKS: asking must not refresh the index, which would be a change of our own.
  const git = (...args: string[]): string => { try { return execFileSync("git", args, { cwd: repo, encoding: "utf8", env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, stdio: ["ignore", "pipe", "ignore"] }); } catch { return "(none)"; } };
  return { files, git: { refs: git("for-each-ref"), head: git("rev-parse", "HEAD"), branch: git("symbolic-ref", "-q", "HEAD"), settings: git("config", "--local", "--list"), worktrees: git("worktree", "list", "--porcelain"), stash: git("stash", "list"), status: git("status", "--porcelain", "--ignored") } };
}
