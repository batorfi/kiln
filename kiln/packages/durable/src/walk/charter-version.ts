// Reads the experience charter's and the design system's own ids/versions LIVE from their committed frontmatter (FR-014, research.md R5) — never a stored per-feature pin, since no pinning
// mechanism exists yet (spec Assumptions: "pinned at admission" is honestly equivalent to this while no amendment path exists to disagree with it). Read fresh on every call: no process-lifetime cache,
// since a brief is assembled fresh on every render too (constitution IX) and these files are small, local, and read rarely (only for the two interface gates' yardstick part).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface CharterVersion {
  id: string;
  version: string;
}

const CHARTER_PATH = fileURLToPath(new URL("../../../../../.specify/memory/experience-charter.md", import.meta.url));
const DESIGN_SYSTEM_PATH = fileURLToPath(new URL("../../../../../.specify/memory/design-system/design-system.md", import.meta.url));

/** Pulls one `key: value` line out of a frontmatter block (between the file's first two `---` lines) — not a YAML parser, since only one scalar field is ever needed from either file. */
function frontmatterField(path: string, key: string): string | undefined {
  let text: string;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
  const end = text.indexOf("\n---", 4);
  const block = text.startsWith("---") && end !== -1 ? text.slice(0, end) : "";
  const line = block.split("\n").find((l) => l.trim().startsWith(`${key}:`));
  if (!line) return undefined;
  // strips a trailing `# comment` (the design system's own frontmatter uses them) and surrounding whitespace
  return line.slice(line.indexOf(":") + 1).split("#")[0].trim();
}

/** `null` when the file is missing or carries no `version:` — the honest "not yet available" case (FR-004), never fabricated. */
export function charterVersion(): CharterVersion | null {
  const version = frontmatterField(CHARTER_PATH, "version");
  return version ? { id: "experience-charter", version } : null;
}

export function designSystemVersion(): CharterVersion | null {
  const version = frontmatterField(DESIGN_SYSTEM_PATH, "version");
  return version ? { id: "design-system", version } : null;
}

/** r22 (EXP-5, research.md R9): the charter's own raw text, for `director/src/roadmap/coverage.ts`'s pure
 * `computeCoverage` to parse its "Top journeys" section from — read fresh, same discipline as the two
 * functions above. `null` when the file is missing (never fabricated journeys). */
export function experienceCharterText(): string | null {
  try {
    return readFileSync(CHARTER_PATH, "utf8");
  } catch {
    return null;
  }
}
