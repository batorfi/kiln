// `kiln init`'s own constitution step (r28, SETUP-11, US2, FR-047/048, research.md): adopts an existing
// `.specify/memory/constitution.md` as-is with the engineer's confirmation, or drafts one from the
// repository's own documents when none exists — nothing committed before the engineer edits and approves it
// (the actual `constitution.approved` commit is `registry.ts`'s `commitConstitutionApproved`, once a factory
// store exists; this module only ever reads/writes the repository's own worktree).
//
// Found during implementation, a deliberate narrowing: first-run.md names `speckit.constitution` (a Pi
// SLASH COMMAND — an LLM prompt template, not a CLI binary) as the real drafting tool; no model-invocation
// seam exists anywhere under `server/setup/` today (that is `director`'s own domain, and no constitution-
// drafting function exists there either — confirmed by grep before writing this file). Building a whole new
// planner capability just for this one step is a second, half-built feature this row's own scope does not
// ask for. `draftConstitution` below does the REAL mechanical half — reading the repository's own docs,
// filling Spec Kit's own template, each principle citing exactly which file it came from — without
// synthesizing prose an LLM would; a later row can replace this heuristic fill with a real planner call
// without changing this file's own read/write/approve/commit shape at all.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";

export interface ConstitutionPrinciple {
  text: string;
  citedFrom?: string;
}

export interface ConstitutionDraft {
  origin: "adopted" | "drafted";
  principles: ConstitutionPrinciple[];
  path: string;
}

const CONSTITUTION_REL = join(".specify", "memory", "constitution.md");
const TEMPLATE_PLACEHOLDER = "[PROJECT_NAME] Constitution";

/** FR-047: reads whatever is already at `.specify/memory/constitution.md` — `undefined` when absent or
 * still the raw, unedited Spec Kit template (the template's own placeholder title is the one reliable tell;
 * a real repository's own constitution is never still named that). */
export function readExistingConstitution(worktreePath: string): string | undefined {
  const path = join(worktreePath, CONSTITUTION_REL);
  if (!ofRepository(worktreePath, path)) return undefined;
  const text = readFileSync(path, "utf8");
  return text.includes(TEMPLATE_PLACEHOLDER) ? undefined : text;
}

