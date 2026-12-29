// The ten-part brief, as readable plain text (WEB-6, FR-027) — the ONE renderer `kiln gate brief` uses, mirroring main.ts's own `render()` for `kiln check` (never a second, divergent text format
// invented per command, research.md R10). The CLI and the browser read the exact same JSON (durable's `assembleBrief`, via the owner channel's `gate.brief` op) — this file only formats it.
import type { Begins, SpendState } from "#durable/types.ts";
import { printable } from "#scan/secrets.ts";
import { notThere } from "./gate-words.ts";
import { inWordsOnly, meetText, underWayText, type MeetView, type UnderWayView } from "./meet-view.ts";
import type { ConceptContext, GateMarks } from "#durable/concept/brief.ts";
import type { ConceptEvidence } from "#durable/concept/coverage.ts";
import type { FindingPlace, JudgeFinding } from "#durable/types.ts";
import { inPlain } from "#bench/spike/command.ts";
import type { EvidenceView } from "./candidate-service.ts";
import type { ForGate, LookInto } from "./gate-links.ts";
import type { Beginning, RoadmapEvidence } from "./roadmap-evidence.ts";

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
  const at = (p: FindingPlace): string => (p.found ? `at ${printable(p.file)}${p.from > 0 ? `:${p.from}${p.to > p.from ? `-${p.to}` : ""}` : ""}` : notThere(p));
  return v.findings.map((f) => `- ${f.text} [rests on: ${f.basis.join(", ")}]${f.restsOnlyOnBackground ? "  ← only on a concept, which is background: the work is not measured against it" : ""}${(f.places ?? []).map((p) => `\n    ${at(p)}`).join("")}`);
}

const when = (at: number): string => new Date(at).toISOString().slice(0, 10);
const evidenceLines = (e: EvidenceView): string[] => [`    ${e.title}  (${e.ref})  [${e.labels || "the page is gone"}]`, `      ${e.says}`, ...e.flags.map((f) => `      ${f}`), ...(e.why ? [`      It does not count towards "ready": ${e.why}`] : [])];
/** r35 (FR-050 to FR-054). Also `kiln roadmap evidence`. */
export function describeEvidence(e: RoadmapEvidence | { problem: string }): string {
  if ("problem" in e) return `${e.problem}. This stops no decision.`;
  return inPlain([
    ...(e.features.length === 0 ? ["No planned feature waits."] : e.features.flatMap((x, i) => [
      `${i + 1}. ${x.name} (${shortId(x.rowId)})`, `    ${x.from}`, `    ${x.readiness.because}`, ...x.evidence.flatMap(evidenceLines), ...x.assumptions.filter((a) => !a.proven).map((a) => `    Unproven: ${a.text}`),
      ...(x.evidence.some((y) => y.spike) ? ["    The spike's code is not taken over."] : []), ...(x.offers ? [`    ${x.offers.say} Nothing starts by itself. You can begin:`, `      ${x.offers.research}`, `      ${x.offers.spike}`] : []),
    ])),
    "", e.learned.since === null ? "Learned so far (this gate was never approved)" : `Learned since the last approval, on ${when(e.learned.since)}`,
    ...(e.learned.pages.length === 0 ? ["  nothing"] : e.learned.pages.map((p) => `  ${p.title}  (${p.ref})  [${p.labels}], ${when(p.at)}`)), ...(e.learned.more > 0 ? [`  and ${e.learned.more} more`] : []),
    ...(e.corrections.length > 0 ? ["", "Speaks against a planned feature", ...e.corrections.flatMap((c) => [`  ${c.name}: ${c.why}`, `    ${c.title}  (${c.ref}), marked by ${c.by} on ${when(c.at)}. The roadmap has not changed.`, `    When it no longer applies: kiln roadmap correction settle ${c.id}`])] : []),
    "", e.note,
  ].join("\n")).text;
}
export function describeBeginning(b: Beginning | { problem: string }): string {
  return "problem" in b ? `${b.problem}. This stops no decision.` : inPlain([...b.reports.flatMap((e) => evidenceLines(e).map((l) => l.slice(4))), b.note].join("\n")).text;
}

