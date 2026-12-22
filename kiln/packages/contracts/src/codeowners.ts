// `contracts/src/codeowners.ts` (r31, BROWN-5, data-model.md §4, research.md R4): the real `CODEOWNERS`
// gitignore-style path-pattern → owner-list parse — distinct from BOTH of r30's own code-owner fields
// (`scan/src/profile.ts`'s `conventions.codeOwners`, the file's raw lines; `scan/src/repository.ts`'s
// `codeOwners: Record<string, string[]>`, a history-derived "who commits here most" heuristic). Neither
// already parses the file's own real ownership rule, which FR-021 needs: the real people/teams a given path's
// owners are, by `CODEOWNERS`' own documented precedence (the LAST matching rule in file order wins).
//
// Lives in `contracts` (moved from `workshop`, which first built it) rather than `workshop`: pure, no I/O,
// built only on this SAME package's own `glob.ts` primitive — so `durable` can call it directly on raw
// CODEOWNERS text supplied by an injected port, without a `workshop` import crossing a boundary it cannot
// (`checks/boundaries.json`: `durable -> [contracts, record]`).
import { matches, parsePattern } from "./glob.ts";

export interface CodeownersRule {
  pattern: string;
  owners: string[];
}

/** Parses `CODEOWNERS`' own raw text (as `profile.ts` already captured it) into ordered rules. Comments (`#`)
 * and blank lines are skipped; every other line is `<pattern> <owner> [<owner> …]`. */
export function parseCodeowners(text: string): CodeownersRule[] {
  const rules: CodeownersRule[] = [];
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("#")) continue;
    const [pattern, ...owners] = line.split(/\s+/);
    if (pattern && owners.length > 0) rules.push({ pattern, owners });
  }
  return rules;
}

/** The owners of `path`, by `CODEOWNERS`' own documented precedence: the LAST matching rule in file order
 * wins, never the first and never a merge of several matches. An empty array means no rule names this path. */
export function ownersFor(rules: CodeownersRule[], path: string): string[] {
  const relPath = path.replace(/^\/+/, "");
  let owners: string[] = [];
  for (const rule of rules) if (matches(parsePattern(rule.pattern), relPath)) owners = rule.owners;
  return owners;
}
