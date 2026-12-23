// Pass 2 — Structure (r30 T028, spec.md FR-021): modules, the dependency graph from real imports, interfaces
// from `package.json`, auxiliary file classification, and third-party dependency licences — against a real,
// throwaway repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { dependencyIds, moduleId, moduleRoot, readStructure, runStructure, type Structure } from "#scan/structure.ts";
import { withSource } from "#scan/source.ts";
import { withRepo as withFiles, type Files } from "./support/repo.ts";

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
  writeFileSync(join(dir, ".gitignore"), "node_modules/\n");
  execFileSync("git", ["init", "-q"], { cwd: dir });
  execFileSync("git", ["add", "-A"], { cwd: dir });
  execFileSync("git", ["-c", "user.email=t@example.com", "-c", "user.name=T", "commit", "-q", "-m", "init"], { cwd: dir });
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("runStructure finds modules, their real import-derived dependency graph, interfaces, auxiliary files, and licensed third-party deps (FR-021)", () => withRepo(async (repoPath) => {
  const result = await withSource(repoPath, {}, (s) => runStructure(s, s.entries));
  const a = result.modules.find((m) => m.name === "a");
  const b = result.modules.find((m) => m.name === "b");
  assert.ok(a && b, "both top-level modules are found");
  assert.deepEqual(a!.dependsOn, [{ module: "b", evidence: { file: "a/index.ts", line: 1 } }], "a's own relative import of b/lib.ts resolves to module b");
  assert.deepEqual(result.dependencyGraph.a, ["b"]);
  assert.ok(result.interfaces.some((i) => i.kind === "cli" && i.name === "fixcli"), "package.json's bin field surfaces as a CLI interface");
  assert.ok(result.schemaFiles.includes("schema.sql"));
  assert.ok(result.migrationFiles.includes("migrations/0001_init.sql"));
  assert.deepEqual(result.thirdPartyDependencies, [{ name: "left-pad", version: "1.0.0", license: "MIT", ecosystem: "javascript", file: "package.json", line: 1 }]);
}));

const structureOf = async (files: Files, use: (s: Structure) => void | Promise<void>): Promise<void> => withFiles(files, async (dir) => use(await withSource(dir, {}, (s) => readStructure(s, s.entries))));

test("ids are unique and safe as page names, also where capitals do not count", () => structureOf({ "a/api/package.json": '{ "name": "@x/API" }', "a/api/i.ts": "1", "b/api/package.json": '{ "name": "api" }', "b/api/i.ts": "1", "c d/package.json": '{ "name": "../we ird" }', "c d/i.ts": "1" }, ({ structure }) => {
  assert.deepEqual(structure.modules.map((m) => m.id), ["a-api", "b-api", "we-ird"]);
}));
test("data for tests and copies of other people's code are no modules, and are listed", () => structureOf({ "package.json": '{ "name": "x" }', "src/a/i.ts": 'import "../b/i"', "src/b/i.ts": "1", "tests/fixtures/one/package.json": '{ "name": "one" }', "tests/fixtures/one/i.ts": 'import "./gone"', "vendor/y/z.go": "package y" }, ({ structure }) => {
  assert.deepEqual(structure.modules.map((m) => m.id), ["a", "b"]);
  assert.deepEqual(structure.leftOut, [{ path: "tests/fixtures", why: "data for tests" }, { path: "vendor", why: "other people's code" }]);
  assert.deepEqual(structure.unresolved, []);
}));
test("a file that cannot be read as code is counted with its reason, and the scan goes on", () => structureOf({ "a/ok.py": "X = 1\n", "a/long.js": `var x="${"y".repeat(30_000)}"`, "a/half.ts": 'import { a from "\nfunction (', "a/zero.py": Buffer.from([65, 0, 66]), "package.json": "{" }, ({ structure, definitions }) => {
  assert.deepEqual(structure.notParsed, { JavaScript: 1, Python: 1 });
  assert.deepEqual(structure.unreadable!.map((u) => u.file).sort(), ["a/long.js", "a/zero.py", "package.json"]);
  assert.ok(definitions.some((d) => d.name === "X" && d.module === "a"));
}));
test("a package that holds others, and has code of its own, is shown by its folders", () => structureOf({ "package.json": '{ "name": "all" }', "tools/release.ts": "1", "apps/web/package.json": '{ "name": "web" }', "apps/web/src/a/i.ts": "1", "apps/web/src/b/i.ts": "1" }, ({ structure }) => {
  assert.deepEqual(structure.modules.map((m) => `${m.id} ${m.declaredBy}`), ["web apps/web/package.json", "tools folder"]);
}));
test("a repository without code still shows its folders; one with a single file at the top is one module", async () => {
  await structureOf({ "guide/a.md": "x", ".github/a.yml": "x" }, ({ structure }) => assert.deepEqual(structure.modules.map((m) => m.id), ["guide"]));
  await structureOf({ "main.go": "package main\n", "go.mod": "module example.com/tool\n" }, ({ structure }) => assert.deepEqual(structure.modules.map((m) => `${m.id} ${m.declaredBy}`), ["tool go.mod"]));
});
test("facts of a scan before r43 still read", () => {
  const old = { name: "a", files: [], entryPoints: [], dependsOn: ["b"] };
  assert.deepEqual([moduleId(old), moduleRoot(old), dependencyIds(old)], ["a", "a", ["b"]]);
});
test("a package with most of the code is shown by its folders, also when there are other packages", () => structureOf({ "big/package.json": '{ "name": "big" }', ...Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`big/packages/${i % 2 ? "one" : "two"}/f${i}.ts`, "1"])), "small/package.json": '{ "name": "small" }', "small/i.ts": "1" }, ({ structure }) => {
  assert.deepEqual(structure.modules.map((m) => `${m.id} ${m.root}`), ["one big/packages/one", "two big/packages/two", "small small"]);
}));
