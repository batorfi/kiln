// r35 T009 (FR-020, research.md R6): code of a spike never merges. Asked before KILN opens a pull request and before a Merge gate is approved: does this branch hold work that was done in a spike?
// Three ways to know it, because each finds what the others miss: the same commit; the mark KILN puts on every spike commit (survives a cherry-pick); the same change (survives a squash).
// Code that was copied by hand and changed is not found, and KILN does not claim it is. When git cannot answer, this throws, and whoever asked refuses.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

export const SPIKE_MARK = "KILN-Spike";
export type SpikeHow = "spike branch" | "same commit" | "marked" | "same change";
export interface SpikeFinding { commit: string; how: SpikeHow }
export interface SpikeCheck { found: SpikeFinding[] }

const SETTINGS = ["-c", "core.quotePath=false", "-c", "color.ui=false", "-c", "log.showSignature=false", "-c", "diff.external=", "-c", "diff.noprefix=false", "-c", "diff.mnemonicPrefix=false"];
/** What a surrounding git command, such as a hook, set for itself must not point this one elsewhere. */
const environment = (): NodeJS.ProcessEnv => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_/.test(k))), GIT_OPTIONAL_LOCKS: "0", GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", LC_ALL: "C" });

function start(repo: string, args: string[]) {
  const p = spawn("git", [...SETTINGS, ...args], { cwd: repo, env: environment(), stdio: ["pipe", "pipe", "pipe"] });
  let stderr = "";
  p.stderr.on("data", (d: Buffer) => { stderr = (stderr + d.toString()).slice(0, 2000); });
  p.stdin.on("error", () => { /* it ended before it had read everything: its exit code says why */ });
  const ended = new Promise<void>((resolve, reject) => { p.once("error", reject); p.once("close", (code) => (code === 0 ? resolve() : reject(new Error(`git ${args[0]} failed: ${stderr.trim() || `it ended with ${code}`}`)))); });
  ended.catch(() => { /* awaited below; this only keeps an early failure from being reported twice */ });
  return { p, ended };
}
async function lines(repo: string, args: string[], input = ""): Promise<string[]> {
  const { p, ended } = start(repo, args), out: string[] = [];
  p.stdin.end(input);
  for await (const l of createInterface({ input: p.stdout, crlfDelay: Infinity })) if (l.trim() !== "") out.push(l.trim());
  await ended;
  return out;
}
/** Commits by the identity of what they change. One stream, so that a hundred branches cost one process and not a hundred. */
async function changes(repo: string, args: string[], input: string): Promise<{ change: string; commit: string }[]> {
  const from = start(repo, args), to = start(repo, ["patch-id", "--stable"]);
  from.p.stdin.end(input);
  from.p.stdout.pipe(to.p.stdin);
  const out: { change: string; commit: string }[] = [];
  for await (const l of createInterface({ input: to.p.stdout })) { const [change, commit] = l.trim().split(" "); if (change && commit) out.push({ change, commit }); }
  await Promise.all([from.ended, to.ended]);
  return out;
}
const PLAIN = ["--no-ext-diff", "--no-textconv", "--full-index", "--binary"];
const isSpike = (ref: string): boolean => /^refs\/(heads|remotes\/[^/]+)\/spike\//.test(ref);
const ZERO = "0".repeat(40);