/** Is it a file of this repository, and not a link that leads to another one of this machine? */
const ofRepository = (repoPath: string, path: string): boolean => existsSync(path) && realpathSync(path).startsWith(realpathSync(repoPath) + sep);
/** The first paragraph that says something: no heading, no badge, no code. A name alone is no principle. */
function firstWords(markdown: string): string {
  const parts = markdown.replace(/^---\n[\s\S]*?\n---\n/, "").replace(/<!--[\s\S]*?-->/g, "").replace(/^(`{3,}|~{3,})[\s\S]*?^\1.*$/gm, "").replace(/^(#{1,6}[ \t].*|.+\n(?:=+|-+)[ \t]*)$/gm, "\n").split(/\n\s*\n/).map((p) => p.trim());
  return (parts.find((p) => /\p{L}/u.test(p.replace(/!?\[(?:!\[[^\]]*\]\([^)]*\)|[^\]]*)\]\([^)]*\)/g, "").replace(/<[^>]*>/g, ""))) ?? "").slice(0, 500);
}
/** FR-047's draft path: one principle per source document actually found (README.md, CONTRIBUTING.md, an
 * existing `docs/` directory's own top-level files) — each citing exactly the file it came from, never
 * invented. An empty repository with none of these still gets a constitution: Spec Kit's own template
 * principles, uncaptioned (`citedFrom` absent), for the engineer to fill in by hand before approving. */
export function draftConstitution(repoPath: string): ConstitutionPrinciple[] {
  const candidates = ["README.md", "CONTRIBUTING.md", "docs/README.md"];
  const principles: ConstitutionPrinciple[] = [];
  for (const rel of candidates) {
    const path = join(repoPath, rel);
    if (!ofRepository(repoPath, path)) continue;
    const text = firstWords(readFileSync(path, "utf8"));
    if (text !== "") principles.push({ text, citedFrom: rel });
  }
  if (principles.length === 0) principles.push({ text: "No existing repository documents were found to draft from — write this project's own principles here before approving." });
  return principles;
}

/** Writes the constitution to `worktreePath`'s own `.specify/memory/constitution.md` — adopted as-is (the
 * existing text, unchanged) or drafted (principles rendered into Spec Kit's own template shape). Writes the
 * FILE only; `constitution.approved` commits separately, once the engineer has actually approved it
 * (`registry.ts`'s `commitConstitutionApproved`) — this function may run more than once before that (an
 * edit before approval is not yet a fact worth recording). */
export function settleConstitution(worktreePath: string, origin: "adopted" | "drafted", principles: ConstitutionPrinciple[], existingText?: string): ConstitutionDraft {
  const path = join(worktreePath, CONSTITUTION_REL);
  if (origin === "adopted" && existingText !== undefined) {
    writeFileSync(path, existingText, "utf8");
    return { origin, principles, path: CONSTITUTION_REL };
  }
  const body = [
    "# Project Constitution",
    "",
    "## Core Principles",
    "",
    ...principles.flatMap((p, i) => [`### Principle ${i + 1}`, p.text, ...(p.citedFrom ? [`*Cited from:* ${p.citedFrom}`] : []), ""]),
  ].join("\n");
  writeFileSync(path, body, "utf8");
  return { origin: "drafted", principles, path: CONSTITUTION_REL };
}

// ── US5 (FR-080/081, data-model.md §8): the experience charter and design system, offered only when the
// repository has an interface, approved the same way as the constitution — never forced (FR-082). ──────────

/** data-model.md §8's own three-way `origin`: `"adopted"` (an existing charter/design-system file, copied
 * verbatim — the SAME precedent `readExistingConstitution` already set); `"discovered-confirmed"` (an
 * interface already exists in the repository, but no charter/design-system file yet — drafted FROM what was
 * found, never invented); `"drafted"` (no interface detected at all — never reached here, since
 * `hasInterface` gates the offer itself; FR-080's own "from the product brief" path for a from-scratch
 * interface is this row's own deliberate narrowing, the SAME one `draftConstitution`'s header already
 * documents for the constitution — a later row can add real product-brief drafting without changing this
 * module's own read/write/approve/commit shape). */
export type ArtifactOrigin = "adopted" | "discovered-confirmed" | "drafted";

/** Also a plain page of HTML: the shop of the rehearsal on 2026-12-29 had three plain files in `web/`, and was taken for a product without screens. */
const FRONTEND_EXTENSIONS = [".tsx", ".jsx", ".vue", ".svelte", ".html"];
/** Pages in there are written about the product, or made by its tests. */
const NOT_THE_PRODUCT = new Set(["docs", "doc", "coverage", "test", "tests", "__tests__", "fixtures", "examples"]);
const FRONTEND_MARKER_DIRS = ["public", "src/components", "components", "app", "pages"];
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "build", ".specify"]);

/** FR-080's own gate: "only when the repository has an interface." A light, explainable repository scan —
 * never exhaustive — walking at most a few directories deep for a common frontend signal (a `.tsx`/`.jsx`/
 * `.vue`/`.svelte` file, or one of a short list of conventional UI directories). A brand-new empty repository
 * has none of these, so the offer never triggers for it — consistent with "never forced," not a gap: FR-080's
 * own "product brief" path for a from-scratch interface is out of this row's own scope (see `ArtifactOrigin`
 * above). */
export function hasInterface(repoPath: string): boolean {
  for (const dir of FRONTEND_MARKER_DIRS) if (existsSync(join(repoPath, dir))) return true;
  const walk = (dir: string, depth: number): boolean => {
    if (depth > 3) return false;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return false;
    }
    for (const e of entries) {
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(e.name) || NOT_THE_PRODUCT.has(e.name)) continue;
        if (walk(join(dir, e.name), depth + 1)) return true;
      } else if (FRONTEND_EXTENSIONS.some((ext) => e.name.endsWith(ext))) {
        return true;
      }
    }
    return false;
  };
  return walk(repoPath, 0);
}

