// The real, ten-part gate brief (BRIEF-1/2/3/4/6, data-model.md §1) and the state-version digest a move is bound to (data-model.md §2, research.md R1/R2). Assembled FRESH on every call from the
// real record — walk/brief.ts's own gateBrief()/admissionBrief() stay exactly as they are (this file's own line 1 comment: "the full ten-part brief is r20's"); this adds the rest (the work, the
// yardstick, provenance, history, the options) from the flow definition, the committed record and the gate's own stored documents. Never persisted (constitution IX): nothing here is a second
// source of truth, and every part is recomputed on every read, same discipline as gateBrief()/admissionBrief() already follow.
import { openAt, type ObjectionsDocData } from "./objections.ts";
import type { GateDocumentDocData } from "./document-check.ts";
import { beginsNow } from "../roadmap/ready.ts";
import { spendOf } from "../spend.ts";
import type { Event } from "#contracts/events/types.ts";
import { canonicalJson, sha256Hex } from "../canonical.ts";
import { readProductBrief } from "../concept/documents.ts";
import { gateExists, type BriefDocData, type EvidenceDocData, type GateDocData, type MoveDocData } from "../gate/documents.ts";
import { pinnedFlowOfGate } from "../gate/flow.ts";
import type { BaselineDocData, CleanCloneDocData, RoadmapRowDocData, PullRequestDocData, WikiFindingDocData } from "../types.ts";
import { choicesState, decisionsForBrief } from "../framing/docs.ts";
import { evidenceCostOf } from "../gate/evidence.ts";
import { feedEvidenceOf } from "../gate/feed-evidence.ts";
import { inTime } from "../gate/known.ts";
import { moveOptions } from "../gate/options.ts";
import { collect, fromReader, interimView, readRecord, readRun } from "../record/read.ts";
import type { Services } from "../services.ts";
import type { GateId, JSON } from "../types.ts";
import { parseCodeowners } from "#contracts/codeowners.ts";
import { charterVersionOf, designSystemVersionOf } from "./charter-version.ts";
import { isPathOutsideTerritory } from "../tasks/territory.ts";
import type { WalkDoc } from "./doc.ts";
import { meetsOf, underWay } from "./meet.ts";
import { conceptEvidence } from "../concept/coverage.ts";
import { conceptContext, gateMarks, markFindings } from "../concept/brief.ts";
import { latestPassingRoadmapVersion } from "../roadmap/read.ts";

const featureOf = (gateId: GateId): string | undefined => /^gate:([^:]+):/.exec(gateId)?.[1];
const roundOf = (gateId: GateId): number => Number(String(gateId).split(":").pop());

// r31 (BROWN-3/BROWN-5, FR-011, research.md §9): the usual shared paths outside every territory by default —
// lock files, build configuration, CI files, by name.
const WELL_KNOWN_SHARED_PATHS = [
  "package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock",
  "pyproject.toml", "Cargo.toml", "Cargo.lock", "go.mod", "go.sum",
  "tsconfig.json", ".github/workflows/**", ".gitlab-ci.yml", "Jenkinsfile",
];

interface OpeningFix {
  cap: number;
  used: number;
  verdicts: ("pass" | "fail")[];
}
interface OpeningBrief {
  applicability?: Record<string, { applies: boolean; why: string }>;
  recross?: JSON;
  triage?: JSON;
  fix?: OpeningFix | null;
}

/**
 * The live facts that can change on an open gate between two renderings of its brief (research.md R1): gateBrief()'s own opening-time output (frozen in `kiln.brief` at opening), overlaid with
 * any automatic fix rounds that have completed SINCE — the one thing that can actually change while a gate stays open and not yet decided (the walk never advances this gate's own cursor, nor
 * re-pins its applicability or triage, while a person's move is still pending on it; only an automatic `mitigate` round touches `fix.used`/`fix.verdicts` in that window).
 */
