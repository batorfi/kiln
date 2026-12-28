// `packages/knowledge/src/vault.ts` (r23 research.md R7): the ONE seam to the system's own `git` binary, plus
// plain-fs helpers for the vault's own files. No new npm dependency (research.md R7) — `git` is already a hard
// prerequisite of working in this repository at all.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { lstat, mkdir, readFile, rename, readdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { hasTurn, takeTurn, waitsForTurn, whoHasTurn, type Writer } from "#durable/turns.ts";

export class VaultGitError extends Error {
  override name = "VaultGitError";
}

/** What writes to the history or to its index. Somebody else's git may be at it: then it is waited for. */
const WRITES = new Set(["add", "commit", "read-tree", "update-index", "update-ref", "reset", "checkout", "init"]), PATIENCE_MS = 10_000;
const pause = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
/** r56: git with a given input or index, and its exit code as an answer: a comparison and a merge say something by it. */
export async function gitWith(cwd: string, args: string[], o: { env?: Record<string, string>; input?: string } = {}): Promise<{ code: number; out: string; err: string }> {
  const writes = WRITES.has(args[0]), pid = writes && ownsTurn(cwd) ? join(turnAt(cwd)!, "git") : undefined;
  for (const from = Date.now(); ;) {
    const r = await new Promise<{ code: number; out: string; err: string }>((done) => {
      const child = execFile("git", args, { cwd, env: { ...process.env, ...o.env }, maxBuffer: 64 * 1024 * 1024 }, (e, out, err) => done({ code: e ? (typeof e.code === "number" ? e.code : 128) : 0, out, err: err || (e && typeof e.code !== "number" ? e.message : "") }));
      if (pid && child.pid) writeFileSync(pid, String(child.pid)); // it goes on when this process is killed, and the next writer has to wait for it
      child.stdin?.on("error", () => {}); child.stdin?.end(o.input ?? "");
    });
    if (pid) rmSync(pid, { force: true });
    if (!writes || r.code === 0 || !/\.lock': File exists/.test(r.err)) return r;
    if (Date.now() - from > PATIENCE_MS) return { ...r, err: `another program uses git in this knowledge base and holds its lock (${/'([^']+\.lock)'/.exec(r.err)?.[1] ?? "index.lock"}). Nothing was committed: end that program, or remove the file if none runs\n${r.err}` };
    await pause(100);
  }
}
async function git(vaultPath: string, args: string[]): Promise<string> {
  const r = await gitWith(vaultPath, args);
  if (r.code !== 0) throw new VaultGitError(`git ${args.join(" ")} failed in ${vaultPath}: ${r.err}`);
  return r.out;
}

// ── turns (r66, research.md R8 and R9) ──
/** Beside the lock and in the Git folder, so in no commit. Null: there is no history here yet. */
function turnAt(vaultPath: string): string | null {
  const dot = join(vaultPath, ".git"), s = statSync(dot, { throwIfNoEntry: false });
  if (!s) return null;
  if (s.isDirectory()) return join(dot, "kiln-turn");
  const to = /^gitdir: (.+)$/m.exec(readFileSync(dot, "utf8"))?.[1]; // a work tree of a repository that is elsewhere
  return to ? join(resolve(vaultPath, to.trim()), "kiln-turn") : null;
}
const ownsTurn = (vaultPath: string): boolean => { const at = turnAt(vaultPath); return at !== null && hasTurn(at); };
/** Who writes into this base now, for a person who waits. */
export const whoWrites = (vaultPath: string): Writer | null => { const at = turnAt(vaultPath); return at ? whoHasTurn(at) : null; };
/** r66 T028: this process waits for its turn here: for whom, and since when. */
export const waitsToWrite = (vaultPath: string): Writer | null => { const at = turnAt(vaultPath); return at ? waitsForTurn(at) : null; };

const early = new Map<string, Promise<unknown>>();
/** One change to a knowledge base after another, of all factories, commands and pages on this machine: the page, the list and the commit are one turn. No model is asked in it and nothing is fetched. A turn inside a turn goes on in it. */
export function inTurn<T>(vaultPath: string, run: () => Promise<T>): Promise<T> {
  const at = turnAt(vaultPath);
  if (at) return takeTurn(at, run, { onLeft: (left) => putBack(vaultPath, at, left), onFailed: () => putBack(vaultPath, at) });
  const mine = (early.get(vaultPath) ?? Promise.resolve()).then(run, run); // nothing is there yet, so nobody else writes
  early.set(vaultPath, mine.catch(() => {}));
  return mine;
}

interface Note { path: string; before: string | null; /** Of the text that is written; null: the file goes. */ digest: string | null }
interface FolderNote { folder: string; but?: string }
const digestOf = (text: string): string => createHash("sha256").update(text).digest("hex");
let notes = 0;
function keep(vaultPath: string, note: Note | FolderNote): void {
  const at = turnAt(vaultPath);
  if (!at || !hasTurn(at)) return;
  const name = join(at, `${String(++notes).padStart(9, "0")}.note`);
  writeFileSync(`${name}.new`, JSON.stringify(note)); renameSync(`${name}.new`, name);
}
/** To be said before a file is changed in a turn. After a kill, a file with exactly this text and in no commit is put back; one with any other text was changed by a person, and stays. */
export const willChange = async (vaultPath: string, path: string, text: string | null): Promise<void> => keep(vaultPath, { path, before: (await readVaultFile(vaultPath, path)) ?? null, digest: text === null ? null : digestOf(text) });
/** The same for a folder that KILN writes anew as a whole. After a kill it is as the last commit has it. */
export const willReplace = (vaultPath: string, folder: string, but?: string): void => keep(vaultPath, { folder, ...(but ? { but } : {}) });

const lives = async (pid: number): Promise<boolean> => { try { process.kill(pid, 0); } catch { return false; } return new Promise((done) => execFile("ps", ["-p", String(pid), "-o", "comm="], (e, out) => done(!e && /git/.test(out)))); };
/** What a turn left half written: finished, or taken back. */
async function putBack(vaultPath: string, at: string, left?: Writer): Promise<void> {
  const pid = Number(await readFile(join(at, "git"), "utf8").catch(() => "0"));
  for (const until = Date.now() + PATIENCE_MS; pid > 0 && Date.now() < until && (await lives(pid)); ) await pause(25);
  const gitDir = dirname(at), branch = /^ref: (\S+)/.exec(await readFile(join(gitDir, "HEAD"), "utf8").catch(() => ""))?.[1];
  for (const lock of left ? ["index", "HEAD", ...(branch ? [branch] : [])].map((n) => join(gitDir, `${n}.lock`)) : []) {
    const held = statSync(lock, { throwIfNoEntry: false });
    if (held && held.mtimeMs >= left!.since - 1000) rmSync(lock, { force: true }); // of the git that was killed with the writer
  }
  const all = (await readdir(at).catch(() => [] as string[])).filter((n) => n.endsWith(".note")).sort().reverse(), done = new Set<string>();
  for (const n of all) {
    const note = JSON.parse(await readFile(join(at, n), "utf8")) as Note | FolderNote;
    if ("folder" in note) {
      const spec = [note.folder, ...(note.but ? [`:(exclude)${note.but}`] : [])];
      await gitWith(vaultPath, ["reset", "-q", "--", ...spec]);
      await gitWith(vaultPath, ["clean", "-fdqx", "--", ...spec]);
      await gitWith(vaultPath, ["checkout", "-q", "HEAD", "--", ...spec]);
      continue;
    }
    const { path, before, digest } = note, of = (t: string | null | undefined): string | null => (typeof t === "string" ? digestOf(t) : null);
    await rm(partialOf(join(vaultPath, path)), { force: true });
    if (done.has(path)) continue;
    const now = of(await readVaultFile(vaultPath, path)), head = of(await committedVaultFile(vaultPath, path));
    if (now === head && head === digest) { done.add(path); continue; } // it got as far as the commit
    if (now !== digest) continue; // a person has changed it since, or it was never written
    if (before === null) await rm(join(vaultPath, path), { force: true }); else await writeWhole(vaultPath, path, before);
    const staged = await gitWith(vaultPath, ["show", `:${path}`]);
    if ((staged.code === 0 ? digestOf(staged.out) : null) === digest && head !== digest) await gitWith(vaultPath, ["reset", "-q", "--", path]);
  }
}

const AGENTS_TEMPLATE = `# The factory wiki's schema

A page cites every claim back to a \`raw/\` source or another page, via a \`[[wikilink]]\`. Front-matter uses only
simple property types (text, number, date, checkbox, list, link) — never a nested object. File names are
globally unique across the whole vault (\`raw/\` and \`pages/\` share one namespace).
`;
const INDEX_TEMPLATE = `# Index

Every page in this vault, one line each. Kept current by the keeper on every ingest.
`;
const LOG_TEMPLATE = `# Log

Projected from this vault's own \`wiki.*\` events — never hand-edited.
`;

/** First use (FR-030-035, contracts/vault-and-package.md): a fresh git repo, scaffolded with
 * contract-valid \`AGENTS.md\`/\`index.md\`/\`log.md\` — UTF-8, LF, no BOM. Idempotent: a second call against an
 * already-initialized vault is a no-op (checked via the presence of \`.git\`, never re-run blindly). */
export function ensureVault(vaultPath: string): Promise<void> {
  const known = begun.get(vaultPath);
  if (known && existsSync(join(vaultPath, ".git"))) return known; // also while another caller in this process is still at it
  const p = scaffold(vaultPath);
  begun.set(vaultPath, p);
  p.catch(() => begun.delete(vaultPath));
  return p;
}
const begun = new Map<string, Promise<void>>();
async function scaffold(vaultPath: string): Promise<void> {
  // r43 T053: a kill between `git init` and the first commit left a `.git` and no commit, and the scaffold was never committed. What is missing is made up.
  // A `.git` without a HEAD is no repository, and git would answer from one further up.
  const dot = join(vaultPath, ".git"), there = (): boolean => statSync(dot, { throwIfNoEntry: false })?.isFile() === true || existsSync(join(dot, "HEAD"));
  const fresh = !there(), begunAlready = async (): Promise<boolean> => there() && (await gitWith(vaultPath, ["rev-parse", "--verify", "--quiet", "HEAD"])).code === 0;
  if (!fresh && (await begunAlready())) return;
  await mkdir(join(vaultPath, "raw"), { recursive: true });
  await mkdir(join(vaultPath, "pages"), { recursive: true });
  if (fresh) await mkdir(dot, { recursive: true }); // the place of the lock: two that begin a base at once would be in each other's way in `git init` already
  await inTurn(vaultPath, async () => {
    if (await begunAlready()) return; // another process was at it in the same moment
    await git(vaultPath, ["init", "-q"]);
    for (const [name, text] of [["AGENTS.md", AGENTS_TEMPLATE], ["index.md", INDEX_TEMPLATE], ["log.md", LOG_TEMPLATE]]) if (!((await readVaultFile(vaultPath, name)) ?? "")) await writeVaultFile(vaultPath, name, text);
    await git(vaultPath, ["add", ...(fresh ? ["-A"] : ["AGENTS.md", "index.md", "log.md"])]);
    // T037 (found running T040's own manual quickstart): the scaffold commit is a SYSTEM action, never a
    // Curator's — it carries the SAME `kiln-unit:` trailer shape `commitUnitWork` uses, so `listUncuratedCommits`
    // excludes it for free, never a spurious `wiki.schema-changed` on first use.
    await git(vaultPath, ["commit", "-q", "-m", "wiki: scaffold the vault\n\nkiln-unit: scaffold"]);
  });
}

/** Copies a source file into `raw/<slug>.md` verbatim, uncommitted — the ingest's caller commits it together
 * with whatever pages the keeper writes, as ONE commit (contracts/ingest.md step 3-4). Refuses to overwrite an
 * existing `raw/` file (FR-011's immutability — contracts/ingest.md step 6). `slug` may itself contain a `/`
 * (e.g. `record/<gateId>`, r24 research.md R7) — the containing directory is created first, since `raw/` only
 * ever pre-existed for a flat slug. */
export async function addRawSource(vaultPath: string, slug: string, content: string): Promise<string> {
  const path = join(vaultPath, "raw", `${slug}.md`);
  const exists = await readFile(path, "utf8").then(() => true).catch(() => false);
  if (exists) throw new Error(`raw/${slug}.md already exists — a source is never rewritten (FR-011)`);
  await writeVaultFile(vaultPath, `raw/${slug}.md`, content); // r43 T032: whole or not at all. A source cut short by a kill would never be written again, because a source is never rewritten
  return path;
}

/** r34: takes back a source that no commit has yet. One that is committed stays (FR-011). */
export async function removeUncommittedSource(vaultPath: string, slug: string): Promise<void> {
  if ((await committedVaultFile(vaultPath, `raw/${slug}.md`)) === null) await rm(join(vaultPath, "raw", `${slug}.md`), { force: true });
}

export async function readVaultFile(vaultPath: string, relativePath: string): Promise<string | undefined> {
  return readFile(join(vaultPath, relativePath), "utf8").catch(() => undefined);
}

export async function writeVaultFile(vaultPath: string, relativePath: string, content: string): Promise<void> {
  await willChange(vaultPath, relativePath, content);
  await writeWhole(vaultPath, relativePath, content);
}
const partialOf = (full: string): string => join(dirname(full), `.${basename(full)}.partial`);
/** Whole or not at all: a page that a kill cut short would look finished. */
async function writeWhole(vaultPath: string, path: string, text: string): Promise<void> {
  const full = join(vaultPath, path);
  if ((await lstat(full).catch(() => null))?.isSymbolicLink()) return writeFile(full, text, "utf8"); // somebody keeps this page elsewhere
  await mkdir(dirname(full), { recursive: true });
  await writeFile(partialOf(full), text, "utf8");
  await rename(partialOf(full), full);
}
export async function removeVaultFile(vaultPath: string, relativePath: string): Promise<void> {
  await willChange(vaultPath, relativePath, null);
  await rm(join(vaultPath, relativePath), { force: true });
}

export async function pageExists(vaultPath: string, pageSlug: string): Promise<boolean> {
  return readFile(join(vaultPath, "pages", `${pageSlug}.md`), "utf8").then(() => true).catch(() => false);
}

/** Every `raw/` and `pages/` file name, for the vault-contract's global-uniqueness check (US4/FR-032) and for
 * the keeper's own read access to "what already exists" without yet another tool. `raw/` is listed recursively
 * (r24 research.md R7/data-model.md §1: `raw/record/<slug>.md` is a real subdirectory now) so a digest or
 * learning source is never mistaken for a bare directory entry; so is `pages/` since r59, whose concept pages have
 * folders of their own. */
export async function listVaultFiles(vaultPath: string): Promise<{ raw: string[]; pages: string[] }> {
  const below = async (root: string): Promise<string[]> => (await readdir(root, { recursive: true, withFileTypes: true }).catch(() => [])).filter((e) => e.isFile()).map((e) => relative(root, join(e.parentPath ?? e.path, e.name)).split(sep).join("/"));
  const [raw, pages] = await Promise.all([below(join(vaultPath, "raw")), below(join(vaultPath, "pages"))]);
  return { raw, pages };
}

/** research.md R4: the finalize step. Commits EXACTLY the paths the caller names (never `git add -A`, so an
 * unrelated, concurrent Curator edit already on disk is never swept into this commit — contracts/ingest.md
 * step 3, Edge Case). `unitId` lands in the commit's own trailer, the join key `--grep` resumability and
 * `wiki.page-edited` detection both read back (research.md R4, R7). Idempotent: if a commit for `unitId`
 * already exists, this is a no-op that returns that commit's hash instead of creating a second one. */
export async function commitUnitWork(vaultPath: string, unitId: string, paths: string[], summary: string, o: { evenIfSame?: boolean } = {}): Promise<string | null> {
  if (paths.length === 0) return null;
  return inTurn(vaultPath, async () => {
    const existing = await findCommitForUnit(vaultPath, unitId);
    if (existing) return existing;
    await git(vaultPath, ["add", "--", ...paths]);
    // r56: `--only`, or what a person had staged for a commit of their own would go with it
    const known = (await Promise.all(paths.map(async (p) => [p, (await git(vaultPath, ["ls-files", "--", p])) !== "" || (await git(vaultPath, ["ls-tree", "HEAD", "--", p])) !== ""] as const))).filter(([, k]) => k || !o.evenIfSame).map(([p]) => p); // a folder with nothing in it yet is no path to git
    await git(vaultPath, ["commit", "-q", ...(o.evenIfSame ? ["--allow-empty"] : []), "-m", `${summary}\n\nkiln-unit: ${unitId}`, "--only", ...(known.length > 0 ? ["--", ...known] : [])]);
    return (await findCommitForUnit(vaultPath, unitId)) ?? null;
  });
}

/** The idempotency check research.md R4 describes: a hit means a prior finalize already landed this unit's
 * commit (e.g. after a crash and resume) — the caller skips re-committing and only retries the event side,
 * which `f.commands.run`'s own key-based idempotency already covers. */
export async function findCommitForUnit(vaultPath: string, unitId: string): Promise<string | null> {
  unitId = unitId.replace(/[.*[^$\\]/g, "\\$&"); // r56: it is looked for as it is written
  const out = await git(vaultPath, ["log", "--all", `--grep=kiln-unit: ${unitId}$`, "--format=%H"]).catch(() => "");
  const hash = out.trim().split("\n")[0];
  return hash && hash.length > 0 ? hash : null;
}

/** r56 (FR-067, FR-068): one page a person wrote, committed under their name and nothing else with it. Without KILN's own mark, so that it is recorded as any edit in an ordinary editor is, also after a kill. */
export async function commitPersonsPage(vaultPath: string, path: string, person: string, summary: string): Promise<string> {
  await git(vaultPath, ["add", "--", path]);
  await git(vaultPath, ["commit", "-q", `--author=${person.replace(/^human@/, "")} <${person}>`, "-m", summary, "--only", "--", path]);
  return (await git(vaultPath, ["log", "-1", "--format=%H", "--", path])).trim();
}

/** r64: lines about related pages, in one commit. With KILN's mark, so that it is found again after a kill and is not taken for an edit of the text; under a person's name when they decided it. */
export async function commitRelations(vaultPath: string, unit: string, paths: string[], person: string | null, summary: string): Promise<string> {
  await git(vaultPath, ["commit", "-q", ...(person ? [`--author=${person.replace(/^human@/, "")} <${person}>`] : []), "-m", `${summary}\n\nkiln-unit: ${unit}`, "--only", "--", ...paths]);
  return (await findCommitForUnit(vaultPath, unit))!;
}

/** r34: the files one commit changed. */
export async function filesInCommit(vaultPath: string, commit: string): Promise<string[]> {
  return (await git(vaultPath, ["show", "--format=", "--name-only", commit])).split("\n").filter((l) => l !== "");
}
/** r34: a file as the last commit has it — `null` when that commit has no such file. */
export async function committedVaultFile(vaultPath: string, relativePath: string): Promise<string | null> {
  return git(vaultPath, ["show", `HEAD:${relativePath}`]).catch(() => null);
}

/** r59: a file as one named commit has it — `null` when it has none. */
export async function vaultFileAt(vaultPath: string, commit: string, relativePath: string): Promise<string | null> {
  if (!/^[0-9a-f]{7,64}$/.test(commit)) return null;
  return git(vaultPath, ["show", `${commit}:${relativePath}`]).catch(() => null);
}

/** Every commit (oldest first) that ever touched `relativePath` — used by `lint.ts`'s own immutability check
 * (FR-011): a `raw/` file with more than one such commit was rewritten after its first landing, a vault-
 * contract violation to report (contracts/ingest.md step 6), never a hard failure of whatever caused it. */
export async function commitsTouching(vaultPath: string, relativePath: string): Promise<string[]> {
  const out = await git(vaultPath, ["log", "--follow", "--format=%H", "--", relativePath]).catch(() => "");
  return out.trim().split("\n").filter((h) => h.length > 0).reverse();
}

/** r34: every committed page with the last commit that changed it, and when (ms). One pass over the log. r64: a commit that only sets links between pages is no update of them, or it would put off a review that is due. */
export async function lastPageCommits(vaultPath: string): Promise<{ page: string; commit: string; at: number }[]> {
  const present = new Set((await git(vaultPath, ["ls-tree", "-r", "-z", "--name-only", "HEAD", "pages"]).catch(() => "")).split("\0").filter((p) => p.endsWith(".md")));
  const out = new Map<string, { page: string; commit: string; at: number }>();
  let current = { commit: "", at: 0 }, links = false;
  // "-z" leaves names as they are; each commit's own line starts the block of its files
  for (const part of (await git(vaultPath, ["log", "-z", "--name-only", "--no-renames", "--format=%x01%H %ct %(trailers:key=kiln-unit,valueonly,separator=%x2C)", "--", "pages"]).catch(() => "")).split(/[\0\n]/)) {
    if (part.startsWith("\x01")) {
      const [commit, seconds, unit] = part.slice(1).split(" ");
      links = /^related-/.test(unit ?? "");
      current = { commit, at: Number(seconds) * 1000 };
    } else if (!links && present.has(part) && !out.has(part)) out.set(part, { page: part, ...current });
  }
  return [...out.values()];
}

/** The author of HEAD — for Curator-attribution detection (contracts/lint-and-curator.md). */
export async function headCommitAuthor(vaultPath: string): Promise<{ commit: string; author: string } | null> {
  const out = await git(vaultPath, ["log", "-1", "--format=%H%x09%ae"]).catch(() => "");
  const [commit, author] = out.trim().split("\t");
  return commit && author ? { commit, author } : null;
}

export interface UncuratedCommit {
  commit: string;
  author: string;
  files: string[];
}

/** contracts/lint-and-curator.md: every commit anywhere in the vault's history that carries NO `kiln-unit:`
 * trailer — i.e. one the keeper's own finalize step (`commitUnitWork`) never made, so a human (or anything
 * else) committed to the vault directly outside the keeper's own conversation. Re-scans the WHOLE history on
 * every call (constitution IX, same discipline `findCommitForUnit` already follows) — the caller's own
 * `commands.run` key (`wiki-page-edited:<commit>:<page>`, `wiki-schema-changed:<commit>`) is what makes
 * repeating this scan on every `kiln wiki *` invocation idempotent, never a second cursor kept here. */
export async function listUncuratedCommits(vaultPath: string): Promise<UncuratedCommit[]> {
  const out = await git(vaultPath, ["log", "--name-only", "--format=COMMIT%x09%H%x09%ae%x09%(trailers:key=kiln-unit,valueonly,separator=;)"]).catch(() => "");
  const commits: UncuratedCommit[] = [];
  let current: (UncuratedCommit & { curated: boolean }) | null = null;
  for (const line of out.split("\n")) {
    if (line.startsWith("COMMIT\t")) {
      const [, hash, author, trailer] = line.split("\t");
      current = { commit: hash, author, files: [], curated: trailer.trim().length > 0 };
      commits.push(current);
    } else if (line.trim() !== "" && current) {
      current.files.push(line.trim());
    }
  }
  return commits.filter((c) => !c.curated);
}
