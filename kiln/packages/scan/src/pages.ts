// The measured/inferred page-writing wrapper (r30, data-model.md §4/§5, research.md R5) around
// `knowledge/src/vault.ts`'s own `writeVaultFile`/`addRawSource` — reused as-is, never reinvented. A page's own
// frontmatter carries only its PREVAILING label (`vault.ts`'s own `AGENTS_TEMPLATE` comment: "front-matter...
// never a nested object" — a per-claim label cannot live there); a claim that disagrees with the page's own
// prevailing label is marked inline instead.
import { mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { labelled } from "#knowledge/labels.ts";
import { addRawSource, ensureVault, listVaultFiles, readVaultFile, writeVaultFile, inTurn } from "#knowledge/vault.ts";
import { readCorrections, withCorrections } from "./corrections.ts";
import { git, GitFailure } from "./git.ts";
import { filesByFolder } from "./map.ts";
import { printable, withholdSecrets } from "./secrets.ts";
import { withSource, type SourceFile } from "./source.ts";
import { dependencyIds, moduleId, moduleRoot, type ModuleStructure, type StructureResult } from "./structure.ts";

export type Label = "measured" | "inferred";

/** Renders `label` as the inline tag a disagreeing claim carries right after the sentence it qualifies —
 * e.g. "this module forwards every call downstream [inferred]." Never used for a claim that agrees with the
 * page's own prevailing label (FR-041: only the EXCEPTION needs marking twice). */
export const inlineTag = (label: Label): string => `[${label}]`;

export interface ScanPage {
  /** Relative to the vault root, e.g. "pages/codebase/Codebase overview.md" or "pages/codebase/modules/scan.md". */
  relativePath: string;
  /** FR-040: every page cites the commit it was built from. */
  citedCommit: string;
  /** FR-041: the page's own prevailing label. */
  label: Label;
  body: string;
  /** r43 T007 (FR-028, research.md R11): what makes this page out of date. `files`: a change in its module's files. `passages`: a cited passage that is no longer in its file. Absent: any later commit, as before. */
  drift?: "files" | { passages: Passage[] };
}
/** Lines of a file that a page cites, and their digest at that commit. */
export interface Passage {
  file: string;
  from: number;
  to: number;
  digest: string;
}
const digestOf = (lines: string[]): string => createHash("sha256").update(lines.join("\n")).digest("hex").slice(0, 16);
export const passageOf = (file: string, text: string, from: number, to: number): Passage => ({ file, from, to, digest: digestOf(text.split(/\r?\n/).slice(from - 1, to)) });
/** Whether the passage is still in the file, at its old place or another. */
export function passageStands(p: Passage, text: string | null): boolean {
  if (text === null) return false;
  const lines = text.split(/\r?\n/), size = p.to - p.from + 1;
  for (let i = 0; i + size <= lines.length; i++) if (digestOf(lines.slice(i, i + size)) === p.digest) return true;
  return false;
}

/** FR-043: `drifted: false` is correct at the moment any page is freshly written — it was just built from
 * `page.citedCommit`, so by definition nothing has moved on yet. Never a caller-supplied field: `checkPageDrift`
 * below is the only thing that ever has reason to say otherwise, and it reads the frontmatter back rather than
 * trusting a flag `writeScanPage` itself could get stale the moment the repository's next commit lands. */
export const passageLines = (passages: Passage[]): string => `drift-by: passages\npassages: ${JSON.stringify(passages.map((p) => `${p.digest} ${p.from}-${p.to} ${p.file}`))}\n`;
function withFrontmatter(page: ScanPage): string {
  const drift = page.drift === undefined ? "" : page.drift === "files" ? "drift-by: files\n" : passageLines(page.drift.passages);
  return `---\ncommit: ${page.citedCommit}\nlabel: ${page.label}\ndrifted: false\n${drift}---\n\n${withholdSecrets(printable(page.body)).text}`;
}

/** Writes one scan-produced page into the vault, with its own `commit`/`label` frontmatter — FR-040/FR-041.
 * Found while exercising this against a real vault: `writeVaultFile` never creates the directories a nested
 * page path needs (every pre-existing caller only ever wrote flat paths directly under `pages/` or the vault
 * root) — this row is the first to need `pages/codebase/` and `pages/codebase/modules/`, so the directory is
 * created here rather than changing `vault.ts`'s own, still-correct behavior for its existing callers. */
export async function writeScanPage(vaultPath: string, page: ScanPage): Promise<void> {
  await ensureVault(vaultPath);
  await mkdir(dirname(join(vaultPath, page.relativePath)), { recursive: true });
  await inTurn(vaultPath, async () => writeVaultFile(vaultPath, page.relativePath, withCorrections(labelled(withFrontmatter(page), "factory"), await readCorrections(vaultPath, page.relativePath))));
}

/** Writes one immutable raw fact under `raw/scan/<commit>/<slug>.md` (`vault.ts`'s own `addRawSource` already
 * refuses to overwrite an existing one — FR-011's immutability, reused here verbatim). Resume-safe (FR-011's
 * own durability requirement, data-model.md §2): a pass re-entering after a crash recomputes the same fact and
 * calls this again — `addRawSource`'s "already exists" refusal is swallowed here rather than thrown, since a
 * resumed pass redoing its own deterministic work is not a real immutability violation, just a repeat. */
export async function writeRawScanFact(vaultPath: string, commit: string, slug: string, content: string): Promise<string> {
  await ensureVault(vaultPath);
  const path = `raw/scan/${commit}/${slug}.md`;
  try {
    return await addRawSource(vaultPath, `scan/${commit}/${slug}`, content);
  } catch {
    return path;
  }
}

/** Reads a previously-written raw fact back (this IS the scan's own durable intermediate state — each phase
 * reads what an earlier phase already committed to the vault, rather than re-threading it through the task's
 * SQLite checkpoint or recomputing it). `undefined` if that phase has not run yet (should not happen in normal
 * operation; a caller treats it as "not available"). */
export async function readRawScanFact(vaultPath: string, commit: string, slug: string): Promise<string | undefined> {
  return readVaultFile(vaultPath, `raw/scan/${commit}/${slug}.md`);
}

/** FR-042: links, as wikilinks, to the modules this one depends on along the dependency graph, to the
 * interfaces page (pass 2's own interface inventory is repository-wide, not yet attributed per module — the
 * whole-page link is the honest version of "the interfaces it exposes" until a later row attributes one),
 * and to the history page that covers every module's own shaping history. */
function moduleWikilinks(module: ModuleStructure): string[] {
  return [...dependencyIds(module).map((d) => `modules/${d}`), "Interfaces", "History and evolution"];
}

export const modulePagePath = (module: string): string => `pages/codebase/modules/${module}.md`;

/** r43 T006 (FR-021, SC-007): a model's text without anything in it that claims to be measured: a front matter of its own, a label line, a tag. */
export function withoutClaimedLabels(body: string): string {
  return body.replace(/^\s*---\r?\n[\s\S]*?\r?\n---[ \t]*(\r?\n|$)/, "").replace(/^[ \t]*[*_>-]*[ \t]*label[*_]*[ \t]*:[*_ \t]*["'`]?measured\b.*$\r?\n?/gim, "").replace(/[ \t]*[*_`]*[[(][*_` \t]*measured[*_` \t]*[\])][*_`]*/gi, "").trim();
}

/** The module page (r30 FR-030, FR-040-042): the model's prose, which is always *inferred*, then what KILN read from the code itself, marked *measured*, then the links. `null`: no model has described the module, and the page
 * holds only what KILN read (r43 FR-012: the map leads to every module and on to its files, with a model or without). */
export function buildModulePage(commit: string, module: ModuleStructure, prose: string | null): ScanPage {
  const list = (items: string[], none: string): string => (items.length === 0 ? none : items.map((x) => `\`${x}\``).join(", ")), SHOWN = 200;
  const measured = [
    `- Files: ${module.files.length}`, `- Entry points: ${list(module.entryPoints, "none found")}`,
    `- Uses: ${module.dependsOn.map((d) => (typeof d === "string" ? `[[modules/${d}]]` : `[[modules/${d.module}]] (\`${d.evidence.file}:${d.evidence.line}\`${d.testsOnly ? ", only in tests" : ""})`)).join(", ") || "no other module"}`,
    ...(module.root === undefined ? [] : [`- Folder: ${module.root === "" ? "the whole repository" : `\`${module.root}/\``}, ${module.declaredBy === "folder" ? "a module because it is a folder under the source root" : `declared by \`${module.declaredBy}\``}`]),
    "", "### Files", "", ...filesByFolder(module).map((l) => `- ${l}`), "", ...module.files.slice(0, SHOWN).map((f) => `- \`${f}\``), ...(module.files.length > SHOWN ? [`- and ${module.files.length - SHOWN} more, in the raw fact \`structure\``] : []),
  ];
  const own = prose === null;
  const body = `${own ? `# ${moduleId(module)}\n\nNo model has described this module. What follows is read from the code.` : withoutClaimedLabels(prose)}\n\n## Read from the code${own ? "" : ` ${inlineTag("measured")}`}\n\n${measured.join("\n")}\n\n## Related\n\n${moduleWikilinks(module).map((l) => `- [[${l}]]`).join("\n")}\n`;
  return { relativePath: modulePagePath(moduleId(module)), citedCommit: commit, label: own ? "measured" : "inferred", body, drift: "files" };
}

