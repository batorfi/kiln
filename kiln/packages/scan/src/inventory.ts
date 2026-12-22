// Pass 1 — Inventory (r30, BROWN-11, spec.md FR-020): deterministic file enumeration, honoring `.gitignore`
// and `.kilnignore`, recording language/size/generated-or-vendored-or-binary per file. No model, no network.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { looksBinary, looksGenerated, looksVendored } from "./kilnignore.ts";
import { walkFilesWithSkips, type SkippedEntry } from "./walk.ts";

const EXT_LANGUAGE: Record<string, string> = {
  ".ts": "TypeScript", ".tsx": "TypeScript", ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript",
  ".py": "Python", ".go": "Go", ".rs": "Rust", ".java": "Java", ".rb": "Ruby", ".sh": "Shell", ".md": "Markdown",
  ".json": "JSON", ".yaml": "YAML", ".yml": "YAML", ".css": "CSS", ".html": "HTML",
};

export interface FileFact {
  relPath: string;
  language: string | null;
  sizeBytes: number;
  generated: boolean;
  vendored: boolean;
  binary: boolean;
}
export type Skipped = SkippedEntry | { relPath: string; reason: "generated" | "vendored" | "binary" };
export interface InventoryResult {
  files: FileFact[];
  skipped: Skipped[];
  byLanguage: Record<string, number>;
  totalFiles: number;
}

/** FR-020: every file in scope gets ONE fact; `skipped` names every excluded or unreadable path and why
 * (FR-026's own scan-report need) — a generated/vendored/binary file is still recorded as a `FileFact` (it was
 * in scope and read), its flag set, so `skipped` here is only ever about `.gitignore`/`.kilnignore` exclusion. */
export async function runInventory(repoPath: string): Promise<InventoryResult> {
  const { entries, skipped: ignoreSkipped } = await walkFilesWithSkips(repoPath);
  const files: FileFact[] = [];
  const byLanguage: Record<string, number> = {};
  for (const e of entries) {
    if (e.isDir) continue;
    const vendored = looksVendored(e.relPath);
    const buf = await readFile(join(repoPath, e.relPath)).catch(() => null);
    if (buf === null) {
      files.push({ relPath: e.relPath, language: null, sizeBytes: 0, generated: false, vendored, binary: false });
      continue;
    }
    const binary = looksBinary(buf);
    const ext = e.relPath.slice(e.relPath.lastIndexOf("."));
    const language = binary ? null : (EXT_LANGUAGE[ext] ?? null);
    const generated = !binary && looksGenerated(buf.toString("utf8", 0, 500));
    files.push({ relPath: e.relPath, language, sizeBytes: buf.byteLength, generated, vendored, binary });
    if (language && !generated && !vendored) byLanguage[language] = (byLanguage[language] ?? 0) + 1;
  }
  return { files, skipped: ignoreSkipped, byLanguage, totalFiles: files.length };
}
