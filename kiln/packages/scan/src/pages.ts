// The measured/inferred page-writing wrapper (r30, data-model.md §4/§5, research.md R5) around
// `knowledge/src/vault.ts`'s own `writeVaultFile`/`addRawSource` — reused as-is, never reinvented. A page's own
// frontmatter carries only its PREVAILING label (`vault.ts`'s own `AGENTS_TEMPLATE` comment: "front-matter...
// never a nested object" — a per-claim label cannot live there); a claim that disagrees with the page's own
// prevailing label is marked inline instead.
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { labelled } from "#knowledge/labels.ts";
import { addRawSource, ensureVault, readVaultFile, writeVaultFile } from "#knowledge/vault.ts";
import type { ModuleStructure } from "./structure.ts";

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
}

/** FR-043: `drifted: false` is correct at the moment any page is freshly written — it was just built from
 * `page.citedCommit`, so by definition nothing has moved on yet. Never a caller-supplied field: `checkPageDrift`
 * below is the only thing that ever has reason to say otherwise, and it reads the frontmatter back rather than
 * trusting a flag `writeScanPage` itself could get stale the moment the repository's next commit lands. */
function withFrontmatter(page: ScanPage): string {
  return `---\ncommit: ${page.citedCommit}\nlabel: ${page.label}\ndrifted: false\n---\n\n${page.body}`;
}

/** Writes one scan-produced page into the vault, with its own `commit`/`label` frontmatter — FR-040/FR-041.
 * Found while exercising this against a real vault: `writeVaultFile` never creates the directories a nested
 * page path needs (every pre-existing caller only ever wrote flat paths directly under `pages/` or the vault
 * root) — this row is the first to need `pages/codebase/` and `pages/codebase/modules/`, so the directory is
 * created here rather than changing `vault.ts`'s own, still-correct behavior for its existing callers. */
export async function writeScanPage(vaultPath: string, page: ScanPage): Promise<void> {
  await ensureVault(vaultPath);
  await mkdir(dirname(join(vaultPath, page.relativePath)), { recursive: true });
  await writeVaultFile(vaultPath, page.relativePath, labelled(withFrontmatter(page), "factory"));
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
  return [...module.dependsOn.map((d) => `modules/${d}`), "Interfaces", "History and evolution"];
}

/** Pass 5's own module page (FR-030, FR-040-042, data-model.md §4): the understanding unit's own prose
 * (`understanding.body`, read back from its workspace's `module.md`), cited at the scanned `commit`, labelled
 * with the unit's own self-reported prevailing label, and closed with its FR-042 wikilinks. */
export function buildModulePage(commit: string, module: ModuleStructure, understanding: { label: Label; body: string }): ScanPage {
  const links = moduleWikilinks(module);
  const body = `${understanding.body.trimEnd()}\n\n## Related\n\n${links.map((l) => `- [[${l}]]`).join("\n")}\n`;
  return { relativePath: `pages/codebase/modules/${module.name}.md`, citedCommit: commit, label: understanding.label, body };
}

export interface DriftStatus {
  drifted: boolean;
  asOfCommit: string;
  currentCommit: string;
}

/** FR-043: a page's own citations are flagged drifted, never silently treated as current, once the commit it
 * was built from has moved on. A commit-comparison check only — `undefined` when the page does not exist or
 * carries no `commit` frontmatter (should not happen for anything `writeScanPage` wrote); clearing a drift
 * flag by re-scanning the page is r40's own later scope (brownfield.md §5.3 "Keeping it true"), not built here. */
export async function checkPageDrift(vaultPath: string, relativePath: string, currentCommit: string): Promise<DriftStatus | undefined> {
  const text = await readVaultFile(vaultPath, relativePath);
  if (text === undefined) return undefined;
  const m = /^commit: (\S+)$/m.exec(text);
  if (!m) return undefined;
  const asOfCommit = m[1];
  return { drifted: asOfCommit !== currentCommit, asOfCommit, currentCommit };
}
