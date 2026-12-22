// `packages/contracts/src/glob.ts` — a pure, no-I/O gitignore-style glob matcher (r31, data-model.md §8,
// research.md R7). Extracted out of `scan/src/kilnignore.ts`'s own inline pattern compiler/matcher so both that
// file's deny-semantics (a path matching a rule is EXCLUDED) and a factory's own territory's allow-semantics (a
// path matching a pattern is INSIDE the territory) share one implementation of "does this glob match this path"
// rather than two. `contracts` has zero imports (same reasoning `tools.ts`'s own header gives), so both `scan`
// and `durable` — which cannot import each other or `scan` respectively — can each reach this one primitive.

export interface GlobPattern {
  regex: RegExp;
  /** A pattern containing `/` is anchored to the path root; one without matches at any path segment's depth —
   * exactly `gitignore(5)`'s own two cases, reused as-is (kilnignore.ts's own existing convention). */
  anchored: boolean;
}

function globToRegExp(glob: string): RegExp {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      out += ".*";
      i++;
    } else if (c === "*") {
      out += "[^/]*";
    } else if (c === "?") {
      out += "[^/]";
    } else if (".+^${}()|[]\\".includes(c)) {
      out += `\\${c}`;
    } else {
      out += c;
    }
  }
  return new RegExp(`^${out}$`);
}

/** Compiles one raw glob pattern (e.g. `"services/billing/**"`, `"*.lock"`) into a `GlobPattern`. A leading `/`
 * is stripped first (an explicit root-anchor, same as a plain `/`-containing pattern — both anchor). */
export function parsePattern(raw: string): GlobPattern {
  const anchored = raw.includes("/");
  const stripped = raw.startsWith("/") ? raw.slice(1) : raw;
  return { regex: globToRegExp(stripped), anchored };
}

/** Whether `relPath` (forward-slash, repository-relative, no leading slash) matches `pattern` — an anchored
 * pattern matches a prefix of the path from the root; an unanchored one matches any single segment at any
 * depth. Matching an ancestor segment counts as a match on everything beneath it (a directory-level pattern
 * covers its own contents), mirroring `kilnignore.ts`'s own existing `ruleMatches` logic for the anchored case;
 * callers needing deny-specific extras (negation, `dirOnly`) layer them on top of this, rather than this
 * function growing them (kilnignore.ts does exactly this for its own `IgnoreRule`). */
export function matches(pattern: GlobPattern, relPath: string): boolean {
  const segs = relPath.split("/");
  if (pattern.anchored) {
    for (let i = 1; i <= segs.length; i++) {
      if (pattern.regex.test(segs.slice(0, i).join("/"))) return true;
    }
    return false;
  }
  return segs.some((seg) => pattern.regex.test(seg));
}