/** r63: which versions of the documents stand at the gate, so that a decision on an older page is refused. Asked only of an owner that builds features: see the note on reads below. */
async function versionsOf(s: Services, gateId: GateId): Promise<{ documents?: JSON; objections?: JSON }> { const d = await s.store.snapshot<GateDocumentDocData>("kiln.gate-document", gateId); const o = openAt((await s.store.snapshot<ObjectionsDocData>("kiln.objections", featureOf(gateId) ?? ""))?.list, String(gateId).split(":")[2] ?? ""); return { ...(d?.files ? { documents: [...d.files, ...(d.drawings ?? [])].map((f) => [f.name, f.digest]) } : {}), ...(o.length > 0 ? { objections: o.map((x) => x.n) } : {}) }; }
export async function liveFactsOf(s: Services, gateId: GateId, g: GateDocData): Promise<JSON> {
  // r22 (US5, FR-040-045, contracts/gate0-binding.md, research.md R2): gate0's own `stateVersion` now
  // genuinely changes whenever the roadmap does — `gate/move.ts`'s existing staleness comparison starts
  // refusing a stale move with no further code, having run (vacuously) since gate0 existed. An early return:
  // gate0's own opening brief never carries applicability/recross/triage/fix (confirmed pre-r22: `kiln.roadmap`'s
  // own `openGate` call), so none of the logic below ever applied to it anyway.
  if (g.gateKey === "gate0") {
    const version = await latestPassingRoadmapVersion(s);
    return { roadmapVersionId: version?.versionId ?? null, roadmapChecked: version?.checked ?? null } as JSON;
  }
  const b = await s.store.snapshot<BriefDocData>("kiln.brief", gateId);
  const opening = (b?.content ?? null) as OpeningBrief | null;
  const base = { applicability: (opening?.applicability ?? null) as JSON, recross: (opening?.recross ?? null) as JSON, triage: (opening?.triage ?? null) as JSON, ...(s.work?.read ? await versionsOf(s, gateId) : {}) };
  // US6/T044 (data-model.md §2 names `evidenceGrants` as a live fact the digest should cover): NOT read here.
  // Found at code review: adding a second `s.store.snapshot` call to THIS function makes it a hardcoded
  // `[]` on purpose, not a placeholder left unfinished — `move.ts`'s `decide()` calls `stateVersion()` (and so
  // `liveFactsOf`) on every move attempt, including the very first one racing a gate's decision step for its
  // own just-opened slot; an extra store read here was enough to flip that pre-existing race's timing,
  // deterministically, in `feature-move.test.ts`'s own 60-iteration race test (confirmed by reverting it and
  // reproducing the fix/break both ways). `assembleBrief()` below reads the real document separately, for
  // DISPLAY only — a grant landing while a gate is open is accordingly not reflected in that gate's own
  // state version; see notes.md for the full finding and the tracking note left for a future row.
  const evidenceGrants: JSON = [];
  if (!opening?.fix) return { ...base, fix: null, evidenceGrants };
  const feature = featureOf(gateId);
  if (!feature) return { ...base, fix: opening.fix as unknown as JSON, evidenceGrants };
  const since = g.openedAt ?? 0;
  const history = await collect(readRun(fromReader(s.store), feature));
  const rounds = history.filter((e) => e.type === "walk.fix-round" && Date.parse(e.time) >= since).sort((x, y) => x.seq - y.seq);
  const verdicts = [...opening.fix.verdicts, ...rounds.map((e) => (e.data as { verdict: "pass" | "fail" }).verdict)];
  return { ...base, fix: { cap: opening.fix.cap, used: opening.fix.used + rounds.length, verdicts } as unknown as JSON, evidenceGrants };
}

export async function stateVersion(s: Services, gateId: GateId, g: GateDocData): Promise<string> {
  return sha256Hex(canonicalJson(await liveFactsOf(s, gateId, g)));
}

export interface Headline {
  gateId: string;
  gateKey: string;
  feature: string;
  waitingSince: number;
}

export interface GateBriefResult {
  headline: Headline;
  /** The brief the gate was OPENED with (`Move.briefRef`) — unchanged after opening, carried here so a caller that only ever reads the full brief (never the opaque opening JSON directly) still has
   * everything a move must name (BRIEF-2). Distinct from `stateVersion`, which is live and can go stale between two renderings. */
  briefRef: string;
  stateVersion: string;
  orientation: JSON;
  decision: JSON;
  work: JSON;
  yardstick: JSON;
  evidence: JSON;
  risks: JSON;
  provenance: JSON;
  history: JSON;
  options: JSON;
  otherActions: JSON;
}

export interface GateHistoryEntry {
  gateId: string;
  gateKey: string;
  decision?: string;
  decidedBy?: string;
}

/** The feature's gate-level history (provenance, history, Merge gate's end-to-end story) — folded directly from the real record, the same two event types r19's own read model folds (gate.opened,
 * gate.settled), so durable never needs to import server's read-model to get it (durable cannot import server, checks/boundaries.json). Exported (r24 research.md R4): `knowledge`'s own digest
 * consumer reads it the SAME way, for the SAME reason (never a second, independently-derived fold of gate.opened/gate.settled) — `knowledge` already imports `durable`, so this adds no new boundary. */
export function gateHistoryOf(events: readonly Event[]): GateHistoryEntry[] {
  const gates: GateHistoryEntry[] = [];
  for (const e of events) {
    if (e.type === "gate.opened") gates.push({ gateId: e.subject, gateKey: String((e.data as { gateKey?: string }).gateKey ?? "") });
    else if (e.type === "gate.settled") {
      const found = gates.find((x) => x.gateId === e.subject);
      if (found) {
        found.decision = String((e.data as { move?: string }).move ?? "");
        found.decidedBy = String((e.data as { decidedBy?: string }).decidedBy ?? "");
      }
    }
  }
  return gates;
}

/** r24 T052 (data-model.md §3): the gate key a `wiki.digest-added` event's own `gateId` was settled at maps
 * to a BEST-SINGLE page-type label for display — "no stored field" (§3) means this is read from CONTEXT
 * (which gate produced it), the only context a brief can ever see, never from a page's own content (`durable`
 * cannot import `knowledge` to parse front-matter, checks/boundaries.json). A digest's own `pagesWritten` can
 * still mix an EXTENDED story page in with a newly opened one at the same gate; `storyPage` below (whichever
 * page recurs across more than one gate) is what actually distinguishes the two, this table is only a hint. */
