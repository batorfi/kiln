// The ten-part brief, as readable plain text (WEB-6, FR-027) — the ONE renderer `kiln gate brief` uses, mirroring main.ts's own `render()` for `kiln check` (never a second, divergent text format
// invented per command, research.md R10). The CLI and the browser read the exact same JSON (durable's `assembleBrief`, via the owner channel's `gate.brief` op) — this file only formats it.
import type { ConceptEvidence } from "#durable/concept/coverage.ts";

interface GateBriefResult {
  headline: { gateId: string; gateKey: string; feature: string; waitingSince: number };
  briefRef: string;
  stateVersion: string;
  orientation: unknown;
  decision: unknown;
  work: unknown;
  yardstick: unknown;
  evidence: unknown;
  risks: unknown;
  provenance: unknown;
  history: unknown;
  options: unknown;
  otherActions: unknown;
}

const section = (title: string, body: unknown): string => `${title}\n${JSON.stringify(body, null, 2)}`;

/** r59 T055 (FR-071, FR-072): what the roadmap leaves out of the PRD, in words. Also `kiln concept coverage`. `questions` has the open ones by concept, where the reader can see the pages. */
export function describeConcepts(e: ConceptEvidence, questions: Map<string, string[]> = new Map()): string {
  const row = (id: string): string => (e.rows[id] ? `${e.rows[id]} (${id.replace(/^([0-9a-f]{8})-[0-9a-f-]{27}$/, "$1")})` : id);
  if (e.offered) return "This codebase has no concept set: a vision, a brief and a PRD that rows can point to. Begin one with kiln concept start vision, or decline with kiln concept decline. Nothing here waits for it.";
  const c = e.coverage;
  return [
    ...(e.missing.length > 0 ? [`Not approved yet, and needed before the first feature: ${e.missing.join(", ")}`] : []),
    ...(!c ? ["There is no approved PRD, so nothing can be compared with the roadmap."] : [
      `Requirements with a row: ${c.covered.length > 0 ? "" : "none"}`, ...c.covered.map((x) => `  ${x.id}  ${x.rows.map(row).join(", ")}`),
      `Requirements with no row: ${c.uncovered.join(", ") || "none"}`,
      `Deferred: ${c.deferred.length > 0 ? "" : "none"}`, ...c.deferred.map((x) => `  ${x.id}  ${x.reason}`),
      `Rows that serve no requirement: ${c.rowsServingNone.map(row).join(", ") || "none"}`,
      ...(c.gone.length > 0 ? ["Rows that name a requirement which is gone:", ...c.gone.map((x) => `  ${row(x.rowId)}  ${x.ids.join(", ")}`)] : []),
    ]),
    ...(e.readiness.some((r) => r.concepts.length > 0) ? ["Concepts behind the rows:"] : []),
    ...e.readiness.filter((r) => r.concepts.length > 0).flatMap((r) => [`  ${row(r.rowId)}`, ...r.concepts.flatMap((x) => [`    ${x.id}: ${x.status}${x.openQuestions > 0 ? `, ${x.openQuestions} open question${x.openQuestions === 1 ? "" : "s"}` : ""}`, ...(questions.get(x.id) ?? []).map((q) => `      - ${q}`)])]),
    "None of this stops a decision.",
  ].map((l) => l.trimEnd()).join("\n");
}

export function renderBrief(b: GateBriefResult): string {
  const c = (b.evidence as { concepts?: unknown } | null)?.concepts;
  const concepts = c !== null && typeof c === "object" ? (c as ConceptEvidence) : undefined;
  return [
    `${b.headline.gateKey} of ${b.headline.feature} (${b.headline.gateId})`,
    `brief-ref: ${b.briefRef}`,
    `state-version: ${b.stateVersion}`,
    "",
    section("1. Orientation", b.orientation),
    section("2. The decision", b.decision),
    section("3. The work", b.work),
    section("4. The yardstick", b.yardstick),
    section("5. The evidence", b.evidence),
    ...(concepts ? [`The roadmap beside the concept\n${describeConcepts(concepts)}`] : []),
    section("6. Risks and open issues", b.risks),
    section("7. Provenance", b.provenance),
    section("8. History", b.history),
    section("9. The options", b.options),
    section("10. Other actions", b.otherActions),
  ].join("\n");
}
