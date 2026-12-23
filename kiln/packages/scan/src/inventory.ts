// Pass 1 — Inventory (r30, BROWN-11, spec.md FR-020): deterministic file enumeration, honoring `.kilnignore`,
// recording language/size/generated-or-vendored-or-binary per file. No model, no network.
// r43 T003: of a commit. What is not committed is counted and not read.
import { looksBinary, looksGenerated, looksVendored } from "./kilnignore.ts";
import { languageOf } from "./languages.ts";
import type { Source } from "./source.ts";
import type { SkippedEntry } from "./walk.ts";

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
  /** Absent in facts of earlier scans. */
  uncommitted?: { changed: number; untracked: number };
}
/** What git keeps in place of a file that is stored elsewhere (git LFS). */
const LFS_POINTER = /^version https:\/\/git-lfs\.github\.com\/spec\//;

/** FR-020: every file in scope gets ONE fact; `skipped` names every excluded or unreadable path and why
 * (FR-026's own scan-report need) — a generated/vendored/binary file is still recorded as a `FileFact` (it was
 * in scope and read), its flag set. */
export async function runInventory(source: Source): Promise<InventoryResult> {
  const files: FileFact[] = [];
  const skipped: Skipped[] = [...source.skipped];
  const byLanguage: Record<string, number> = {};
  for (const f of source.files) {
    const buf = await source.bytes(f.relPath);
    if (buf === null) { skipped.push({ relPath: f.relPath, reason: "unreadable" }); continue; }
    const binary = looksBinary(buf);
    const start = binary ? "" : buf.toString("utf8", 0, 500);
    if (LFS_POINTER.test(start)) { skipped.push({ relPath: f.relPath, reason: "large-file" }); continue; }
    const vendored = looksVendored(f.relPath);
    const language = binary ? null : languageOf(f.relPath);
    const generated = !binary && looksGenerated(start);
    files.push({ relPath: f.relPath, language, sizeBytes: f.size, generated, vendored, binary });
    if (language && !generated && !vendored) byLanguage[language] = (byLanguage[language] ?? 0) + 1;
  }
  return { files, skipped, byLanguage, totalFiles: files.length, uncommitted: source.uncommitted };
}