const PAGE_TYPE_BY_GATE: Record<string, string> = {
  "1-concept": "feature story",
  "3-spec": "feature story",
  "2-architecture": "technical overview",
  "6-review": "explainer",
  "7-verification": "how-to guide",
  "9-pr": "reference",
};
const gateKeyOfDigest = (gateId: string): string | undefined => /^gate:[^:]+:([^:]+):/.exec(gateId)?.[1];

/** r23 (T035, research.md R5/R9, contracts/query.md), extended r24 T050-T053 (data-model.md §9, FR-050-052):
 * the gate brief's own live "what this feature has added to the wiki" evidence — read directly from the
 * committed record's own raw `wiki.*` events, filtered to THIS feature (`durable` cannot import `knowledge`,
 * checks/boundaries.json, but a brief never needs to — the wiki's own facts are already events in the SAME
 * record this file already reads). Never a second source of truth: nothing here is written anywhere,
 * recomputed on every brief read, same discipline as every other part of this file. `readRecord` scans every
 * event (never run-scoped — a wiki query/digest is factory-scoped, not run-scoped, data-model.md §2), an
 * honest cost this row accepts (no new index). Read-only, DISPLAY-only evidence (Constitution Article X) —
 * nothing here is ever read by a move, a delegation, or a check (T055). */
const NO_LABELS = "labels not available";
/** r34 (FR-063, SC-009): the labels of every knowledge page a brief names. A page's name is always answered, whatever the port does. */
async function labelsFor(s: Services, pages: (string | null)[]): Promise<Record<string, string>> {
  const names = [...new Set(pages.filter((p): p is string => typeof p === "string" && p !== ""))];
  const found: Record<string, string> = (names.length > 0 && (await s.labels?.describe(names).catch(() => undefined))) || {};
  return Object.fromEntries(names.map((n) => [n, Object.hasOwn(found, n) ? found[n] : NO_LABELS]));
}

async function addsToKnowledgeOf(s: Services, feature: string): Promise<JSON> {
  const all = await collect(readRecord(fromReader(s.store)));
  const filed = new Map<string, { page: string }>();
  for (const e of all) if (e.type === "wiki.answer-filed") filed.set(String((e.data as { unit?: unknown }).unit ?? ""), { page: String((e.data as { page?: unknown }).page ?? "") });
  const queries = all
    .filter((e) => e.type === "wiki.query-answered" && String((e.data as { featureId?: unknown }).featureId ?? "") === feature)
    .map((e) => {
      const d = e.data as { unit?: unknown; question?: unknown; citedPages?: unknown };
      const unit = String(d.unit ?? "");
      return { unit, question: String(d.question ?? "") as string | null, citedPages: (d.citedPages ?? []) as JSON, filedPage: filed.get(unit)?.page ?? null };
    });
  // r56 (R8): since then a question is its author's alone. What they filed for this feature is a page, and the page has the question
  for (const e of all) { const d = e.data as { unit?: unknown; page?: unknown; feature?: unknown }; if (e.type === "wiki.answer-filed" && d.feature === feature) queries.push({ unit: String(d.unit ?? ""), question: null, citedPages: [], filedPage: String(d.page ?? "") }); }

  const digests = all.filter((e) => e.type === "wiki.digest-added" && String((e.data as { featureId?: unknown }).featureId ?? "") === feature);
  const pageSeenAt = new Map<string, number>();
  const pageSeenCount = new Map<string, number>();
  const pageEntries: { page: string; gateKey: string; at: number }[] = [];
  for (const e of digests.sort((x, y) => x.seq - y.seq)) {
    const gateId = String((e.data as { gateId?: unknown }).gateId ?? "");
    const gateKey = gateKeyOfDigest(gateId) ?? "";
    const at = Date.parse(e.time);
    for (const page of ((e.data as { pagesWritten?: unknown }).pagesWritten ?? []) as string[]) {
      if (!pageSeenAt.has(page)) pageSeenAt.set(page, at);
      pageSeenCount.set(page, (pageSeenCount.get(page) ?? 0) + 1);
      pageEntries.push({ page, gateKey, at });
    }
  }
  // T052: the feature story is the ONE page extended at every later gate (data-model.md §3) — mechanically,
  // the only page that ever recurs across more than one gate's own digest; a feature with only one gate
  // settled so far has no way yet to tell a story page apart from a one-off, so there is none to single out.
  const kept = digests.find((e) => String((e.data as { unit?: unknown }).unit ?? "").startsWith("story:"))?.data as { pagesWritten?: string[] } | undefined; // KILN writes the story itself now, and says so
  const storyPage = kept?.pagesWritten?.[0] ?? [...pageSeenCount.entries()].filter(([, n]) => n > 1).sort((a, b) => (pageSeenAt.get(a[0])! - pageSeenAt.get(b[0])!))[0]?.[0] ?? null;

  const findings = await s.store.docs<WikiFindingDocData>("kiln.wiki-finding");
  const openFindingTextByPage = new Map<string, string[]>();
  for (const { value: fd } of findings) if (fd.status === "open" && fd.page) openFindingTextByPage.set(fd.page, [...(openFindingTextByPage.get(fd.page) ?? []), fd.text ?? ""]);

  // T052/T053: one entry per DISTINCT page this feature's digests ever wrote, story page first, each carrying
  // its own gate-derived type label and any STILL-OPEN drift/code-grounded-claims flag for that exact page.
  const pages = [...new Map(pageEntries.map((e) => [e.page, e])).values()]
    .sort((a, b) => (a.page === storyPage ? -1 : b.page === storyPage ? 1 : a.at - b.at))
    .map((e) => ({ page: e.page, gateKey: e.gateKey, firstAddedAt: e.at, type: e.page === storyPage ? "feature story" : PAGE_TYPE_BY_GATE[e.gateKey] ?? "implementation notes", openFindings: openFindingTextByPage.get(e.page) ?? [] }));

  // T051: a learning names the REVEALING event by id (`eventRef`), not the feature directly — the revealing
  // event's own subject IS the feature, the same way every other event this function reads already is.
  const subjectOf = new Map(all.map((e) => [e.id, e.subject]));
  const learnings = all
    .filter((e) => e.type === "wiki.learning-recorded" && subjectOf.get(String((e.data as { eventRef?: unknown }).eventRef ?? "")) === feature)
    .map((e) => ({ id: String((e.data as { id?: unknown }).id ?? ""), page: String((e.data as { factoryPage?: unknown }).factoryPage ?? ""), eventRef: String((e.data as { eventRef?: unknown }).eventRef ?? "") }));

  // T054 (FR-052, simplified against this file's own boundary: `durable` cannot import `knowledge`, so this
  // never reads a vault file directly — only events already in this SAME record). A feature's own workshop/
  // copy is pinned once, at its gate0 admission (`workshop-pin.ts`); if ANY `wiki.workshop-updated` event has
  // landed since, the live workshop wiki has moved on since this feature's own pinned copy was taken — a
  // feature-wide signal, not resolved to which SPECIFIC cited page changed (that detail lives in a vault
  // page's own front-matter, which this file has no boundary-respecting way to read).
  const admittedAt = all.find((e) => e.type === "gate.settled" && e.subject.startsWith(`gate:${feature}:gate0:`))?.time;
  const admittedAtMs = admittedAt === undefined ? undefined : Date.parse(admittedAt);
  const workshopNewerVersionExists = admittedAtMs !== undefined && all.some((e) => e.type === "wiki.workshop-updated" && Date.parse(e.time) > admittedAtMs);
  // r39 (TEAM-7, FR-043, research.md R9): the SAME signal, one tier up — read from the team space's own git
  // history through `TeamApi` (never a factory-local event: publishing to team knowledge is a workshop-wide
  // fact, not any one factory's) — `false` with no team space joined, the SAME honest-gap discipline every
  // other optional-port signal here follows.
  const teamNewerVersionExists = admittedAtMs !== undefined && s.team ? ((await s.team.knowledgeUpdatedAfter(admittedAtMs)) ?? false) : false;

  const pageLabels = await labelsFor(s, [storyPage, ...pages.map((p) => p.page), ...learnings.map((l) => l.page), ...queries.flatMap((q) => [...(Array.isArray(q.citedPages) ? (q.citedPages as string[]) : []), q.filedPage])]);

  return { queries, storyPage, pages, pageLabels, learnings, workshopNewerVersionExists, teamNewerVersionExists } as unknown as JSON;
}

