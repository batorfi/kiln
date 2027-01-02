// `director/src/roadmap/coverage.ts` (r22 US6, EXP-5, FR-050-053, contracts/versions-and-journey-coverage.md,
// research.md R9): a deterministic journey-coverage map, read from the experience charter's own existing
// "Top journeys" text (no schema change, no knowledge-index lookup, no model call — FR-053). Pure.
import type { DraftFault } from "#contracts/director/draft.ts";
import type { JourneyCoverageEntry, RoadmapRowDocData } from "#durable/types.ts";

interface Journey {
  journeyId: string;
  stepIds: string[];
}

/** Parses the "## Top journeys" section's own `- J3 **title** — build: J3.1 ... → J3.2 ...` lines (research.md
 * R9) — plain text, the charter's own existing format. `null`/missing text yields no journeys (never fabricated). */
function parseJourneys(charterText: string | null): Journey[] {
  if (!charterText) return [];
  const start = charterText.search(/^## (?:Top )?journeys[ \t]*\r?$/im); // "Journeys" is what KILN itself asks a charter for (`framing-checks.ts`, CHARTER_HEADINGS)
  if (start === -1) return [];
  const rest = charterText.slice(start);
  const end = rest.indexOf("\n## ", 1);
  const section = end === -1 ? rest : rest.slice(0, end);
  const journeys: Journey[] = [];
  for (const line of section.split("\n")) {
    const m = /^- (J\d+)\b/.exec(line.trim());
    if (!m) continue;
    const journeyId = m[1];
    const stepIds = [...line.matchAll(new RegExp(`\\b${journeyId}\\.\\d+\\b`, "g"))].map((x) => x[0]);
    journeys.push({ journeyId, stepIds: [...new Set(stepIds)] });
  }
  return journeys;
}

/** Every `J\d+\.\d+`-shaped token a row's own `short` text names, regardless of whether the charter's own
 * parsed set actually has it (step 2 below tells the difference). */
function stepIdsCited(short: string): string[] {
  return [...short.matchAll(/\bJ\d+\.\d+\b/g)].map((m) => m[0]);
}

export interface CoverageResult {
  coverage: JourneyCoverageEntry[];
  /** FR-052: a row citing a step id absent from the charter's own parsed set — a SEPARATE fault from
   * "uncovered" (distinguishing "nothing covers a real journey" from "something cites a fake one"), folded
   * into the SAME version's `checked.faults` by whoever calls this (`director/src/roadmap/versions.ts`). */
  faults: DraftFault[];
}

/** `computeCoverage(charterText, rows)` (contract's own signature names only the coverage array; this also
 * returns FR-052's fake-citation faults, since nothing else in the pure function chain could compute them
 * without re-parsing the charter a second time — found during implementation, a small, documented refinement). */
export function computeCoverage(charterText: string | null, rows: readonly Pick<RoadmapRowDocData, "id" | "short">[]): CoverageResult {
  if (charterText === null) return { coverage: [], faults: [] }; // no ground truth to check a citation against at all — not the same as a row's own "unknown-journey-step" fault
  const journeys = parseJourneys(charterText);
  const known = new Set(journeys.flatMap((j) => j.stepIds));
  const coverage: JourneyCoverageEntry[] = journeys.map((j) => {
    const coveredBy: { rowId: string; stepId: string }[] = [];
    for (const row of rows) {
      if (typeof row.id !== "string" || typeof row.short !== "string") continue;
      for (const stepId of stepIdsCited(row.short)) {
        if (j.stepIds.includes(stepId)) coveredBy.push({ rowId: row.id, stepId });
      }
    }
    const coveredStepIds = new Set(coveredBy.map((c) => c.stepId));
    return { journeyId: j.journeyId, stepIds: j.stepIds, coveredBy, uncovered: j.stepIds.filter((s) => !coveredStepIds.has(s)) };
  });
  const faults: DraftFault[] = [];
  for (const row of rows) {
    if (typeof row.id !== "string" || typeof row.short !== "string") continue;
    for (const stepId of stepIdsCited(row.short)) {
      if (!known.has(stepId)) faults.push({ code: "unknown-journey-step", detail: `row "${row.id}" cites journey step "${stepId}", which the experience charter's own "Top journeys" section does not name` });
    }
  }
  return { coverage, faults };
}
