// The codebase profile as a page (r30), and what a scan will take: used by a factory's `kiln scan` and by an explore space (r43 T022).
import type { CodebaseProfile } from "./profile.ts";

/** A rough guess from the number of files, without the understanding pass: how long a model takes is not known before it runs. */
export const estimateMs = (files: number): number => 2000 + files * 15;

export function renderProfilePage(profile: CodebaseProfile): string {
  const lines: string[] = ["# Codebase profile", "", "Read from the code. A person can correct it, and a correction always wins.", ""];
  const left = profile.uncommitted;
  if (left && left.changed + left.untracked > 0) lines.push(`Not committed, so not read: ${left.changed} changed and ${left.untracked} new file(s).`, "");
  for (const u of profile.unread ?? []) lines.push(`**Could not be read:** ${u.what}: ${u.reason}.`, "");
  lines.push("## Shape", "", `- Languages: ${profile.shape.languages.join(", ") || "none detected"}`, `- Size: ${profile.shape.sizeLines} lines`, `- Modules: ${profile.shape.modules.join(", ") || "none"}`, `- Entry points: ${profile.shape.entryPoints.join(", ") || "none"}`, `- Generated/vendored: ${profile.shape.generatedOrVendored.length} file(s)`, "");
  lines.push("## Build and test", "", ...profile.buildAndTest.buildCommands.map((c) => `- build: ${c}`), ...profile.buildAndTest.testCommands.map((c) => `- test: ${c}`), ...profile.buildAndTest.ciConfig.map((c) => `- CI: ${c}`), "");
  lines.push("## Conventions", "", `- Formatter: ${profile.conventions.formatter ?? "none found"}`, `- Linter: ${profile.conventions.linter ?? "none found"}`, `- PR template: ${profile.conventions.prTemplate ?? "none found"}`, `- Code owners: ${profile.conventions.codeOwners.length} entries`, "");
  lines.push("## Existing guidance", "", ...profile.existingGuidance.map((g) => `- [[${g.path}]] (${g.kind})`), "");
  lines.push("## History (first read)", "", `- Active areas: ${profile.historyFirstRead.activeAreas.join(", ") || "none"}`, `- Stale areas: ${profile.historyFirstRead.staleAreas.join(", ") || "none"}`, "");
  lines.push("## Risk areas", "", ...profile.risks.map((r) => `- ${r.kind}: ${r.location}`), "");
  lines.push("## Corrections", "", ...(profile.corrections.length ? profile.corrections.map((c) => `- ${c.field} → "${c.correctedValue}" (by ${c.by}, ${c.at})`) : ["none yet"]), "");
  return lines.join("\n");
}