/**
 * The ten-part brief for ONE open gate, assembled fresh from the real record (FR-001/002/003). `null` when the gate does not exist, or has already settled or been withdrawn — the caller's own job
 * to refuse a read or a move against a gate that cannot be briefed (a brief is only ever shown for a gate still waiting on a decision).
 */
export async function assembleBrief(s: Services, gateId: GateId): Promise<GateBriefResult | null> {
  const g = await s.store.snapshot<GateDocData>("kiln.gate", gateId);
  if (!gateExists(g)) return null;
  const m = await s.store.snapshot<MoveDocData>("kiln.move", gateId);
  if (m?.record || m?.withdrawn) return null;

  const feature = featureOf(gateId) ?? gateId;
  const round = /^roadmap-gate:/.test(g.openKey ?? "") ? 1 : roundOf(gateId); // the factory's own Roadmap gate ends in the number of its task
  const flow = await pinnedFlowOfGate(s, g, gateId);
  if (!flow) throw new Error(`gate ${gateId}'s own flow "${g.flow}" does not resolve against this workshop's configured flows`);
  const def = flow.gates.find((x) => x.key === g.gateKey)!;

  const facts = (await liveFactsOf(s, gateId, g)) as { applicability: JSON; recross: JSON; triage: JSON; fix: OpeningFix | null; evidenceGrants: JSON[] };
  const version = sha256Hex(canonicalJson(facts));
  // US6/T044: the REAL grants, for display — read here (never inside `liveFactsOf`/`stateVersion`'s own hot
  // path a move's staleness check shares, see that function's own note) since a brief render is a much
  // less frequency-sensitive, read-only operation than a move attempt.
  const evidenceGrants = ((await s.store.snapshot<EvidenceDocData>("kiln.evidence", gateId))?.grants ?? []) as unknown as JSON[];

  const rawHistory = featureOf(gateId) ? await collect(readRun(fromReader(s.store), feature)) : [];
  const history = rawHistory.map(interimView).map((e) => ({ type: e.type, at: e.at, actor: e.actor, cause: e.cause, subject: e.subject, data: e.data as JSON }));
  const gateHistory = gateHistoryOf(rawHistory);
  const priorDeciders = gateHistory.filter((h) => h.gateId !== gateId && h.decision !== undefined).map((h) => ({ gateKey: h.gateKey, decidedBy: h.decidedBy }));

  // BRIEF-4/US5 (T038): the Merge gate's own emphasis is the END-TO-END story — every unit of the WHOLE
  // feature, not just the work since this round opened (every other gate's own, narrower scope).
  const workSince = g.gateKey === "9-pr" ? 0 : (g.openedAt ?? 0);
  const work = history
    .filter((h) => h.type.startsWith("unit.") && h.at >= workSince)
    .map((h) => ({
      unit: String((h.data as { unit?: unknown })?.unit ?? ""),
      label: String((h.data as { label?: unknown })?.label ?? ""),
      status: h.type === "unit.queued" ? "queued" : h.type === "unit.started" ? "running" : h.type === "unit.settled" ? "settled" : h.type === "unit.failed" ? "failed" : "aborted",
    }));

  const yardstick: Record<string, JSON> = { judge: def.judge ?? null, check: def.check ?? null };
  if (g.gateKey === "2a-experience" || g.gateKey === "6a-ui-review") {
    const cv = await charterVersionOf(s);
    const dv = await designSystemVersionOf(s);
    yardstick.charter = cv ? ({ id: cv.id, version: cv.version } as unknown as JSON) : "not yet available";
    yardstick.designSystem = dv ? ({ id: dv.id, version: dv.version } as unknown as JSON) : "not yet available";
  }

  // r21 T013: the real judge's own structured verdict for THIS round (GATE-4, research.md R1) — a SEPARATE
  // fact from `fix.verdicts` above (Verification's own scripted, bounded mitigation rounds, unchanged by
  // this row on purpose; see tasks.md T011). `null` for an unjudged gate, or when no real conversation has
  // produced one yet (most gates today) — never fabricated. Read from `kiln.walk`'s own doc, the one durable
  // mirror of `WalkState.lastVerdict` a stateless brief read can see at all (walk/walk.ts's `open()`).
  const verdictGiven = def.judge ? ((await s.store.snapshot<WalkDoc>("kiln.walk", feature))?.lastVerdict ?? null) : null;
  // r53 (data-model.md §6, research.md R3): a person's own explicit "from your feed" attachments — a NEW,
  // separate `kiln.feed-evidence` document, never merged into `granted` above (that one is judge-re-run
  // grants; this one is external material a person chose — citable only because they explicitly routed it
  // here, constitution Principle II).
  const fromFeed = (await feedEvidenceOf(s, gateId)) as unknown as JSON;
  // r60 (FR-010, FR-011): what the feature's part of the concept set says, beside the yardstick and never in it. Absent where there is no set, so such a brief is what it was.
  const context = g.gateKey === "gate0" || !featureOf(gateId) ? null : await conceptContext(s, feature, g.gateKey as string);
  const judgeVerdict = context || verdictGiven?.findings ? markFindings(verdictGiven) : verdictGiven;
  // r35 (FR-055): a feature that came from a spike begins with what the spike found: at Concept and Architecture, and at the first gate it has when both are left out
  const first = g.gateKey === "1-concept" || g.gateKey === "2-architecture" || !gateHistory.some((h) => h.gateId !== gateId && h.gateKey !== "gate0" && h.gateKey !== g.gateKey);
  const began = s.evidence && g.gateKey !== "gate0" && first && featureOf(gateId) ? await inTime(s.evidence.beginningOf(feature) as Promise<JSON>) : null;
  // r35 (FR-065): what became a page out of work that was linked to this gate, and what one could look into. Neither is part of the state version
  const bench = s.evidence?.forGate && g.gateKey !== "gate0" && featureOf(gateId) ? await inTime(s.evidence.forGate(feature, g.gateKey as string, (verdictGiven?.findings ?? []).map((f) => f.text)) as Promise<JSON>) : null;
  // r63 (FR-020, FR-021): what the judge of this gate objects to, and what a person approved over at an earlier one
  const kept = s.work && featureOf(gateId) ? await s.store.snapshot<ObjectionsDocData>("kiln.objections", feature) : undefined, raised = kept?.list ?? [], unseenThen = Object.entries(kept?.unseen ?? {}).filter(([id]) => id !== gateId).map(([id, parts]) => ({ gate: id.split(":")[2]!, parts })), objections = raised.length > 0 || unseenThen.length > 0 || kept?.looking?.gateId === gateId || kept?.failed?.gateId === gateId ? { here: raised.filter((o) => o.gate === g.gateKey), over: raised.filter((o) => o.state === "accepted" && o.gate !== g.gateKey), ...(unseenThen.length > 0 ? { unseen: unseenThen } : {}), ...(kept?.looking?.gateId === gateId ? { looking: kept.looking } : {}), ...(kept?.failed?.gateId === gateId ? { failed: kept.failed.reason } : {}) } : null;
  const evidence: Record<string, JSON> = { ...(objections ? { objections: objections as unknown as JSON } : {}), ...(began ? { beganWith: began } : {}), ...(bench ? { bench } : {}), ...(context ? { conceptContext: context as unknown as JSON } : {}), verdicts: (facts.fix?.verdicts ?? null) as unknown as JSON, judgeVerdict: judgeVerdict as unknown as JSON, granted: evidenceGrants as unknown as JSON, fromFeed };
  if (g.gateKey === "2a-experience" || g.gateKey === "6a-ui-review") {
    // BRIEF-4/EXP-3/US5 (T039, FR-014): "an approved-versus-built comparison" — honestly built from the ONLY
    // structured signal that actually exists (no mockup/screenshot artifact is tracked anywhere in the system,
    // spec Assumptions): which role judged "approved" (design-critic/ui-reviewer) against which role checked
    // "built" (ui-checker, where this gate has one), alongside the SAME verdicts `evidence.verdicts` already
    // carries — never a second, independently-derived copy of them.
    evidence.comparison = { approvedBy: def.judge ?? null, builtCheckedBy: def.check ?? null, verdicts: (facts.fix?.verdicts ?? null) as unknown as JSON } as unknown as JSON;
  }
  // r66 (FR-003, FR-004): which other features of this project change the same files. Read from the board of this machine, never by Git, and no part of the state version: a decision does not go stale because another factory went on
  if (s.work && g.gateKey === "gate0") evidence.underWay = await inTime(underWay(s) as unknown as Promise<JSON>);
  else if (s.work && featureOf(gateId) && g.gateKey !== "1-concept") evidence.meets = await inTime(meetsOf(s, feature) as unknown as Promise<JSON>);
  let roadmapVersionId: string | null = null;
  if (g.gateKey === "gate0") {
    // r22 (US5, FR-040-044, contracts/gate0-binding.md): the latest PASSING version's own content — rows,
    // origins, pinned state and coverage — replacing the placeholder r20 left here (a `kiln.draft` keyed only
    // by `draftId`, never correlated to a gate). A failed version is never the one named current (FR-044).
    const version = await latestPassingRoadmapVersion(s);
    roadmapVersionId = version?.versionId ?? null;
    evidence.proposal = (version ? { versionId: version.versionId, rowIds: version.rowIds ?? [], ordering: version.ordering ?? [] } : "not yet available") as JSON;
    evidence.coverage = (version?.coverage ?? "not yet available") as unknown as JSON;
    evidence.profile = "not yet available";
    evidence.policy = "not yet available";
    evidence.budget = "not yet available";
    evidence.host = "not yet available";
    // r38 (data-model.md §9, FR-035): the subscribed team roadmap, beside the factory's own — absent
    // entirely in shape (just the SAME "not yet available" placeholder) when no team port is wired, the
    // identical discipline `profile`/`policy`/`budget`/`host` above already follow.
    evidence.teamRoadmap = (s.team ? ((await s.team.roadmapItems()) ?? "not yet available") : "not yet available") as unknown as JSON;
    // r29 (GREEN-2/GREEN-4, research.md R3): the approved product brief's index, and which technology choices are
    // decided vs still open. Display only — an open choice never blocks admission (the spec's "no built-in Decisions gate").
    const productBrief = await readProductBrief((name, key) => s.store.snapshot(name, key));
    evidence.productBrief = (productBrief?.digest ? { digest: productBrief.digest, approvedBy: productBrief.approvedBy ?? null, hasInterface: productBrief.hasInterface ?? false } : "not yet available") as unknown as JSON;
    evidence.openChoices = (await choicesState(s)) as unknown as JSON;
    // r59 (FR-065, FR-071–FR-073): what this version of the roadmap leaves out of the PRD. Display only: nothing here can refuse a move.
    const inVersion = version ? new Set(version.rowIds ?? []) : null;
    const rows = (await s.store.docs<RoadmapRowDocData>("kiln.roadmap-row")).map((d) => d.value).filter((r) => !r.dropped && (!inVersion || inVersion.has(r.id ?? "")));
    const beside = await conceptEvidence((name, key) => s.store.snapshot(name, key), rows);
    // r60 (FR-004): which waiting rows a change of the concept reaches since a Roadmap gate was last approved. It marks them, and stops nothing.
    if (s.evidence) evidence.features = await inTime(s.evidence.forRoadmap(feature)); // r35 (FR-050, FR-051): no part of the state version, so no move goes stale because of it
    evidence.concepts = (beside ? { ...beside, ...(await gateMarks(s, await collect(readRecord(fromReader(s.store))), rows)) } : "not yet available") as unknown as JSON;
  }
  if (g.gateKey === "7-verification") {
    // r29 (GREEN-5): the clean-clone result for this feature, if the flow asked for one — evidence the verifier and the person read; the REFUSAL is `gate/clean-clone-guard.ts`'s.
    const cc = await s.store.snapshot<CleanCloneDocData>("kiln.clean-clone", feature);
    evidence.cleanClone = (cc?.result ? { commit: cc.commit ?? null, result: cc.result, steps: cc.steps ?? [], verifiedAt: cc.verifiedAt ?? null } : "not yet available") as unknown as JSON;
  }
  if (g.gateKey === "2-architecture") {
    // r29 (GREEN-4/FR-014): every recorded technology decision, current first — what Architecture is measured against.
    const decisions = await decisionsForBrief(s);
    const labels = await labelsFor(s, decisions.map((d) => d.pagePath));
    evidence.decisions = decisions.map((d) => ({ ...d, labels: labels[d.pagePath] ?? NO_LABELS })) as unknown as JSON;
  }
  // r24 T050 (research.md R11): lifted from "Merge gate only" — a feature's growing knowledge story is
  // visible at ANY of its open gates now, not only its last one.
  evidence.addsToKnowledge = await addsToKnowledgeOf(s, feature); // r23 T035 / r24 T050-T053: real, read from the wiki's own raw events
  // r31 (BROWN-8, research.md R4): the most recent rebase's own outcome, shown at every open gate (BROWN-8's
  // own text: "drift in touched files shown in the NEXT brief") — read straight from history
  // (`rebase.completed`, committed by `kiln.rebase` — no live git call here).
  const lastRebase = [...history].reverse().find((h) => h.type === "rebase.completed");
  evidence.rebase = (lastRebase ? (lastRebase.data as JSON) : "not yet available") as unknown as JSON;
  if (g.gateKey === "6-review" || g.gateKey === "7-verification") {
    // r31 (BROWN-2, data-model.md §3): the CURRENT baseline, shown as evidence — never persisted a second
    // time here. A known, honest narrowing: nothing in this codebase runs "this feature's own fresh test
    // suite" as a tracked artifact to diff against the baseline automatically (Verification is judged, not
    // auto-diffed), so the new-vs-pre-existing-vs-not-provable split BROWN-2 asks for is the verifier's/
    // reviewer's own judgment, informed by this evidence, rather than a computed classification with nothing
    // real to compute it from.
    const baseline = await s.store.snapshot<BaselineDocData>("kiln.baseline", "baseline");
    evidence.baseline = (baseline ? { commit: baseline.commit ?? null, tests: baseline.tests ?? [], buildWarnings: baseline.buildWarnings ?? [], lintFindings: baseline.lintFindings ?? [], untestedAreas: baseline.untestedAreas ?? [] } : "not yet available") as unknown as JSON;
  }
  if (g.gateKey === "4-plan" || g.gateKey === "6-review") {
    // r31 (BROWN-3, FR-011/FR-014): the feature's own roadmap row territory, shown as evidence — a Work plan
    // brief names which shared paths a feature needs outside it (FR-011); a Code review brief shows it
    // alongside the diff the judge already reads elsewhere, so an out-of-territory change is flagged for a
    // person even though the hard tool-level refusal (`workers/src/conversation.ts`'s `executeOrPause`)
    // already stops it from landing silently in the first place — this is the SOFT, informational half of
    // BROWN-3, never a second enforcement point.
    const row = await s.store.snapshot<{ territory?: string[] }>("kiln.roadmap-row", feature);
    evidence.territory = (row?.territory ?? null) as unknown as JSON;
  }
  if (g.gateKey === "4-plan") {
    // r31 (BROWN-5, FR-021): the real CODEOWNERS rules, read through the injected `CodeOwnersApi` port
    // (durable cannot reach scan/profile.ts directly) and parsed by the pure `contracts/src/codeowners.ts`.
    const lines = s.codeOwners ? await s.codeOwners.rawLines() : null;
    evidence.codeOwners = (lines ? parseCodeowners(lines.join("\n")) : "not yet available") as unknown as JSON;
    // r31 (BROWN-3/BROWN-5, FR-011): a well-known, static list of the usual shared paths (lock files, build
    // config, CI files — research.md's own examples) that fall outside THIS feature's own territory by
    // default — real, computed from territory, not a live "what the work plan actually names" lookup (no
    // existing work-plan field captures that yet; left for a follow-up that adds one).
    const territoryRow = await s.store.snapshot<{ territory?: string[] }>("kiln.roadmap-row", feature);
    evidence.sharedPaths = WELL_KNOWN_SHARED_PATHS.filter((p) => isPathOutsideTerritory(territoryRow?.territory, p)) as unknown as JSON;
  }
  if (g.gateKey === "gate0" || g.gateKey === "4-plan" || g.gateKey === "6-review" || g.gateKey === "9-pr") {
    // r39 (TEAM-4, FR-006, research.md R1b/R8): a team's own claims and any overlap against THIS feature's
    // own territory, shown at the Roadmap, Work plan, Code review (feeding the SAME code-reviewer judge
    // BROWN-3's own territory-flag finding already reaches, as a sibling fact alongside it) and Merge gate
    // briefs alike — "not yet available" when no team space is joined, the SAME discipline every other
    // optional-port evidence field here follows.
    if (s.team) {
      const claims = await s.team.claims();
      evidence.claims = (claims ?? "not yet available") as unknown as JSON;
      const territoryRow = await s.store.snapshot<{ territory?: string[] }>("kiln.roadmap-row", feature);
      evidence.overlap = (await s.team.overlapFor(territoryRow?.territory ?? [])) as unknown as JSON;
      // r39 (TEAM-5, T033): this feature's own opinion/required-review requests, attributed evidence only —
      // settles nothing by themselves (US4's own `"9-pr"` gate condition reads the SAME data separately).
      evidence.requests = ((await s.team.requestsFor(feature)) ?? "not yet available") as unknown as JSON;
    } else {
      evidence.claims = "not yet available";
      evidence.overlap = "not yet available";
      evidence.requests = "not yet available";
    }
  }
  if (g.gateKey === "9-pr") {
    // r31 (BROWN-5, FR-023/FR-025): the real pull request this feature's own Merge-gate approve opened, read
    // from the `kiln.pull-request` doc (the real URL, R5: never carried in the event's own data) — the SAME
    // "a doc for the real data, an event for the fact" split `kiln.baseline`/`baseline.refreshed` already use.
    const pr = await s.store.snapshot<PullRequestDocData>("kiln.pull-request", feature);
    evidence.pullRequest = (pr ? { url: pr.url, openedAt: pr.openedAt } : "not yet available") as unknown as JSON;
    const spike = await s.pullRequest?.spikeCode?.(feature); // r35 (FR-020): said when the gate is read, not only when it refuses
    if (spike) evidence.spikeCode = spike;
    evidence.teammateEdits = (pr && s.pullRequest ? await s.pullRequest.teammateEdits(feature, pr.url) : []) as unknown as JSON;
    // r39 (TEAM-6, FR-030-033, research.md R7/R8): real once a pull request has actually been opened AND the
    // `PullRequestApi` port is wired — "not yet available" (the honest r31 default) otherwise, the SAME
    // "absent/not-yet degrades to not yet available" discipline every other optional-port field here follows.
    // `evidence.requiredReviewers` (r31's own placeholder, host-review-shaped but never filled) is SUPERSEDED
    // by `evidence.requiredReviews` below — the team's own `required-review` rule + signed request/response is
    // the real, available "who is required, satisfied or not" mechanism FR-030-033 actually needs; no
    // `PullRequestApi` method independently names host-side required reviewers, so that placeholder key is
    // dropped rather than carried forward unfilled.
    evidence.ciResult = (pr && s.pullRequest ? await s.pullRequest.requiredChecks(feature, pr.url) : "not yet available") as unknown as JSON;
    evidence.queuePosition = (pr && s.pullRequest ? await s.pullRequest.queuePosition(feature, pr.url) : "not yet available") as unknown as JSON;
    if (s.team) {
      const territoryRow = await s.store.snapshot<{ territory?: string[] }>("kiln.roadmap-row", feature);
      evidence.requiredReviews = ((await s.team.requiredReviewsFor(feature, territoryRow?.territory ?? [])) ?? "not yet available") as unknown as JSON;
    } else {
      evidence.requiredReviews = "not yet available";
    }
    // r39 (TEAM-7, FR-042, data-model.md §10): the Merge gate's own offer to publish this merging feature's
    // story/implementation notes to team knowledge — `storyPage`/`pages` are the SAME ones `addsToKnowledge`
    // just computed above, reused rather than recomputed; `published` names no live-tracked status (nothing
    // here commits a durable fact when `kiln team knowledge publish` is later run from the command line — a
    // person's own side-channel act, not a gate-tracked one), so it is always the honest, constant "not yet"
    // FR-042 itself asks for by default — never automatic, never flipped by this brief.
    const knowledge = evidence.addsToKnowledge as unknown as { storyPage: string | null; pages: unknown[] };
    evidence.teamKnowledgeOffer = (s.team ? { storyPage: knowledge.storyPage, pages: knowledge.pages, published: "not yet" } : "not yet available") as unknown as JSON;
  }

  const spend = feature ? await spendOf(s, feature) : null; // r63 (FR-051): as it is now, so it is no part of what a decision is bound to
  if (g.gateKey === "gate0" && /^roadmap-gate:/.test(g.openKey ?? "")) { const begins = await beginsNow(s); if (begins) evidence.begins = begins as unknown as JSON; } // r63 (FR-002)
  if (spend) evidence.spend = spend as unknown as JSON;
  const headline: Headline = { gateId, gateKey: g.gateKey as string, feature, waitingSince: g.openedAt ?? 0 };
  const options = moveOptions(g);

  return {
    headline,
    briefRef: g.briefRef!,
    stateVersion: version,
    orientation: {
      feature, gateKey: g.gateKey as string, gateName: def.name, phase: def.phase, round, flow: g.flow as string,
      applicability: facts.applicability, triage: facts.triage,
      // r22 (US5, FR-040): "which inputs it answers" — named explicitly, never left implicit in `evidence` alone.
      ...(g.gateKey === "gate0" ? { roadmapVersionId } : {}),
    } as unknown as JSON,
    decision: { question: def.question ?? null } as unknown as JSON,
    work: { steps: work } as unknown as JSON,
    yardstick: yardstick as unknown as JSON,
    evidence: evidence as unknown as JSON,
    risks: { fixUsed: facts.fix?.used ?? null, fixCap: facts.fix?.cap ?? null, recross: facts.recross } as unknown as JSON,
    provenance: { openedBy: g.openedBy, openedAt: g.openedAt, priorDeciders } as unknown as JSON,
    history: { gates: gateHistory } as unknown as JSON,
    options: options as unknown as JSON,
    // T044 (contracts/more-evidence.md): the SAME static cost lookup a real request is checked against — a
    // gate kind with nothing to gather, or whose policy names no model, reads honestly, never fabricated.
    otherActions: { requestEvidence: evidenceCostOf(s, flow, g.gateKey as string) } as unknown as JSON,
  };
}
