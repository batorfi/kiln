// The ten-part brief, as readable plain text (WEB-6, FR-027) — the ONE renderer `kiln gate brief` uses, mirroring main.ts's own `render()` for `kiln check` (never a second, divergent text format
// invented per command, research.md R10). The CLI and the browser read the exact same JSON (durable's `assembleBrief`, via the owner channel's `gate.brief` op) — this file only formats it.
import type { ConceptContext, GateMarks } from "#durable/concept/brief.ts";
import type { ConceptEvidence } from "#durable/concept/coverage.ts";
import type { JudgeFinding } from "#durable/types.ts";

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

/** A row's id is a long random one; its first part is enough to tell rows apart. */
export const shortId = (id: string): string => id.replace(/^([0-9a-f]{8})-[0-9a-f-]{27}$/, "$1");
const VIEW = { "to-be": "as it should be", "as-is": "as it is" } as const;

/** r60 (FR-002, FR-010, FR-011): what the feature's part of the concept set says, as background. Also `kiln concept pinned`. */
export function describeContext(c: ConceptContext, feature: string): string {
  const name = (id: string): string => (id === "prd" ? "PRD" : id);
  return [
    `${c.note}${c.pinned ? "" : " This feature was admitted before versions were recorded: these are the ones in force now."}`,
    ...(c.source === "team" ? ["From the team's concept set, in the versions this feature was given."] : []), ...(c.otherSetInUse ? [`This factory has gone over to ${c.source === "team" ? "its own set" : "the team's set"} since. The feature keeps what it has.`] : []),
    `Versions: ${c.versions.map((v) => `${name(v.id)} ${v.version}`).join(", ")}`,
    ...(c.missing.length > 0 ? [`Linked, but never approved: ${c.missing.join(", ")}`] : []),
    ...c.requirements.map((r) => `  ${r.id} (${r.priority}) ${r.text}`),
    ...c.concepts.filter((x) => x.id !== "prd").map((x) => `  ${x.title}, version ${x.version}, ${x.status}, ${VIEW[x.view]} [${x.labels}]${x.changed ? ` (${x.changed})` : ""}: ${x.problem ?? x.sentence}`),
    ...c.newer.map((n) => `Newer: ${name(n.id)} is at version ${n.to}${n.from > 0 ? `; this feature has ${n.from}` : ""}. ${n.changed}.${n.requirements.length > 0 ? ` It is about ${n.requirements.join(", ")}.` : ""}`),
    ...(c.newer.length > 0 ? [`The feature keeps its versions until a person decides otherwise: kiln concept adopt ${feature} --reason "..."`] : []),
    ...(c.differences ?? []).map((d) => `Differs from merged code (inferred, not decided yet): ${d.concepts.map(name).join(", ")}, ${d.id}, built by ${shortId(d.feature)}. See: kiln concept differences ${d.id}`),
    ...c.adopted.map((a) => `Adopted by ${a.by}: ${name(a.id)} ${a.from} → ${a.to}. ${a.reason}`),
  ].join("\n");
}
/** r60 (FR-004). */
export function describeMarks(m: Partial<GateMarks>, rows: Record<string, string>): string[] {
  if (!m.changed?.length) return [];
  return [
    `Changed since a Roadmap gate was last approved: ${m.changed.map((x) => `${x.id} ${x.from > 0 ? `${x.from} → ${x.to}` : `(new) ${x.to}`}`).join(", ")}`,
    ...(m.marked?.length ? ["Waiting rows to look at again:", ...m.marked.map((r) => `  ${rows[r.rowId] ? `${rows[r.rowId]} (${shortId(r.rowId)})` : r.rowId}: ${r.because.map((b) => `${b.concept} version ${b.version} (${b.requirements.join(", ")})`).join("; ")}`)] : ["No waiting row rests on what changed."]),
  ];
}
/** r60 (FR-012). */
export function describeFindings(v: { findings?: (JudgeFinding & { restsOnlyOnBackground: boolean })[]; basisNamed?: boolean } | null | undefined): string[] {
  if (!v || v.basisNamed === undefined) return [];
  if (!v.findings) return ["The judge did not say what its findings rest on."];
  return v.findings.map((f) => `- ${f.text} [rests on: ${f.basis.join(", ")}]${f.restsOnlyOnBackground ? "  ← only on a concept, which is background: the work is not measured against it" : ""}`);
}

const section = (title: string, body: unknown): string => `${title}\n${JSON.stringify(body, null, 2)}`;

/** r59 T055 (FR-071, FR-072): what the roadmap leaves out of the PRD, in words. Also `kiln concept coverage`. `questions` has the open ones by concept, where the reader can see the pages. */
export function describeConcepts(e: ConceptEvidence, questions: Map<string, string[]> = new Map()): string {
  const row = (id: string): string => (e.rows[id] ? `${e.rows[id]} (${shortId(id)})` : id);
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
  const concepts = c !== null && typeof c === "object" ? (c as ConceptEvidence & Partial<GateMarks>) : undefined;
  const { conceptContext, judgeVerdict } = (b.evidence ?? {}) as { conceptContext?: ConceptContext; judgeVerdict?: Parameters<typeof describeFindings>[0] };
  const findings = describeFindings(judgeVerdict);
  const marks = concepts ? describeMarks(concepts, concepts.rows) : [];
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
    ...(concepts ? [`The roadmap beside the concept\n${[describeConcepts(concepts), ...marks].join("\n")}`] : []),
    ...(findings.length > 0 ? [`What the judge found\n${findings.join("\n")}`] : []),
    ...(conceptContext ? [`What this product is meant to be\n${describeContext(conceptContext, b.headline.feature)}`] : []),
    section("6. Risks and open issues", b.risks),
    section("7. Provenance", b.provenance),
    section("8. History", b.history),
    section("9. The options", b.options),
    section("10. Other actions", b.otherActions),
  ].join("\n");
}
