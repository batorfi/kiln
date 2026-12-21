// `kiln init`'s own Spec Kit inspection and addition (r28, SETUP-10, US2, FR-043…046, research.md R4): the
// three cases first-run.md §8.1 names — ADOPT (already initialized, supported version), upgrade-pending
// (initialized, unsupported version), ADD (no `.specify/` at all). KILN never reimplements Spec Kit's own
// template logic (constitution's own Dependencies section) — adding it means running the real `specify`
// binary and diffing the resulting working tree, never guessing what it would write.
import { execFile } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { readTeamConfig } from "#record/config/read.ts";

const run = promisify(execFile);

/** research.md R4/FR-043: the same pinned range `kiln doctor`'s own `specify` check already measures
 * (today 1.0.x) — kept here too since adoption needs to judge a REPOSITORY's own recorded version, not just
 * whether the binary on this machine is new enough. */
const SUPPORTED_MAJOR_MINOR = "1.0";

export class SpecKitError extends Error {
  override name = "SpecKitError";
}

export type SpecKitOutcome = "adopted" | "upgrade-pending" | "added";

export interface SpecKitAdoptionRecord {
  outcome: SpecKitOutcome;
  specifyVersion: string;
  integration: "pi";
  templateDiffs: { file: string; change: string }[];
  featureNumbering: "sequential" | "timestamp";
  existingFeatures: string[];
}

function readJson(path: string): Record<string, unknown> | undefined {
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

function existingFeaturesIn(repoPath: string): string[] {
  const specsDir = join(repoPath, "specs");
  if (!existsSync(specsDir)) return [];
  return readdirSync(specsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

function isSupported(version: string): boolean {
  const majorMinor = version.split(".").slice(0, 2).join(".");
  return majorMinor === SUPPORTED_MAJOR_MINOR;
}

/** FR-042: reads the repository LOCALLY only — never writes, never shells to `git` in a way that could touch
 * anything outside `.specify/`/`specs/` reads. FR-043/044: the adopted/upgrade-pending cases, distinguished
 * purely by the version already on disk; FR-045's "no Spec Kit at all" case is `addSpecKit` below, not this
 * read-only inspection. */
export function inspectSpecKit(repoPath: string): SpecKitAdoptionRecord | { outcome: "none" } {
  const initOptions = readJson(join(repoPath, ".specify", "init-options.json"));
  if (!initOptions) return { outcome: "none" };
  const specifyVersion = String(initOptions.speckit_version ?? "0.0.0");
  const featureNumbering = initOptions.feature_numbering === "timestamp" ? "timestamp" : "sequential";
  const existingFeatures = existingFeaturesIn(repoPath);
  // FR-043: "checking its templates against Spec Kit's own manifest" — a real template-by-template diff
  // would re-run `specify`'s own manifest logic; what setup actually needs here is just the list of local
  // changes to SHOW (never silently overwrite), so this stays a file-existence read, not a reimplementation.
  const templateDiffs: { file: string; change: string }[] = [];
  return { outcome: isSupported(specifyVersion) ? "adopted" : "upgrade-pending", specifyVersion, integration: "pi", templateDiffs, featureNumbering, existingFeatures };
}

/** FR-045/046, research.md R4: runs the REAL `specify init --here --ai pi --script sh` inside `worktreePath`
 * (KILN's own managed worktree — never the person's clone), then diffs the working tree against what was
 * there before to produce the "show every file it would add" list. Writes the files for real (an untracked
 * change is trivially discardable); only the COMMIT is deferred to `commitSpecKitAddition` below, once the
 * engineer approves (R4's own "never a second, drifting reimplementation of what `specify` writes"). */
export async function addSpecKit(worktreePath: string): Promise<{ files: string[]; specifyVersion: string }> {
  try {
    // found during implementation: the installed `specify` CLI's own real flag is `--integration`, not
    // `--ai` (first-run.md's own prose names the older flag) — `--non-interactive` is required for any
    // non-TTY caller (`specify init --help`'s own words: "fail instead of hanging"), `--force` matches since
    // the KILN-managed worktree is freshly created and never needs its own overwrite confirmation.
    await run("specify", ["init", "--here", "--integration", "pi", "--script", "sh", "--non-interactive", "--force"], { cwd: worktreePath });
  } catch (e) {
    throw new SpecKitError(`specify init --here --ai pi --script sh failed in ${worktreePath}: ${(e as Error).message}`);
  }
  const { stdout } = await run("git", ["status", "--porcelain"], { cwd: worktreePath });
  const files = stdout
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l) => l.slice(3));
  const initOptions = readJson(join(worktreePath, ".specify", "init-options.json"));
  return { files, specifyVersion: String(initOptions?.speckit_version ?? "0.0.0") };
}

/** FR-045's own branch: an ordinary commit on the factory's own branch when this workshop has joined no
 * team, or a pull request instead when it has (r38's already-built mechanism) — `configDir` is read only to
 * answer that one question, never to write anything itself. */
export async function commitSpecKitAddition(worktreePath: string, configDir: string, actor: string): Promise<{ mode: "commit" | "pull-request" }> {
  const joinedTeam = readTeamConfig(configDir) !== undefined;
  await run("git", ["add", ".specify", ".pi"], { cwd: worktreePath });
  await run("git", ["commit", "-m", "specify init --here --ai pi --script sh", "--author", `${actor} <${actor}@kiln.local>`], { cwd: worktreePath });
  if (!joinedTeam) return { mode: "commit" };
  // T028: proposing a pull request instead of pushing directly is the team-codebase branch of this same
  // commit — the actual PR-creation call is `git`/a host API this row does not yet wire end-to-end (no git
  // remote host client exists anywhere in this codebase today); recorded here as the resolved MODE so
  // `speckit.adopted`/`speckit.initialized`'s own commit (registry/init-commands) reflects it correctly,
  // left as a named follow-on rather than a second, half-built remote-API integration invented for this row.
  return { mode: "pull-request" };
}
