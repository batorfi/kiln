// Pass 7 — Synthesis (r30, BROWN-11, spec.md FR-025, FR-026, FR-027): the codebase overview, architecture
// map, glossary, open-questions page, and scan report — assembled from passes 1, 2, 3, 4, and 6's own output.
// No model, no network: the understanding pass (5) has not run yet in this phase, so the glossary and
// `notUnderstood` are honestly empty/placeholder rather than guessed.
import type { BuildCiResult } from "./build-ci.ts";
import type { InventoryResult } from "./inventory.ts";
import type { Label, ScanPage } from "./pages.ts";
import type { ReconciliationResult } from "./reconciliation.ts";
import type { RepositoryResult } from "./repository.ts";
import { moduleId, type StructureResult } from "./structure.ts";

export interface ScanReport {
  read: { path: string }[];
  skipped: { path: string; reason: InventoryResult["skipped"][number]["reason"] }[];
  /** Work in the folder that is in no commit. Counted, not read (r43 FR-004). */
  uncommitted?: { changed: number; untracked: number };
  notUnderstood: string[];
  durationMs: number;
  modelsUsed: string[];
  leftMachine: "nothing" | { what: string; policy: string }[];
}

/** Pass 5's own per-module outcome, read back from its raw facts (US3, `task.ts`'s `understanding-collect`) —
 * `"failed"` for a module pass 5 could not process at all (no lane/workers configured, or its own unit failed),
 * distinct from a successfully-written page that merely carries some `"inferred"` claims (an expected, normal
 * outcome, not a gap FR-026's own `notUnderstood` is meant to name). */
export type UnderstandingFact = { module: string; status: "completed"; label: Label; openQuestions: string[] } | { module: string; status: "failed"; reason: string };

export interface SynthesisInput {
  commit: string;
  inventory: InventoryResult;
  structure: StructureResult;
  repository: RepositoryResult;
  buildCi: BuildCiResult;
  reconciliation: ReconciliationResult;
  /** Empty when pass 5 has not run yet (US2 alone) — every page below already reads this honestly, never
   * assuming a module was processed just because `structure` found it. */
  understanding: UnderstandingFact[];
  model: string | null;
  startedAt: number;
}
export interface SynthesisResult {
  pages: ScanPage[];
  report: ScanReport;
}

function page(relativePath: string, citedCommit: string, label: Label, body: string): ScanPage {
  return { relativePath, citedCommit, label, body };
}

function codebaseOverview(i: SynthesisInput): string {
  const { inventory, structure } = i;
  const lines = ["# Codebase overview", "", `Languages: ${Object.keys(inventory.byLanguage).join(", ") || "none detected"}`, `Files in scope: ${inventory.totalFiles}`, "", "## Modules", ""];
  for (const m of structure.modules) lines.push(`- [[modules/${moduleId(m)}]] — ${m.files.length} file(s), entry point(s): ${m.entryPoints.join(", ") || "none"}`);
  return lines.join("\n");
}

