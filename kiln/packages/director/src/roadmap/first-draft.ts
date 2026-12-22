// `director/src/roadmap/first-draft.ts` (r28 US4, FR-070-073, data-model.md §11): the first roadmap a
// workshop ever drafts. A goal (plus optional must-haves/constraints/order preferences) or "propose from the
// repository's own open issues and TODOs" becomes a real planner unit — scheduled the SAME way
// `session.ts`'s own `scheduleRoadmapProposalUnit` already schedules every other roadmap-proposal unit.
//
// Its settled reply is parsed defensively, never cast blindly the way `director/src/planner.ts`'s own
// `PlannerOutput` cast does (specs/020-shaping-the-roadmap-together/research.md R10: a real conversation has
// no structured-output tool for a draft shape yet — "a pre-existing gap, not this row's to close", "worth a
// follow-up row", r20's own words). Here the planner is simply ASKED, by its own task description, to reply
// with one JSON object; anything that does not parse into 2-4 well-shaped features is refused outright —
// never written as a draft, let alone a row (research.md R12 of THIS row explains why that is a strictly
// SAFER contract than the one `runRoadmapShapeUnit` already ships with, not a new risk).
//
// Once accepted, each feature becomes a real `kiln.roadmap-row` with `origin: "planner"` — the one thing
// `rows.ts`'s own `editRoadmapRow` (FR-020's own always-"person" direct-edit primitive) cannot produce — then
// checked and versioned through the EXACT same `produceVersionEffect` every other roadmap version already
// uses, in one atomic transaction.
import { appendEvent } from "#durable/record/append.ts";
import { canonicalJson, sha256Hex } from "#durable/canonical.ts";
import type { Tx } from "#durable/store.ts";
import type { CommandApi, CommandOutcome, RoadmapRowDocData } from "#durable/types.ts";
import type { Factory } from "#durable/factory.ts";
import { allRoadmapRows, produceVersionEffect } from "./versions.ts";
import { scheduleRoadmapProposalUnit } from "./session.ts";
import { runRetrying } from "../store.ts";

export interface FirstRoadmapInput {
  goal?: string;
  mustHaves?: string[];
  constraints?: string[];
  orderPreferences?: string[];
  fromOpenIssues?: boolean;
}

export interface FirstRoadmapFeature {
  title: string;
  readinessNote: string;
  answeredInputs: string[];
}

export interface FirstRoadmapDraft {
  draftId: string;
  input: FirstRoadmapInput;
  features: FirstRoadmapFeature[];
}

async function until<T>(cond: () => Promise<T | undefined>, what: string, tries = 400): Promise<T> {
  for (let i = 0; i < tries; i++) {
    const v = await cond();
    if (v !== undefined) return v;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`timed out waiting for ${what}`);
}

const DRAFT_INSTRUCTION = 'Reply with ONLY one JSON object of the exact shape {"features":[{"title":string,"readinessNote":string,"answeredInputs":string[]},...]}, naming 2 to 4 features, each citing (in its own answeredInputs) which of its own inputs it answers. No other text.';

/** contracts/first-run.md §10: the engineer's own goal in a few sentences, or "let the director propose from
 * the repository's own open issues and TODOs" — read by the model with its own tools (same "never resolved
 * here" convention `session.ts`'s own `scheduleRoadmapProposalUnit` already documents for every extraInput). */
export function inputToExtraInput(input: FirstRoadmapInput): string {
  if (input.fromOpenIssues) {
    return `Propose the first roadmap from this repository's own open issues and TODOs (find them yourself, with your own tools — do not ask). ${DRAFT_INSTRUCTION}`;
  }
  const lines = [`Goal: ${input.goal ?? ""}`];
  if (input.mustHaves?.length) lines.push(`Must-haves: ${input.mustHaves.join("; ")}`);
  if (input.constraints?.length) lines.push(`Constraints: ${input.constraints.join("; ")}`);
  if (input.orderPreferences?.length) lines.push(`Order preferences: ${input.orderPreferences.join("; ")}`);
  lines.push(`Draft the first roadmap from this goal. ${DRAFT_INSTRUCTION}`);
  return lines.join("\n");
}

/** Found during implementation: a real model's own final reply, even when told to reply with ONLY one JSON
 * object, commonly wraps it in a markdown code fence (` ```json ... ``` `) anyway — stripped here before
 * parsing, the same tolerance a person reading the same reply would apply without a second thought. */
function stripCodeFence(text: string): string {
  const trimmed = text.trim();
  const match = /^```[a-z]*\n([\s\S]*?)\n?```$/.exec(trimmed);
  return match ? match[1] : trimmed;
}

