// r35 T033, T035, T036 (FR-050 to FR-055, research.md R11): what speaks for the features of a roadmap, read from the candidates and their pages at the moment it is asked for. For the Roadmap gate, the first gate of a feature, the
// planner and the terminal. It asks no model, changes nothing and recommends no move.
import type { Assumption, Candidate, Readiness } from "#contracts/candidate.ts";
import type { PlannerCandidates } from "#director/roadmap/reshape.ts";
import { featuresNow } from "#director/roadmap/reshape.ts";
import { readCandidates } from "#director/roadmap/candidates.ts";
import { latestPassingVersion } from "#director/roadmap/versions.ts";
import { interimView } from "#durable/record/read.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { standing, type Correction, type CorrectionCommand } from "#durable/roadmap/corrections.ts";
import type { CommandOutcome, EvidenceApi, JSON as Json, Refusal, RoadmapRowDocData } from "#durable/types.ts";
import { describePageLabels, readPageLabels } from "#record/config/page-labels.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { readConfig } from "#record/config/read.ts";
import { restrictedIn } from "#record/config/restricted.ts";
import { listPages, pageNamed } from "#knowledge/find.ts";
import { asKept, CandidateError, viewsOf, type CandidateView, type EvidenceView } from "./candidate-service.ts";
import { forGate } from "./gate-links.ts";
import type { KnowledgeCtx } from "./knowledge-service.ts";

export interface RowEvidence {
  rowId: string; name: string; /** Where the row comes from, in words. */ from: string; candidate?: { id: string; name: string; sentence: string };
  readiness: Readiness; evidence: EvidenceView[]; assumptions: (Assumption & { proven: boolean })[];
  /** FR-053: what a person can begin to find out more. Nothing starts by itself. */ offers?: { say: string; /** The question, for a page. */ ask: string; /** The candidate it would be for. */ candidate?: string; research: string; spike: string };
}
export interface Learned { ref: string; title: string; labels: string; at: number }
export interface CorrectionView { id: string; rowId: string; name: string; why: string; ref: string; title: string; by: string; at: number }
export interface RoadmapEvidence {
  note: string; features: RowEvidence[]; learned: { /** Of the last approval at this gate. Null: there was none. */ since: number | null; pages: Learned[]; more: number }; corrections: CorrectionView[];
}
export const NOTE = "Readiness is information. You can approve, revise or reject whatever it says.";
export const NOT_TAKEN = "The spike's code was not taken over. This feature is built through its gates.";
const NOTHING: Readiness = { word: "unknown", because: "Unknown, because there is no evidence yet.", unproven: [], discounted: [] }, MOST_LEARNED = 20;
const split = (ref: string): [string, string] => { const i = ref.indexOf("/"); return [ref.slice(0, i), ref.slice(i + 1)]; };
const quoted = (t: string): string => `'${t.replace(/'/g, "'\\''")}'`;
const bare = (p: string): string => p.replace(/^human@/, "");
const whence = (r: RoadmapRowDocData, c?: Candidate): string => {
  const put = r.origin === "planner" ? "KILN's planner proposed it." : r.teamSourceId ? "It was taken from the team's roadmap." : "A person added it.";
  return c ? `From the candidate ${c.name === r.short ? "of the same name" : `"${c.name}"`}, proposed by ${bare(c.by)}.${r.origin === "planner" ? ` ${put}` : ""}` : put;
};

const rowsOf = (store: string, feature?: string): Promise<{ rows: RoadmapRowDocData[]; corrections: Correction[]; /** It has a walk, with or without a row. */ walks: boolean }> => withReader(store, async (r) => ({ walks: feature !== undefined && (await r.snapshot("kiln.walk", feature)) !== undefined, rows: (await r.docs<RoadmapRowDocData>("kiln.roadmap-row")).map((d) => d.value).filter((x) => x.id && !x.dropped), corrections: (await r.docs<Correction>("kiln.roadmap-correction")).map((d) => d.value) }));

