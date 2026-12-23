// The codebase profile (r30, BROWN-1, data-model.md §1, spec.md FR-001-004): a fast, read-only, correctable
// first read of an existing repository. Light and explainable, never exhaustive — the same discipline
// `server/src/setup/artifacts.ts`'s own `hasInterface`/`discoverCharterSignals` already document for
// themselves; this module is the deeper, dedicated replacement BROWN-11's own full scan builds on, not a
// rewrite of that lighter, different-purpose code.
import { gitLines, reasonOf } from "./git.ts";
import { looksBinary, looksGenerated, looksVendored } from "./kilnignore.ts";
import { languageOf } from "./languages.ts";
import { withholdSecrets } from "./secrets.ts";
import { withSource, type Reader, type Source, type SourceOptions } from "./source.ts";
import type { WalkEntry } from "./walk.ts";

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
  /** r43: the commit all of this was read from, and what was not read. */
  commit?: string;
  uncommitted?: Source["uncommitted"];
  /** A part of the history that could not be read, and why. */
  unread?: { what: string; reason: string }[];
  shape: { languages: string[]; sizeLines: number; modules: string[]; entryPoints: string[]; generatedOrVendored: string[] };
  buildAndTest: { buildCommands: string[]; testCommands: string[]; ciConfig: string[] };
  conventions: { formatter?: string; linter?: string; commitStyle?: string; branchNaming?: string; prTemplate?: string; codeOwners: string[] };
  existingGuidance: { path: string; kind: "contributing" | "adr" | "architecture-note" | "agent-instructions" }[];
  historyFirstRead: { activeAreas: string[]; staleAreas: string[]; maintainers: Record<string, string[]> };
  risks: RiskFinding[];
  corrections: ProfileCorrection[];
}

