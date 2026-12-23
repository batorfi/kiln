// Pass 4 — Build, CI and tests (r30, BROWN-11, spec.md FR-023): deterministic inventory only — build/CI
// configuration and what each test suite covers, by file count per module. Zero execution, zero
// flaky-versus-failing measurement (the actual baseline is r31's own scope). No model, no network.
import { buildBuildAndTest, buildConventions, type CodebaseProfile } from "./profile.ts";
import type { Reader } from "./source.ts";
import { moduleId, type ModuleStructure } from "./structure.ts";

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

export async function runBuildCi(source: Reader, modules: ModuleStructure[]): Promise<BuildCiResult> {
  const [{ buildCommands, testCommands, ciConfig }, conventions] = await Promise.all([buildBuildAndTest(source), buildConventions(source)]);
  const testCoverage: TestCoverage[] = modules.map((m) => {
    const testFiles = m.files.filter((f) => TEST_FILE_RE.test(f));
    return { module: moduleId(m), testFileCount: testFiles.length, testFiles };
  });
  return { buildCommands, testCommands, ciConfig, conventions, testCoverage };
}
