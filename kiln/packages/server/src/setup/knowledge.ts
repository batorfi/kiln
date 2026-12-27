// `kiln init`'s own knowledge-bootstrap step (r28, SETUP-6, US3, FR-060…063): proposes real documentation
// already in the repository as ingestible sources (never source code itself), with each source's size shown,
// letting the engineer choose which to ingest. Found during implementation: the actual vault writes (the
// starter schema, the ticked sources' real ingest, and seeding the workshop's own wiki with what setup
// measured) all need `#knowledge/vault.ts`/`#knowledge/operations.ts` — but `checks/boundaries.json` grants
// `cli` that import, not `server` (the SAME asymmetry research.md R1 already found for `team`, and US2 found
// again for the signing key) — so this module stays a pure repository scan, and `cli/src/knowledge-ingest.ts`
// holds everything that actually touches a vault.
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync, realpathSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { shippedRole } from "./roles.ts";

/** Adds the roles of the Bench and of the knowledge base to a project that began before they were there. A role file, once there, belongs to its configuration. Returns the roles that were added. */
export function ensureBenchRoles(configDir: string): string[] {
  mkdirSync(join(configDir, "agents"), { recursive: true });
  const added: string[] = [];
  for (const role of ["notebook-keeper", "researcher", "concept-maker", "codebase-understanding", "wiki-lint", "spike-engineer", "feed-sorter"]) {
    const path = join(configDir, "agents", `${role}.md`);
    if (!existsSync(path)) { writeFileSync(path, shippedRole(role), "utf8"); added.push(role); }
  }
  return added;
}

export type KnowledgeSourceKind = "readme" | "docs" | "adr" | "changelog" | "arch-notes" | "contributing" | "constitution" | "specs-feature";

export interface KnowledgeSource {
  /** repository-relative, forward-slash-joined regardless of platform */
  path: string;
  kind: KnowledgeSourceKind;
  sizeBytes: number;
}

const ARCH_NOTE_NAMES = /^(architecture|design)\.md$/i;
const ADR_DIR = /(^|\/)(adr|adrs|decisions)(\/|$)/i;
const README_NAMES = /^readme(\.md)?$/i;
const CHANGELOG_NAMES = /^changelog(\.md)?$/i;
const CONTRIBUTING_NAMES = /^contributing(\.md)?$/i;

function toRel(repoPath: string, absPath: string): string {
  return relative(repoPath, absPath).split(sep).join("/");
}

function sizeOf(absPath: string): number | undefined {
  try {
    return statSync(absPath).size;
  } catch {
    return undefined;
  }
}

function listMarkdownFiles(dir: string): string[] {
  const out: string[] = [];
  let entries: import("node:fs").Dirent[];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) out.push(...listMarkdownFiles(full));
    else if (e.isFile() && extname(e.name) === ".md") out.push(full);
  }
  return out;
}

/** FR-060: every proposed source is a real file already in the repository — README, `docs/` (including ADRs
 * and architecture notes found inside it), CHANGELOG, CONTRIBUTING, the constitution (already settled by the
 * first-factory step before this one ever runs), and each existing `specs/` feature's own `spec.md` — with
 * its size shown. Source code itself is never offered: there is no "exclude code" filter to get wrong,
 * because nothing outside these fixed, doc-shaped locations is ever listed in the first place. */
export function proposeSources(repoPath: string): KnowledgeSource[] {
  const sources: KnowledgeSource[] = [];
  const within = (p: string): boolean => { try { return realpathSync(p).startsWith(realpathSync(repoPath) + sep); } catch { return false; } };
  const add = (absPath: string, kind: KnowledgeSourceKind): void => {
    const sizeBytes = sizeOf(absPath);
    if (sizeBytes === undefined || !within(absPath)) return; // r61: a link in a repository may lead to any file of this machine, and its text would go to a model
    sources.push({ path: toRel(repoPath, absPath), kind, sizeBytes });
  };

  for (const name of readdirSync(repoPath, { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name)) {
    if (README_NAMES.test(name)) add(join(repoPath, name), "readme");
    else if (CHANGELOG_NAMES.test(name)) add(join(repoPath, name), "changelog");
    else if (CONTRIBUTING_NAMES.test(name)) add(join(repoPath, name), "contributing");
  }

  for (const file of listMarkdownFiles(join(repoPath, "docs"))) {
    const relToDocs = toRel(join(repoPath, "docs"), file);
    if (ADR_DIR.test(relToDocs)) add(file, "adr");
    else if (ARCH_NOTE_NAMES.test(relToDocs.split("/").pop() ?? "")) add(file, "arch-notes");
    else add(file, "docs");
  }

  add(join(repoPath, ".specify", "memory", "constitution.md"), "constitution");

  const specsDir = join(repoPath, "specs");
  let featureDirs: string[] = [];
  try {
    featureDirs = readdirSync(specsDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  } catch {
    featureDirs = [];
  }
  for (const name of featureDirs) add(join(specsDir, name, "spec.md"), "specs-feature");

  return sources;
}
