// r63 T039 to T041 (FR-036 to FR-039, research R12, R13): the way of a finished branch to the code host and into main. Everything goes through `git` and `gh`, with the person's own sign-in: KILN asks for no password and keeps none.
// Each of these can be done again after a crash without harm: a push of what is there changes nothing, an open pull request is looked for before one is opened, and what is merged is found merged.
// Never: a push by force, a push of another branch, a merge past what the code host requires (`--admin`), or one of a commit that nobody approved.
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CopyError, gitIn, mainOf, type Copy } from "./copies.ts";

type Of = Pick<Copy, "place" | "base" | "branch" | "baseName">;
export type FailKind = "sign-in" | "refused" | "no-answer" | "no-gh" | "not-github" | "other";
export class HostError extends Error { override name = "HostError"; readonly kind: FailKind; constructor(kind: FailKind, message: string) { super(message); this.kind = kind; } }
/** What a program said, on one line and without a password that stands in an address. */
const tidy = (s: string): string => s.replace(/(\b[a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, "$1").replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 400);
function kindOf(said: string): FailKind {
  if (/gh auth login|not logged in|authentication (failed|required)|could not read (username|password)|terminal prompts disabled|permission denied \(|bad credentials|http 401/i.test(said)) return "sign-in";
  if (/known github host|not a github|no github/i.test(said)) return "not-github";
  if (/could not resolve|unable to access|timed? ?out|connection (refused|reset)|error connecting|no route|network is|http 5\d\d/i.test(said)) return "no-answer";
  if (/\[?(remote )?rejected|non-fast-forward|protected branch|denied to|http 403|not possible|not mergeable|was not/i.test(said)) return "refused";
  return "other";
}
const hostGit = (place: string, args: string[], ms = 120_000): Promise<string> => gitIn(place, args, ms).catch((e: Error) => { throw new HostError(kindOf(e.message), tidy(e.message)); });
function gh(place: string, args: string[], o: { input?: string; ms?: number } = {}): Promise<string> {
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(GIT_|GH_REPO$|GH_HOST$|GH_DEBUG$|DEBUG$)/.test(k))), GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1", GH_PAGER: "cat", NO_COLOR: "1", GIT_TERMINAL_PROMPT: "0" };
  return new Promise((yes, no) => {
    const p = execFile("gh", args, { cwd: place, env, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, timeout: o.ms ?? 60_000 }, (e, out, err) => {
      if (!e) return yes(out); if ((e as NodeJS.ErrnoException).code === "ENOENT") return no(new HostError("no-gh", "the program gh is not installed on this machine"));
      const said = (err || e.message).trim(); no(new HostError(e.killed ? "no-answer" : kindOf(said), e.killed ? "GitHub did not answer in time" : tidy(said)));
    }); p.stdin?.on("error", () => {}); p.stdin?.end(o.input ?? "");
  });
}

export interface Host { /** As people read it: `github.com/example/shop`. */ name: string; /** For `gh -R`. Null: the address does not say it. */ repo: string | null }
/** Where the project is kept beside this machine. Null: nowhere. */
export async function hostOf(place: string): Promise<Host | null> {
  const at = async (...more: string[]): Promise<string | null> => gitIn(place, ["remote", "get-url", ...more, "origin"]).then((x) => x.trim() || null, () => null), url = await at(); if (!url) return null;
  const read = await named(url), push = await at("--push"); if (push !== null && push !== url && (await named(push)).name !== read.name) throw new HostError("other", "this project pushes to another place than it reads from. KILN does not choose between them");
  return read;
}
async function named(url: string): Promise<Host> {
  const m = /^(?:https?|ssh|git):\/\/(?:[^/@]+@)?([^/:]+)(?::\d+)?\/(.+?)(?:\.git)?\/?$/i.exec(url) ?? /^(?:[^/@\s]+@)?([^/:\s]+):(?!\/\/)(.+?)(?:\.git)?\/?$/.exec(url); if (!m) return { name: tidy(url), repo: null };
  let host = m[1]!; if (!host.includes(".")) host = await new Promise<string>((yes) => { execFile("ssh", ["-G", "--", host], { timeout: 5000, encoding: "utf8" }, (e, out) => yes((!e && /^hostname (\S+)$/m.exec(out)?.[1]) || host)); }); // a name of its own in the person's settings
  const path = m[2]!.replace(/^\/+/, ""); return { name: `${host}/${path}`, repo: /^[\w.-]+\/[\w.-]+$/.test(path) ? `${host}/${path}` : null };
}
const repoOf = async (place: string): Promise<string> => { const h = await hostOf(place); if (!h) throw new HostError("other", "this project has no code host"); if (!h.repo) throw new HostError("not-github", `${h.name} is not a project on GitHub, and KILN can open pull requests only there`); return h.repo; };

export interface ToSend { commit: string; subject: string; /** False: it is on the person's own main and not on the code host yet. It goes along, because the branch stands on it. */ ofFeature: boolean }
/** The commits that a push would send now. */
export async function toSend(copy: Of): Promise<ToSend[]> {
  const list = async (...a: string[]): Promise<string[]> => (await gitIn(copy.place, ["log", "--format=%H%x00%s", ...a])).split("\n").filter(Boolean), all = await list("HEAD", "--not", "--remotes=origin"), own = new Set((await list("HEAD", "--not", copy.base, ...(await gitIn(copy.place, ["rev-parse", "--verify", "--quiet", `refs/heads/${copy.baseName}`]).then((x) => [x.trim()], () => [])))).map((l) => l.split("\0")[0]));
  return all.map((l) => { const [commit, subject] = l.split("\0"); return { commit: commit!, subject: subject ?? "", ofFeature: own.has(commit) }; });
}
export interface Opened { number: number; url: string; /** False: it was open already. */ made: boolean }
interface Listed { number: number; url: string; state: string; title: string; body: string; isCrossRepository: boolean; baseRefName: string }
/** Pushes this commit as the branch of the feature. */
export async function pushBranch(copy: Of, commit: string): Promise<void> {
  if (!/^[0-9a-f]{40,64}$/.test(commit)) throw new CopyError("a push names the commit that was approved");
  await hostGit(copy.place, ["-c", "push.followTags=false", "push", "--no-verify", "--recurse-submodules=no", "origin", `${commit}:refs/heads/${copy.branch}`]);
}
/** Finds the open pull request of the branch, or opens one, with the text as it was approved. */
export async function openRequest(copy: Of, o: { title: string; text: string; number?: number }): Promise<Opened> {
  const R = await repoOf(copy.place), fields = "number,url,state,title,body,isCrossRepository,baseRefName", list = async (): Promise<Listed | undefined> => (JSON.parse((await gh(copy.place, ["pr", "list", "-R", R, "--head", copy.branch, "--state", "open", "--json", fields])) || "[]") as Listed[]).find((p) => !p.isCrossRepository && p.baseRefName === copy.baseName);
  let p = o.number === undefined ? await list() : (JSON.parse(await gh(copy.place, ["pr", "view", String(o.number), "-R", R, "--json", fields])) as Listed);
  if (p?.state === "MERGED") return { number: p.number, url: p.url, made: false };
  if (p?.state === "CLOSED") await gh(copy.place, ["pr", "reopen", String(p.number), "-R", R]);
  if (p) { if (p.title !== o.title || p.body.replace(/\r\n/g, "\n").trim() !== o.text.trim()) await gh(copy.place, ["pr", "edit", String(p.number), "-R", R, "--title", o.title, "--body-file", "-"], { input: o.text }); return { number: p.number, url: p.url, made: false }; }
  let failed: unknown; try { await gh(copy.place, ["pr", "create", "-R", R, "--head", copy.branch, "--base", copy.baseName, "--title", o.title, "--body-file", "-"], { input: o.text }); } catch (e) { failed = e; }
  p = await list().catch((e) => { throw failed ?? e; }); if (!p) throw failed ?? new HostError("other", "GitHub does not show the pull request that was opened"); return { number: p.number, url: p.url, made: true }; // also when the answer was lost on the way
}

export interface Check { name: string; state: "passed" | "failed" | "running" | "skipped"; url: string | null; ms: number | null }
export interface Remark { id: string; by: string; text: string; at: number | null; file?: string; line?: number }
export interface HostState {
  number: number; url: string; state: "open" | "merged" | "closed"; draft: boolean; /** Its last commit there. */ head: string; checks: Check[];
  reviews: { by: string; state: "approved" | "asks-for-changes" | "commented"; at: number | null }[]; remarks: Remark[]; /** Null: GitHub does not say. */ conflicts: boolean | null;
  /** What still keeps it from being merged, in words. Empty: nothing that GitHub names. */ missing: string[]; ways: MergeWay[]; merged?: { by: string; at: number | null; commit: string | null };
}
export type MergeWay = "merge" | "squash" | "rebase";
const time = (x: unknown): number | null => { const t = Date.parse(String(x ?? "")); return Number.isFinite(t) && t > 0 ? t : null; };
const who = (x: unknown): string => String((x as { login?: unknown } | null)?.login ?? "somebody").slice(0, 100);
function checkOf(c: Record<string, unknown>): Check {
  const end = String(c.conclusion ?? c.state ?? "").toUpperCase(), from = time(c.startedAt), to = time(c.completedAt), url = String(c.detailsUrl ?? c.targetUrl ?? "");
  const state = c.status !== undefined && c.status !== "COMPLETED" ? "running" : end === "SUCCESS" ? "passed" : end === "SKIPPED" || end === "NEUTRAL" ? "skipped" : end === "PENDING" || end === "EXPECTED" || end === "" ? "running" : "failed";
  return { name: String(c.name ?? c.context ?? "a check").slice(0, 200), state, url: /^https?:\/\//.test(url) ? url : null, ms: from && to && to >= from ? to - from : null };
}
/** What GitHub says now. What cannot be read counts as missing. */
export async function stateOf(copy: Of, number: number): Promise<HostState> {
  const R = await repoOf(copy.place), [host, ...rest] = R.split("/"), api = (path: string): Promise<string> => gh(copy.place, ["api", "--hostname", host!, path]);
  const [seen, lines, set] = await Promise.all([gh(copy.place, ["pr", "view", String(number), "-R", R, "--json", "number,url,state,isDraft,headRefOid,mergeable,mergeStateStatus,reviewDecision,reviews,comments,statusCheckRollup,mergedAt,mergedBy,mergeCommit"]), api(`repos/${rest.join("/")}/pulls/${number}/comments?per_page=100`).catch(() => null), api(`repos/${rest.join("/")}`).catch(() => null)]);
  const p = JSON.parse(seen) as Record<string, any>, state = p.state === "MERGED" ? "merged" : p.state === "OPEN" ? "open" : "closed", checks = ((p.statusCheckRollup ?? []) as Record<string, unknown>[]).map(checkOf), conflicts = p.mergeable === "MERGEABLE" ? false : p.mergeable === "CONFLICTING" ? true : null, text = (x: unknown): string => String(x ?? "").slice(0, 5000);
  const by = new Map<string, HostState["reviews"][number]>(); for (const r of (p.reviews ?? []) as Record<string, any>[]) { const is = r.state === "APPROVED" ? "approved" : r.state === "CHANGES_REQUESTED" ? "asks-for-changes" : r.state === "COMMENTED" ? "commented" : null, name = who(r.author); if (r.state === "DISMISSED") by.delete(name); else if (is && !(is === "commented" && by.has(name))) by.set(name, { by: name, state: is, at: time(r.submittedAt) }); }
  const inline = lines === null ? [] : (JSON.parse(lines) as Record<string, any>[]), remarks: Remark[] = [...((p.comments ?? []) as Record<string, any>[]).map((c) => ({ id: `c${c.id}`, by: who(c.author), text: text(c.body), at: time(c.createdAt) })), ...((p.reviews ?? []) as Record<string, any>[]).filter((r) => String(r.body ?? "").trim()).map((r) => ({ id: `r${r.id}`, by: who(r.author), text: text(r.body), at: time(r.submittedAt) })), ...inline.map((c) => ({ id: `l${c.id}`, by: who(c.user), text: text(c.body), at: time(c.created_at), ...(c.path ? { file: String(c.path) } : {}), ...(Number.isSafeInteger(c.line ?? c.original_line) ? { line: (c.line ?? c.original_line) as number } : {}) }))].filter((r) => r.text.trim()).sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).slice(-100);
  const missing: string[] = [], status = String(p.mergeStateStatus ?? ""), waits = checks.filter((c) => c.state === "running").map((c) => c.name), failed = checks.filter((c) => c.state === "failed").map((c) => c.name);
  if (state === "open") {
    if (p.isDraft) missing.push("it is a draft"); if (conflicts === true) missing.push("it conflicts with main"); else if (conflicts === null) missing.push("GitHub does not say yet whether it conflicts with main");
    if (!["CLEAN", "HAS_HOOKS", "UNSTABLE"].includes(status) && conflicts === false && !p.isDraft) {
      const n = missing.length; if (p.reviewDecision === "REVIEW_REQUIRED") missing.push("somebody has to review it"); if (p.reviewDecision === "CHANGES_REQUESTED") missing.push("a colleague asks for changes"); if (failed.length > 0) missing.push(`a check failed: ${failed.join(", ")}`); if (waits.length > 0) missing.push(`checks still run: ${waits.join(", ")}`); if (status === "BEHIND") missing.push("GitHub wants the newest main in it first");
      if (missing.length === n) missing.push(status === "BLOCKED" ? "GitHub requires something that it does not name" : "GitHub does not say yet whether it can be merged");
    }
  }
  const allows = set === null ? {} : (JSON.parse(set) as Record<string, unknown>), ways = ([["merge", "allow_merge_commit"], ["squash", "allow_squash_merge"], ["rebase", "allow_rebase_merge"]] as const).filter(([, k]) => allows[k] === true).map(([w]) => w as MergeWay); if (state === "open" && ways.length === 0) missing.push("GitHub does not say how this project is merged");
  return { number, url: String(p.url), state, draft: p.isDraft === true, head: String(p.headRefOid), checks, reviews: [...by.values()], remarks, conflicts, missing, ways, ...(state === "merged" ? { merged: { by: who(p.mergedBy), at: time(p.mergedAt), commit: p.mergeCommit?.oid ? String(p.mergeCommit.oid) : null } } : {}) };
}
/** Merges there, and only when the last commit is the approved one: else GitHub refuses. */
export async function mergeThere(copy: Of, o: { number: number; commit: string; way: MergeWay }): Promise<void> { await gh(copy.place, ["pr", "merge", String(o.number), "-R", await repoOf(copy.place), `--${o.way}`, "--match-head-commit", o.commit]); }
export async function closeThere(copy: Of, number: number): Promise<void> { await gh(copy.place, ["pr", "close", String(number), "-R", await repoOf(copy.place)]); }
/** The run and the job in the address of a check of GitHub's own. */
const runIn = (url: string | null): { run: string; job?: string } | null => { const m = /\/actions\/runs\/(\d+)(?:\/job\/(\d+))?/.exec(url ?? ""); return m ? { run: m[1]!, ...(m[2] ? { job: m[2] } : {}) } : null; };
export async function checkAgain(copy: Of, url: string | null): Promise<void> { const r = runIn(url); if (!r) throw new HostError("other", "this check does not run on GitHub itself, so KILN cannot start it again"); await gh(copy.place, ["run", "rerun", r.run, "--failed", "-R", await repoOf(copy.place)]); }
/** The end of what a failed check said. Null: GitHub does not give it. */
export async function outputOf(copy: Of, url: string | null, most = 12_000): Promise<string | null> { const r = runIn(url); if (!r) return null; const said = await gh(copy.place, ["run", "view", r.run, ...(r.job ? ["--job", r.job] : []), "--log-failed", "-R", await repoOf(copy.place)]).catch(() => null); return said?.trim() ? said.slice(-most) : null; }

// ── main ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const isIn = (place: string, a: string, b: string): Promise<boolean> => gitIn(place, ["merge-base", "--is-ancestor", a, b]).then(() => true, () => false), tidyPath = (p: string): string => p.replace(/[\x00-\x1f\x7f]/g, " ");
/** Both together, without touching a file. */
export async function together(place: string, a: string, b: string): Promise<{ tree: string; conflicts: string[] }> {
  const run = (await new Promise<string>((yes, no) => { execFile("git", ["-c", "core.hooksPath=/dev/null", "-c", "core.quotePath=false", "merge-tree", "--write-tree", "--name-only", "--no-messages", "-z", a, b], { cwd: place, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }, (e, out, err) => (e && (e as { code?: unknown }).code !== 1 ? no(new CopyError(`git merge-tree failed: ${tidy(err || e.message)}`)) : yes(out))); })).split("\0").filter(Boolean);
  return { tree: run[0]!, conflicts: [...new Set(run.slice(1))] };
}
export interface MainNow { /** The newest main. */ commit: string; name: string; /** Commits that the branch does not have yet. */ ahead: number; conflicts: string[]; /** The code host could be asked. Null: there is none. */ asked: boolean | null }
export async function mainNow(copy: Of, o: { ask?: boolean } = {}): Promise<MainNow> {
  const m = await mainOf(copy.place, o), ahead = Number((await gitIn(copy.place, ["rev-list", "--count", m.commit, "--not", "HEAD"])).trim());
  return { commit: m.commit, name: m.name, asked: m.asked, ahead, conflicts: ahead === 0 ? [] : (await together(copy.place, "HEAD", m.commit)).conflicts };
}
/** Whether main, as this machine knows it, has this commit. */
export async function inMain(copy: Of, commit: string): Promise<boolean> { return isIn(copy.place, commit, (await mainOf(copy.place, { ask: false })).commit); }
/** Files of which the last commit still holds both sides. */
export async function openConflicts(place: string): Promise<string[]> { return (await gitIn(place, ["log", "-1", "--format=%(trailers:key=KILN-Conflict,valueonly)"])).split("\n").filter(Boolean); }
/** The newest main that was brought into the branch. From it on, everything is the feature's own. */
export async function mainIn(copy: Pick<Copy, "place" | "base">): Promise<string | null> { return /^main:([0-9a-f]{40,64})$/m.exec(await gitIn(copy.place, ["log", "--first-parent", "--format=%(trailers:key=KILN-Step,valueonly)", `${copy.base}..HEAD`]))?.[1] ?? null; }
/** Brings the newest main into the branch, with a commit that has both as parents: what was approved and tested stays what it is. With conflicts nothing happens, unless `mark`: then the commit holds both sides of them, for somebody to settle in the next. */
export async function bringMain(copy: Of, o: { feature: string; mark?: boolean; ask?: boolean }): Promise<MainNow & { brought: boolean }> {
  const open = await openConflicts(copy.place); if (open.length > 0) return { commit: (await mainIn(copy)) ?? "", name: copy.baseName, asked: null, ahead: 0, conflicts: open, brought: true };
  const m = await mainNow(copy, o); if (m.ahead === 0 || (m.conflicts.length > 0 && !o.mark)) return { ...m, brought: false };
  const { tree, conflicts } = await together(copy.place, "HEAD", m.commit), tail = [`KILN-Feature: ${o.feature}`, `KILN-Step: main:${m.commit}`, ...conflicts.map((c) => `KILN-Conflict: ${tidyPath(c)}`)].join("\n");
  const made = (await gitIn(copy.place, ["commit-tree", tree, "-p", "HEAD", "-p", m.commit, "-m", conflicts.length > 0 ? `Bring in ${m.name}, with conflicts to settle` : `Bring in ${m.name}`, "-m", tail])).trim();
  await gitIn(copy.place, ["merge", "--quiet", "--ff-only", "--no-verify", made]); return { ...m, conflicts, brought: true };
}
/** Files among these that still have the marks of a conflict. */
export async function stillMarked(place: string, files: readonly string[]): Promise<string[]> { const out: string[] = []; for (const f of files) { const t = await readFile(join(place, f), "utf8").catch(() => ""); if (/^(<{7} |>{7} )/m.test(t)) out.push(f); } return out; }

export interface Theirs { commit: string; by: string; subject: string }
/** What somebody else has put on the branch at the code host. */
export async function theirsOf(copy: Of): Promise<Theirs[]> {
  await hostGit(copy.place, ["fetch", "--quiet", "--no-tags", "origin", `+refs/heads/${copy.branch}:refs/remotes/origin/${copy.branch}`], 30_000);
  return (await gitIn(copy.place, ["log", "--format=%H%x00%an%x00%s", `HEAD..refs/remotes/origin/${copy.branch}`])).split("\n").filter(Boolean).slice(0, 100).map((l) => { const [commit, by, subject] = l.split("\0"); return { commit: commit!, by: by ?? "", subject: subject ?? "" }; });
}
/** Takes these commits into the copy. */
export async function takeTheirs(copy: Of, feature: string): Promise<{ took: Theirs[]; conflicts: string[] }> {
  const took = await theirsOf(copy); if (took.length === 0) return { took, conflicts: [] }; const from = `refs/remotes/origin/${copy.branch}`;
  if (await isIn(copy.place, "HEAD", from)) { await gitIn(copy.place, ["merge", "--quiet", "--ff-only", "--no-verify", from]); return { took, conflicts: [] }; }
  const { tree, conflicts } = await together(copy.place, "HEAD", from); if (conflicts.length > 0) return { took: [], conflicts };
  const made = (await gitIn(copy.place, ["commit-tree", tree, "-p", "HEAD", "-p", from, "-m", "Bring in what others added to the branch", "-m", `KILN-Feature: ${feature}`])).trim(); await gitIn(copy.place, ["merge", "--quiet", "--ff-only", "--no-verify", made]); return { took, conflicts: [] };
}
/** FR-038, a project without a code host: the approved commit goes into the main branch of this machine. A main that has moved on is not merged over. Where a folder has main open, Git changes its files too, and refuses when a change of the person's is in the way. */
export async function mergeHere(copy: Of, o: { commit: string; feature: string; title: string }): Promise<{ state: "merged"; commit: string; made: boolean } | { state: "moved" }> {
  const ref = `refs/heads/${copy.baseName}`, main = (await gitIn(copy.place, ["rev-parse", "--verify", `${ref}^{commit}`])).trim(); if (await isIn(copy.place, o.commit, main)) return { state: "merged", commit: main, made: false };
  if (!(await isIn(copy.place, main, o.commit))) return { state: "moved" };
  const made = (await gitIn(copy.place, ["commit-tree", `${o.commit}^{tree}`, "-p", main, "-p", o.commit, "-m", o.title, "-m", `KILN-Feature: ${o.feature}`])).trim();
  const open = (await gitIn(copy.place, ["worktree", "list", "--porcelain"])).split("\n\n").find((w) => w.split("\n").includes(`branch ${ref}`)), at = open && /^worktree (.+)$/m.exec(open)?.[1];
  if (at) await gitIn(at, ["merge", "--quiet", "--ff-only", "--no-verify", made]).catch((e: Error) => { throw new CopyError(`main is open in a folder where it cannot be changed: ${tidy(e.message)}`); }); else await gitIn(copy.place, ["update-ref", "-m", `KILN: ${o.feature}`, ref, made, main]);
  if ((await headOfRef(copy.place, ref)) !== made) throw new CopyError("main was changed at the same moment"); return { state: "merged", commit: made, made: true };
}
const headOfRef = async (place: string, ref: string): Promise<string> => (await gitIn(place, ["rev-parse", "--verify", ref])).trim();