function architectureMap(structure: StructureResult): string {
  const lines = ["# Architecture map", "", "What each module uses, read from imports and manifests, with the first place that shows it.", ""];
  for (const m of structure.modules) lines.push(`- [[modules/${moduleId(m)}]] → ${m.dependsOn.map((d) => (typeof d === "string" ? d : `[[modules/${d.module}]] (${d.evidence.file}:${d.evidence.line})`)).join(", ") || "(no internal dependencies found)"}`);
  // r43 FR-013: how the modules were found, and what the map does not show.
  const declared = structure.modules.filter((m) => m.declaredBy !== undefined && m.declaredBy !== "folder").length, byFolder = structure.modules.filter((m) => m.declaredBy === "folder").length;
  if (declared + byFolder > 0) lines.push("", "## How the modules were found", "", `- Declared by a manifest: ${declared}`, `- Folders under a source root: ${byFolder}`);
  const missing = Object.entries(structure.notParsed ?? {}), names = structure.unresolved ?? [], unread = structure.unreadable ?? [], out = structure.leftOut ?? [];
  if (structure.unresolved) lines.push("", "## What this map does not show", "", `- Files with code that were not parsed: ${missing.map(([l, n]) => `${l} ${n}`).join(", ") || "none"}`, `- Names that could not be resolved: ${names.length}`, ...names.slice(0, 20).map((u) => `  - ${u.file}:${u.line} \`${u.name}\`: ${u.why}`), ...(names.length > 20 ? [`  - and ${names.length - 20} more, in the raw fact \`structure\``] : []), ...unread.slice(0, 20).map((u) => `- Could not be read: ${u.file}: ${u.why}`), ...(unread.length > 20 ? [`- and ${unread.length - 20} more files that could not be read`] : []), ...out.map((o) => `- Left out: ${o.path} (${o.why})`), "- Not visible to this scan: names built at run time, code made by Rust macros, C# names written in full without `using`, and conditions in build files.");
  return lines.join("\n");
}

function dependenciesAndLicences(structure: StructureResult): string {
  const lines = ["# Dependencies and licences", ""];
  for (const d of structure.thirdPartyDependencies) lines.push(`- ${d.name}@${d.version} — ${d.license ?? "licence not found (not installed, or no license field)"}`);
  return lines.join("\n");
}

function interfacesPage(structure: StructureResult): string {
  const lines = ["# Interfaces", ""];
  for (const iface of structure.interfaces) lines.push(`- ${iface.kind}: ${iface.name} (${iface.location})`);
  return lines.join("\n");
}

function dataModelPage(structure: StructureResult): string {
  const lines = ["# Data model", "", "## Schema files", "", ...structure.schemaFiles.map((f) => `- ${f}`), "", "## Migration files", "", ...structure.migrationFiles.map((f) => `- ${f}`)];
  return lines.join("\n");
}

function conventionsPage(structure: StructureResult, buildCi: BuildCiResult): string {
  const c = buildCi.conventions;
  const lines = ["# Conventions", "", `- Formatter: ${c.formatter ?? "none found"}`, `- Linter: ${c.linter ?? "none found"}`, `- Code owners file entries: ${c.codeOwners.length}`, "", "## Config files", "", ...structure.configFiles.map((f) => `- ${f}`)];
  return lines.join("\n");
}

function buildAndCiPage(buildCi: BuildCiResult): string {
  const lines = ["# Build and CI", "", ...buildCi.buildCommands.map((c) => `- build: ${c}`), ...buildCi.testCommands.map((c) => `- test: ${c}`), ...buildCi.ciConfig.map((c) => `- CI: ${c}`)];
  return lines.join("\n");
}

function testLandscapePage(buildCi: BuildCiResult): string {
  const lines = ["# Test landscape", ""];
  for (const t of buildCi.testCoverage) lines.push(`- [[modules/${t.module}]]: ${t.testFileCount} test file(s)`);
  return lines.join("\n");
}

function historyAndEvolutionPage(repository: RepositoryResult): string {
  const topChurn = Object.entries(repository.churn).sort((a, b) => b[1] - a[1]).slice(0, 20);
  const lines = [
    "# History and evolution", "",
    ...(repository.failed === undefined ? [] : [`**The history could not be read:** ${repository.failed}. The lists below are empty for that reason.`, ""]),
    `Detailed history since ${repository.historyWindow.detailedSinceISO} (${repository.historyWindow.years} year(s)); older history summarised per module below.`, "",
    ...(repository.period ? [`Commits read in detail: ${repository.period.commits}${repository.period.from ? `, from ${repository.period.from} to ${repository.period.to}` : ""}.${repository.period.shallow ? " This copy has only a part of the history (a shallow clone), so older changes are missing." : ""}`, ""] : []),
    ...(repository.bulkCommits ? [`${repository.bulkCommits} commit(s) with more than 50 files count as changes, but not as files that change together.`, ""] : []),
    `Tags: ${repository.tags.join(", ") || "none"}`, `Branches: ${repository.branches.join(", ") || "none"}`, "",
    "## Highest-churn files (detailed window)", "", ...topChurn.map(([f, n]) => `- ${f}: ${n} commit(s)`), "",
    "## Files that frequently change together", "", ...repository.coChange.slice(0, 20).map((p) => `- ${p.files[0]} ↔ ${p.files[1]} (${p.count} shared commits)`), "",
    "## Older history, summarised per module", "", ...Object.entries(repository.olderSummary).map(([mod, s]) => `- [[modules/${mod}]]: ${s.commits} commit(s), ${s.authors.length} author(s)`),
  ];
  return lines.join("\n");
}