// Found during implementation: `durable/walk/charter-version.ts` (an earlier row's own interface-gate
// yardstick reader, FR-014) already expects a frontmatter `version:` field and an exact filename —
// `.specify/memory/design-system/design-system.md`, never `README.md` — read this directly to confirm
// before naming these constants, so a factory's own written file at least SHAPE-matches what that reader
// parses (a `version:` line between two `---` lines). Its own path is still hardcoded relative to `durable`'s
// own install location, never plumbed through a factory's own worktree path — a genuine, pre-existing gap
// this row's own testing surfaced but does not fix (research.md, "found during implementation, deferred":
// fixing it means threading a worktree path through the whole brief-assembly call chain, well beyond this
// row's own T050-T053 scope) — so a first-run factory's own interface gate brief reads "not yet available"
// regardless of what this module writes, exactly as it already did for every factory before this row.
const CHARTER_REL = join(".specify", "memory", "experience-charter.md");
const DESIGN_SYSTEM_DIR_REL = join(".specify", "memory", "design-system");
const DESIGN_SYSTEM_FILE_REL = join(DESIGN_SYSTEM_DIR_REL, "design-system.md");

export function readExistingCharter(worktreePath: string): string | undefined {
  const path = join(worktreePath, CHARTER_REL);
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

export function readExistingDesignSystem(worktreePath: string): string | undefined {
  const path = join(worktreePath, DESIGN_SYSTEM_FILE_REL);
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

/** Discovers what already exists to cite — same discipline as `draftConstitution`: never invented prose,
 * only what the scan actually found named back to the engineer. */
export function discoverCharterSignals(repoPath: string): string[] {
  const signals: string[] = [];
  for (const dir of FRONTEND_MARKER_DIRS) if (existsSync(join(repoPath, dir))) signals.push(dir);
  return signals;
}

export function settleCharter(worktreePath: string, origin: ArtifactOrigin, signals: string[], existingText?: string): { origin: ArtifactOrigin; path: string } {
  const path = join(worktreePath, CHARTER_REL);
  mkdirSync(join(worktreePath, ".specify", "memory"), { recursive: true });
  if (origin === "adopted" && existingText !== undefined) {
    writeFileSync(path, existingText, "utf8");
    return { origin, path: CHARTER_REL };
  }
  const body = ["---", "version: 1.0.0", "---", "", "# Experience Charter", "", "## Discovered signals", "", ...(signals.length > 0 ? signals.map((s) => `- ${s}`) : ["No existing interface signals were found to draft from — describe this product's own experience here before approving."])].join("\n");
  writeFileSync(path, body, "utf8");
  return { origin, path: CHARTER_REL };
}

export function settleDesignSystem(worktreePath: string, origin: ArtifactOrigin, signals: string[], existingText?: string): { origin: ArtifactOrigin; path: string } {
  const dir = join(worktreePath, DESIGN_SYSTEM_DIR_REL);
  mkdirSync(dir, { recursive: true });
  const path = join(worktreePath, DESIGN_SYSTEM_FILE_REL);
  if (origin === "adopted" && existingText !== undefined) {
    writeFileSync(path, existingText, "utf8");
    return { origin, path: DESIGN_SYSTEM_FILE_REL };
  }
  const body = ["---", "version: 1.0.0", "---", "", "# Design System", "", "## Core components", "", "(proposed from the experience charter — fill in before approving)", "", "## Discovered signals", "", ...(signals.length > 0 ? signals.map((s) => `- ${s}`) : ["No existing design signals were found — adopt or describe one before approving."])].join("\n");
  writeFileSync(path, body, "utf8");
  return { origin, path: DESIGN_SYSTEM_FILE_REL };
}
