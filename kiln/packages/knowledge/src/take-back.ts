// r56 (FR-074, research R1 of the plan's risks): taking back an ingest. What would change is worked out beside the files, without touching one. So it can be shown first, and a conflict changes nothing.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findCommitForUnit, gitWith as git, inTurn, willChange, vaultFileAt } from "./vault.ts";

export interface TakenBack { /** What the page would be: gone, as it was before, or there again. */ path: string; what: "goes" | "changes" | "returns" }
export interface BackPlan { commit: string; onto: string; tree: string; changes: TakenBack[]; digest: string }
export type NoPlan = { why: string; conflicts?: string[] };
/** Each of these lists every page, one to a line. Two ingests after one another always touch the same place in them, and that is no disagreement. */
const LISTS = ["index.md", "log.md"];

async function ok(cwd: string, args: string[], o: { env?: Record<string, string>; input?: string } = {}): Promise<string> { const r = await git(cwd, args, o); if (r.code !== 0) throw new Error(`git ${args[0]}: ${r.err.trim() || r.out.trim()}`); return r.out; }
const at = async (vault: string, commit: string, path: string): Promise<string> => { const r = await git(vault, ["show", `${commit}:${path}`]); return r.code === 0 ? r.out : ""; };
/** The list as it is now, without the lines this ingest added, and with the ones it took out at the end. */
export function listWithout(now: string, before: string, after: string): string {
  const count = (text: string): Map<string, number> => { const m = new Map<string, number>(); for (const l of text.split("\n")) if (l.trim() !== "") m.set(l, (m.get(l) ?? 0) + 1); return m; }, was = count(before), became = count(after);
  const added = new Map([...became].map(([l, n]) => [l, n - (was.get(l) ?? 0)] as const).filter(([, n]) => n > 0)), here = count(now);
  const kept = now.split("\n").filter((l) => { const n = added.get(l) ?? 0; if (n > 0) added.set(l, n - 1); return n <= 0; });
  const lost = [...was].filter(([l, n]) => n > (became.get(l) ?? 0) && !here.has(l)).map(([l]) => l);
  return `${kept.join("\n").replace(/\n*$/, "")}${lost.length > 0 ? `\n${lost.join("\n")}` : ""}\n`;
}

