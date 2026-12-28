// Pass 7 — Synthesis (r30, BROWN-11, spec.md FR-025, FR-026, FR-027): the codebase overview, architecture
// map, glossary, open-questions page, and scan report — assembled from passes 1, 2, 3, 4, and 6's own output.
// No model, no network: the understanding pass (5) has not run yet in this phase, so the glossary and
// `notUnderstood` are honestly empty/placeholder rather than guessed.
import type { BaselineDocData } from "#durable/types.ts";
import type { BuildCiResult } from "./build-ci.ts";
import type { InventoryResult } from "./inventory.ts";
import { buildModulePage, type Label, type ScanPage } from "./pages.ts";
import type { ReconciliationResult } from "./reconciliation.ts";
import type { RepositoryResult } from "./repository.ts";
import { moduleId, type StructureResult } from "./structure.ts";
import { discoverSignals, type DiscoveredSignal } from "./discovery.ts";
import type { ComplexityFact } from "./complexity.ts";
import { withoutSources, type Term } from "./described.ts";
import { buildMap, where } from "./map.ts";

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
/** `unit` (r43): the step that produced it. A later scan of the same commit describes only the modules that no model has described. */
export type UnderstandingFact = ({ module: string; status: "completed"; label: Label; openQuestions: string[]; /** Absent in what an earlier scan found out. */ terms?: Term[] } | { module: string; status: "failed"; reason: string }) & { unit?: number };

export interface SynthesisInput {
  /** r43: the last run of the tests, if there was one. */
  baseline?: BaselineDocData;
  /** r43: where the model runs, when not on this machine. */
  sentTo?: string;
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
  /** r43: how deeply each file is nested. Absent when a scan began before r43. */
  complexity?: ComplexityFact;
  /** r43: what the repository says about itself, quoted on the start page. */
  readme?: { path: string; text: string } | null;
  /** r43: the module pages that a model wrote, by module id. */
  prose?: Record<string, string>;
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
  const at = (c: string): string => (buildCi.from?.[c] ? ` (\`${buildCi.from[c]}\`)` : "");
  const lines = ["# Build and CI", "", "Found in the repository. KILN has not run them.", "", ...buildCi.buildCommands.map((c) => `- build: ${c}${at(c)}`), ...buildCi.testCommands.map((c) => `- test: ${c}${at(c)}`), ...(buildCi.runCommands ?? []).map((c) => `- start: ${c}${at(c)}`), ...buildCi.ciConfig.map((c) => `- CI: ${c}`)];
  return lines.join("\n");
}

