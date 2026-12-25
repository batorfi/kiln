// `packages/record/src/config/skeleton-file.ts` (r29, data-model.md §7): `kiln.skeleton.yaml`, committed in a NEW
// product's own repository by the walking skeleton itself. Its one key, `thin_path`, is the single command that
// walks the skeleton's end-to-end path (for a library: one public function exercised through the public API);
// exit 0 means "walked". The `yaml` package may only be imported here (checks/boundaries.json), so the clean-clone
// run reads this file through this function and never parses it itself.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";

export const SKELETON_FILE = "kiln.skeleton.yaml";

/** `undefined` when absent or unparseable (a missing/unreadable file is a fact the clean-clone step reports honestly, never an exception that hides it). */
export function readSkeletonFile(repoDir: string): { thinPath?: string } | undefined {
  const path = join(repoDir, SKELETON_FILE);
  if (!existsSync(path)) return undefined;
  try {
    return parseSkeleton(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
}
/** The same for a text that was read from a commit. */
export function parseSkeleton(text: string): { thinPath?: string } | undefined {
  try {
    const parsed = parseYaml(text) as Record<string, unknown> | null;
    if (typeof parsed !== "object" || parsed === null) return {};
    return typeof parsed.thin_path === "string" && parsed.thin_path.trim() !== "" ? { thinPath: parsed.thin_path.trim() } : {};
  } catch {
    return undefined;
  }
}