/** `branch`: a branch or HEAD. `base`: what it would be merged into. */
export async function spikeCommitsIn(repo: string, branch: string, base: string): Promise<SpikeCheck> {
  const [tip, onto] = [(await lines(repo, ["rev-parse", "--verify", "--end-of-options", `${branch}^{commit}`]))[0]!, (await lines(repo, ["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`]))[0]!];
  const found = new Map<string, SpikeHow>(), add = (commit: string, how: SpikeHow): void => { if (!found.has(commit)) found.set(commit, how); };
  const named = (await lines(repo, ["rev-parse", "--symbolic-full-name", "--end-of-options", branch])).find((l) => l.startsWith("refs/"));
  if (named && isSpike(named)) add(tip, "spike branch");

  const own = await lines(repo, ["rev-list", tip, `^${onto}`]);
  const spikes = (await lines(repo, ["for-each-ref", "--format=%(objectname) %(refname)", "refs/heads", "refs/remotes"])).map((l) => { const at = l.indexOf(" "); return { tip: l.slice(0, at), ref: l.slice(at + 1) }; }).filter((r) => isSpike(r.ref));
  const tips = [...new Set(spikes.map((s) => s.tip))];

  // 1. a commit of a spike branch. `--stdin`: with a hundred branches the command line would grow with them
  const theirs = tips.length === 0 ? [] : await lines(repo, ["rev-list", "--stdin"], `${tips.join("\n")}\n^${onto}\n`);
  const mine = new Set(own);
  for (const c of theirs) if (mine.has(c)) add(c, "same commit");
  // 2. the mark, wherever it stands in the message: a squash indents it, an editor may move it
  for (const c of await lines(repo, ["log", "--format=%H", "-E", `--grep=^[[:space:]]*${SPIKE_MARK}: `, tip, `^${onto}`])) add(c, "marked");
  // 3. the same change as one spike commit, or as a whole spike
  if (own.length > 0 && theirs.length > 0) {
    const ours = await changes(repo, ["diff-tree", "--stdin", "-r", "-p", "--root", ...PLAIN], `${own.join("\n")}\n`);
    if (ours.length > 0) {
      const known = new Set((await changes(repo, ["diff-tree", "--stdin", "-r", "-p", "--root", ...PLAIN], `${theirs.join("\n")}\n`)).map((x) => x.change));
      const begun = new Map((await each(tips, async (t) => [t, (await lines(repo, ["merge-base", onto, t]).catch(() => []))[0]] as const)));
      const whole = tips.flatMap((t) => { const b = begun.get(t); return b && b !== t ? [`${b} ${t}`] : []; });
      if (whole.length > 0) for (const x of await wholes(repo, whole)) known.add(x);
      for (const x of ours) if (known.has(x.change)) add(x.commit, "same change");
    }
  }
  return { found: [...found].map(([commit, how]) => ({ commit, how })) };
}
/** Of pairs of commits: what changed from the one to the other. git names no commit for a pair, so each begins with a line that says which one it is. */
async function wholes(repo: string, pairs: string[]): Promise<string[]> {
  const to = start(repo, ["patch-id", "--stable"]), out: string[] = [];
  const read = (async () => { for await (const l of createInterface({ input: to.p.stdout })) out.push(l.trim().split(" ")[0]!); })();
  for (const [n, text] of (await each(pairs, async (p) => { const { p: q, ended } = start(repo, ["diff-tree", "-r", "-p", ...PLAIN, ...p.split(" ")]); q.stdin.end(); const parts: Buffer[] = []; for await (const d of q.stdout) parts.push(d as Buffer); await ended; return Buffer.concat(parts); })).entries()) {
    to.p.stdin.write(`commit ${(n + 1).toString(16).padStart(40, "0")}\n`);
    to.p.stdin.write(text);
  }
  to.p.stdin.end();
  await Promise.all([read, to.ended]);
  return out.filter((x) => x !== ZERO);
}
/** Eight at a time. */
async function each<A, B>(all: A[], run: (a: A) => Promise<B>): Promise<B[]> {
  const out: B[] = []; let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => { while (next < all.length) { const i = next++; out[i] = await run(all[i]!); } }));
  return out;
}

/** What the branch of a working folder would be merged into: the remote's main branch when there is one, else the local one. */
export async function baseOf(repo: string): Promise<string> {
  const refs = [(await lines(repo, ["symbolic-ref", "--quiet", "refs/remotes/origin/HEAD"]).catch(() => []))[0], "refs/remotes/origin/main", "refs/remotes/origin/master", "refs/heads/main", "refs/heads/master"];
  for (const ref of refs) if (ref && (await lines(repo, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).catch(() => [])).length > 0) return ref;
  throw new Error("neither a main nor a master branch was found to compare with");
}
const WHY: Record<SpikeHow, string> = { "spike branch": "it is a spike's branch", "same commit": "the commit was made in a spike", marked: "the commit carries a spike's mark", "same change": "the commit makes the same change as a spike" };
/** Null: nothing of a spike was found. Otherwise the reason to refuse, for a person. */
export async function spikeRefusal(repo: string, base?: string): Promise<string | null> {
  let check: SpikeCheck;
  try { check = await spikeCommitsIn(repo, "HEAD", base ?? (await baseOf(repo))); } catch (e) { return `KILN could not check this branch for code from a spike, so it is not merged: ${(e as Error).message}`; }
  if (check.found.length === 0) return null;
  const shown = check.found.slice(0, 5).map((f) => `${f.commit.slice(0, 8)}: ${WHY[f.how]}`);
  return `this branch holds code from a spike, which is ungated and never merged:\n${shown.join("\n")}${check.found.length > 5 ? `\nand ${check.found.length - 5} more` : ""}\nBuild it again in the feature, through its gates`;
}
