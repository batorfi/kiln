// Pass 4 — Build, CI and tests (r30 T028, spec.md FR-023): a deterministic inventory only — build/test/CI
// commands and per-module test-file coverage — zero execution. Against a real, throwaway repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onDisk } from "#scan/source.ts";
import { runBuildCi } from "#scan/build-ci.ts";
import { findCommands } from "#scan/commands.ts";
import { matchTests } from "#scan/tests.ts";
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
  assert.deepEqual(result.testCoverage, [{ module: "src", testFileCount: 1, testFiles: ["src/index.test.ts"], matchedBy: { folder: 1 } }]);
}));

const find = (files: Record<string, string>) => findCommands({ root: "", bytes: async () => null, list: async () => [], text: async (p) => files[p] ?? null }, Object.keys(files));
test("r43: build, test and start commands of six languages, each with the place that says so", async () => {
  const r = await find({
    Makefile: "x := 1\nsetup:\n\tpip install .\nrun: setup\n\t./go\ntest:\n\tpytest\n",
    "web/package.json": '{\n "scripts": {\n  "test": "vitest",\n  "dev": "vite",\n  "bad;rm": "x-build"\n }\n}', "web/node_modules/a/package.json": '{"scripts":{"test":"no"}}', "web/sub/package.json": '{"scripts":{"test":"no"}}',
    "engine/Cargo.toml": "", "engine/a/Cargo.toml": "", "sync/go.mod": "module a", "sync/a_test.go": "", "other/go.mod": "module b",
    "net/Shop.sln": "", "net/A.Tests/A.Tests.csproj": "", "net/A.Tests/PriceTests.cs": "", "py/pyproject.toml": "[x]\ndev = ['pytest']\n", "py/tests/test_a.py": "", "old py/setup.py": "", "old py/test_b.py": "",
  });
  assert.deepEqual(r.testCommands, ["make test", "cd web && npm run test (vitest)", "cd engine && cargo test", "cd sync && go test ./...", "cd net && dotnet test Shop.sln", "cd py && python3 -m pytest", "cd 'old py' && python3 -m unittest"]);
  assert.deepEqual(r.buildCommands, ["make setup", "cd engine && cargo build", "cd sync && go build ./...", "cd other && go build ./...", "cd net && dotnet build Shop.sln"]);
  assert.deepEqual(r.runCommands, ["make run", "cd web && npm run dev (vite)"]);
  assert.equal(r.from["make test"], "Makefile:6");
  assert.equal(r.from["cd web && npm run test (vitest)"], "web/package.json:3");
  assert.equal(r.from["cd py && python3 -m pytest"], "py/pyproject.toml:2");
});
test("r43: tests are matched by folder, by import, then by name; a module with tests only needs none", () => {
  const m = (name: string, files: string[]): ModuleStructure => ({ id: name, name, root: name, files, entryPoints: [], dependsOn: [] });
  const r = matchTests([m("api", ["api/a.ts", "api/a.test.ts"]), m("orders", ["orders/x.py"]), m("price", ["price/quote.py"]), m("stock", ["stock/s.py"]), m("tests", ["tests/orders/test_y.py", "tests/test_quote.py", "tests/test_all.py", "tests/conftest.py"])], [{ file: "tests/test_all.py", modules: ["orders", "price"] }]);
  assert.deepEqual(r.map((t) => [t.module, t.testFileCount, t.matchedBy, t.onlyTests ?? false]), [["api", 1, { folder: 1 }, false], ["orders", 2, { folder: 1, import: 1 }, false], ["price", 2, { import: 1, name: 1 }, false], ["stock", 0, {}, false], ["tests", 0, {}, true]]);
});
