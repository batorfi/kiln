// Pass 6 — Reconciliation (r30 T028, spec.md FR-024): a doc's claim and pass 4/2's real finding, shown side
// by side, whenever a `CONTRIBUTING.md` mentions a script or module that does not actually exist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { onDisk } from "#scan/source.ts";
import { runReconciliation } from "#scan/reconciliation.ts";
import type { BuildCiResult } from "#scan/build-ci.ts";
import type { ModuleStructure } from "#scan/structure.ts";
import type { WalkEntry } from "#scan/walk.ts";

function withRepo(run: (repoPath: string) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "r30-reconciliation-"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "CONTRIBUTING.md"), "Run `npm run lint-everything` before you push. Code lives under `packages/nonexistent`.\n");
  return run(dir).finally(() => rmSync(dir, { recursive: true, force: true }));
}

test("runReconciliation flags a doc's claim that disagrees with what passes 2/4 actually found, showing both sides (FR-024)", () => withRepo(async (repoPath) => {
  const files: WalkEntry[] = [{ relPath: "CONTRIBUTING.md", isDir: false }];
  const buildCi: BuildCiResult = { buildCommands: ["npm run build"], testCommands: ["npm run test"], ciConfig: [], conventions: { codeOwners: [] }, testCoverage: [] };
  const modules: ModuleStructure[] = [{ name: "packages", files: [], entryPoints: [], dependsOn: [] }];
  const result = await runReconciliation(onDisk(repoPath), files, buildCi, modules);
  assert.ok(result.contradictions.some((c) => c.docClaim.includes("lint-everything") && c.actualFinding.includes('no script named "lint-everything"')));
  assert.ok(result.contradictions.some((c) => c.docClaim.includes('"nonexistent"') && c.actualFinding.includes("pass 2 found no module named")), "the doc names a module pass 2 never found");
}));

test("both sides have their place: the line of the document, and the line of package.json that names every script (r60 T029)", () => withRepo(async (repoPath) => {
  writeFileSync(join(repoPath, "CONTRIBUTING.md"), "# Work\n\nRun `npm run lint-everything` before you push.\nCode lives under `packages/nonexistent`.\n");
  writeFileSync(join(repoPath, "package.json"), '{\n  "name": "x",\n  "scripts": { "build": "tsc" }\n}\n');
  const buildCi: BuildCiResult = { buildCommands: ["npm run build"], testCommands: [], ciConfig: [], conventions: { codeOwners: [] }, testCoverage: [] };
  const { contradictions } = await runReconciliation(onDisk(repoPath), [{ relPath: "CONTRIBUTING.md", isDir: false }], buildCi, []);
  assert.deepEqual(contradictions.map((c) => [c.line, c.actual]), [[3, { file: "package.json", line: 3 }], [4, undefined]]);
}));

test("a person's own profile correction that disagrees with what the full scan later measures is shown as a contradiction, never silently preferred or overwritten (FR-003, Edge Cases)", () => withRepo(async (repoPath) => {
  const files: WalkEntry[] = [];
  const buildCi: BuildCiResult = { buildCommands: ["npm run build"], testCommands: ["npm run test"], ciConfig: [], conventions: { codeOwners: [] }, testCoverage: [] };
  const modules: ModuleStructure[] = [{ name: "packages", files: [], entryPoints: [], dependsOn: [] }];
  const result = await runReconciliation(onDisk(repoPath), files, buildCi, modules, [
    { field: "shape.modules", value: "legacy-widgets", by: "human@alice" },
    { field: "buildAndTest.buildCommands", value: "build", by: "human@alice" },
  ]);
  assert.ok(
    result.contradictions.some((c) => c.docClaim.includes('shape.modules corrected to "legacy-widgets"') && c.actualFinding.includes("pass 2 found no module named \"legacy-widgets\"")),
    "a correction naming a module the full scan no longer finds is surfaced, not silently dropped",
  );
  assert.equal(
    result.contradictions.filter((c) => c.docClaim.includes("buildAndTest.buildCommands")).length,
    0,
    "a correction that still agrees with what the scan measured is never flagged as a contradiction",
  );
}));

test("a correction naming a field the full scan has no counterpart for is never fabricated into a contradiction", () => withRepo(async (repoPath) => {
  const files: WalkEntry[] = [];
  const buildCi: BuildCiResult = { buildCommands: [], testCommands: [], ciConfig: [], conventions: { codeOwners: [] }, testCoverage: [] };
  const modules: ModuleStructure[] = [];
  const result = await runReconciliation(onDisk(repoPath), files, buildCi, modules, [{ field: "conventions.formatter", value: "prettier", by: "human@alice" }]);
  assert.deepEqual(result.contradictions, []);
}));