/** r43 FR-016: the tests of each module and how they were matched. Nothing here says that a module is well tested. */
export function testLandscapePage(buildCi: BuildCiResult, baseline?: BaselineDocData): string {
  const HOW = { folder: "by folder", import: "by import", name: "by file name" } as const;
  const lines = ["# Test landscape", "", "Having tests does not mean being well tested.", "", "| Module | Test files | How they were matched |", "|---|---|---|"];
  for (const t of buildCi.testCoverage) lines.push(`| [[modules/${t.module}]] | ${t.onlyTests ? "holds only tests" : t.testFileCount} | ${Object.entries(t.matchedBy ?? {}).map(([by, n]) => `${HOW[by as keyof typeof HOW]} ${n}`).join(", ") || "—"} |`);
  const none = buildCi.testCoverage.filter((t) => t.testFileCount === 0 && !t.onlyTests);
  lines.push("", "## Modules without tests", "", ...(none.length === 0 ? ["None."] : none.map((t) => `- [[modules/${t.module}]]`)), "", "## Commands that run tests", "", ...(buildCi.testCommands.length === 0 ? ["None was found."] : buildCi.testCommands.map((c) => `- \`${c}\`${buildCi.from?.[c] ? ` (\`${buildCi.from[c]}\`)` : ""}`)), "", "KILN has not run them.");
  if (baseline?.commit !== undefined && baseline.tests !== undefined) {
    lines.push("", "## Last run", "", `Commit \`${baseline.commit}\`${baseline.refreshedAt === undefined ? "" : `, ${new Date(baseline.refreshedAt).toISOString()}`}. Each command ran up to three times: *flaky* means that some runs failed and some passed.`, "", ...(baseline.tests.length === 0 ? ["No command ran."] : baseline.tests.map((t) => `- \`${t.name}\`: ${t.status}${t.status === "passing" ? "" : ` (${t.runsFailed} of ${t.runsTotal} runs failed)`}`)));
  }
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

export interface HotSpot { file: string; changes: number; complexity: number }
/** r43 FR-015: files that rank high on changes and on complexity: in the order of the two ranks multiplied. A file changed once is no signal. */
export function hotSpots(repository: RepositoryResult, complexity: ComplexityFact): HotSpot[] {
  const all = Object.entries(complexity).map(([file, c]) => ({ file, changes: repository.churn[file] ?? 0, complexity: c.value })).filter((f) => f.changes > 1 && f.complexity > 0);
  const rank = (by: (h: HotSpot) => number): Map<string, number> => { const sorted = [...all].sort((a, b) => by(b) - by(a)), out = new Map<string, number>(); sorted.forEach((h, i) => out.set(h.file, i > 0 && by(sorted[i - 1]) === by(h) ? out.get(sorted[i - 1].file)! : i + 1)); return out; };
  const changed = rank((h) => h.changes), nested = rank((h) => h.complexity);
  const score = (h: HotSpot): number => changed.get(h.file)! * nested.get(h.file)!;
  return all.sort((a, b) => score(a) - score(b) || (a.file < b.file ? -1 : 1)).slice(0, 15);
}
const periodOf = (r: RepositoryResult): string => (r.period?.from ? `${r.period.from} to ${r.period.to}, ${r.period.commits} commits` : `since ${r.historyWindow.detailedSinceISO}`);
function hotSpotsAndRisksPage(repository: RepositoryResult, complexity: ComplexityFact | undefined): string {
  const lines = ["# Hot spots and risks", "", "Files that change often and are hard to follow. A signal, not a verdict.", "", `Period: ${periodOf(repository)}.${repository.period?.shallow ? " This copy has only a part of the history, so the counts are too low." : ""}`, "", ...(repository.failed === undefined ? [] : [`**The history could not be read:** ${repository.failed}.`, ""])];
  if (complexity) {
    const spots = hotSpots(repository, complexity);
    lines.push(...(spots.length === 0 ? ["No file changed more than once in this period."] : ["| File | Commits that changed it | Complexity |", "|---|---|---|", ...spots.map((h) => `| \`${h.file}\` | ${h.changes} | ${h.complexity} |`)]), "", "## How this is counted", "", `- Changed: commits that touched the file.${repository.bulkCommits ? ` ${repository.bulkCommits} commit(s) with more than 50 files count too.` : ""}`, "- Complexity: how deeply the lines of code are nested, added up over the file. You can recount it by hand.", "- The order is that of the two ranks multiplied. Generated files, other people's code and data for tests are left out.", "- A renamed file starts again at zero. Unusual formatting can mislead the count.");
  } else lines.push(...Object.entries(repository.churn).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([f, n]) => `- ${f}: ${n} commit(s)`));
  lines.push("", "See also [[profile]] for secrets-like and frequently-fixed findings from the codebase profile.");
  return lines.join("\n");
}

/** FR-025: the terms that the module pages list, each with the words and the source of its page. Two modules may give one term another meaning: then both stand here.
 * Honestly empty when pass 5 has not run or wrote no page at all. */
function glossaryPage(understanding: UnderstandingFact[]): string {
  const understood = understanding.filter((u): u is Extract<UnderstandingFact, { status: "completed" }> => u.status === "completed");
  if (understood.length === 0) return "# Glossary\n\nNo domain terms yet — the understanding pass (pass 5) has not written any module page. This page\nis honestly empty rather than guessed; see each module's own page once pass 5 has run.\n";
  const terms = understood.flatMap((u) => (u.terms ?? []).map((t) => ({ ...t, module: u.module }))).sort((a, b) => a.term.localeCompare(b.term, "en", { sensitivity: "base" }) || a.module.localeCompare(b.module)), without = understood.filter((u) => !u.terms?.length);
  const lines = ["# Glossary", "", "The words of this code, as a model described them module by module.", "", ...terms.map((t) => `- **${t.term}**: ${t.means} ([[modules/${t.module}]])`)];
  if (without.length > 0) lines.push(...(terms.length > 0 ? ["", "## No terms listed", ""] : []), ...without.map((u) => `- [[modules/${u.module}]]${u.label === "inferred" ? " (inferred)" : ""}`));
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
    `Left the machine: ${report.leftMachine === "nothing" ? "nothing" : report.leftMachine.map((x) => `${x.what}, to ${x.policy}`).join("; ")}`,
  ];
  return lines.join("\n");
}