/** r64 (R6): lines about related pages were added after the ingest, so they would count as later changes. `first`: the pages without them, for these new and changed pages of the ingest. `then`: puts back on a page that stays what still leads somewhere. */
export interface Links { first(goes: readonly string[], changed: readonly string[], commit: string): Promise<Map<string, string>>; then(path: string, text: string): string }
/** A tree with these texts in place of the files. */
async function treeWith(vault: string, tree: string, texts: ReadonlyMap<string, string>): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "kiln-back-")), env = { GIT_INDEX_FILE: join(dir, "index") };
  try {
    await ok(vault, ["read-tree", tree], { env });
    for (const [path, text] of texts) { const blob = (await ok(vault, ["hash-object", "-w", "--stdin"], { input: text })).trim(); await ok(vault, ["update-index", "--add", "--cacheinfo", `100644,${blob},${path}`], { env }); }
    return (await ok(vault, ["write-tree"], { env })).trim();
  } finally { await rm(dir, { recursive: true, force: true }); }
}
/** Only what an ingest wrote can be taken back: an id is a unit's number, or that of a source kept without a model. */
export const isIngestUnit = (unit: string): boolean => /^(?:\d+|kept-[\w][\w/-]*)$/.test(unit);
export async function planTakeBack(vault: string, unit: string, links?: Links): Promise<BackPlan | NoPlan> {
  const commit = isIngestUnit(unit) ? await findCommitForUnit(vault, unit) : null;
  if (!commit) return { why: `no vault commit is known for ingest unit ${unit.slice(0, 80)}` };
  if (await findCommitForUnit(vault, `revert-${unit}`)) return { why: "this ingest was taken back already" };
  const onto = (await ok(vault, ["rev-parse", "HEAD"])).trim(), parent = (await git(vault, ["rev-parse", "--verify", "--quiet", `${commit}^`])).out.trim();
  if (!parent) return { why: "there is nothing before this ingest to go back to" };
  let from = onto, without = new Map<string, string>();
  if (links) {
    const words = (await ok(vault, ["diff-tree", "-r", "-z", "--no-renames", "--name-status", parent, commit, "--", "pages"])).split("\0"), of = (what: (s: string) => boolean): string[] => words.flatMap((w, i) => (i % 2 === 0 && w !== "" && what(w) ? [words[i + 1]] : []));
    without = await links.first(of((s) => s === "A"), of((s) => s === "M"), commit);
    if (without.size > 0) from = (await ok(vault, ["commit-tree", await treeWith(vault, onto, without), "-p", onto, "-m", "without links"])).trim(); // it stays beside the history: nothing leads to it
  }
  const merged = await git(vault, ["merge-tree", "--write-tree", "--name-only", "--no-messages", `--merge-base=${commit}`, from, parent]), [first, ...rest] = merged.out.split("\n").filter((l) => l !== "");
  if (merged.code > 1 || !/^[0-9a-f]{40,64}$/.test(first ?? "")) throw new Error(`git merge-tree: ${merged.err.trim()}`);
  const conflicts = [...new Set(rest)].filter((p) => !LISTS.includes(p));
  if (conflicts.length > 0) return { why: `later changes build on this ingest (${conflicts.join(", ")}): nothing was changed. Correct these pages by hand`, conflicts };
  let tree = first;
  if (rest.length > 0) {
    const texts = new Map<string, string>();
    for (const path of new Set(rest)) texts.set(path, listWithout(await at(vault, onto, path), await at(vault, parent, path), await at(vault, commit, path)));
    tree = await treeWith(vault, tree, texts);
  }
  if (links) {
    const kept = new Map<string, string>();
    for (const path of without.keys()) { const now = await at(vault, tree, path), text = now === "" ? "" : links.then(path, now); if (text !== now) kept.set(path, text); }
    if (kept.size > 0) tree = await treeWith(vault, tree, kept);
  }
  const words = (await ok(vault, ["diff-tree", "-r", "-z", "--no-renames", "--name-status", onto, tree])).split("\0"), changes: TakenBack[] = [];
  for (let i = 0; i + 1 < words.length; i += 2) changes.push({ path: words[i + 1], what: words[i] === "D" ? "goes" : words[i] === "A" ? "returns" : "changes" });
  if (changes.length === 0) return { why: "nothing of this ingest is left" };
  return { commit, onto, tree, changes, digest: tree.slice(0, 16) };
}

/** `digest`: what the person was shown. When it would now change something else, nothing is done. Again after a kill gives the same one commit. */
export const takeBack = (vault: string, unit: string, digest?: string, links?: Links): Promise<{ commit: string } | NoPlan> => inTurn(vault, async () => {
  const done = isIngestUnit(unit) ? await findCommitForUnit(vault, `revert-${unit}`) : null;
  if (done) return { commit: done };
  const plan = await planTakeBack(vault, unit, links);
  if ("why" in plan) return plan;
  if (digest !== undefined && digest !== plan.digest) return { why: "the knowledge base has changed since: look again at what would change" };
  const paths = plan.changes.map((c) => c.path);
  await git(vault, ["update-index", "-q", "--refresh"]);
  // after a kill between the files and the commit the files are as they shall be, and only the commit is missing
  const already = (await git(vault, ["diff", "--quiet", plan.tree, "--", ...paths])).code === 0 && (await git(vault, ["diff", "--cached", "--quiet", plan.tree, "--", ...paths])).code === 0;
  if (!already) {
    const dirty = (await ok(vault, ["status", "--porcelain", "-z", "--", ...paths])).split("\0").filter((l) => l !== "").map((l) => l.slice(3));
    if (dirty.length > 0) return { why: `${dirty.join(", ")} ${dirty.length === 1 ? "has" : "have"} changes that are not committed: commit or undo them first` };
    for (const c of plan.changes) await willChange(vault, c.path, c.what === "goes" ? null : await vaultFileAt(vault, plan.tree, c.path));
    await ok(vault, ["read-tree", "-m", "-u", plan.onto, plan.tree]);
  }
  const commit = (await ok(vault, ["commit-tree", plan.tree, "-p", plan.onto, "-m", `take back: ingest ${unit}\n\nThis reverts commit ${plan.commit}.\n\nkiln-unit: revert-${unit}`])).trim();
  await ok(vault, ["update-ref", "HEAD", commit, plan.onto]);
  return { commit };
});
