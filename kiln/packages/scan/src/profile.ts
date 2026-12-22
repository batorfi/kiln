// The codebase profile (r30, BROWN-1, data-model.md §1, spec.md FR-001-004): a fast, read-only, correctable
// first read of an existing repository. Light and explainable, never exhaustive — the same discipline
// `server/src/setup/artifacts.ts`'s own `hasInterface`/`discoverCharterSignals` already document for
// themselves; this module is the deeper, dedicated replacement BROWN-11's own full scan builds on, not a
// rewrite of that lighter, different-purpose code.
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { gitLines } from "./git.ts";
import { looksBinary, looksGenerated, looksVendored } from "./kilnignore.ts";
import { walkFiles, type WalkEntry } from "./walk.ts";

export interface RiskFinding {
  kind: "untested" | "frequently-fixed" | "secrets-like";
  location: string;
}
export interface ProfileCorrection {
  field: string;
  correctedValue: string;
  by: string;
  at: string;
}
export interface CodebaseProfile {
  shape: { languages: string[]; sizeLines: number; modules: string[]; entryPoints: string[]; generatedOrVendored: string[] };
  buildAndTest: { buildCommands: string[]; testCommands: string[]; ciConfig: string[] };
  conventions: { formatter?: string; linter?: string; commitStyle?: string; branchNaming?: string; prTemplate?: string; codeOwners: string[] };
  existingGuidance: { path: string; kind: "contributing" | "adr" | "architecture-note" | "agent-instructions" }[];
  historyFirstRead: { activeAreas: string[]; staleAreas: string[]; maintainers: Record<string, string[]> };
  risks: RiskFinding[];
  corrections: ProfileCorrection[];
}

const EXT_LANGUAGE: Record<string, string> = {
  ".ts": "TypeScript", ".tsx": "TypeScript", ".js": "JavaScript", ".jsx": "JavaScript", ".mjs": "JavaScript",
  ".py": "Python", ".go": "Go", ".rs": "Rust", ".java": "Java", ".rb": "Ruby", ".sh": "Shell", ".md": "Markdown",
};
const AGENT_INSTRUCTION_FILES = new Set(["AGENTS.md", "CLAUDE.md", ".cursorrules"]);
// A location only, never the matched text (FR-002) — a handful of common secret-shaped patterns, deliberately
// narrow (an API-key-looking token, a private-key header) rather than a general secret scanner.
const SECRET_LIKE_PATTERNS = [/[A-Za-z0-9_-]{32,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];

async function buildShape(repoPath: string, files: WalkEntry[]): Promise<CodebaseProfile["shape"]> {
  const languages = new Set<string>();
  const generatedOrVendored: string[] = [];
  let sizeLines = 0;
  for (const f of files) {
    if (f.isDir) continue;
    const ext = f.relPath.slice(f.relPath.lastIndexOf("."));
    if (looksVendored(f.relPath)) {
      generatedOrVendored.push(f.relPath);
      continue;
    }
    const buf = await readFile(join(repoPath, f.relPath)).catch(() => null);
    if (buf === null) continue;
    if (looksBinary(buf)) continue;
    const text = buf.toString("utf8");
    if (looksGenerated(text.slice(0, 500))) {
      generatedOrVendored.push(f.relPath);
      continue;
    }
    if (EXT_LANGUAGE[ext]) languages.add(EXT_LANGUAGE[ext]);
    sizeLines += text.split("\n").length;
  }
  const modules = files.filter((f) => f.isDir && !f.relPath.includes("/") && !f.relPath.startsWith(".")).map((f) => f.relPath);
  const entryPointNames = new Set(["index.ts", "index.js", "main.ts", "main.js", "cli.ts"]);
  const entryPoints = files.filter((f) => !f.isDir && entryPointNames.has(f.relPath.split("/").pop() ?? "")).map((f) => f.relPath);
  return { languages: [...languages], sizeLines, modules, entryPoints, generatedOrVendored };
}

export async function buildBuildAndTest(repoPath: string): Promise<CodebaseProfile["buildAndTest"]> {
  const buildCommands: string[] = [];
  const testCommands: string[] = [];
  const pkgText = await readFile(join(repoPath, "package.json"), "utf8").catch(() => null);
  if (pkgText) {
    try {
      const pkg = JSON.parse(pkgText) as { scripts?: Record<string, string> };
      for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
        if (/build/.test(name)) buildCommands.push(`npm run ${name} (${pkg.scripts?.[name] ?? cmd})`);
        if (/test/.test(name)) testCommands.push(`npm run ${name} (${pkg.scripts?.[name] ?? cmd})`);
      }
    } catch {
      // not valid JSON — honestly reports nothing rather than guessing
    }
  }
  const ciDir = await readdir(join(repoPath, ".github", "workflows")).catch(() => [] as string[]);
  const ciConfig = ciDir.map((f) => `.github/workflows/${f}`);
  return { buildCommands, testCommands, ciConfig };
}

