// `.kilnignore` (r30, data-model.md §9, research.md R6): a new, gitignore-style, additive-only exclusion file
// read by pass 1 (inventory) alongside `.gitignore`. A minimal gitignore-pattern subset — no third-party
// dependency (the constitution's own "carries its weight" bar, same reasoning plan.md's own Primary Dependencies
// section gives): comments (`#`), blank lines, `!`-negation, `*`/`**`/`?` globs, and slash-anchoring (a pattern
// with a `/` is anchored to the file it's read from; one without matches at any depth, exactly as git's own
// `gitignore(5)` describes both cases).
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { git } from "./git.ts";

export interface IgnoreRule {
  negate: boolean;
  regex: RegExp;
  anchored: boolean;
  dirOnly: boolean;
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

/** Parses one ignore file's own text into rules, in file order (later rules may negate earlier ones — the
 * caller applies them in order, same as git itself). */
export function parseIgnoreFile(text: string): IgnoreRule[] {
  const rules: IgnoreRule[] = [];
  for (const rawLine of text.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    if (line.trim() === "" || line.startsWith("#")) continue;
    let pattern = line;
    let negate = false;
    if (pattern.startsWith("!")) {
      negate = true;
      pattern = pattern.slice(1);
    }
    let dirOnly = false;
    if (pattern.endsWith("/")) {
      dirOnly = true;
      pattern = pattern.slice(0, -1);
    }
    const anchored = pattern.includes("/");
    const stripped = pattern.startsWith("/") ? pattern.slice(1) : pattern;
    rules.push({ negate, regex: globToRegExp(stripped), anchored, dirOnly });
  }
  return rules;
}

/** Whether `relPath` (forward-slash, repository-relative, no leading slash) matches `rule`. An unanchored
 * pattern matches any single path segment at any depth; an anchored one matches a prefix of the path from the
 * repository root only. A match on an ANCESTOR segment always excludes (a directory match excludes everything
 * under it, `dirOnly` or not — `dirOnly` only gates a match on the entry itself, via `isDir`). */
function ruleMatches(rule: IgnoreRule, relPath: string, isDir: boolean): boolean {
  const segs = relPath.split("/");
  if (rule.anchored) {
    for (let i = 1; i <= segs.length; i++) {
      if (!rule.regex.test(segs.slice(0, i).join("/"))) continue;
      return i < segs.length || !rule.dirOnly || isDir;
    }
    return false;
  }
  for (let i = 0; i < segs.length; i++) {
    if (!rule.regex.test(segs[i])) continue;
    return i < segs.length - 1 || !rule.dirOnly || isDir;
  }
  return false;
}

/** Applies both rule sets in order — `.gitignore` first, then `.kilnignore` (additive-only, FR per spec.md Edge
 * Cases: a `.kilnignore` pattern may exclude more than `.gitignore` already does, but a `.kilnignore` negation
 * (`!pattern`) never re-includes something `.gitignore` already excluded — negation only ever applies within
 * the SAME file's own rule set). `isDir` defaults to false (the common case — most scanned paths are files); a
 * caller walking a directory tree should pass its own `isDir` so a `dirOnly` (trailing-`/`) pattern is honored
 * at the entry itself (ancestor-segment matches exclude regardless, since an ancestor is always a directory). */
export function isExcluded(relPath: string, gitignoreRules: IgnoreRule[], kilnignoreRules: IgnoreRule[], isDir = false): boolean {
  let excluded = false;
  for (const rule of gitignoreRules) if (ruleMatches(rule, relPath, isDir)) excluded = !rule.negate;
  if (excluded) return true; // .kilnignore is additive-only: it can never undo a .gitignore exclusion
  for (const rule of kilnignoreRules) if (ruleMatches(rule, relPath, isDir)) excluded = !rule.negate;
  return excluded;
}

/** `repoPath`'s own real git top-level — found while scanning this very project: `kiln/` itself carries no
 * `.gitignore` of its own (the outer repository's single root `.gitignore` covers it), so reading only
 * `<repoPath>/.gitignore` missed `node_modules/` entirely and walked into all of it. Real git resolves
 * `.gitignore` hierarchically from the repository root down; this returns that root so `loadIgnoreRules` can
 * read every `.gitignore` between it and `repoPath`, not just one. Falls back to `repoPath` itself (a single
 * read, the previous behavior) when `repoPath` is not inside a git repository at all — `git.ts`'s own `git()`
 * already returns `""` on any failure, so this needs no separate try/catch. */
async function gitTopLevel(repoPath: string): Promise<string> {
  const out = (await git(repoPath, ["rev-parse", "--show-toplevel"])).trim();
  return out || repoPath;
}

/** Reads `.gitignore` from every directory between the repository's real git top-level and `repoPath`
 * (inclusive of both), merging their rules — fixes the exact gap found above. A known simplification (never
 * exhaustive, matching this project's own "light, explainable" scans elsewhere): an ANCESTOR `.gitignore`'s
 * own anchored (`/pattern`) rules are merged as if rooted at `repoPath` too, not at their own true directory,
 * and a NESTED `.gitignore` further below `repoPath` is not read at all — the common, unanchored
 * directory-name patterns (`node_modules/`, `dist/`, …) that dominate real `.gitignore` files are matched
 * correctly either way, since those do not care which directory they were declared in. `.kilnignore` stays
 * root-only (data-model.md §9: "a plain text file at the repository root"), read from `repoPath` alone. */
export async function loadIgnoreRules(repoPath: string): Promise<{ gitignore: IgnoreRule[]; kilnignore: IgnoreRule[] }> {
  const top = await gitTopLevel(repoPath);
  const dirs: string[] = [];
  let cur = resolve(repoPath);
  const topResolved = resolve(top);
  for (;;) {
    dirs.unshift(cur);
    if (cur === topResolved || !cur.startsWith(topResolved)) break;
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  const gitignore: IgnoreRule[] = [];
  for (const dir of dirs) {
    const text = await readFile(join(dir, ".gitignore"), "utf8").catch(() => "");
    gitignore.push(...parseIgnoreFile(text));
  }
  const kilnignoreText = await readFile(join(repoPath, ".kilnignore"), "utf8").catch(() => "");
  return { gitignore, kilnignore: parseIgnoreFile(kilnignoreText) };
}

const VENDOR_DIR_NAMES = new Set(["vendor", "third_party", "node_modules", "bower_components"]);
const VENDOR_LOCKFILES = new Set(["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "Cargo.lock", "poetry.lock", "go.sum"]);
const GENERATED_MARKERS = [/@generated/, /DO NOT EDIT/i, /This file is automatically generated/i, /Code generated by .* DO NOT EDIT/];

/** A light, explainable heuristic (never exhaustive) — the same discipline `server/src/setup/artifacts.ts`'s
 * own `hasInterface` already documents for itself. */
export function looksVendored(relPath: string): boolean {
  return relPath.split("/").some((seg) => VENDOR_DIR_NAMES.has(seg) || VENDOR_LOCKFILES.has(seg));
}

export function looksGenerated(headerText: string): boolean {
  return GENERATED_MARKERS.some((re) => re.test(headerText));
}

/** A null byte in the first 8000 bytes is git's own long-standing binary heuristic — reused here rather than
 * invented, since it is already the one every contributor's own `git diff` already relies on. */
export function looksBinary(buffer: Buffer): boolean {
  return buffer.subarray(0, 8000).includes(0);
}