/** `feature`: the one whose gate it is stands first, also when it has no row. */
export async function roadmapEvidence(k: KnowledgeCtx, store: string, feature?: string): Promise<RoadmapEvidence> {
  const [{ rows, corrections, walks }, candidates, version, features, events] = [await rowsOf(store, feature), await readCandidates(store), await latestPassingVersion(store), await featuresNow(store), (await showRecord(store)).map(interimView)];
  const inVersion = version ? new Set(version.rowIds ?? []) : null, order = new Map((version?.ordering ?? []).map((id, i) => [id, i]));
  const waiting = rows.filter((r) => !features.has(r.id!) && (r.id === feature || !inVersion || inVersion.has(r.id!))).sort((a, b) => Number(b.id === feature) - Number(a.id === feature) || (order.get(a.id!) ?? 1e9) - (order.get(b.id!) ?? 1e9));
  const of = new Map(candidates.map((c) => [c.id, c])), views = new Map((await viewsOf(k, waiting.flatMap((r) => of.get(r.candidate ?? "") ?? []))).map((v) => [v.id, v]));
  if (walks && !rows.some((r) => r.id === feature)) waiting.unshift({ id: feature, short: feature, origin: "person" });
  let since: number | null = null;
  for (const e of events) if (e.type === "gate.settled" && /^gate:[^:]+:gate0:/.test(e.subject) && (e.data as { move?: string }).move === "approve") since = Math.max(since ?? 0, e.at);
  const promoted = events.filter((e) => e.type === "bench.note-promoted" && (since === null || e.at > since)), against = standing(corrections, rows), pages = promoted.length + against.length > 0 ? await listPages(k.bases) : [];
  const learned = new Map<string, Learned>();
  for (const e of promoted) {
    const d = e.data as { tier: string; pages: string[] };
    for (const p of d.pages) { const x = pageNamed(pages, d.tier, p.replace(/^pages\//, "").replace(/\.md$/, "")); if (x) learned.set(`${x.scope}/${x.name}`, { ref: `${x.scope}/${x.name}`, title: x.title, labels: describePageLabels(readPageLabels(x.text)), at: e.at }); }
  }
  const latest = [...learned.values()].sort((a, b) => b.at - a.at);
  return {
    note: NOTE, features: waiting.map((r): RowEvidence => { const c = of.get(r.candidate ?? ""), v = c && views.get(c.id); return rowEvidence(r, c, v, store); }),
    learned: { since, pages: latest.slice(0, MOST_LEARNED), more: Math.max(0, latest.length - MOST_LEARNED) },
    corrections: against.map((c) => ({ id: c.id, rowId: c.row, name: rows.find((r) => r.id === c.row)!.short ?? c.row, why: c.why, ref: c.ref, title: pageNamed(pages, ...split(c.ref))?.title ?? split(c.ref)[1], by: bare(c.by), at: c.at })),
  };
}
function rowEvidence(r: RoadmapRowDocData, c: Candidate | undefined, v: CandidateView | undefined, store: string): RowEvidence {
  const name = r.short ?? r.id!, readiness = v?.readiness ?? NOTHING, ask = v?.readiness.unproven[0] ?? `What would "${name}" take?`;
  // that a size cannot be told follows from there being no evidence, never from a model's opinion (FR-053)
  const say = readiness.word === "unknown" ? "There is no evidence, so its size cannot be told." : readiness.word === "thin" ? "More could be found out first." : undefined;
  return {
    rowId: r.id!, name, from: whence(r, c), ...(c ? { candidate: { id: c.id, name: c.name, sentence: c.sentence } } : {}), readiness, evidence: v?.evidence ?? [], assumptions: v?.assumptions ?? [],
    ...(say ? { offers: { say, ask, ...(c && ["open", "proposed", "on-roadmap"].includes(c.state) ? { candidate: c.id } : {}), research: `kiln research ${quoted(ask)} --store ${quoted(store)}`, spike: `kiln spike start ${quoted(ask)}${c && ["open", "proposed", "on-roadmap"].includes(c.state) ? ` --for ${c.id}` : ""} --store ${quoted(store)}` } } : {}),
  };
}

export interface Beginning { said: string; reports: EvidenceView[]; note: string }
/** FR-055. Null: it did not come from a spike. */
export async function beganWith(k: KnowledgeCtx, store: string, feature: string): Promise<Beginning | null> {
  const id = (await rowsOf(store)).rows.find((r) => r.id === feature)?.candidate, c = id && (await readCandidates(store)).find((x) => x.id === id);
  if (!c) return null;
  const [v] = await viewsOf(k, [c]), reports = v!.evidence.filter((e) => e.spike);
  return reports.length === 0 ? null : { said: "It began with a spike", reports, note: NOT_TAKEN };
}

/** `linked`: the pages that somebody made of work they linked to a gate. */
export const makeEvidencePort = (k: (store: string) => KnowledgeCtx, store: string, linked: (feature: string, gateKey: string) => string[] = () => []): EvidenceApi => ({
  forGate: async (feature, gateKey, findings) => (await forGate(k(store), store, feature, linked(feature, gateKey), findings)) as unknown as Json | null,
  forRoadmap: async (feature) => (await roadmapEvidence(k(store), store, feature)) as unknown as Json,
  beginningOf: async (feature) => (await beganWith(k(store), store, feature)) as unknown as Json | null,
});

/** FR-052: the open candidates for a planner. What rests on a restricted page does not go to a model that runs elsewhere. */
export async function candidatesForPlanner(k: KnowledgeCtx, store: string, model: string): Promise<PlannerCandidates | undefined> {
  const views = (await viewsOf(k, (await readCandidates(store)).filter((c) => c.state === "open")));
  if (views.length === 0) return undefined;
  const config = readConfig(k.configDir), entry = config.models.get(model), window = entry?.capabilities?.contextWindow, elsewhere = !entry || modelLocalityOf(config, entry) !== "local"; // unknown counts as elsewhere
  const closed = new Map(elsewhere ? await Promise.all(k.bases.map(async (b) => [b.scope as string, (await restrictedIn(b.path)).paths] as const)) : []), pages = elsewhere ? await listPages(k.bases) : [];
  const kept = (e: EvidenceView): boolean => { const p = pageNamed(pages, ...split(e.ref)); return elsewhere && (!p || (closed.get(p.scope)?.has(p.path) ?? true)); };
  let left = Math.floor((typeof window === "number" ? window : 8192) * 0.75); // characters: with the concept set before it, there is still room for an answer
  const texts: string[] = [], ids: string[] = [];
  for (const v of views) {
    const said = v.evidence.map((e) => (kept(e) ? "  Evidence that stays on this machine: you are not shown it" : `  Evidence (${e.labels}): ${e.says}${e.why ? ` This does not count now: ${e.why}` : ""}`));
    const t = [`${v.id}: ${v.name}`, `  ${v.sentence}`, `  ${v.readiness.because}`, ...said, ...v.assumptions.map((a) => `  Assumes${a.proven ? "" : " (unproven)"}: ${a.text}`)].join("\n");
    if (t.length > left) break; // in this order: nothing later jumps the queue
    left -= t.length; texts.push(t); ids.push(v.id);
  }
  return { text: texts.join("\n"), ids, leftOut: views.length - ids.length };
}

type Correct = (c: CorrectionCommand, by: string) => Promise<CommandOutcome<{ id: string }> | Refusal>;
async function correct(act: Correct, c: CorrectionCommand, by: string): Promise<{ id: string }> { const r = await act(c, by); if (r.status === "refused") throw new CandidateError(r.detail ?? r.reason); return r.result; }
/** FR-054: a person says that a page speaks against a planned feature. The page must be there. */
export async function flagRow(k: KnowledgeCtx, act: Correct, o: { row: string; page: string; because: string }, by: string): Promise<{ id: string; title: string }> {
  const given = o.page.replace(/\.md$/i, "").replace(/^\[\[|\]\]$/g, ""), all = await listPages(k.bases), x = pageNamed(all, ...split(given)) ?? pageNamed(all, "factory", given.replace(/^pages\//, ""));
  if (!x) throw new CandidateError(`there is no page "${given}" in this factory's knowledge, the workshop's or the team's. A finding of your own is made a page first: kiln note promote <note> --to factory`);
  return { ...(await correct(act, { kind: "flag", row: o.row, ref: `${x.scope}/${x.name}`, why: asKept("what it speaks against", o.because, 500) }, by)), title: x.title };
}
export const settleCorrection = (act: Correct, id: string, because: string, by: string): Promise<{ id: string }> => correct(act, { kind: "settle", id, because: asKept("the reason", because, 500) }, by);