/** Two commits are compared. The folder does not matter, and the copy in an explore space has none. */
const NOT_ASKED = { changed: 0, untracked: 0 };

export interface DriftStatus {
  drifted: boolean;
  asOfCommit: string;
  currentCommit: string;
  /** What changed, for a page that says how to tell. */
  why?: string;
  /** r56: the page counts as drifted only because the old state cannot be read. Shown to a person as "unknown". */
  unsure?: true;
}

/** What a module consists of at a commit: its files and their content ids. A file belongs to the innermost module it is in. */
function membersOf(module: ModuleStructure, all: ModuleStructure[], files: SourceFile[]): Map<string, string> {
  const roots = all.map(moduleRoot).sort((a, b) => b.length - a.length);
  const mine = moduleRoot(module);
  return new Map(files.filter((f) => roots.find((r) => r === "" || f.relPath === r || f.relPath.startsWith(`${r}/`)) === mine).map((f) => [f.relPath, f.oid]));
}

/** FR-043, and r43 FR-028: whether what the page says may no longer hold. `undefined` when the page does not exist or names no commit. With `repoPath`, a page that says what it depends on is
 * judged by that. Without it, and for a page of an earlier scan, any later commit counts. When the old commit can no longer be read, the page counts as drifted: nobody can say that it is not. */
