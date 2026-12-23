// The one seam to the system's own `git` binary for the scan package (r30) — the SAME precedent
// `knowledge/src/vault.ts`/`code.ts` already set (checks/network-allowlist.json): shells out, read-only here,
// against the scanned repository's own local checkout only; no npm dependency, no URL or network literal.
// r43 T002 (R1): output of any size, and a failure is thrown with git's own reason. Before, more than 1 MiB of log read as an empty history.
import { execFile, spawn } from "node:child_process";
import { createInterface } from "node:readline";

export class GitFailure extends Error {
  override name = "GitFailure";
  readonly reason: string;
  constructor(args: string[], reason: string) {
    super(`git ${args[0]} failed: ${reason}`);
    this.reason = reason;
  }
}
export const reasonOf = (e: unknown): string => (e instanceof GitFailure ? e.reason : e instanceof Error ? e.message : String(e));

/** What a person's own settings could change in the output, set to one value. */
const SETTINGS = ["-c", "core.quotePath=false", "-c", "core.fsmonitor=false", "-c", "color.ui=false", "-c", "log.showSignature=false"];
/** Reading only: no lock files, no download on demand, no question to the terminal; and a variable of a surrounding git command never points this one at another repository. */
function environment(plain = false): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0", LC_ALL: "C" };
  for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_OBJECT_DIRECTORY", "GIT_COMMON_DIR", "GIT_PREFIX"]) delete env[k];
  if (plain) Object.assign(env, { GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" });
  return env;
}
const why = (stderr: string, fallback: string): string => stderr.split("\n").map((l) => l.replace(/^(fatal|error): /, "").trim()).find((l) => l !== "") ?? fallback;

/** Everything git printed. Throws `GitFailure` when git fails. `plain`: without the settings of the person or the machine, such as hooks, filters and templates. */
export function git(repoPath: string, args: string[], o: { plain?: boolean } = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile("git", [...SETTINGS, ...args], { cwd: repoPath, env: environment(o.plain), maxBuffer: Infinity, encoding: "utf8" }, (e, stdout, stderr) => (e ? reject(new GitFailure(args, why(stderr, e.message))) : resolve(stdout)));
  });
}
export const gitLines = async (repoPath: string, args: string[]): Promise<string[]> => (await git(repoPath, args)).split("\n").map((l) => l.trim()).filter((l) => l !== "");

/** The same, one line at a time, for output too large to hold. */
export async function* gitEachLine(repoPath: string, args: string[]): AsyncGenerator<string> {
  const p = spawn("git", [...SETTINGS, ...args], { cwd: repoPath, env: environment(), stdio: ["ignore", "pipe", "pipe"] });
  let stderr = "";
  p.stderr.on("data", (d: Buffer) => { stderr = (stderr + d.toString()).slice(0, 4000); });
  const ended = new Promise<string | null>((resolve) => {
    p.once("error", (e) => resolve(e.message));
    p.once("close", (code) => resolve(code === 0 ? null : why(stderr, `exit ${code}`)));
  });
  try {
    yield* createInterface({ input: p.stdout, crlfDelay: Infinity });
    const failed = await ended;
    if (failed !== null) throw new GitFailure(args, failed);
  } finally {
    if (p.exitCode === null) p.kill();
  }
}

export async function currentCommit(repoPath: string): Promise<string> {
  try {
    return (await git(repoPath, ["rev-parse", "--verify", "HEAD^{commit}"])).trim();
  } catch (e) {
    if (/Needed a single revision|unknown revision|ambiguous argument/.test(reasonOf(e))) throw new GitFailure(["rev-parse"], "this repository has no commits yet, so there is nothing to read");
    throw e;
  }
}

export interface BlobReader {
  /** The content of a git object, or null when it is not on this machine. */
  read(oid: string): Promise<Buffer | null>;
  close(): void;
}
/** One git process that answers any number of reads. */
export function blobReader(repoPath: string): BlobReader {
  const args = ["cat-file", "--batch"];
  const p = spawn("git", [...SETTINGS, ...args], { cwd: repoPath, env: environment(), stdio: ["pipe", "pipe", "ignore"] });
  const waiting: { resolve: (b: Buffer | null) => void; reject: (e: Error) => void }[] = [];
  let failure: GitFailure | undefined;
  let head = Buffer.alloc(0); // the bytes of a header line not yet complete
  let body: { into: Buffer; at: number } | undefined; // the content, and the newline git puts after it
  const fail = (reason: string): void => {
    failure ??= new GitFailure(args, reason);
    for (const w of waiting.splice(0)) w.reject(failure);
  };
  p.once("error", (e) => fail(e.message));
  p.once("close", () => fail("git ended early"));
  p.stdin.on("error", () => {}); // `close` above reports it
  p.stdout.on("data", (chunk: Buffer) => {
    let at = 0;
    while (at < chunk.length) {
      if (body) {
        const n = chunk.copy(body.into, body.at, at);
        body.at += n;
        at += n;
        if (body.at === body.into.length) {
          waiting.shift()?.resolve(body.into.subarray(0, body.into.length - 1));
          body = undefined;
        }
        continue;
      }
      const nl = chunk.indexOf(10, at);
      if (nl < 0) { head = Buffer.concat([head, chunk.subarray(at)]); return; }
      const line = Buffer.concat([head, chunk.subarray(at, nl)]).toString();
      head = Buffer.alloc(0);
      at = nl + 1;
      const size = /^\S+ \w+ (\d+)$/.exec(line);
      if (size) body = { into: Buffer.alloc(Number(size[1]) + 1), at: 0 };
      else waiting.shift()?.resolve(null); // "<oid> missing"
    }
  });
  return {
    read: (oid) => new Promise((resolve, reject) => {
      if (failure) return reject(failure);
      waiting.push({ resolve, reject });
      p.stdin.write(`${oid}\n`);
    }),
    close: () => { failure ??= new GitFailure(args, "already closed"); p.stdin.end(); },
  };
}