function parseFeatures(text: string): FirstRoadmapFeature[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFence(text));
  } catch {
    return null;
  }
  const features = (parsed as { features?: unknown } | null)?.features;
  if (!Array.isArray(features) || features.length < 2 || features.length > 4) return null;
  const out: FirstRoadmapFeature[] = [];
  for (const f of features) {
    if (typeof f !== "object" || f === null) return null;
    const { title, readinessNote, answeredInputs } = f as Record<string, unknown>;
    if (typeof title !== "string" || title.length === 0) return null;
    if (typeof readinessNote !== "string") return null;
    if (!Array.isArray(answeredInputs) || !answeredInputs.every((x) => typeof x === "string")) return null;
    out.push({ title, readinessNote, answeredInputs });
  }
  return out;
}

/** FR-070/071: schedules the real planner unit, waits for it to settle, parses its final reply, and —
 * only once that parses into 2-4 well-shaped features — commits a `kiln.first-roadmap-draft` document and a
 * `roadmap.first-draft-proposed` event naming its digest (never the free text itself, inlined). */
export async function proposeFirstRoadmap(f: Factory, commands: CommandApi, key: string, model: string, workspace: string, input: FirstRoadmapInput): Promise<CommandOutcome<FirstRoadmapDraft>> {
  const created = await scheduleRoadmapProposalUnit(f, key, model, workspace, inputToExtraInput(input));
  if (created.status === "refused") return created;
  const unitId = (created as { id: number }).id;
  // `until`'s own default (400 tries * 25ms = 10s) matches `session.ts`'s own identical helper — plenty for
  // the fake-`WorkersApi` tests both files are proven against, but nowhere near enough for a REAL planner
  // conversation (`knowledge-ingest.ts`'s own keeper conversations document real runs up to ~600s) — the SAME
  // 600s ceiling, scaled to this helper's own 25ms poll interval (research.md R13).
  const unit = await until(async () => {
    const found = (await f.tasks.list()).find((t) => t.id === unitId);
    return found?.status === "terminal" ? found : undefined;
  }, `first-roadmap unit ${unitId} to settle`, 24_000);
  if (!unit.outcome || unit.outcome.status !== "completed") {
    return { status: "refused", reason: "store-error", detail: `first-roadmap unit ${unitId} did not complete: ${JSON.stringify(unit.outcome)}` };
  }
  const result = unit.outcome.result as { results?: string[] } | undefined;
  const text = result?.results?.at(-1) ?? "";
  const features = parseFeatures(text);
  if (!features) return { status: "refused", reason: "invalid-move", detail: `the planner's reply did not contain 2 to 4 well-shaped features: ${text.slice(0, 200)}` };

  const draftId = crypto.randomUUID();
  const draft: FirstRoadmapDraft = { draftId, input, features };
  const featuresDigest = sha256Hex(canonicalJson(features));
  const inputKind = input.fromOpenIssues ? "open-issues" : "goal";
  return runRetrying(commands, `first-roadmap-draft:${draftId}`, "roadmap.first-draft.propose", { draftId, inputKind }, async (tx: Tx) => {
    const doc = await tx.doc<{ draftId?: string; input?: FirstRoadmapInput; features?: FirstRoadmapFeature[] }>("kiln.first-roadmap-draft", draftId, {});
    doc.draftId = draftId;
    doc.input = input;
    doc.features = features;
    await appendEvent(tx, { type: "roadmap.first-draft-proposed", subject: "factory", at: Date.now(), actor: "director", cause: `first-roadmap-draft:${draftId}`, data: { draftId, inputKind, featureCount: features.length, featuresDigest } });
    return draft;
  });
}

/** FR-073: each feature becomes a real `kiln.roadmap-row` with `origin: "planner"`, checked and versioned
 * through the SAME `produceVersionEffect` every other roadmap version already uses, atomically. */
export async function acceptFirstRoadmap(commands: CommandApi, storeDir: string, draft: FirstRoadmapDraft, by: string, charterText: string | null = null): Promise<CommandOutcome<{ versionId: string; rowIds: string[]; result: "pass" | "fail" }>> {
  const others = await allRoadmapRows(storeDir);
  const rowIds = draft.features.map(() => crypto.randomUUID());
  const key = `first-roadmap-accept:${draft.draftId}`;
  return runRetrying(commands, key, "roadmap.first-draft.accept", { draftId: draft.draftId }, async (tx: Tx) => {
    const newRows: RoadmapRowDocData[] = [];
    for (let i = 0; i < draft.features.length; i++) {
      const feature = draft.features[i];
      const rowId = rowIds[i];
      const row = await tx.doc<RoadmapRowDocData>("kiln.roadmap-row", rowId, { id: rowId, short: "", deps: [], origin: "planner", pinned: false, lastChangedBy: "planner" });
      row.short = feature.title;
      row.readinessNote = feature.readinessNote;
      row.answeredInputs = feature.answeredInputs;
      newRows.push(row);
    }
    const at = Date.now();
    const version = await produceVersionEffect(tx, [...others, ...newRows], { kind: "draft", draftId: draft.draftId }, by, at, charterText);
    await appendEvent(tx, { type: "roadmap.first-draft-accepted", subject: "factory", at, actor: by, cause: key, data: { draftId: draft.draftId, versionId: version.versionId, rowIds, by } });
    return { versionId: version.versionId, rowIds, result: version.result };
  });
}
