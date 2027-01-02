// `packages/team/src/git.ts` (r38, research.md R2; rebuilt by r60 stage 3, R21/R23/R24): the ONE seam to the system's own `git` binary for the team-space repository. No npm dependency: `git` is
// already needed to work in this repository at all. Every member can write to the team's repository, so nothing from it is checked out as a link, and file names are never read as patterns.
import { AsyncLocalStorage } from "node:async_hooks";
import { execFile } from "node:child_process";
import { lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { promisify } from "node:util";
import { plainKind } from "#durable/plain-path.ts";

const run = promisify(execFile);

export class TeamGitError extends Error {
  override name = "TeamGitError";
}

/** r61 (FR-040): the browser has nobody at a terminal. Git and ssh would ask there for a password and wait for ever, so they are told not to ask, and what does not answer is given up. */
const alone = new AsyncLocalStorage<true>(), PATIENCE_MS = 120_000;
export const unattended = <T>(go: () => Promise<T>): Promise<T> => alone.run(true, go);
async function quiet(cwd: string): Promise<Record<string, string>> {
  const own = process.env.GIT_SSH_COMMAND ?? (await run("git", ["config", "core.sshCommand"], { cwd }).then((r) => r.stdout.trim(), () => "")); // whoever set one keeps it
  return { GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "", SSH_ASKPASS: "", GIT_SSH_COMMAND: `${own || "ssh"} -o BatchMode=yes` };
}

async function gitBytes(cwd: string, args: string[]): Promise<Buffer> {
  try {
    const far = alone.getStore() && ["clone", "fetch", "push"].includes(args[0]!) ? { env: { ...process.env, LC_ALL: "C", ...(await quiet(cwd)) }, timeout: PATIENCE_MS } : null;
    // LC_ALL: a refused push is told from other failures by git's own words, which it would otherwise translate
    const { stdout } = await run("git", ["--literal-pathspecs", ...args], { cwd, encoding: "buffer", maxBuffer: 256 * 1024 * 1024, env: { ...process.env, LC_ALL: "C" }, ...far });
    return stdout;
  } catch (e) {
    throw new TeamGitError(`git ${args.join(" ")} failed in ${cwd}: ${(e as Error).message}`);
  }
}
const git = async (cwd: string, args: string[]): Promise<string> => (await gitBytes(cwd, args)).toString("utf8");
const names = (out: string): string[] => out.split("\0").filter((n) => n !== "");
const known = (path: string, rev: string): Promise<boolean> => git(path, ["rev-parse", "--verify", "--quiet", `${rev}^{commit}`]).then(() => true, () => false);

/** A new, empty, BARE repository at `path` (the founder's genesis act): bare, because every workshop, the founder's own included, clones a working copy from it. */
export async function init(path: string): Promise<void> {
  await git(".", ["init", "-q", "--bare", path]);
}
/** Clones a team space (`kiln team join`, FR-003). With `core.symlinks=false` git writes a link as a small text file, so no link from the team ever stands on this machine (R23). */
export async function clone(remote: string, path: string): Promise<void> {
  await git(".", ["clone", "-q", "-c", "core.symlinks=false", "--", remote, path]);
}

/** Whether nothing was ever put into the repository that this is a fresh clone of (r70): no branch, no tag. */
export const isEmpty = async (path: string): Promise<boolean> => (await git(path, ["for-each-ref", "--count=1"])).trim() === "";

async function entriesOfMode(path: string, mode: string): Promise<string[]> {
  return names(await git(path, ["ls-files", "-s", "-z"])).filter((l) => l.startsWith(`${mode} `)).map((l) => l.slice(l.indexOf("\t") + 1));
}
/** Links the team's repository holds. They are never followed; `kiln team knowledge check` names them. */
export const linksIn = (path: string): Promise<string[]> => entriesOfMode(path, "120000");

/** Folders below `path` that are git repositories of their own (R21): git takes nothing from inside them, only a pointer nobody else can follow. */
export function innerRepositories(path: string): string[] {
  const found: string[] = [];
  const walk = (rel: string): void => {
    for (const e of readdirSync(join(path, rel), { withFileTypes: true })) {
      if (e.name === ".git") { if (rel !== "") found.push(rel); } else if (e.isDirectory()) walk(rel === "" ? e.name : `${rel}/${e.name}`);
    }
  };
  walk("");
  return found.sort();
}

/** A copy made before r60 gets the setting `clone` gives, and its links become text. A pointer to an inner repository that is gone is dropped, so that the files in its place can be published. */
async function tidy(path: string): Promise<void> {
  await git(path, ["config", "core.symlinks", "false"]);
  for (const f of await linksIn(path)) {
    if (!lstatSync(join(path, f), { throwIfNoEntry: false })?.isSymbolicLink()) continue;
    rmSync(join(path, f));
    await git(path, ["checkout", "-q", "--", f]);
  }
  const inner = innerRepositories(path);
  for (const f of await entriesOfMode(path, "160000")) {
    if (!inner.includes(f) && plainKind(path, f) === "folder" && readdirSync(join(path, f)).length > 0) await git(path, ["rm", "-q", "--cached", "--", f]);
  }
}

/** Every path not yet committed, new files one by one: what `kiln team publish` checks against this workshop's policy (FR-023). */
export async function pendingFiles(path: string): Promise<string[]> {
  return names(await git(path, ["status", "--porcelain", "--no-renames", "-z", "-uall"])).map((l) => l.slice(3));
}
/** Files in commits that never reached the team (R24): they count as pending too. */
export async function unpushedFiles(path: string): Promise<string[]> {
  if (!(await known(path, "HEAD"))) return [];
  if (!(await known(path, "@{u}"))) return names(await git(path, ["ls-files", "-z"]));
  return names(await git(path, ["diff", "--name-only", "--no-renames", "-z", "@{u}...HEAD"]));
}

export type Keep = "mine" | "theirs";
export type Brought = { status: "ok"; saved?: string } | { status: "conflict"; files: string[] };

/** Fetches what the team published and puts this workshop's own unpublished work on top (R24). Commits that never arrived become pending files again, so there is one case and not two. A file that
 * both sides changed differently is a person's decision: nothing is touched until they give `keep`, and their own version is then saved beside the team space whichever they choose. */
export async function bring(path: string, keep?: Keep): Promise<Brought> {
  await tidy(path);
  await git(path, ["fetch", "-q"]);
  if (!(await known(path, "@{u}"))) return { status: "ok" }; // nobody has published anything yet
  const born = await known(path, "HEAD");
  if (born) {
    const base = (await git(path, ["merge-base", "HEAD", "@{u}"])).trim();
    if (base !== (await git(path, ["rev-parse", "HEAD"])).trim()) await git(path, ["reset", "-q", base]);
  }
  const incoming = new Set(names(await git(path, born ? ["diff", "--name-only", "--no-renames", "-z", "HEAD", "@{u}"] : ["ls-tree", "-r", "-z", "--name-only", "@{u}"])));
  const mine = new Map<string, Buffer | null>();
  const same: string[] = [];
  for (const f of (await pendingFiles(path)).filter((p) => incoming.has(p))) {
    const here = plainKind(path, f) === "file" ? readFileSync(join(path, f)) : null;
    const there = await gitBytes(path, ["cat-file", "blob", `@{u}:${f}`]).catch(() => null);
    if (here === null ? there === null : there?.equals(here)) same.push(f);
    else mine.set(f, here);
  }
  if (mine.size > 0 && !keep) return { status: "conflict", files: [...mine.keys()].sort() };
  let saved: string | undefined;
  if (mine.size > 0) {
    saved = join(dirname(path), `${basename(path)}-kept`, new Date().toISOString().replace(/[:.]/g, "-"));
    for (const [f, bytes] of mine) if (bytes) { mkdirSync(dirname(join(saved, f)), { recursive: true }); writeFileSync(join(saved, f), bytes); }
  }
  for (const f of [...same, ...mine.keys()]) {
    const tracked = born && names(await git(path, ["ls-tree", "-z", "--name-only", "HEAD", "--", f])).length > 0;
    if (born) await git(path, ["reset", "-q", "--", f]);
    if (plainKind(path, f) !== "folder") {
      if (tracked) await git(path, ["checkout", "-q", "--", f]);
      else rmSync(join(path, f), { force: true });
    }
  }
  await git(path, ["merge", "-q", "--ff-only", "@{u}"]);
  if (keep === "mine") {
    for (const [f, bytes] of mine) {
      if (plainKind(path, f) === "refused" || plainKind(path, f) === "folder") throw new TeamGitError(`"${f}" is a link or a folder in the team space now; your version is in ${saved}`);
      if (bytes) { mkdirSync(dirname(join(path, f)), { recursive: true }); writeFileSync(join(path, f), bytes); } else rmSync(join(path, f), { force: true });
    }
  }
  return { status: "ok", ...(saved ? { saved } : {}) };
}

/** The last publications, newest first. The words are those of whoever published. */
export async function lastPublications(path: string, most: number): Promise<{ at: number; words: string }[]> {
  const out = await git(path, ["log", `--max-count=${most}`, "--format=%ct%x09%s", "@{u}"]).catch(() => ""); return out.split("\n").filter(Boolean).map((l) => { const n = l.indexOf("\t"); return { at: Number(l.slice(0, n)) * 1000, words: l.slice(n + 1) }; });
}
/** What the team has published at `file`, as of the last fetch; null when it has none. */
export const theirsOf = (path: string, file: string): Promise<Buffer | null> => gitBytes(path, ["cat-file", "blob", `@{u}:${file}`]).catch(() => null);

/** Fetches; throws when a person has to decide first. */
export async function pull(path: string): Promise<void> {
  const r = await bring(path);
  if (r.status === "conflict") throw new TeamGitError(`changed here and by the team: ${r.files.join(", ")}`);
}

export async function commit(path: string, files: string[], message: string): Promise<void> {
  // git would keep calling a file a link when somebody writes an ordinary page over one
  const links = (await linksIn(path)).filter((l) => files.includes(l));
  if (links.length > 0) await git(path, ["rm", "-q", "--cached", "--", ...links]);
  await git(path, ["add", "-A", "--", ...files]);
  await git(path, ["commit", "-q", "-m", message]);
}
/** One attempt. A push refused because the team moved on is a named answer, never an opaque failure (FR-025). */
export async function push(path: string): Promise<{ status: "pushed" } | { status: "behind"; detail: string }> {
  try {
    await git(path, ["push", "-q"]);
    return { status: "pushed" };
  } catch (e) {
    const detail = (e as Error).message;
    if (/rejected|non-fast-forward|fetch first/i.test(detail)) return { status: "behind", detail };
    throw e;
  }
}
export { tidy as ordinaryFilesOnly };

/** When a commit last touched `pathspec` — `null` when none did (r39, TEAM-7, FR-043). */
export async function lastCommitTime(path: string, pathspec: string): Promise<number | null> {
  const out = (await git(path, ["log", "-1", "--format=%ct", "--", pathspec])).trim();
  if (!out) return null;
  return Number(out) * 1000;
}