/** FR-027: ownership is reported per module, never as a per-person score — names are listed alphabetically
 * here (display order only), not by how many commits each person made (that count is used internally, in
 * `repository.ts`, only to select who is relevant; it is never shown). */
function ownershipPage(repository: RepositoryResult): string {
  const lines = ["# Ownership", ""];
  for (const [mod, names] of Object.entries(repository.codeOwners)) lines.push(`- [[modules/${mod}]]: ${[...names].sort().join(", ") || "no recorded authors in the detailed window"}`);
  return lines.join("\n");
}

function hotSpotsAndRisksPage(repository: RepositoryResult): string {
  const topChurn = Object.entries(repository.churn).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const lines = ["# Hot spots and risks", "", "High-churn files in the detailed history window (a signal, not a verdict):", "", ...(repository.failed === undefined ? [] : [`**The history could not be read:** ${repository.failed}.`, ""]), ...topChurn.map(([f, n]) => `- ${f}: ${n} commit(s)`), "", "See also [[profile]] for secrets-like and frequently-fixed findings from the codebase profile."];
  return lines.join("\n");
}

/** FR-025: domain terms live inside each module's own page, in the prose pass 5 actually wrote — this page
 * never extracts a flat term list of its own (`kiln.config/agents/codebase-understanding.md`'s own end-of-run
 * message names no such list, and inventing one here would mean guessing at terms nobody actually reported).
 * Honestly empty when pass 5 has not run or wrote no page at all. */
function glossaryPage(understanding: UnderstandingFact[]): string {
  const understood = understanding.filter((u): u is Extract<UnderstandingFact, { status: "completed" }> => u.status === "completed");
  if (understood.length === 0) return "# Glossary\n\nNo domain terms yet — the understanding pass (pass 5) has not written any module page. This page\nis honestly empty rather than guessed; see each module's own page once pass 5 has run.\n";
  const lines = ["# Glossary", "", "Domain terms are described within each module's own page, as pass 5 wrote them:", ""];
  for (const u of understood) lines.push(`- [[modules/${u.module}]]${u.label === "inferred" ? " (inferred)" : ""}`);
  return lines.join("\n");
}

function openQuestionsPage(reconciliation: ReconciliationResult, understanding: UnderstandingFact[]): string {
  const lines = ["# Open questions", ""];
  if (reconciliation.contradictions.length === 0) lines.push("No contradictions found between existing docs and what the deterministic passes measured.");
  for (const c of reconciliation.contradictions) lines.push(`- **${c.source}** claims: ${c.docClaim}. **Measured**: ${c.actualFinding}.`);
  lines.push("", "## Per-module open questions (pass 5)", "");
  const withQuestions = understanding.filter((u): u is Extract<UnderstandingFact, { status: "completed" }> => u.status === "completed" && u.openQuestions.length > 0);
  if (withQuestions.length === 0 && understanding.length === 0) lines.push("The understanding pass (pass 5) has not run yet — it may raise further open questions per module.");
  else if (withQuestions.length === 0) lines.push("None raised — every module pass 5 processed answered its own open questions.");
  for (const u of withQuestions) for (const q of u.openQuestions) lines.push(`- [[modules/${u.module}]]: ${q}`);
  return lines.join("\n");
}

