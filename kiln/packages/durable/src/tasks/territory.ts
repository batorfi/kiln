// `durable/src/tasks/territory.ts` (r31, BROWN-3, data-model.md §1, research.md R1): a write-file call's own
// path, checked against a factory's current territory. `undefined`/absent territory means unrestricted —
// everything is inside (FR-015).
import { matches, parsePattern } from "#contracts/glob.ts";

export function isPathOutsideTerritory(territory: string[] | undefined, path: string): boolean {
  if (territory === undefined) return false;
  const relPath = path.replace(/^\/+/, "");
  return !territory.some((raw) => matches(parsePattern(raw), relPath));
}
