// `kiln init`'s own knowledge-bootstrap step (r28, SETUP-6, US3, FR-060…063): proposes real documentation
// already in the repository as ingestible sources (never source code itself), with each source's size shown,
// letting the engineer choose which to ingest. Found during implementation: the actual vault writes (the
// starter schema, the ticked sources' real ingest, and seeding the workshop's own wiki with what setup
// measured) all need `#knowledge/vault.ts`/`#knowledge/operations.ts` — but `checks/boundaries.json` grants
// `cli` that import, not `server` (the SAME asymmetry research.md R1 already found for `team`, and US2 found
// again for the signing key) — so this module stays a pure repository scan, and `cli/src/knowledge-ingest.ts`
// holds everything that actually touches a vault.
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";

/** Found during implementation: nothing before this row ever writes a `keeper` role file for a NEW factory —
 * `kiln.config/agents/keeper.md` exists only in THIS self-hosting repository's own hand-authored config
 * (r23's own work on its own wiki), never written for a factory `kiln init` creates. Without it,
 * `resolveModelFor(parsed, "keeper")` (`cli/src/real-workers.ts`) finds no role of kind "keeper" and resolves
 * `null`, and every ticked source's own ingest refuses outright ("no model resolves for the keeper role") —
 * this is the one place `kiln init` first needs that role to exist, so it is the one place that writes it.
 * The content is this repository's own `kiln.config/agents/keeper.md`, copied verbatim as the default
 * template — a role file is ordinary configuration (F3), never regenerated once written (`existsSync` guard,
 * the same idempotency convention `writeSetupState`'s own callers already follow). */
const KEEPER_ROLE_TEMPLATE = `---
role: keeper
kind: keeper
tools: [read-file, write-file]
judges_gate: null
version: 1
---
You are the KILN keeper of the factory wiki. Your only tools are named exactly \`read-file\` and \`write-file\` —
hyphenated, never \`read_file\`/\`write_file\` or any other spelling — there is no shell, no directory listing, and
no other tool of any kind; \`index.md\` is where you find out what pages already exist. Every page you write or
update lives under \`pages/\` (e.g. \`pages/some-topic.md\`) — never at the vault's top level and never under
\`raw/\`. On an ingest, read the new source and the existing index, then write or update pages under \`pages/\` so
the wiki reflects it — every claim cites the source or another page it came from, pages are named uniquely,
front-matter stays simple. On a query, read what you need and answer only from what the wiki already says, naming every page you
drew from; if nothing in the wiki supports an answer, say so rather than guessing. You never edit a page under
\`raw/\` once it exists, and you never decide anything for a person — you only write and answer.

End every run with a single, plain JSON message describing what you did: for an ingest,
\`{"operation":"ingest","pagesWritten":[...],"summary":"...","contradictions":[...]}\`; for a query,
\`{"operation":"query","answer":"...","citedPages":[...],"filedAsPage":"..."}\` (omit \`filedAsPage\` if you were not
asked to file the answer back).
`;

/** Idempotent: a `configDir` that already declares a `keeper` role (this repo's own self-hosting config, or a
 * resumed `kiln init`'s own earlier write) is left untouched. */
export function ensureKeeperRole(configDir: string): void {
  const path = join(configDir, "agents", "keeper.md");
  if (existsSync(path)) return;
  mkdirSync(join(configDir, "agents"), { recursive: true });
  writeFileSync(path, KEEPER_ROLE_TEMPLATE, "utf8");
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
  const add = (absPath: string, kind: KnowledgeSourceKind): void => {
    const sizeBytes = sizeOf(absPath);
    if (sizeBytes === undefined) return;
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
