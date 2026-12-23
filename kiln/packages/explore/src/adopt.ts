// r43 T050 (FR-050 to FR-054, SC-010, SC-011, research.md R14): a factory starts with what a space has learned. The files of the space's knowledge base are read, compared with what is on disk, copied one by one and committed; then one entry in the
// factory's record says so. Each step finds what an earlier, killed attempt has done. The space is only read. A person's private questions are in another store, so they cannot come along. No gate and no approval is touched.
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { openAdminWriter } from "#durable/admin.ts";
import { acquireLock, type OwnerLock } from "#durable/owner-lock.ts";
import { appendEvent } from "#durable/record/append.ts";
import { withReader } from "#durable/record/tools.ts";
import type { BaselineDocData } from "#durable/types.ts";
import { commitUnitWork, ensureVault, listVaultFiles, readVaultFile } from "#knowledge/vault.ts";
import { alone } from "#scan/corrections.ts";
import { git } from "#scan/git.ts";
import { driftedPages, withDriftMark } from "#scan/pages.ts";
import type { ScanResult } from "#scan/task.ts";
import { ExploreError, lookAt } from "./clone.ts";
import { put } from "./keep.ts";
import { baselineOf, lastScan, statusView } from "./look.ts";
import { assertFree, listSpaces, type Home, type Space } from "./space.ts";

/** The factory that receives it. `repository` is the folder it works in. */
export interface Receiver { store: string; vault: string; repository: string }
/** `kiln.space`/`adopted` in the factory's store: the scan that came with the space. */
export interface AdoptedDoc { space?: string; commit?: string; digest?: string; exclude?: string[]; scan?: ScanResult; by?: string; at?: number }
export interface Adopted {
  space: string; commit: string;
  /** Pages of the space that are in the factory's knowledge now, and how many of them are kept answers. */
  pages: number; answers: number; corrections: number; facts: number;
  baseline: "copied" | "the factory has its own" | "none";
  /** Not copied, because the factory uses the name already. */
  inUse: string[];
  drifted: { page: string; why: string }[];
}