export async function checkPageDrift(vaultPath: string, relativePath: string, currentCommit: string, repoPath?: string): Promise<DriftStatus | undefined> {
  const text = await readVaultFile(vaultPath, relativePath);
  const front = text === undefined ? null : /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const asOfCommit = front && /^commit: (\S+)$/m.exec(front[1])?.[1];
  if (!front || !asOfCommit) return undefined;
  const status = (why?: string, unsure = false): DriftStatus => ({ drifted: why !== undefined, asOfCommit, currentCommit, ...(why ? { why } : {}), ...(unsure ? { unsure: true as const } : {}) });
  if (asOfCommit === currentCommit) return status();
  const by = /^drift-by: (files|passages)$/m.exec(front[1])?.[1];
  if (repoPath === undefined || by === undefined) return { drifted: true, asOfCommit, currentCommit };
  if (!/^[0-9a-f]{7,64}$/.test(asOfCommit)) return status("the commit it names cannot be one", true); // r43 T053: anybody can write a page, and this goes to git and into a path
  try {
    if (by === "passages") {
      let passages: (RegExpExecArray | null)[];
      try { passages = (JSON.parse(/^passages: (\[.*\])$/m.exec(front[1])?.[1] ?? "[]") as unknown[]).map((p) => /^(\S+) (\d+)-(\d+) ([\s\S]+)$/.exec(String(p))); } catch { passages = [null]; }
      if (passages.includes(null)) return status("the passages it cites cannot be read", true);
      return await withSource(repoPath, { commit: currentCommit, uncommitted: NOT_ASKED }, async (now) => {
        for (const [, digest, from, to, file] of passages as RegExpExecArray[]) if (!passageStands({ file, from: Number(from), to: Number(to), digest }, await now.text(file))) return status(`${file} no longer has the cited lines ${from}-${to}`);
        return status();
      });
    }
    const fact = await readRawScanFact(vaultPath, asOfCommit, "structure");
    const { modules } = JSON.parse(fact ?? '{"modules":[]}') as StructureResult;
    const module = modules.find((m) => modulePagePath(moduleId(m)) === relativePath);
    if (!module) return status("the scan it came from is not in this knowledge base", true);
    const at = (commit: string): Promise<Map<string, string>> => withSource(repoPath, { commit, uncommitted: NOT_ASKED }, async (s) => membersOf(module, modules, s.files));
    const [before, now] = await Promise.all([at(asOfCommit), at(currentCommit)]);
    const changed = [...new Set([...before.keys(), ...now.keys()])].filter((p) => before.get(p) !== now.get(p));
    return status(changed.length === 0 ? undefined : `${changed.length} file(s) of the module changed, such as ${changed[0]}`);
  } catch (e) {
    if (e instanceof GitFailure) return status(`the commit it was made from cannot be read: ${e.reason}`, true);
    throw e;
  }
}

