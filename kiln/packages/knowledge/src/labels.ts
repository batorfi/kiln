// r34 T022 (FR-023, FR-060, research.md R11): KILN — never the model — puts a page's labels on it, after the page is written and before its one commit. What a model claimed is replaced.
// The page's earlier labels are read from the last COMMIT, not from the file, so doing this again after a kill gives the same result.
import { lstat } from "node:fs/promises";
import { join } from "node:path";
import { combinePageLabels, readPageLabels, writePageLabels, type PageLabels } from "#record/config/page-labels.ts";
import { committedVaultFile, readVaultFile, writeVaultFile } from "./vault.ts";

export interface Stamp {
  labels: PageLabels;
  /** The material may not leave this vault: neither may a page that now contains it. */
  restricted?: boolean;
}
const PAGE = /^pages\/[^/\\]+\.md$/;

/** `text` marked `restricted: true` in its front matter. */
function markRestricted(text: string): string {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!front) return `---\nrestricted: true\n---\n${text}`;
  const kept = front[1].split(/\r?\n/).filter((l) => !/^restricted\s*:/.test(l));
  return `---\n${["restricted: true", ...kept].join("\n")}\n---${text.slice(front[0].length)}`;
}

/** Labels each of `pages` that is a page of this vault. Returns those it labelled. */
export async function stampPages(vaultPath: string, pages: string[], stamp: Stamp): Promise<string[]> {
  const done: string[] = [];
  for (const page of new Set(pages)) {
    if (!PAGE.test(page) || !(await lstat(join(vaultPath, page)).then((s) => s.isFile(), () => false))) continue;
    const text = (await readVaultFile(vaultPath, page))!;
    const before = await committedVaultFile(vaultPath, page);
    const labelled = writePageLabels(text, before === null ? stamp.labels : combinePageLabels(readPageLabels(before), stamp.labels));
    await writeVaultFile(vaultPath, page, stamp.restricted ? markRestricted(labelled) : labelled);
    done.push(page);
  }
  return done;
}

/** The names a model gave its pages, as the paths they have: models leave out the folder or the extension. A name that is no page stays as it is. */
export async function pagePaths(vaultPath: string, names: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const name of names) {
    const tries = [name, `${name}.md`, `pages/${name}`, `pages/${name}.md`].filter((p) => PAGE.test(p));
    let found: string | undefined;
    for (const p of tries) if (found === undefined && (await readVaultFile(vaultPath, p)) !== undefined) found = p;
    if (found) out.push(found);
  }
  return [...new Set(out)];
}