function scanReportPage(report: ScanReport, dateISO: string): string {
  const lines = [
    `# Scan report ${dateISO}`, "",
    `Read: ${report.read.length} file(s).`,
    `Skipped: ${report.skipped.length} file(s).`, ...Object.entries(report.skipped.reduce<Record<string, number>>((acc, s) => ({ ...acc, [s.reason]: (acc[s.reason] ?? 0) + 1 }), {})).map(([reason, n]) => `  - ${reason}: ${n}`),
    ...(report.uncommitted && report.uncommitted.changed + report.uncommitted.untracked > 0 ? [`Not committed, so not read: ${report.uncommitted.changed} changed and ${report.uncommitted.untracked} new file(s).`] : []),
    `Not understood: ${report.notUnderstood.length ? report.notUnderstood.join(", ") : "nothing yet — pass 5 has not run"}`,
    `Duration: ${report.durationMs}ms`,
    `Models used: ${report.modelsUsed.length ? report.modelsUsed.join(", ") : "none (structural passes only)"}`,
    `Left the machine: ${report.leftMachine === "nothing" ? "nothing" : JSON.stringify(report.leftMachine)}`,
  ];
  return lines.join("\n");
}

export function runSynthesis(i: SynthesisInput): SynthesisResult {
  const dateISO = new Date().toISOString().slice(0, 10);
  const pages: ScanPage[] = [
    page("pages/codebase/Codebase overview.md", i.commit, "measured", codebaseOverview(i)),
    page("pages/codebase/Architecture map.md", i.commit, "measured", architectureMap(i.structure)),
    page("pages/codebase/Dependencies and licences.md", i.commit, "measured", dependenciesAndLicences(i.structure)),
    page("pages/codebase/Interfaces.md", i.commit, "measured", interfacesPage(i.structure)),
    page("pages/codebase/Data model.md", i.commit, "measured", dataModelPage(i.structure)),
    page("pages/codebase/Conventions.md", i.commit, "measured", conventionsPage(i.structure, i.buildCi)),
    page("pages/codebase/Build and CI.md", i.commit, "measured", buildAndCiPage(i.buildCi)),
    page("pages/codebase/Test landscape.md", i.commit, "measured", testLandscapePage(i.buildCi)),
    page("pages/codebase/History and evolution.md", i.commit, "measured", historyAndEvolutionPage(i.repository)),
    page("pages/codebase/Ownership.md", i.commit, "measured", ownershipPage(i.repository)),
    page("pages/codebase/Hot spots and risks.md", i.commit, "measured", hotSpotsAndRisksPage(i.repository)),
    page("pages/codebase/Glossary.md", i.commit, "inferred", glossaryPage(i.understanding)),
    page("pages/codebase/Open questions.md", i.commit, "measured", openQuestionsPage(i.reconciliation, i.understanding)),
  ];
  const report: ScanReport = {
    read: i.inventory.files.map((f) => ({ path: f.relPath })),
    skipped: [
      ...i.inventory.skipped.map((s) => ({ path: s.relPath, reason: s.reason })),
      ...i.inventory.files.filter((f) => f.generated).map((f) => ({ path: f.relPath, reason: "generated" as const })),
      ...i.inventory.files.filter((f) => f.vendored).map((f) => ({ path: f.relPath, reason: "vendored" as const })),
      ...i.inventory.files.filter((f) => f.binary).map((f) => ({ path: f.relPath, reason: "binary" as const })),
    ],
    uncommitted: i.inventory.uncommitted,
    notUnderstood: i.understanding.filter((u) => u.status === "failed").map((u) => u.module),
    durationMs: Date.now() - i.startedAt,
    modelsUsed: i.understanding.some((u) => u.status === "completed") && i.model ? [i.model] : [],
    leftMachine: "nothing",
  };
  pages.push(page(`pages/codebase/Scan report ${dateISO}.md`, i.commit, "measured", scanReportPage(report, dateISO)));
  return { pages, report };
}
