// r35 T048 (FR-072, research.md R14): a spike's branch on its way to a colleague and back. The one place of the bench that reaches the team's code repository: one push of exactly the commit that was shown, never with force, and one
// fetch of one branch. A push takes the history along, so what is looked at for secrets is every object that it would take, not the last state.
import { execFile } from "node:child_process";
import { git } from "./worktree.ts";
import { SpikeError } from "./records.ts";

export const REMOTE = "origin";
const QUIET = ["-c", "core.hooksPath=/dev/null", "-c", "credential.interactive=false", "-c", "protocol.ext.allow=never"];
/** Unlike the local calls it keeps how this person's git reaches a server, and it ends by itself. */
function far(cwd: string, ...args: string[]): Promise<string> {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^GIT_(?!SSH|ASKPASS)/.test(k))), GIT_TERMINAL_PROMPT: "0", GIT_NO_REPLACE_OBJECTS: "1", GIT_GRAFT_FILE: "/dev/null", LC_ALL: "C" };
  return new Promise((resolve, reject) => { execFile("git", [...QUIET, ...args], { cwd, env, maxBuffer: 16 * 1024 * 1024, encoding: "utf8", timeout: 180_000 }, (e, out, err) => (e ? reject(new SpikeError(`git ${args[0]} failed: ${withoutKeys((err || e.message).trim()).slice(0, 500)}`)) : resolve(out))); });
}
/** An address may carry a name and a password. */
const withoutKeys = (text: string): string => text.replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1");
/** Where a push would go, as a person reads it. */
export async function pushesTo(repo: string): Promise<string[]> {
  const out = await git(repo, "remote", "get-url", "--push", "--all", REMOTE).catch(() => "");
  const all = out.split("\n").map((l) => withoutKeys(l.trim())).filter(Boolean);
  if (all.length === 0) throw new SpikeError(`this repository has no "${REMOTE}": there is nowhere that your team would find the branch`);
  return all;
}
export const tipOf = async (repo: string, branch: string): Promise<string> => (await git(repo, "rev-parse", "--verify", `refs/heads/${branch}^{commit}`)).trim();
export const commitsIn = async (repo: string, base: string, tip: string): Promise<number> => Number(await git(repo, "rev-list", "--count", tip, `^${base}`));
/** Commits below the spike that the team's repository did not have when this clone last looked. A push would take them along unseen. */
export const notThere = async (repo: string, base: string): Promise<number> => Number(await git(repo, "rev-list", "--count", base, "--not", `--remotes=${REMOTE}`));

export interface Finding { commit: string; /** Empty: it stands in the message of the commit. */ file: string; line: number; /** The branch as it is now does not have it any more. */ gone: boolean }
export const findingId = (f: Finding): string => `${f.commit.slice(0, 7)}:${f.file}:${f.line}`;
/** `look`: the lines of a text that may hold a secret. */
export async function secretsOnTheWay(repo: string, base: string, tip: string, look: (text: string, path: string) => number[]): Promise<Finding[]> {
  const found: Finding[] = [];
  for (const m of (await git(repo, "log", "-z", "--no-show-signature", "--format=%H%n%an <%ae>%n%B", tip, `^${base}`)).split("\0")) { const commit = m.slice(0, m.indexOf("\n")), text = m.slice(m.indexOf("\n") + 1); if (commit) for (const line of look(text, "")) found.push({ commit, file: "", line: Math.max(1, line - 1), gone: false }); }
  const objects = (await git(repo, "rev-list", "--objects", "--filter=object:type=blob", "--filter-provided-objects", tip, `^${base}`)).split("\n").filter(Boolean).map((l): [string, string] => { const at = l.indexOf(" "); return at < 0 ? [l, ""] : [l.slice(0, at), l.slice(at + 1)]; });
  const now = new Set((await git(repo, "ls-tree", "-r", "-z", tip)).split("\0").filter(Boolean).map((l) => l.split(/[ \t]/)[2]!));
  let next = 0; const blobs: { commit: string; file: string; line: number; words: string; now: boolean }[] = [];
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < objects.length) {
      const [blob, file] = objects[next++]!, text = await git(repo, "cat-file", "blob", blob), lines = look(text, file);
      if (lines.length === 0) continue;
      // what the file said before the spike is with the team already
      const before = new Set((await git(repo, "cat-file", "blob", `${base}:${file}`).catch(() => "")).split("\n")), all = text.split("\n"), fresh = lines.filter((n) => !before.has(all[n - 1] ?? ""));
      if (fresh.length === 0) continue;
      const commit = (await git(repo, "log", "--reverse", "-m", "--format=%H", `--find-object=${blob}`, tip, `^${base}`)).split("\n").find(Boolean) ?? tip;
      for (const n of fresh) blobs.push({ commit, file, line: n, words: all[n - 1] ?? "", now: now.has(blob) });
    }
  }));
  // the same line in ten versions of a file is one finding, at the commit it came with
  const order = new Map((await git(repo, "rev-list", "--reverse", "--topo-order", tip, `^${base}`)).split("\n").map((c, i) => [c, i])), seen = new Map<string, Finding>();
  for (const b of blobs.sort((x, y) => (order.get(x.commit) ?? 0) - (order.get(y.commit) ?? 0) || x.file.localeCompare(y.file) || x.line - y.line)) {
    const key = `${b.file}\0${b.words}`, there = seen.get(key);
    if (there) { if (b.now) there.gone = false; } else seen.set(key, { commit: b.commit, file: b.file, line: b.line, gone: !b.now });
  }
  return [...found, ...seen.values()];
}

/** Exactly this commit, under the spike's own name. A branch that is there and says something else is not overwritten. */
export async function pushSpike(repo: string, branch: string, commit: string): Promise<void> {
  if (!branch.startsWith("spike/")) throw new SpikeError(`${branch} is not a spike's branch`);
  await far(repo, "push", "--quiet", "--no-verify", "--no-follow-tags", "--recurse-submodules=no", "--", REMOTE, `${commit}:refs/heads/${branch}`);
}
/** Brings what a colleague handed on. Fails unless the commit they signed is there and grew from the one they named. */
export async function fetchSpike(repo: string, h: { branch: string; base: string; commit: string }): Promise<void> {
  if (!h.branch.startsWith("spike/")) throw new SpikeError(`${h.branch} is not a spike's branch`);
  try { await far(repo, "fetch", "--quiet", "--no-tags", "--recurse-submodules=no", "--", REMOTE, `+refs/heads/${h.branch}:refs/remotes/${REMOTE}/${h.branch}`); } catch (e) {
    if (/couldn't find remote ref/.test((e as Error).message)) throw new SpikeError(`the repository of this factory has no branch ${h.branch} on its server: the spike is about another repository, or its branch was deleted`);
    throw e;
  }
  const reaches = (a: string, b: string): Promise<boolean> => git(repo, "merge-base", "--is-ancestor", a, b).then(() => true, () => false);
  if (!(await reaches(h.commit, `refs/remotes/${REMOTE}/${h.branch}`))) throw new SpikeError(`the branch ${h.branch} does not hold the commit that was handed on: nothing was taken over`);
  if (!(await reaches(h.base, h.commit))) throw new SpikeError("the spike did not grow from the commit it names: nothing was taken over");
}
