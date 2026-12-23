// Pass 7 — Synthesis (r30 T028, spec.md FR-025, FR-026, FR-027, SC-003): every written page cites the scanned
// commit and carries a label; the scan report is honest about coverage (what was read, what was skipped and
// why); ownership never shows a per-person ranking, only names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runSynthesis } from "#scan/synthesis.ts";
import type { InventoryResult } from "#scan/inventory.ts";
import type { StructureResult } from "#scan/structure.ts";
import type { RepositoryResult } from "#scan/repository.ts";
import type { BuildCiResult } from "#scan/build-ci.ts";
import type { ReconciliationResult } from "#scan/reconciliation.ts";

const COMMIT = "deadbeef";

function fixtureInput() {
  const inventory: InventoryResult = {
    files: [
      { relPath: "src/index.ts", language: "TypeScript", sizeBytes: 10, generated: false, vendored: false, binary: false },
      { relPath: "src/generated.ts", language: "TypeScript", sizeBytes: 10, generated: true, vendored: false, binary: false },
    ],
    skipped: [{ relPath: "node_modules", reason: "gitignore" }],
    byLanguage: { TypeScript: 1 },
    totalFiles: 2,
  };
  const structure: StructureResult = { modules: [{ name: "src", files: ["src/index.ts"], entryPoints: ["src/index.ts"], dependsOn: [] }], dependencyGraph: { src: [] }, interfaces: [], configFiles: [], schemaFiles: [], migrationFiles: [], thirdPartyDependencies: [] };
  const repository: RepositoryResult = { historyWindow: { detailedSinceISO: "2024-12-21", years: 2 }, churn: {}, coChange: [], codeOwners: { src: ["Zsolt", "Alex"] }, olderSummary: {}, tags: [], branches: ["main"] };
  const buildCi: BuildCiResult = { buildCommands: [], testCommands: [], ciConfig: [], conventions: { codeOwners: [] }, testCoverage: [] };
  const reconciliation: ReconciliationResult = { contradictions: [] };
  return { commit: COMMIT, inventory, structure, repository, buildCi, reconciliation, understanding: [], model: null, startedAt: Date.now() };
}

test("runSynthesis cites every page at the scanned commit and labels it measured or inferred (SC-003)", () => {
  const { pages } = runSynthesis(fixtureInput());
  assert.equal(pages.length, 16, "14 named pages, one for the module, one dated scan report");
  for (const p of pages) {
    assert.equal(p.citedCommit, COMMIT, `${p.relativePath} cites the scanned commit`);
    assert.ok(p.label === "measured" || p.label === "inferred", `${p.relativePath} carries a measured/inferred label`);
  }
  const glossary = pages.find((p) => p.relativePath === "pages/codebase/Glossary.md")!;
  assert.equal(glossary.label, "inferred", "the glossary is honestly labelled inferred — pass 5 has not run");
});

test("runSynthesis's own scan report is honest about coverage: what was read, what was skipped and why (FR-026)", () => {
  const { report } = runSynthesis(fixtureInput());
  assert.equal(report.read.length, 2);
  assert.ok(report.skipped.some((s) => s.path === "node_modules" && s.reason === "gitignore"));
  assert.ok(report.skipped.some((s) => s.path === "src/generated.ts" && s.reason === "generated"));
  assert.deepEqual(report.notUnderstood, [], "honest: pass 5 has not run, nothing is claimed understood or not");
  assert.equal(report.leftMachine, "nothing", "structural passes never send anything off the machine");
});

test("runSynthesis's own Ownership page lists names only, never a per-person count or ranking (FR-027)", () => {
  const { pages } = runSynthesis(fixtureInput());
  const ownership = pages.find((p) => p.relativePath === "pages/codebase/Ownership.md")!;
  assert.ok(ownership.body.includes("Zsolt") && ownership.body.includes("Alex"));
  assert.ok(!/\d+\s*commit/i.test(ownership.body), "no commit count is shown next to a name");
});

test("once pass 5 has run, the Glossary and Open questions pages reflect its real per-module output, and the scan report names what could not be understood (FR-025, FR-026, US3/T034)", () => {
  const input = fixtureInput();
  input.structure = { ...input.structure, modules: [...input.structure.modules, { name: "other", files: ["other/index.ts"], entryPoints: ["other/index.ts"], dependsOn: [] }] };
  input.understanding = [
    { module: "src", status: "completed", label: "measured", openQuestions: ["is this the only entry point?"] },
    { module: "other", status: "failed", reason: "no lane/workers configured for this scan run" },
  ];
  input.model = "fake:1";
  const { pages, report } = runSynthesis(input);
  const glossary = pages.find((p) => p.relativePath === "pages/codebase/Glossary.md")!;
  assert.ok(glossary.body.includes("[[modules/src]]"), "the glossary points at every module pass 5 actually wrote a page for");
  assert.ok(!glossary.body.includes("[[modules/other]]"), "a module pass 5 could not process is never listed as understood");
  const openQuestions = pages.find((p) => p.relativePath === "pages/codebase/Open questions.md")!;
  assert.ok(openQuestions.body.includes("is this the only entry point?"), "a module's own open question is carried onto the Open questions page");
  assert.deepEqual(report.notUnderstood, ["other"], "FR-026: the scan report names what pass 5 could not understand");
  assert.deepEqual(report.modelsUsed, ["fake:1"]);
});