/** r35 (FR-065): pages from work that was linked to this gate, and what one could look into. */
export function describeForGate(b: ForGate | { problem: string }): string {
  if ("problem" in b) return `${b.problem}. This stops no decision.`;
  const some = (x: LookInto): string => `  ${x.text}${x.ref ? `  (${x.ref})` : ""}, ${x.why}`;
  return inPlain([...b.linked.flatMap((p) => [`${p.title}  (${p.ref})  [${p.labels}]`, `  ${p.says}`, ...p.flags.map((f) => `  ${f}`)]), ...(b.look.length > 0 ? ["Look into this first", ...b.look.map(some), b.note] : [])].join("\n")).text;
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

/** r54 (FR-012): beside the evidence and never in it: a person put it there, and no judge has seen it. */
export function describeFed(facts: { itemId: string; attachedBy: string; attachedAt: number; title?: string; text?: string }[]): string {
  return facts.map((f) => [
    `  ${f.title ? `${inPlain(f.title).text.replace(/\n/g, " ")}\n    ` : ""}${inPlain(f.attachedBy.replace(/^human@/, "")).text} put it here on ${new Date(f.attachedAt).toISOString().slice(0, 10)}. No judge has seen it. Where it is from: kiln feed item --id ${f.itemId}`,
    ...(f.text === undefined ? ["    Its text was not kept."] : inPlain(f.text).text.split("\n").map((l) => `    | ${l}`)),
  ].join("\n")).join("\n");
}
/** r63 (FR-002): what approving the Roadmap gate begins, and what is missing. */
export function describeBegins(b: Begins): string {
  const p = (s: string): string => inPlain(s).text.replace(/\s+/g, " "), far = b.who.some((w) => w.where !== "local" && w.where !== null);
  return [
    b.next ? `Approving begins: ${p(b.next.name)} (${p(b.next.id)})` : "No feature can begin now.",
    ...(b.next?.why ? [`  Why: ${p(b.next.why)}`] : []),
    ...(b.next?.note ? [`  ${p(b.next.note)}`] : []),
    ...(b.missing.length > 0 ? ["Missing before it can begin:", ...b.missing.map((m) => `  - ${p(m)}`), ...(b.missing.some((m) => /not yet committed on/.test(m)) ? ["  To put it there: kiln factory spec-kit --to-main"] : [])] : ["Nothing is missing."]),
    ...(b.ready.length > 1 ? ["Ready too, if you would rather begin one of these:", ...b.ready.slice(1).map((r) => `  - ${p(r.name)}: --begin ${p(r.id)}`)] : []),
    ...(b.then.length > 0 ? ["After it:", ...b.then.map((r) => `  - ${p(r.name)} (${p(r.id)})${r.why ? `: ${r.why}` : r.waitsFor.length > 0 ? `: needs ${r.waitsFor.map(p).join(", ")} first` : ""}`)] : []),
    ...(b.who.length > 0 ? ["Which model does what:", ...b.who.map((w) => `  ${w.name}: ${w.model ? p(w.model) : "none"}${w.where === "local" ? ", on this machine" : w.where === "private" ? ", on your own network" : w.where ? ", elsewhere" : ""}`)] : []),
    ...(far ? [`What a step reads leaves this machine: ${b.leaves.join(", ") || "nothing is allowed yet"}.`] : []),
    ...(b.next?.asksPages ? ["Does it change what people see? The roadmap names no files for it, and this project has pages. So KILN takes it as yes.", "  --shows yes: Experience design comes before the specification, and UI review after the code", "  --shows no: both are left out. UI review still comes in when the code changes a page"] : []),
    ...(b.next && b.missing.length === 0 ? [`To begin it: kiln gate move … --kind approve --begin ${p(b.next.id)}${b.next.asksPages ? " --shows yes" : ""} --limit ${b.limitUsd}   (--limit: the most it may cost, in dollars)`] : []),
  ].join("\n");
}
export function renderBrief(b: GateBriefResult): string {
  const c = (b.evidence as { concepts?: unknown } | null)?.concepts;
  const concepts = c !== null && typeof c === "object" ? (c as ConceptEvidence & Partial<GateMarks>) : undefined;
  const { meets, underWay } = (inWordsOnly(b as never) as { evidence: { meets?: MeetView | null; underWay?: UnderWayView } | null }).evidence ?? {}, others = [...(underWay ? underWayText(underWay) : []), ...(meets ? meetText(meets, { at: `--gate ${b.headline.gateId}` }) : [])];
  const { fromFeed, begins, spend, meets: _m, underWay: _u, ...evidence } = (b.evidence ?? {}) as { meets?: unknown; underWay?: unknown; fromFeed?: Parameters<typeof describeFed>[0]; begins?: Begins; spend?: SpendState };
  const { beganWith, bench, features, conceptContext, judgeVerdict } = (b.evidence ?? {}) as { beganWith?: Beginning; bench?: ForGate | { problem: string }; features?: RoadmapEvidence; conceptContext?: ConceptContext; judgeVerdict?: Parameters<typeof describeFindings>[0] };
  const findings = describeFindings(judgeVerdict);
  const marks = concepts ? describeMarks(concepts, concepts.rows) : [];
  return [
    `${b.headline.gateKey} of ${b.headline.feature} (${b.headline.gateId})`,
    `brief-ref: ${b.briefRef}`,
    `state-version: ${b.stateVersion}`,
    "",
    ...(beganWith ? [`It began with a spike\n${describeBeginning(beganWith)}\n`] : []),
    ...(bench ? [`From the bench, for this gate\n${describeForGate(bench)}\n`] : []),
    ...(begins ? [`${describeBegins(begins)}\n`] : []),
    ...(spend ? [`Cost so far: $${spend.spentUsd.toFixed(2)} of at most $${spend.limitUsd.toFixed(2)}\n`] : []),
    section("1. Orientation", b.orientation),
    section("2. The decision", b.decision),
    section("3. The work", b.work),
    section("4. The yardstick", b.yardstick),
    section("5. The evidence", evidence),
    ...(fromFeed && fromFeed.length > 0 ? [`From a person's Feed\n${describeFed(fromFeed)}`] : []),
    ...(features ? [`The planned features, with their evidence\n${describeEvidence(features)}`] : []),
    ...(concepts ? [`The roadmap beside the concept\n${[describeConcepts(concepts), ...marks].join("\n")}`] : []),
    ...(findings.length > 0 ? [`What the judge found\n${findings.join("\n")}`] : []),
    ...(conceptContext ? [`What this product is meant to be\n${describeContext(conceptContext, b.headline.feature)}`] : []),
    ...(others.length > 0 ? [`Other features of this project\n${others.join("\n")}`] : []),
    section("6. Risks and open issues", b.risks),
    section("7. Provenance", b.provenance),
    section("8. History", b.history),
    section("9. The options", b.options),
    section("10. Other actions", b.otherActions),
  ].join("\n");
}
