// Pass 4 — Build, CI and tests (r30 T028, spec.md FR-023): a deterministic inventory only — build/test/CI
// commands and per-module test-file coverage — zero execution. Against a real, throwaway repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onDisk } from "#scan/source.ts";
import { runBuildCi } from "#scan/build-ci.ts";
import type { ModuleStructure } from "#scan/structure.ts";

function withRepo(run: (repoPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r30-build-ci-"));
  mkdirSync(join(dir, "src"), { recursive: true });
  mkdirSync(join(dir, ".github", "workflows"), { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "fixture", scripts: { build: "tsc", test: "node --test" } }));
  writeFileSync(join(dir, ".github", "workflows", "ci.yml"), "name: CI\n");
  writeFileSync(join(dir, "src", "index.ts"), "export const x = 1;\n");
  writeFileSync(join(dir, "src", "index.test.ts"), "// test\n");
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("runBuildCi inventories build/test/CI commands and counts each module's own test files, without ever executing anything (FR-023)", () => withRepo(async (repoPath) => {
  const modules: ModuleStructure[] = [{ name: "src", files: ["src/index.ts", "src/index.test.ts"], entryPoints: ["src/index.ts"], dependsOn: [] }];
  const result = await runBuildCi(onDisk(repoPath), modules);
  assert.ok(result.buildCommands.some((c) => c.includes("tsc")));
  assert.ok(result.testCommands.some((c) => c.includes("node --test")));
  assert.ok(result.ciConfig.some((c) => c.includes("ci.yml")));
  assert.deepEqual(result.testCoverage, [{ module: "src", testFileCount: 1, testFiles: ["src/index.test.ts"] }]);
}));