/** Why a page about the whole repository may no longer hold. */
export const NEWER = "the repository has newer commits";
/** r43 T050 (FR-028, FR-051): every page of a knowledge base that names a commit and may no longer hold at `currentCommit`, with the reason. */
export async function driftedPages(vaultPath: string, currentCommit: string, repoPath: string): Promise<{ page: string; why: string }[]> {
  const pages = (await listVaultFiles(vaultPath)).pages.filter((p) => p.endsWith(".md")).sort().map((p) => `pages/${p}`), out: ({ page: string; why: string } | null)[] = [];
  for (let i = 0; i < pages.length; i += 8) {
    out.push(...(await Promise.all(pages.slice(i, i + 8).map(async (page) => {
      const d = await checkPageDrift(vaultPath, page, currentCommit, repoPath);
      return d?.drifted ? { page, why: d.why ?? NEWER } : null;
    }))));
  }
  return out.filter((x) => x !== null);
}
/** The page with its front matter saying whether it has drifted. The rest stays as it is, and so does a page without a commit. */
export function withDriftMark(text: string, drifted: boolean): string {
  const front = /^---\r?\n[\s\S]*?\r?\n---/.exec(text)?.[0];
  if (front === undefined || !/^commit: \S+$/m.test(front)) return text;
  const now = /^drifted: (true|false)$/m.test(front) ? front.replace(/^drifted: (true|false)$/m, `drifted: ${drifted}`) : drifted ? front.replace(/^(commit: \S+)$/m, "$1\ndrifted: true") : front;
  return now + text.slice(front.length);
}
/** r43 T051 (FR-051): whether two commits differ at most in what setting up a factory adds itself. When one of them cannot be read, nobody can say so. */
export const sameCode = (repoPath: string, a: string, b: string): Promise<boolean> => (a === b ? Promise.resolve(true) : git(repoPath, ["diff", "--name-only", a, b, "--", ".", ":(exclude).specify", ":(exclude).pi"]).then((t) => t.trim() === "", () => false));
