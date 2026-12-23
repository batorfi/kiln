// Pass 4 — Build, CI and tests (r30, BROWN-11, spec.md FR-023): deterministic inventory only — build/CI
// configuration and what each test suite covers, by file count per module. Zero execution, zero
// flaky-versus-failing measurement (the actual baseline is r31's own scope). No model, no network.
import { findCommands } from "./commands.ts";
import { buildBuildAndTest, buildConventions, type CodebaseProfile } from "./profile.ts";
import type { Reader } from "./source.ts";
import type { ModuleStructure } from "./structure.ts";
import { matchTests, type TestCoverage, type TestUse } from "./tests.ts";

export type { TestCoverage } from "./tests.ts";
export interface BuildCiResult {
  buildCommands: string[];
  testCommands: string[];
  /** r43, as the next one: absent in facts of earlier scans. */
  runCommands?: string[];
  /** Command → the file and line that say so. */
  from?: Record<string, string>;
  ciConfig: string[];
  conventions: CodebaseProfile["conventions"];
  testCoverage: TestCoverage[];
}

/** `paths`: every file, to find manifests below the top folder. Without it, only npm scripts in the top folder are found. */
export async function runBuildCi(source: Reader, modules: ModuleStructure[], o: { paths?: string[]; testUses?: TestUse[] } = {}): Promise<BuildCiResult> {
  const [{ buildCommands, testCommands, ciConfig }, conventions] = await Promise.all([buildBuildAndTest(source), buildConventions(source)]);
  return { buildCommands, testCommands, ...(o.paths ? await findCommands(source, o.paths) : {}), ciConfig, conventions, testCoverage: matchTests(modules, o.testUses) };
}
