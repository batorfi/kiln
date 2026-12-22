// Pass 2 — Structure (r30 T028, spec.md FR-021): modules, the dependency graph from real imports, interfaces
// from `package.json`, auxiliary file classification, and third-party dependency licences — against a real,
// throwaway repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runStructure } from "#scan/structure.ts";
import { walkFiles } from "#scan/walk.ts";

function withRepo(run: (repoPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r30-structure-"));
  mkdirSync(join(dir, "a"), { recursive: true });
  mkdirSync(join(dir, "b"), { recursive: true });
  mkdirSync(join(dir, "migrations"), { recursive: true });
  mkdirSync(join(dir, "node_modules", "left-pad"), { recursive: true });
  writeFileSync(join(dir, "a", "index.ts"), 'import { y } from "../b/lib.ts";\nexport const x = y;\n');
  writeFileSync(join(dir, "b", "lib.ts"), "export const y = 1;\n");
  writeFileSync(join(dir, "schema.sql"), "CREATE TABLE t (id INT);\n");
  writeFileSync(join(dir, "migrations", "0001_init.sql"), "CREATE TABLE t (id INT);\n");
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "fixture", bin: { fixcli: "./a/index.ts" }, dependencies: { "left-pad": "1.0.0" } }));
  writeFileSync(join(dir, "node_modules", "left-pad", "package.json"), JSON.stringify({ name: "left-pad", version: "1.0.0", license: "MIT" }));
  execFileSync("git", ["init", "-q"], { cwd: dir });
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("runStructure finds modules, their real import-derived dependency graph, interfaces, auxiliary files, and licensed third-party deps (FR-021)", () => withRepo(async (repoPath) => {
  const files = await walkFiles(repoPath);
  const result = await runStructure(repoPath, files);
  const a = result.modules.find((m) => m.name === "a");
  const b = result.modules.find((m) => m.name === "b");
  assert.ok(a && b, "both top-level modules are found");
  assert.deepEqual(a!.dependsOn, ["b"], "a's own relative import of b/lib.ts resolves to module b");
  assert.deepEqual(result.dependencyGraph.a, ["b"]);
  assert.ok(result.interfaces.some((i) => i.kind === "cli" && i.name === "fixcli"), "package.json's bin field surfaces as a CLI interface");
  assert.ok(result.schemaFiles.includes("schema.sql"));
  assert.ok(result.migrationFiles.includes("migrations/0001_init.sql"));
  assert.deepEqual(result.thirdPartyDependencies, [{ name: "left-pad", version: "1.0.0", license: "MIT" }]);
}));