/** The first paragraph of a text that is prose: no heading, badge, picture, list, table or code. With its lines. */
export function firstParagraph(text: string): { text: string; from: number; to: number } | null {
  const lines = text.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*\r?\n/, (m) => m.replace(/[^\n]/g, "")).split(/\r?\n/);
  let from = -1, fenced = false;
  const plain = (l: string): boolean => !/^\s*($|#|!\[|\[!\[|<|[-*+] |\d+\. |\||>|={3,}|-{3,}| {4})/.test(l);
  for (let i = 0; i <= lines.length; i++) {
    const l = lines[i] ?? "";
    if (/^\s*(```|~~~)/.test(l)) { fenced = !fenced; if (from < 0) continue; }
    if (from < 0 && !fenced && plain(l)) from = i;
    else if (from >= 0 && (fenced || !plain(l))) {
      const words = lines.slice(from, i).join(" ").replace(/<\/?[a-z][^>]*>/gi, " ").replace(/\s+/g, " ").trim();
      if (words.length >= 30) return { text: words.length > 600 ? `${words.slice(0, 600).replace(/\s\S*$/, "")} …` : words, from: from + 1, to: i };
      from = -1;
    }
  }
  return null;
}

/** r43 FR-011: what a newcomer reads first. Everything but the lines from a model's pages is read from the code or quoted from the repository. */
function startPage(i: SynthesisInput): string {
  const { structure, buildCi, repository } = i, prose = i.prose ?? {}, SHOWN = 12;
  const measured = ` ${"[measured]"}`;
  const usedBy = new Map<string, number>();
  for (const m of structure.modules) for (const d of m.dependsOn) if (typeof d === "string") usedBy.set(d, (usedBy.get(d) ?? 0) + 1); else if (!d.testsOnly) usedBy.set(d.module, (usedBy.get(d.module) ?? 0) + 1);
  // The parts that most others use, then the largest ones. Folders with only tests are no main part.
  const onlyTests = new Set(buildCi.testCoverage.filter((t) => t.onlyTests).map((t) => t.module));
  const main = structure.modules.filter((m) => !onlyTests.has(moduleId(m))).sort((a, b) => (usedBy.get(moduleId(b)) ?? 0) - (usedBy.get(moduleId(a)) ?? 0) || b.files.length - a.files.length);
  const purpose = (id: string): string => { const p = prose[id] === undefined ? null : firstParagraph(prose[id]); return p ? withoutSources(p.text).replace(/\|/g, "\\|") : "not described"; };
  const about = i.readme ? firstParagraph(i.readme.text) : null, described = Object.keys(prose).length;
  const lines = ["# Start here", "", "What is in this code, where to look first, and what looks fragile. About fifteen minutes with the pages it links to.", "", "## What it does", ""];
  if (about) lines.push(`The repository says of itself (\`${i.readme!.path}:${about.from}-${about.to}\`)${measured}:`, "", `> ${about.text}`);
  else lines.push(`The repository has no text that says what it does.${measured}`);
  if (described === 0) lines.push("", "No model has read this code, so nothing here explains it. The lists are read from the code.");
  lines.push("", "## Its main parts", "", `| Module | What it is for | Files${measured} | Used by${measured} |`, "|---|---|---|---|", ...main.slice(0, SHOWN).map((m) => `| [[modules/${moduleId(m)}]]${where(m)} | ${purpose(moduleId(m))} | ${m.files.length} | ${usedBy.get(moduleId(m)) ?? 0} |`), "", ...(described > 0 ? ["The purposes come from a model and are *inferred*. Check the lines that each page cites.", ""] : []), `${structure.modules.length > SHOWN ? `These are ${Math.min(SHOWN, main.length)} of ${structure.modules.length} modules. ` : ""}See the [[Architecture map]].`);
  const cmd = (what: string, list: string[]): string[] => list.slice(0, 6).map((c) => `- ${what}: \`${c}\`${buildCi.from?.[c] ? ` (\`${buildCi.from[c]}\`)` : ""}`);
  const commands = [...cmd("build", buildCi.buildCommands), ...cmd("test", buildCi.testCommands), ...cmd("start", buildCi.runCommands ?? [])];
  lines.push("", `## Build and run it${measured}`, "", ...(commands.length === 0 ? ["No command was found."] : [...commands, "", "KILN has not run these."]));
  const entries = main.flatMap((m) => m.entryPoints.map((e) => ({ e, id: moduleId(m) }))).slice(0, 8);
  lines.push("", `## Look here first${measured}`, "", ...(main[0] && (usedBy.get(moduleId(main[0])) ?? 0) > 0 ? [`- [[modules/${moduleId(main[0])}]]: ${usedBy.get(moduleId(main[0]))} other modules use it.`] : []), ...entries.map(({ e, id }) => `- \`${e}\`: a place where [[modules/${id}]] begins`), ...(entries.length === 0 ? ["- No entry point was found."] : []));
  const spots = i.complexity ? hotSpots(repository, i.complexity).slice(0, 5) : [], untested = buildCi.testCoverage.filter((t) => t.testFileCount === 0 && !t.onlyTests);
  lines.push("", `## Looks fragile${measured}`, "", ...(repository.failed ? [`- The history could not be read: ${repository.failed}`] : []), ...spots.map((h) => `- \`${h.file}\`: changed by ${h.changes} commits, complexity ${h.complexity}`), ...(untested.length > 0 ? [`- Without tests: ${untested.slice(0, 10).map((t) => `[[modules/${t.module}]]`).join(", ")}${untested.length > 10 ? ` and ${untested.length - 10} more` : ""}`] : []), ...(spots.length + untested.length === 0 ? ["- Nothing stands out."] : []), "", "A signal, not a verdict. See [[Hot spots and risks]] and [[Test landscape]].");
  const u = i.inventory.uncommitted, not = Object.entries(structure.notParsed ?? {});
  lines.push("", `## Not read${measured}`, "", ...not.map(([l, n]) => `- ${n} file(s) in ${l}: counted, not parsed`), ...(u && u.changed + u.untracked > 0 ? [`- Not committed: ${u.changed} changed and ${u.untracked} new file(s)`] : []), ...(structure.leftOut ?? []).map((o) => `- \`${o.path}\`: ${o.why}`), `- Everything else that was skipped: [[Scan report ${new Date().toISOString().slice(0, 10)}]]`, "", "## How sure is it?", "", "- *Measured*: KILN worked it out from the code itself.", "- *Inferred*: a model's reading. Check the lines it cites.", "- *From a person*: someone corrected it. This wins.");
  return lines.join("\n");
}

/** r43 T031 (FR-018): what the code shows of screens, routes, colours and components: material for an experience charter and a design system. A draft that nothing approves: that happens at a factory's gates. */
function screensPage(structure: StructureResult): string | null {
  const found = discoverSignals(structure);
  if (found.length === 0) return null;
  const part = (title: string, kinds: DiscoveredSignal["kind"][]): string[] => {
    const lines = found.filter((f) => kinds.includes(f.kind)).map((f) => `- ${f.kind} \`${f.name}\` [${f.label}]`);
    return ["", `## ${title}`, "", ...(lines.length ? lines : ["Nothing was found."])];
  };
  return ["# Screens and design", "", "**Draft.** Found in the code, and approved by nobody. An experience charter and a design system are decided when a factory is set up.", ...part("For the experience charter", ["screen", "route", "flow"]), ...part("For the design system", ["token", "component"])].join("\n");
}

export function runSynthesis(i: SynthesisInput): SynthesisResult {
  const dateISO = new Date().toISOString().slice(0, 10);
  const map = buildMap(i.structure), done = new Set(i.understanding.filter((u) => u.status === "completed").map((u) => u.module));
  const screens = screensPage(i.structure);
  const pages: ScanPage[] = [
    page("pages/codebase/Start here.md", i.commit, "inferred", startPage(i)),
    page("pages/codebase/Codebase overview.md", i.commit, "measured", codebaseOverview(i)),
    page("pages/codebase/Architecture map.md", i.commit, "measured", map.main),
    page("pages/codebase/Dependencies and licences.md", i.commit, "measured", dependenciesAndLicences(i.structure)),
    page("pages/codebase/Interfaces.md", i.commit, "measured", interfacesPage(i.structure)),
    page("pages/codebase/Data model.md", i.commit, "measured", dataModelPage(i.structure)),
    page("pages/codebase/Conventions.md", i.commit, "measured", conventionsPage(i.structure, i.buildCi)),
    page("pages/codebase/Build and CI.md", i.commit, "measured", buildAndCiPage(i.buildCi)),
    page("pages/codebase/Test landscape.md", i.commit, "measured", testLandscapePage(i.buildCi, i.baseline)),
    page("pages/codebase/History and evolution.md", i.commit, "measured", historyAndEvolutionPage(i.repository)),
    page("pages/codebase/Ownership.md", i.commit, "measured", ownershipPage(i.repository)),
    page("pages/codebase/Hot spots and risks.md", i.commit, "measured", hotSpotsAndRisksPage(i.repository, i.complexity)),
    page("pages/codebase/Glossary.md", i.commit, "inferred", glossaryPage(i.understanding)),
    page("pages/codebase/Open questions.md", i.commit, "measured", openQuestionsPage(i.reconciliation, i.understanding)),
    ...(screens === null ? [] : [page("pages/codebase/Screens and design.md", i.commit, "inferred", screens)]),
    ...map.groups.map((g) => page(g.path, i.commit, "measured", g.body)),
    // A module that no model described still has a page. The model's own pages were written when they were finished.
    ...i.structure.modules.filter((m) => !done.has(moduleId(m))).map((m) => buildModulePage(i.commit, m, null)),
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
    modelsUsed: i.understanding.some((u) => u.status === "completed") && i.model && i.model !== "none" ? [i.model] : [],
    leftMachine: i.sentTo ? [{ what: "the files of each module that a model described, and the first files of the modules they use with what was written about those modules, without the values of secrets KILN recognised", policy: i.sentTo }] : "nothing",
  };
  pages.push(page(`pages/codebase/Scan report ${dateISO}.md`, i.commit, "measured", scanReportPage(report, dateISO)));
  return { pages, report };
}
