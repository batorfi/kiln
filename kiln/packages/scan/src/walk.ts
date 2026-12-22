// The scan's own shared file walk (r30) — `.gitignore`/`.kilnignore`-aware, reused by `profile.ts` (BROWN-1)
// and pass 1 (`inventory.ts`, BROWN-11) rather than duplicated between them.
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { isExcluded, loadIgnoreRules } from "./kilnignore.ts";

export interface WalkEntry {
  relPath: string;
  isDir: boolean;
}

export interface SkippedEntry {
  relPath: string;
  reason: "gitignore" | "kilnignore";
}

/** The walk, plus WHY each excluded path was excluded (pass 1's own scan-report need, FR-026) — `.gitignore`
 * is checked first, so a path excluded by it is never also attributed to `.kilnignore` (additive-only,
 * `kilnignore.ts`'s own `isExcluded` contract). */
export async function walkFilesWithSkips(repoPath: string): Promise<{ entries: WalkEntry[]; skipped: SkippedEntry[] }> {
  const { gitignore, kilnignore } = await loadIgnoreRules(repoPath);
  const entries: WalkEntry[] = [];
  const skipped: SkippedEntry[] = [];
  const ALWAYS_SKIP = new Set([".git"]);
  async function walk(dir: string): Promise<void> {
    let dirEntries;
    try {
      dirEntries = await readdir(join(repoPath, dir), { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of dirEntries) {
      if (ALWAYS_SKIP.has(e.name)) continue;
      const relPath = dir === "" ? e.name : `${dir}/${e.name}`;
      if (isExcluded(relPath, gitignore, [], e.isDirectory())) {
        skipped.push({ relPath, reason: "gitignore" });
        continue;
      }
      if (isExcluded(relPath, [], kilnignore, e.isDirectory())) {
        skipped.push({ relPath, reason: "kilnignore" });
        continue;
      }
      if (e.isDirectory()) {
        entries.push({ relPath, isDir: true });
        await walk(relPath);
      } else if (e.isFile()) {
        entries.push({ relPath, isDir: false });
      }
    }
  }
  await walk("");
  return { entries, skipped };
}

export async function walkFiles(repoPath: string): Promise<WalkEntry[]> {
  return (await walkFilesWithSkips(repoPath)).entries;
}