const AGENT_INSTRUCTION_FILES = new Set(["AGENTS.md", "CLAUDE.md", ".cursorrules"]);
// A location only, never the matched text (FR-002) — a handful of common secret-shaped patterns, deliberately
// narrow (an API-key-looking token, a private-key header) rather than a general secret scanner.
const SECRET_LIKE_PATTERNS = [/[A-Za-z0-9_-]{32,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/];

async function buildShape(source: Source): Promise<CodebaseProfile["shape"]> {
  const languages = new Set<string>();
  const generatedOrVendored: string[] = [];
  let sizeLines = 0;
  const files = source.entries;
  for (const f of source.files) {
    if (looksVendored(f.relPath)) {
      generatedOrVendored.push(f.relPath);
      continue;
    }
    const buf = await source.bytes(f.relPath);
    if (buf === null) continue;
    if (looksBinary(buf)) continue;
    const text = buf.toString("utf8");
    if (looksGenerated(text.slice(0, 500))) {
      generatedOrVendored.push(f.relPath);
      continue;
    }
    const language = languageOf(f.relPath);
    if (language) languages.add(language);
    sizeLines += text.split("\n").length;
  }
  const modules = files.filter((f) => f.isDir && !f.relPath.includes("/") && !f.relPath.startsWith(".")).map((f) => f.relPath);
  const entryPointNames = new Set(["index.ts", "index.js", "main.ts", "main.js", "cli.ts"]);
  const entryPoints = files.filter((f) => !f.isDir && entryPointNames.has(f.relPath.split("/").pop() ?? "")).map((f) => f.relPath);
  return { languages: [...languages], sizeLines, modules, entryPoints, generatedOrVendored };
}

/** The script's own text is there to be read, not run (`runnable`), and may hold a secret. */
export const shown = (name: string, script: string): string => `npm run ${name} (${withholdSecrets(script.split(" ").join("\n"), "x.sh").text.split("\n").join(" ")})`;
/** The command alone. A shell refuses the text in brackets. */
export const runnable = (command: string): string => command.replace(/\s+\(.*\)$/s, "");

export async function buildBuildAndTest(source: Reader): Promise<CodebaseProfile["buildAndTest"]> {
  const buildCommands: string[] = [];
  const testCommands: string[] = [];
  const pkgText = await source.text("package.json");
  if (pkgText) {
    try {
      const pkg = JSON.parse(pkgText) as { scripts?: Record<string, string> };
      for (const [name, cmd] of Object.entries(pkg.scripts ?? {})) {
        if (/build/.test(name)) buildCommands.push(shown(name, cmd));
        if (/test/.test(name)) testCommands.push(shown(name, cmd));
      }
    } catch {
      // not valid JSON — honestly reports nothing rather than guessing
    }
  }
  const ciDir = await source.list(".github/workflows");
  const ciConfig = ciDir.map((f) => `.github/workflows/${f}`);
  return { buildCommands, testCommands, ciConfig };
}

export async function buildConventions(source: Reader): Promise<CodebaseProfile["conventions"]> {
  const exists = async (rel: string): Promise<boolean> => (await source.bytes(rel)) !== null;
  const firstExisting = async (names: string[]): Promise<string | undefined> => {
    for (const n of names) if (await exists(n)) return n;
    return undefined;
  };
  const formatter = await firstExisting([".prettierrc", ".prettierrc.json", ".prettierrc.yaml"]);
  const linter = await firstExisting([".eslintrc", ".eslintrc.json", "eslint.config.js", "eslint.config.ts"]);
  const prTemplate = await firstExisting([".github/PULL_REQUEST_TEMPLATE.md"]);
  const codeOwnersText = (await source.text("CODEOWNERS")) ?? (await source.text(".github/CODEOWNERS")) ?? "";
  const codeOwners = codeOwnersText.split("\n").map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#"));
  return { formatter, linter, prTemplate, codeOwners };
}

export async function buildExistingGuidance(files: WalkEntry[]): Promise<CodebaseProfile["existingGuidance"]> {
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

async function buildHistoryFirstRead(repoPath: string, commit: string, modules: string[]): Promise<CodebaseProfile["historyFirstRead"]> {
  const sinceDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const recentFiles = await gitLines(repoPath, ["log", `--since=${sinceDate}`, "--name-only", "--relative", "--format=", commit]);
  const activeAreas = modules.filter((m) => recentFiles.some((f) => f.startsWith(`${m}/`)));
  const staleAreas = modules.filter((m) => !activeAreas.includes(m));
  const maintainers: Record<string, string[]> = {};
  for (const m of modules) {
    const authors = await gitLines(repoPath, ["log", "--format=%an", commit, "--", m]);
    const counts = new Map<string, number>();
    for (const a of authors) counts.set(a, (counts.get(a) ?? 0) + 1);
    maintainers[m] = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
  }
  return { activeAreas, staleAreas, maintainers };
}

async function buildFixes(repoPath: string, commit: string): Promise<RiskFinding[]> {
  const risks: RiskFinding[] = [];
  const fixCommitFiles = (await gitLines(repoPath, ["log", "--format=COMMIT", "--name-only", "--relative", "--grep=fix", "-i", commit])).filter((l) => l !== "COMMIT");
  const counts = new Map<string, number>();
  for (const f of fixCommitFiles) counts.set(f, (counts.get(f) ?? 0) + 1);
  for (const [path, count] of counts) if (count >= 3) risks.push({ kind: "frequently-fixed", location: path });

  return risks;
}
async function buildSecretPlaces(source: Source): Promise<RiskFinding[]> {
  const risks: RiskFinding[] = [];
  for (const f of source.files) {
    if (looksVendored(f.relPath)) continue;
    const buf = await source.bytes(f.relPath);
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
export async function buildProfile(repoPath: string, options: SourceOptions = {}): Promise<CodebaseProfile> {
  return withSource(repoPath, options, async (source) => {
    const { commit, uncommitted } = source;
    const unread: { what: string; reason: string }[] = [];
    const orSay = <T>(what: string, part: Promise<T>, without: T): Promise<T> => part.catch((e: unknown) => { unread.push({ what, reason: reasonOf(e) }); return without; });
    const shape = await buildShape(source);
    const [buildAndTest, conventions, existingGuidance, historyFirstRead, fixes, secrets] = await Promise.all([
      buildBuildAndTest(source),
      buildConventions(source),
      buildExistingGuidance(source.entries),
      orSay("history", buildHistoryFirstRead(repoPath, commit, shape.modules), { activeAreas: [], staleAreas: [], maintainers: {} }),
      orSay("frequently fixed files", buildFixes(repoPath, commit), []),
      buildSecretPlaces(source),
    ]);
    return { commit, uncommitted, unread, shape, buildAndTest, conventions, existingGuidance, historyFirstRead, risks: [...fixes, ...secrets], corrections: [] };
  });
}

/** FR-003: a correction always wins, and is never silently overwritten — append-only, so an earlier
 * correction's own history is never lost. */
export function recordCorrection(profile: CodebaseProfile, field: string, correctedValue: string, by: string): CodebaseProfile {
  const correction: ProfileCorrection = { field, correctedValue, by, at: new Date().toISOString() };
  return { ...profile, corrections: [...profile.corrections, correction] };
}
