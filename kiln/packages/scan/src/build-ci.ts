// Pass 4 — Build, CI and tests (r30, BROWN-11, spec.md FR-023): deterministic inventory only — build/CI
// configuration and what each test suite covers, by file count per module. Zero execution, zero
// flaky-versus-failing measurement (the actual baseline is r31's own scope). No model, no network.
import { buildBuildAndTest, buildConventions, type CodebaseProfile } from "./profile.ts";
import type { ModuleStructure } from "./structure.ts";

export interface TestCoverage {
  module: string;
  testFileCount: number;
  testFiles: string[];
}
export interface BuildCiResult {
  buildCommands: string[];
  testCommands: string[];
  ciConfig: string[];
  conventions: CodebaseProfile["conventions"];
  testCoverage: TestCoverage[];
}

const TEST_FILE_RE = /(\.test\.|\.spec\.)|(^|\/)tests?\//i;

export async function runBuildCi(repoPath: string, modules: ModuleStructure[]): Promise<BuildCiResult> {
  const [{ buildCommands, testCommands, ciConfig }, conventions] = await Promise.all([buildBuildAndTest(repoPath), buildConventions(repoPath)]);
  const testCoverage: TestCoverage[] = modules.map((m) => {
    const testFiles = m.files.filter((f) => TEST_FILE_RE.test(f));
    return { module: m.name, testFileCount: testFiles.length, testFiles };
  });
  return { buildCommands, testCommands, ciConfig, conventions, testCoverage };
}