export async function buildConventions(repoPath: string): Promise<CodebaseProfile["conventions"]> {
  const exists = async (rel: string): Promise<boolean> => readFile(join(repoPath, rel)).then(() => true).catch(() => false);
  const firstExisting = async (names: string[]): Promise<string | undefined> => {
    for (const n of names) if (await exists(n)) return n;
    return undefined;
  };
  const formatter = await firstExisting([".prettierrc", ".prettierrc.json", ".prettierrc.yaml"]);
  const linter = await firstExisting([".eslintrc", ".eslintrc.json", "eslint.config.js", "eslint.config.ts"]);
  const prTemplate = await firstExisting([".github/PULL_REQUEST_TEMPLATE.md"]);
  const codeOwnersText = await readFile(join(repoPath, "CODEOWNERS"), "utf8").catch(() => readFile(join(repoPath, ".github", "CODEOWNERS"), "utf8").catch(() => ""));
  const codeOwners = codeOwnersText.split("\n").map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#"));
  return { formatter, linter, prTemplate, codeOwners };
}

export async function buildExistingGuidance(repoPath: string, files: WalkEntry[]): Promise<CodebaseProfile["existingGuidance"]> {
  const out: CodebaseProfile["existingGuidance"] = [];
  for (const f of files) {
    if (f.isDir) continue;
    const base = f.relPath.split("/").pop() ?? "";
    if (base === "CONTRIBUTING.md") out.push({ path: f.relPath, kind: "contributing" });
    else if (AGENT_INSTRUCTION_FILES.has(base)) out.push({ path: f.relPath, kind: "agent-instructions" });
    else if (/\/adr\//i.test(f.relPath) || /^docs\/adr/i.test(f.relPath)) out.push({ path: f.relPath, kind: "adr" });
    else if (/architecture/i.test(base) && f.relPath.startsWith("docs/")) out.push({ path: f.relPath, kind: "architecture-note" });
  }
  return out;
}

async function buildHistoryFirstRead(repoPath: string, modules: string[]): Promise<CodebaseProfile["historyFirstRead"]> {
  const sinceDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const recentFiles = await gitLines(repoPath, ["log", `--since=${sinceDate}`, "--name-only", "--format="]);
  const activeAreas = modules.filter((m) => recentFiles.some((f) => f.startsWith(`${m}/`)));
  const staleAreas = modules.filter((m) => !activeAreas.includes(m));
  const maintainers: Record<string, string[]> = {};
  for (const m of modules) {
    const authors = await gitLines(repoPath, ["log", "--format=%an", "--", m]);
    const counts = new Map<string, number>();
    for (const a of authors) counts.set(a, (counts.get(a) ?? 0) + 1);
    maintainers[m] = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
  }
  return { activeAreas, staleAreas, maintainers };
}

async function buildRisks(repoPath: string, files: WalkEntry[]): Promise<RiskFinding[]> {
  const risks: RiskFinding[] = [];
  const fixCommitFiles = (await gitLines(repoPath, ["log", "--format=COMMIT", "--name-only", "--grep=fix", "-i"])).filter((l) => l !== "COMMIT");
  const counts = new Map<string, number>();
  for (const f of fixCommitFiles) counts.set(f, (counts.get(f) ?? 0) + 1);
  for (const [path, count] of counts) if (count >= 3) risks.push({ kind: "frequently-fixed", location: path });

  for (const f of files) {
    if (f.isDir || looksVendored(f.relPath)) continue;
    const buf = await readFile(join(repoPath, f.relPath)).catch(() => null);
    if (!buf || looksBinary(buf)) continue;
    const text = buf.toString("utf8");
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (SECRET_LIKE_PATTERNS.some((re) => re.test(lines[i]))) {
        risks.push({ kind: "secrets-like", location: `${f.relPath}:${i + 1}` });
        break; // one finding per file is enough to flag it for review — never collect the matched text itself
      }
    }
  }
  return risks;
}

/** FR-001: shape, build/test, conventions, guidance, history, risk — within minutes, read-only, every file
 * read never written back to the scanned repository. */
export async function buildProfile(repoPath: string): Promise<CodebaseProfile> {
  const files = await walkFiles(repoPath);
  const shape = await buildShape(repoPath, files);
  const [buildAndTest, conventions, existingGuidance, historyFirstRead, risks] = await Promise.all([
    buildBuildAndTest(repoPath),
    buildConventions(repoPath),
    buildExistingGuidance(repoPath, files),
    buildHistoryFirstRead(repoPath, shape.modules),
    buildRisks(repoPath, files),
  ]);
  return { shape, buildAndTest, conventions, existingGuidance, historyFirstRead, risks, corrections: [] };
}

/** FR-003: a correction always wins, and is never silently overwritten — append-only, so an earlier
 * correction's own history is never lost. */
export function recordCorrection(profile: CodebaseProfile, field: string, correctedValue: string, by: string): CodebaseProfile {
  const correction: ProfileCorrection = { field, correctedValue, by, at: new Date().toISOString() };
  return { ...profile, corrections: [...profile.corrections, correction] };
}