const digest = (data: Buffer | string): string => createHash("sha256").update(data).digest("hex");
type Files = Map<string, Buffer>;
async function filesOf(vault: string): Promise<Files> {
  const { raw, pages } = await listVaultFiles(vault), out: Files = new Map();
  for (const path of [...pages.map((p) => `pages/${p}`), ...raw.map((r) => `raw/${r}`)].sort()) if (!basename(path).startsWith(".")) out.set(path, await readFile(join(vault, path)));
  return out;
}
const digestOfAll = (files: Files): string => digest([...files].map(([path, data]) => `${digest(data)} ${path}`).join("\n"));
/** What a link calls it. Facts and corrections are not linked to, and their names repeat from scan to scan. */
const linkName = (path: string): string | null => (/^raw\/(scan|corrections)\//.test(path) ? null : basename(path, ".md").toLowerCase());

/** Throws when nothing can start from the space now. Asked before a factory is made. */
export async function assertReady(s: Space): Promise<{ commit: string; result: ScanResult }> {
  await assertFree(s);
  const [status, last] = await Promise.all([statusView(s), lastScan(s)]);
  if (status.scan.state === "interrupted" || status.scan.state === "running") throw new ExploreError(`the scan of "${s.name}" is not finished. Go on with it first: kiln explore scan ${s.name}`);
  if (!last) throw new ExploreError(`"${s.name}" has not been scanned yet, so there is nothing to start from. Scan it first: kiln explore scan ${s.name}`);
  return last;
}
export async function assertSameRepository(s: Space, repository: string): Promise<void> {
  const o = await lookAt(repository);
  if (o.firstCommit !== s.firstCommit) throw new ExploreError(`${repository} is not the repository that "${s.name}" is about (${s.repository}): its history begins at another commit`);
}
/** The scanned spaces about this repository, for the offer. */
export async function spacesFor(h: Home, repository: string): Promise<{ name: string; repository: string; commit: string }[]> {
  const spaces = (await listSpaces(h)).filter((s) => s.state === "ready");
  if (spaces.length === 0) return [];
  const { firstCommit } = await lookAt(repository), out = [];
  for (const s of spaces) { const last = s.firstCommit === firstCommit ? await lastScan(s) : null; if (last) out.push({ name: s.name, repository: s.repository, commit: last.commit }); }
  return out;
}

export async function adopt(s: Space, to: Receiver, o: { by: string }): Promise<Adopted> {
  const last = await assertReady(s);
  await assertSameRepository(s, to.repository);
  const files = await filesOf(s.knowledge), whole = digestOfAll(files);
  if (digestOfAll(await filesOf(s.knowledge)) !== whole) throw new ExploreError(`the knowledge base of "${s.name}" changed while it was read. Try again when nothing works in it`);
  const baseline = await baselineOf(s), actor = actorFor(o.by);
  let lock: OwnerLock;
  try { lock = await acquireLock(to.store, ""); } catch (e) { throw new ExploreError(`the factory is at work, and its knowledge cannot be added to meanwhile. Stop it, or wait, and try again. ${(e as Error).message}`); }
  try {
    const { inUse, drifted } = await alone(to.vault, () => bring(s, to, files, whole));
    const here = [...files.keys()].filter((p) => !inUse.includes(p)), pages = here.filter((p) => p.startsWith("pages/"));
    const w = await openAdminWriter(to.store), cause = `adopt:${s.id}:${whole.slice(0, 16)}`;
    try {
      const own = await w.snapshot<BaselineDocData>("kiln.baseline", "baseline"), mine = own?.commit === undefined || (own.commit === baseline?.commit && own.refreshedAt === baseline?.refreshedAt);
      const done = await w.run(cause, "space.adopt", { space: s.name }, async (tx) => {
        const at = Date.now();
        Object.assign(await tx.doc<AdoptedDoc>("kiln.space", "adopted", {}), { space: s.name, commit: last.commit, digest: whole, exclude: s.exclude, scan: last.result, by: actor, at });
        if (baseline?.commit !== undefined && own?.commit === undefined) {
          Object.assign(await tx.doc<BaselineDocData>("kiln.baseline", "baseline", {}), baseline);
          const count = (status: string): number => (baseline.tests ?? []).filter((t) => t.status === status).length, late = count("timed-out");
          await appendEvent(tx, { type: "baseline.refreshed", subject: "factory", at, actor, cause, data: { commit: baseline.commit, testsPassing: count("passing"), testsFailing: count("failing"), testsFlaky: count("flaky"), ...(late > 0 ? { testsTimedOut: late } : {}) } });
        }
        await appendEvent(tx, { type: "explore.adopted", subject: "factory", at, actor, cause, data: { space: s.name, commit: last.commit, pages: pages.length, digest: whole, by: actor } });
        return { ok: true };
      }, actor);
      if (done.status === "refused") throw new ExploreError(`the factory's record refused it: ${done.reason}`);
      return {
        space: s.name, commit: last.commit, pages: pages.length, answers: pages.filter((p) => p.startsWith("pages/answers/")).length, corrections: here.filter((p) => p.startsWith("raw/corrections/")).length, facts: here.filter((p) => p.startsWith("raw/scan/")).length,
        baseline: baseline?.commit === undefined ? "none" : mine ? "copied" : "the factory has its own", inUse, drifted,
      };
    } finally {
      await w.close();
    }
  } finally {
    lock.release();
  }
}

/** The files, their lines in the index and the marks of drift, committed. */
async function bring(s: Space, to: Receiver, files: Files, whole: string): Promise<{ inUse: string[]; drifted: { page: string; why: string }[] }> {
  const { vault } = to, unit = `explore-adopt-${s.id}-${whole.slice(0, 16)}`;
  await ensureVault(vault);
  const theirs = await listVaultFiles(vault), names = new Map([...theirs.pages.map((p) => `pages/${p}`), ...theirs.raw.map((r) => `raw/${r}`)].filter((p) => !basename(p).startsWith(".")).map((p) => [linkName(p), p] as const).filter(([n]) => n !== null));
  const inUse: string[] = [], here: string[] = [];
  const same = (a: string, b: string): boolean => a === b || withDriftMark(a, false) === withDriftMark(b, false); // an earlier attempt may have marked it
  for (const [path, data] of files) {
    const now = await readVaultFile(vault, path), text = data.toString("utf8"), name = linkName(path), other = name === null ? undefined : names.get(name);
    if (now !== undefined ? !same(now, text) : other !== undefined && other !== path) { inUse.push(path); continue; }
    here.push(path);
    if (now !== undefined) continue;
    await put(vault, path, text);
    if (digest(await readFile(join(vault, path))) !== digest(data)) throw new ExploreError(`the copy of ${path} is not the same as the original. Nothing was recorded; try again`);
  }
  const index = (await readVaultFile(vault, "index.md")) ?? "# Index\n", came = new Set(here.map((p) => basename(p, ".md")));
  const lines = ((await readVaultFile(s.knowledge, "index.md")) ?? "").split("\n").filter((l) => { const link = /^- \[\[([^\]]+)\]\]/.exec(l)?.[1]; return link !== undefined && came.has(link) && !index.includes(`[[${link}]]`); });
  if (lines.length > 0) await put(vault, "index.md", `${index.trimEnd()}\n${/^- /m.test(index) ? "" : "\n"}${lines.join("\n")}\n`);
  await commitWhatIsNew(vault, unit, [...here, "index.md"], `what the explore space "${s.name}" has learned`);
  const commit = (await lookAt(to.repository)).commit, mine = new Set(here), drifted = (await driftedPages(vault, commit, to.repository)).filter((d) => mine.has(d.page)), gone = new Set(drifted.map((d) => d.page));
  for (const path of here.filter((p) => p.startsWith("pages/"))) {
    const text = (await readVaultFile(vault, path))!, marked = withDriftMark(text, gone.has(path));
    if (marked !== text) await put(vault, path, marked);
  }
  await commitWhatIsNew(vault, `${unit}-drift-${commit.slice(0, 12)}`, here, "pages whose code has changed since are marked");
  return { inUse, drifted };
}
/** Only these paths, and only when there is something to commit. In parts, because a command line has a limit. */
async function commitWhatIsNew(vault: string, unit: string, paths: string[], message: string): Promise<void> {
  const wanted = new Set(paths), open = (await git(vault, ["status", "--porcelain", "-z", "--no-renames", "--untracked-files=all"])).split("\0").map((l) => l.slice(3)).filter((p) => wanted.has(p)).sort();
  if (open.every((p) => p === "index.md")) return; // a change of somebody else's
  for (let i = 0; i < open.length; i += 500) {
    const part = open.slice(i, i + 500);
    await commitUnitWork(vault, `${unit}-${digest(part.join("\n")).slice(0, 8)}`, part, message);
  }
}
export const adoptedIn = async (store: string): Promise<AdoptedDoc | undefined> => (existsSync(store) ? withReader(store, (r) => r.snapshot<AdoptedDoc>("kiln.space", "adopted")) : undefined);
