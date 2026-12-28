// r61 T032 to T035 (US3, FR-009, FR-028, FR-029): what the Roadmap page shows and does. A person names a feature, a proposal or a version by pointing at it. The planner's model and tier, the folder it works in and the session are KILN's to know.
// Each act is the one that `kiln roadmap` and `kiln director` make: the same function, so the same events. What a model is asked is said first, with the model, its place and its price, and nothing begins by accepting something here.
import { createHash } from "node:crypto";
import { readCandidates } from "#director/roadmap/candidates.ts";
import { isSupportedTemplate } from "#director/questions.ts";
import { featuresNow, pastBy, rowProposals, standsAt, type RowProposal } from "#director/roadmap/reshape.ts";
import { wordsOf } from "#director/roadmap/session.ts";
import { cannotMove, droppedRows } from "#director/roadmap/rows.ts";
import { allRoadmapVersions, rowsInOrder } from "#director/roadmap/versions.ts";
import type { Draft } from "#contracts/director/draft.ts";
import { readPrd } from "#durable/concept/documents.ts";
import type { Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { RoadmapRowDocData, RoadmapSessionDocData, RoadmapVersionDocData } from "#durable/types.ts";
import { sha256Hex } from "#durable/canonical.ts";
import { digestFromRef } from "#record/config/blob.ts";
import { readConfig } from "#record/config/read.ts";
import { EMPTY_BRIEF, readRoadmapBrief, writeRoadmapBrief, type RoadmapBrief } from "#record/config/roadmap-brief.ts";
import type { Route } from "#server/http.ts";
import { whoIs } from "#server/in-words.ts";
import { featuresOf } from "#server/records.ts";
import { readRequirements } from "#knowledge/concepts/prd.ts";
import { loadSet } from "#knowledge/concepts/set.ts";
import { listPages } from "#knowledge/find.ts";
import { digestOf } from "./bench-views.ts";
import { CandidateError } from "./candidate-service.ts";
import { Fault, twice } from "./confirm.ts";
import { causeOf, sinceThen, stateNow, whyOf } from "./director-words.ts";
import type { KnowledgeCtx } from "./knowledge-service.ts";
import { flagRow, roadmapEvidence, settleCorrection, type RoadmapEvidence } from "./roadmap-evidence.ts";
import { act, key, look, modelSaid, only, plannerIn, query, text, type Fields } from "./web-acts.ts";

export interface RoadmapServiceDeps { f: Factory; storeDir: string; configDir: string; /** Where the code is: the planner works there. */ repoPath: string; me: () => string; pages: () => KnowledgeCtx }
type Row = RoadmapRowDocData;
type Said = NonNullable<RoadmapVersionDocData["said"]>;
type Asking = "changes" | "alternative" | "question";
interface Work { what: Asking; text?: string; since: number; state: "working" | "done" | "failed"; say?: string }
/** One conversation with the planner in a factory. In the terminal a person gives it a name. */
const SESSION = "roadmap", DAY = 86_400_000, LISTS = ["goals", "mustHaves", "mustNots", "constraints", "orderPreferences", "pointers"] as const;
const flat = (s: string): string => s.replace(/\s+/g, " ").trim(), upper = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1), lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
const saysOf = (r: Row): Said[string] => ({ short: r.short ?? "", deps: [...(r.deps ?? [])], pinned: !!r.pinned, serves: [...(r.serves ?? [])] });
/** What a page read of a feature. A change carries it, so that nobody writes over what somebody else wrote meanwhile. */
const seenOf = (r: Row): string => digestOf(JSON.stringify([saysOf(r), r.territory ?? null]));
/** The id of a new feature comes from the key of the act: the same press sent twice makes one feature. */
const idOf = (k: string): string => { const h = createHash("sha256").update(`roadmap-row:${k}`).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const oldestFirst = (v: RoadmapVersionDocData[]): RoadmapVersionDocData[] => v.filter((x) => x.versionId).sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || (a.versionId! < b.versionId! ? -1 : 1));

/** Those that must have been moved: all that is not in the longest run which kept its order. Counting places would say of everything behind a removed row that it moved. */
export function movedAmong(before: readonly string[], after: readonly string[]): Set<string> {
  const both = after.filter((x) => before.includes(x)), was = both.map((x) => before.indexOf(x)), best = was.map(() => 1), from = was.map(() => -1); let end = -1;
  for (let i = 0; i < was.length; i++) { for (let j = 0; j < i; j++) if (was[j]! < was[i]! && best[j]! + 1 > best[i]!) { best[i] = best[j]! + 1; from[i] = j; } if (end < 0 || best[i]! > best[end]!) end = i; }
  const kept = new Set<string>(); for (let i = end; i >= 0; i = from[i]!) kept.add(both[i]!); return new Set(both.filter((x) => !kept.has(x)));
}
interface Shape { ids: string[]; said?: Said; digests?: Record<string, string> }
export interface Changes { added: { name: string; needs: string[] }[]; removed: { name: string }[]; moved: { name: string; from: number; to: number }[]; reworded: { name: string; was: string }[]; other: { name: string; what: string[] }[]; same: number }
/** What is different, in words. `called`: the name of a row that a version does not hold itself. */
export function changesOf(a: Shape, b: Shape, called: (id: string) => string): Changes {
  const nameIn = (v: Shape, id: string): string => v.said?.[id]?.short || called(id), moved = movedAmong(a.ids, b.ids), out: Changes = { added: [], removed: [], moved: [], reworded: [], other: [], same: 0 }, names = (v: Shape, ids: string[]): string => ids.length ? ids.map((d) => nameIn(v, d)).join(", ") : "nothing";
  for (const id of b.ids) if (!a.ids.includes(id)) out.added.push({ name: nameIn(b, id), needs: (b.said?.[id]?.deps ?? []).map((d) => nameIn(b, d)) });
  for (const id of a.ids) if (!b.ids.includes(id)) out.removed.push({ name: nameIn(a, id) });
  for (const id of b.ids.filter((x) => a.ids.includes(x))) {
    const [was, now] = [a.said?.[id], b.said?.[id]], name = nameIn(b, id), what: string[] = [], differs = a.digests?.[id] !== undefined && b.digests?.[id] !== undefined && a.digests[id] !== b.digests[id]; let same = true;
    if (moved.has(id)) { same = false; out.moved.push({ name, from: a.ids.indexOf(id) + 1, to: b.ids.indexOf(id) + 1 }); }
    if (was && now) {
      if (was.short !== now.short) { same = false; out.reworded.push({ name, was: was.short }); }
      const set = (x: string[]): string => [...x].sort().join("\n"); if (set(was.deps) !== set(now.deps)) what.push(`It needs ${names(b, now.deps)}. Before: ${names(a, was.deps)}.`); if (set(was.serves) !== set(now.serves)) what.push(`It serves ${now.serves.join(", ") || "no requirement"}. Before: ${was.serves.join(", ") || "none"}.`); if (was.pinned !== now.pinned) what.push(now.pinned ? "It is pinned now." : "It is not pinned any more.");
    } else if (differs) what.push("Something about it changed. KILN kept no wording in versions of that time.");
    if (what.length) { same = false; out.other.push({ name, what }); } if (same) out.same++;
  }
  return out;
}

export class RoadmapService {
  private readonly d: RoadmapServiceDeps;
  /** What the planner is asked right now, or what came of the last time. It takes minutes, so no page waits for it with an open request. */
  private work: Work | null = null;
  constructor(d: RoadmapServiceDeps) { this.d = d; }

  // ── reading ──
  /** What a feature can serve: the requirements in force, with their words from the approved PRD of this factory. */
  private async requirements(): Promise<{ id: string; text: string }[]> {
    return withReader(this.d.storeDir, async (r) => {
      const read = (name: never, id: string) => r.snapshot(name, id), active = (await readPrd(read as never)).requirements.filter((x) => x.state === "active"), base = this.d.pages().bases.find((b) => b.scope === "factory"); if (active.length === 0) return [];
      const prd = base ? await loadSet(base.path, read as never).then((set) => set.find((p) => p.part === "prd" && p.status === "approved")).catch(() => undefined) : undefined, texts = new Map(prd ? readRequirements(prd.body).map((x) => [x.id, x.text]) : []);
      return active.map((x) => ({ id: x.id, text: texts.get(x.id) ?? "" }));
    });
  }
  /** The problems that the check of a version found, without ids. */
  private faultsOf(v: RoadmapVersionDocData, called: (id: string) => string): string[] {
    return (v.checked?.faults ?? []).map((x) => x.code === "dependency-cycle" ? `These need each other, so none of them can come first: ${(x.detail.split("cycle: ")[1] ?? "").split(" -> ").map(called).join(", then ")}.` : x.code === "unresolved-dependency" ? "A planned feature needs something that is not planned here." : x.code === "unknown-journey-step" ? `${upper(called(/row "([^"]+)"/.exec(x.detail)?.[1] ?? ""))} names a step of a journey that the experience charter does not have.` : `${upper(x.detail.replace(/"([^"]+)"/g, (_m, id: string) => `“${called(id)}”`).replace(/^draft \S+ /, ""))}.`);
  }
  private brief(): { brief: RoadmapBrief; trouble?: string } { try { return { brief: readRoadmapBrief(this.d.configDir) }; } catch (e) { return { brief: EMPTY_BRIEF, trouble: `What you gave the planner cannot be read: ${(e as Error).message}` }; } }
  private planner(): object { const p = plannerIn(this.d.configDir, this.d.f.factoryId); return "why" in p ? { can: false, why: p.why } : { can: true, ...modelSaid(readConfig(this.d.configDir), p.model) }; }
  /** What the planner was asked in a person's words, by the number of its step. */
  private async steps(): Promise<Map<number, { kind: "question" | "alternative"; text: string; answer: string | null }>> {
    return withReader(this.d.storeDir, async (r) => new Map((await r.tasks({ kind: "kiln.unit" })).flatMap((t) => {
      const i = t.input as { label?: string; inputs?: unknown[] } | null, w = i?.label === "planner" && typeof i.inputs?.at(-1) === "string" ? wordsOf(i.inputs.at(-1) as string) : null; if (!w) return [];
      const o = t.outcome as { status?: string; result?: { results?: unknown[]; text?: unknown } } | undefined, said = o?.status === "completed" ? o.result?.results?.at(-1) ?? o.result?.text : null; return [[t.id as number, { ...w, answer: typeof said === "string" ? said : null }] as const];
    })));
  }
  /** Drafts of the planner that hold something to decide, and whether KILN's check passed. */
  private async drafts(called: (id: string) => string): Promise<object[]> {
    return withReader(this.d.storeDir, async (r) => (await Promise.all((await r.docs<Draft>("kiln.draft")).map((x) => x.value).filter((x) => x.draftId).map(async (x) => {
      const waiting = x.proposals.filter((p) => p.decision === "pending"); if (waiting.length === 0 && x.checked?.result !== "fail") return null; const read = (s: string | null | undefined): string => { if (s === null || s === undefined) return ""; try { const v = JSON.parse(s) as { short?: unknown }; return typeof v.short === "string" ? v.short : s; } catch { return s; } };
      return { draftId: x.draftId, kind: x.kind === "split" ? "a split of a feature" : x.kind === "work-plan" ? "a plan of the work" : "the roadmap", why: x.choices.map((c) => c.reason), check: x.checked === null ? "not checked yet" : x.checked.result === "pass" ? "checked, no problem found" : "the check found a problem", faults: (x.checked?.faults ?? []).map((f) => upper(f.detail.replace(/^draft \S+ /, "").replace(/'s dependencies/, "Its dependencies"))),
        proposals: await Promise.all(waiting.map(async (p) => { const was = (await r.snapshot<{ content: string | null }>("kiln.draft-target", p.targetRef))?.content, d = digestFromRef(p.proposedRef), now = d ? (await r.snapshot<{ content: string }>("kiln.config-blob", d))?.content : undefined; return { proposalId: p.proposalId, about: called(p.targetRef.replace(/^(?:roadmap-)?row:/, "")), reason: p.reason, was: read(was), now: read(now), past: (was === null || was === undefined ? undefined : sha256Hex(was)) === p.originalDigest ? null : "The feature was changed since this was drafted. Decline it, and ask again.", seen: digestOf(JSON.stringify([was ?? null, now ?? null])) }; })) };
    }))).filter((x) => x !== null));
  }

  async page(): Promise<object> {
    const work = this.work && { ...this.work }; // before the rest: read after it, a page would say that the planner is done and not show what it made
    const store = this.d.storeDir, me = this.d.me(), [rows, versions, begun, lines, proposals, steps, requirements, candidates, dropped] = await Promise.all([rowsInOrder(store), allRoadmapVersions(store).then(oldestFirst), featuresNow(store), featuresOf(store, me), rowProposals(store), this.steps(), this.requirements(), readCandidates(store), droppedRows(store)]);
    const byId = new Map(rows.map((r) => [r.id!, r])), called = (id: string): string => byId.get(id)?.short || lines.find((l) => l.feature === id)?.name || "a feature that is not planned any more", newest = versions.at(-1), { brief, trouble } = this.brief();
    let e: RoadmapEvidence | null = null; try { e = await roadmapEvidence(this.d.pages(), store); } catch (x) { console.error(`note: the evidence of the roadmap could not be read: ${(x as Error).message}`); }
    const planned = rows.filter((r) => r.id && !begun.has(r.id)), place = new Map(planned.map((r, i) => [r.id!, i + 1])), of = new Map(e?.features.map((x) => [x.rowId, x]) ?? []), open = proposals.filter((p) => p.state === "open"), named = new Map(requirements.map((r) => [r.id, r.text]));
    const byProposal = new Map(proposals.map((p) => [p.id, p])), ids = rows.map((r) => r.id ?? "");
    /** Where a new feature would stand among those that are planned, with its neighbours, and what is in its way. */
    const standingOf = (p: RowProposal): { waits: string | null; past: string | null; stands: object } | null => {
      if (p.op !== "add") return null; const s = standsAt(p, ids, (id) => byProposal.get(id)), before = ids.slice(0, s.at).filter((id) => place.has(id)), n = before.length + 1, last = n > planned.length, line = (r: Row): object => ({ name: r.short || r.id, now: place.get(r.id!)!, pinned: !!r.pinned }), first = Math.max(0, n - 3), gone = s.gone[0];
      return { waits: s.waits[0] ?? null, past: gone ? `It needs “${gone.name}”, which ${gone.declined ? "was declined" : "is not planned any more"}. Decline this, or ask the planner again.` : null,
        stands: { n, last, after: n > 1 ? called(before.at(-1)!) : null, behind: s.behind ?? null, needs: (p.needs ?? []).map((r) => r.name), whyHere: p.whyHere ?? null, from: first + 1, before: planned.slice(first, n - 1).map(line), then: planned.slice(n - 1, n + 2).map(line), more: Math.max(0, planned.length - n - 2) } };
    };
    const seen = (p: RowProposal): object => {
      const where = standingOf(p);
      const now = p.rowId ? byId.get(p.rowId) : undefined, past = pastBy(p, now, begun.has(p.rowId ?? "")), c = p.candidate ? candidates.find((x) => x.id === p.candidate) : undefined, from = p.from as { kind: string; by?: string };
      return { id: p.id, op: p.op, name: p.short ?? "", was: p.op === "edit" ? now?.short ?? null : null, rowId: p.rowId ?? null, serves: (p.serves ?? []).map((id) => ({ id, text: named.get(id) ?? null })), servesWas: p.op === "edit" ? now?.serves ?? [] : [], reason: p.reason, from: from.kind === "planner" ? `from the planner${c ? `, out of the candidate “${c.name}”` : ""}` : from.kind === "difference" ? "from a difference between the concepts and the code" : `from the candidate “${c?.name ?? "one that is gone"}”${from.by ? `, by ${whoIs(from.by, me)}` : ""}`, at: p.at, waits: where?.waits ?? null, stands: where?.stands ?? null, past: where?.past ?? (past === null ? null : { gone: "The feature it changes is gone.", begun: "The feature it changes was begun. A proposal cannot change it any more.", pinned: "The feature it changes is pinned. Unpin it first, or decline this.", changed: "The feature was changed since this was proposed. Decline it, and ask again." }[past]) };
    };
    /** Where a planned feature can go, one place at a time. `over`: whom it would pass. */
    const goes = (id: string, way: "up" | "down"): object => { const i = planned.findIndex((r) => r.id === id), not = cannotMove(planned, id, way); return { over: planned[way === "up" ? i - 1 : i + 1]?.id ?? null, not: !not || not.why === "edge" ? null : not.why === "needs" ? `It cannot go above “${not.name}”, because it needs it.` : `It cannot go below “${not.name}”, which needs it.`, can: !not }; };
    const groups = [...new Set(open.flatMap((p) => { const f = p.from as { kind: string; unit?: number }; return f.kind === "planner" && steps.get(f.unit!)?.kind === "alternative" ? [f.unit!] : []; }))], inGroup = (p: RowProposal, unit: number): boolean => (p.from as { unit?: number }).unit === unit;
    return {
      factory: this.d.f.factoryId, version: newest ? { n: versions.length, at: newest.at ?? null, ok: newest.checked?.result === "pass", faults: this.faultsOf(newest, called) } : null,
      gates: lines.filter((l) => l.gateId && /:gate0:/.test(l.gateId)).map((l) => ({ gateId: l.gateId, name: l.name })),
      planned: planned.map((r) => { const x = of.get(r.id!); return { id: r.id, n: place.get(r.id!), name: r.short ?? "", seen: seenOf(r), pinned: !!r.pinned, up: goes(r.id!, "up"), down: goes(r.id!, "down"), neededBy: planned.filter((x) => x.deps?.includes(r.id!)).map((x) => ({ id: x.id, name: x.short || x.id })), needs: (r.deps ?? []).map((id) => ({ id, name: called(id), n: place.get(id) ?? null, merged: lines.find((l) => l.feature === id)?.outcome === "merged" })), serves: (r.serves ?? []).map((id) => ({ id, text: named.get(id) ?? null })), territory: r.territory ?? null, from: x?.from ?? null, why: r.why ?? null, note: r.readinessNote ?? null, readiness: x?.readiness ?? null, evidence: x?.evidence ?? [], assumptions: x?.assumptions ?? [], candidate: x?.candidate ?? null, offers: x?.offers ? { say: x.offers.say, ask: x.offers.ask, candidate: x.offers.candidate ?? null } : null }; }),
      begun: rows.filter((r) => begun.has(r.id ?? "")).map((r) => ({ id: r.id, name: r.short || r.id, now: lines.find((l) => l.feature === r.id)?.now ?? "began" })),
      dropped: dropped.map((r) => ({ id: r.id, name: r.short || r.id, by: whoIs(r.dropped!.by, me), at: r.dropped!.when, why: r.dropped!.why ?? null })),
      proposals: open.filter((p) => !groups.some((u) => inGroup(p, u))).map(seen), alternatives: groups.map((unit, i) => ({ unit, letter: String.fromCharCode(65 + (i % 26)), asked: steps.get(unit)!.text, proposals: open.filter((p) => inGroup(p, unit)).map(seen) })), drafts: await this.drafts(called),
      brief: { ...brief, seen: digestOf(JSON.stringify(brief)), trouble: trouble ?? null }, question: await this.openQuestion(brief, proposals), requirements, planner: this.planner(), work,
      answers: [...steps].filter(([, s]) => s.kind === "question" && s.answer !== null).slice(-5).reverse().map(([unit, s]) => ({ unit, question: s.text, answer: s.answer })),
      note: e?.note ?? null, evidenceMissing: e === null, corrections: e?.corrections ?? [], learned: e?.learned ?? null, versions: versions.length,
    };
  }
  /** The last thing that the planner wants to know, until it was answered or the planner proposed something after it. */
  private async openQuestion(brief: RoadmapBrief, proposals: RowProposal[]): Promise<{ text: string; at: number; seen: string } | null> {
    const turns = (await withReader(this.d.storeDir, (r) => r.docs<RoadmapSessionDocData>("kiln.roadmap-session"))).flatMap((d) => d.value.turns ?? []).filter((t) => t.by === "director"), q = turns.sort((a, b) => a.at - b.at).at(-1); if (!q) return null;
    return brief.constraints.some((c) => c.startsWith(flat(q.text))) || proposals.some((p) => p.from.kind === "planner" && p.at > q.at) ? null : { text: q.text, at: q.at, seen: digestOf(q.text) };
  }

  /** Two versions, or the newest one and what an alternative would make of it. A version is named by its number, the first is 1. */
  async compare(o: { from?: string; to?: string; other?: string }): Promise<object> {
    const store = this.d.storeDir, me = this.d.me(), [rows, versions] = await Promise.all([rowsInOrder(store), allRoadmapVersions(store).then(oldestFirst)]), lines = await featuresOf(store, me);
    const kept = new Map<string, string>(); for (const v of versions) for (const [id, s] of Object.entries(v.said ?? {})) kept.set(id, s.short); const called = (id: string): string => rows.find((r) => r.id === id)?.short || kept.get(id) || lines.find((l) => l.feature === id)?.name || "a feature that is gone";
    const by = (v: RoadmapVersionDocData): string => v.producedBy?.kind === "direct-edit" ? `changed by ${whoIs(v.producedBy.by, me)}` : v.producedBy?.kind === "draft" ? "from a draft of the planner" : "after a proposal was decided", list = versions.map((v, i) => ({ n: i + 1, at: v.at ?? null, by: by(v), ok: v.checked?.result === "pass", faults: this.faultsOf(v, called) }));
    const shape = (v: RoadmapVersionDocData): Shape => ({ ids: v.ordering ?? v.rowIds ?? [], said: v.said, digests: v.rowDigests }); if (versions.length === 0) return { versions: [], from: null, to: null, changes: null };
    if (o.other) {
      const unit = Number(o.other), group = (await rowProposals(store)).filter((p) => p.state === "open" && p.from.kind === "planner" && (p.from as { unit?: number }).unit === unit); if (group.length === 0) throw new Fault(404, "that alternative was decided in the meantime", { stale: true });
      const said: Said = Object.fromEntries(rows.map((r) => [r.id!, saysOf(r)])), ids = rows.map((r) => r.id!); const byId = new Map((await rowProposals(store)).map((p) => [p.id, p])); for (const p of group) { if (p.op === "add") { const s = standsAt(p, ids, (id) => (ids.includes(id) ? { state: "accepted", rowId: id } : byId.get(id))); ids.splice(s.at, 0, p.id); said[p.id] = { short: p.short ?? "", deps: s.needs, pinned: false, serves: p.serves ?? [] }; } else if (p.rowId && said[p.rowId]) said[p.rowId] = { ...said[p.rowId]!, short: p.short ?? "", serves: p.serves ?? [] }; }
      return { versions: list, from: versions.length, to: null, other: unit, changes: changesOf({ ids: rows.map((r) => r.id!), said: Object.fromEntries(rows.map((r) => [r.id!, saysOf(r)])) }, { ids, said }, called) };
    }
    const number = (v: string | undefined, otherwise: number): number => { if (!v) return otherwise; const n = Number(v); if (!Number.isInteger(n) || n < 1 || n > versions.length) throw new Fault(404, "there is no such version"); return n; }, to = number(o.to, versions.length), from = number(o.from, Math.max(1, to - 1));
    return { versions: list, from, to, changes: changesOf(shape(versions[from - 1]!), shape(versions[to - 1]!), called) };
  }

  /** The director answers from the record. A page never sends the words of a question here: it names what it is about. */
  why(o: { feature?: string; since?: string; entry?: string }): Promise<object> {
    const store = this.d.storeDir; if (o.feature) return whyOf(store, o.feature, this.d.me());
    if (o.entry) { const n = Number(o.entry); if (!Number.isSafeInteger(n) || n < 1) throw new Fault(400, "an entry has a number"); return causeOf(store, n); }
    if (o.since) { const now = new Date(), midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(); if (o.since === "version") return allRoadmapVersions(store).then((v) => { const last = oldestFirst(v).at(-1); if (!last) throw new Fault(404, "there is no version yet"); return sinceThen(store, last.at!); }); const from = { today: midnight, yesterday: midnight - DAY, week: midnight - 7 * DAY }[o.since]; if (from === undefined) throw new Fault(400, "say since when"); return sinceThen(store, from); }
    return stateNow(store, this.d.me());
  }
  /** The pages that a finding can stand on, for a person to choose from. */
  async findings(): Promise<object> { return { pages: (await listPages(this.d.pages().bases)).map((p) => ({ ref: `${p.scope}/${p.name}`, title: p.title })).sort((a, b) => (a.title < b.title ? -1 : 1)) }; }

  // ── acts ──
  private refused(r: { status?: string; refused?: string; reason?: string; detail?: string }): Fault {
    const d = r.detail ?? "", needs = /^it needs "([\s\S]*)", which (is only proposed|was declined|is not planned any more): /.exec(d); if (needs) return new Fault(409, `it needs “${needs[1]}”, which ${needs[2]}. ${needs[2] === "is only proposed" ? "Accept that one first" : "Decline this, or ask the planner again"}`, { stale: true }); if (/was (?:accepted|declined) already|is already (?:accepted|rejected)/.test(d)) return new Fault(409, "this was decided in the meantime", { stale: true }); if (/there is no proposal/.test(d)) return new Fault(404, "there is no such proposal");
    if (/order was changed since/.test(d)) return new Fault(409, "the order was changed since you read it. Look at it again", { stale: true });
    if (r.reason === "stale" || /changed since/.test(d)) return new Fault(409, "the feature was changed since this was proposed. Decline it, and ask again", { stale: true }); if (/pinned/.test(d)) return new Fault(409, "the feature it changes is pinned. Unpin it first", { stale: true }); if (/feature already/.test(d)) return new Fault(409, "the feature it changes was begun. A proposal cannot change it any more", { stale: true }); if (/is gone$/.test(d)) return new Fault(409, "the feature it changes is gone", { stale: true });
    if (/begun already|no such planned feature|dropped already|on the roadmap already/.test(d)) return new Fault(409, `${d}. Look at the roadmap again`, { stale: true }); if (/cannot stand|one already$|put it back first/.test(d)) return new Fault(409, d.replace(/"([^"]*)"/g, "“$1”"), { stale: true });
    if (/requirement/i.test(d)) return new Fault(422, lower(d.replace(/\brow\b/g, "feature")), { field: "serves" }); if (r.reason === "store-error") return new Fault(500, "KILN could not write it down, so nothing was done"); if (/no roadmap port/.test(d)) return new Fault(503, "this factory keeps no roadmap"); return new Fault(422, "this cannot be done now: the roadmap has moved on since the page was read", { stale: true });
  }
  private did<T extends object>(r: T): T { const x = r as { status?: string; refused?: string }; if (x.status === "refused" || x.refused !== undefined) throw this.refused(x as never); return r; }
  /** What the check says of the roadmap as it is now. The terminal says it too, and neither takes the change back. */
  private async after(more: object): Promise<object> { const [rows, versions] = [await rowsInOrder(this.d.storeDir), oldestFirst(await allRoadmapVersions(this.d.storeDir))], v = versions.at(-1); return { ...more, version: versions.length, problems: v ? this.faultsOf(v, (id) => rows.find((r) => r.id === id)?.short || "a feature that is not planned any more") : [] }; }
  private list(a: Fields, name: string, most: number, size: number): string[] | undefined { const v = a[name]; if (v === undefined) return undefined; if (!Array.isArray(v) || v.length > most || v.some((x) => typeof x !== "string" || x.length > size)) throw new Fault(400, `${name} is a list of texts`, { field: name }); return [...new Set((v as string[]).map((x) => x.trim()).filter((x) => x !== ""))]; }
  /** What a person says about a feature, checked where they said it. */
  private async patch(a: Fields, id: string, was?: Row): Promise<{ short?: string; deps?: string[]; pinned?: boolean; serves?: string[]; territory?: string[] }> {
    const name = text(a, "name", 300, !was, "say what the feature is"), needs = this.list(a, "needs", 100, 200), serves = this.list(a, "serves", 200, 60), territory = this.list(a, "territory", 200, 400), rows = await rowsInOrder(this.d.storeDir); if (a.name !== undefined && name === undefined) throw new Fault(400, "say what the feature is", { field: "name" }); if (a.pinned !== undefined && typeof a.pinned !== "boolean") throw new Fault(400, "say whether it is pinned", { field: "pinned" });
    if (needs) {
      if (needs.includes(id)) throw new Fault(422, "a feature cannot need itself", { field: "needs" }); const old = new Set(was?.deps ?? []), gone = needs.find((d) => !rows.some((r) => r.id === d) && !old.has(d)); if (gone !== undefined) throw new Fault(422, "one of the features it needs is not planned here", { field: "needs", stale: true });
      const deps = new Map(rows.map((r) => [r.id!, r.deps ?? []])); deps.set(id, needs); const back = (d: string, seen = new Set<string>()): boolean => d === id || (!seen.has(d) && (seen.add(d), (deps.get(d) ?? []).some((x) => back(x, seen)))), round = needs.find((d) => !old.has(d) && back(d)); if (round !== undefined) throw new Fault(422, `${rows.find((r) => r.id === round)?.short || "one of them"} needs this feature itself, so neither could come first`, { field: "needs" });
    }
    if (territory && territory.length === 0 && a.territory !== undefined && was?.territory?.length) throw new Fault(422, "a limit cannot be taken away. For all files, write **", { field: "territory" });
    const same = (x?: string[], y?: string[]): boolean => JSON.stringify(x ?? []) === JSON.stringify(y ?? []), out: { short?: string; deps?: string[]; pinned?: boolean; serves?: string[]; territory?: string[] } = {}, short = name === undefined ? undefined : flat(name);
    if (short !== undefined && short !== was?.short) out.short = short; if (needs && !same(needs, was?.deps)) out.deps = needs; if (serves && !same(serves, was?.serves)) out.serves = serves; if (a.pinned !== undefined && a.pinned !== !!was?.pinned) out.pinned = a.pinned as boolean; if (territory?.length && !same(territory, was?.territory)) out.territory = territory; return out;
  }
  private async mustRow(a: Fields): Promise<Row> { const id = text(a, "id", 200, true)!, r = (await rowsInOrder(this.d.storeDir)).find((x) => x.id === id); if (!r) throw new Fault(404, "there is no such planned feature"); return r; }

  async act(a: Fields): Promise<object> {
    const f = this.d.f, me = this.d.me();
    switch (a.act) {
      case "add": {
        only(a, ["key", "name", "needs", "serves", "pinned", "territory"]); const id = idOf(key(a)); if ((await rowsInOrder(this.d.storeDir)).some((r) => r.id === id)) return this.after({ done: "add", id });
        const p = await this.patch(a, id); this.did(await f.editRoadmapRow(id, p, me)); return this.after({ done: "add", id });
      }
      case "change": {
        only(a, ["id", "seen", "name", "needs", "serves", "pinned", "territory"]); const r = await this.mustRow(a); if (a.seen !== seenOf(r)) throw new Fault(409, "this feature was changed since you read it. Look at it again", { stale: true }); if ((await featuresNow(this.d.storeDir)).has(r.id!)) throw new Fault(409, "this feature was begun in the meantime. Its settings are on its own page", { stale: true });
        const p = await this.patch(a, r.id!, r); if (Object.keys(p).length === 0) return { done: "change", nothing: true, problems: [] }; this.did(await f.editRoadmapRow(r.id!, p, me)); return this.after({ done: "change" });
      }
      case "move": {
        only(a, ["id", "way", "over"]); if (a.way !== "up" && a.way !== "down") throw new Fault(400, "say where it goes: up or down"); const over = text(a, "over", 200, true, "say which feature it passes")!;
        this.did(await f.rowAct({ kind: "move", row: text(a, "id", 200, true)!, way: a.way, over }, me)); return this.after({ done: "move" });
      }
      case "drop": {
        only(a, ["id", "seen", "neededBy", "why"]); const r = await this.mustRow(a), needed = (await rowsInOrder(this.d.storeDir)).filter((x) => x.deps?.includes(r.id!)).map((x) => x.id!), shown = this.list(a, "neededBy", 1000, 200) ?? [];
        if (a.seen !== seenOf(r) || [...needed].sort().join("\n") !== [...shown].sort().join("\n")) throw new Fault(409, "this feature, or what needs it, was changed since you read it. Look at it again", { stale: true });
        const why = text(a, "why", 500, false)?.trim(); this.did(await f.rowAct({ kind: "drop", row: r.id!, ...(why ? { why } : {}) }, me)); return this.after({ done: "drop" });
      }
      case "put-back": {
        only(a, ["id"]); const id = text(a, "id", 200, true)!, r = this.did(await f.rowAct({ kind: "put-back", row: id }, me)) as { others?: string[]; result?: { others?: string[] } }, rows = await rowsInOrder(this.d.storeDir), others = r.result?.others ?? r.others ?? [];
        return this.after({ done: "put-back", needed: others.map((o) => rows.find((x) => x.id === o)?.short || o) });
      }
      case "accept": case "decline": { only(a, ["id"]); const id = text(a, "id", 60, true)!; this.did(await f.decideRowProposal(id, a.act, me)); return this.after({ done: a.act }); }
      case "accept-all": case "decline-all": {
        only(a, ["unit"]); if (!Number.isSafeInteger(a.unit)) throw new Fault(400, "say which alternative"); const mine = (await rowProposals(this.d.storeDir)).filter((p) => p.state === "open" && p.from.kind === "planner" && (p.from as { unit?: number }).unit === a.unit); if (mine.length === 0) throw new Fault(409, "that alternative was decided in the meantime", { stale: true });
        const how = a.act === "accept-all" ? "accept" as const : "decline" as const; let n = 0; const left: string[] = [];
        for (const p of mine) { try { this.did(await f.decideRowProposal(p.id, how, me)); n++; } catch (e) { if (!(e instanceof Fault)) throw e; left.push(`${p.short}: ${e.message}`); } } return this.after({ done: a.act, count: n, left });
      }
      case "draft": {
        only(a, ["draftId", "proposalId", "decision", "key", "seen"]); const draftId = text(a, "draftId", 100, true)!, proposalId = text(a, "proposalId", 140, true)!; if (a.decision !== "accept" && a.decision !== "decline") throw new Fault(400, "say whether you accept or decline it");
        const shown = ((await this.drafts((id) => id)) as { draftId: string; proposals: { proposalId: string; seen: string }[] }[]).find((x) => x.draftId === draftId)?.proposals.find((p) => p.proposalId === proposalId); if (!shown) throw new Fault(409, "this was decided in the meantime", { stale: true }); if (shown.seen !== a.seen) throw new Fault(409, "it was changed since you read it. Look at it again", { stale: true });
        this.did(await f.decideProposal(key(a), draftId, proposalId, a.decision === "accept" ? "accepted" : "rejected", me)); if (a.decision === "accept") this.did(await f.produceRoadmapVersionAfterProposal(proposalId)); return this.after({ done: a.decision });
      }
      case "flag": case "settle": {
        only(a, a.act === "flag" ? ["id", "page", "because"] : ["id", "because"]); const because = text(a, "because", 500, true, a.act === "flag" ? "say what the finding speaks against" : "say why it does not hold")!, id = text(a, "id", 200, true)!, go = (c: Parameters<Factory["correction"]>[0], by: string) => f.correction(c, by);
        try { return a.act === "flag" ? { done: "flag", ...(await flagRow(this.d.pages(), go, { row: id, page: text(a, "page", 300, true, "choose the page with the finding")!, because }, me)) } : { done: "settle", ...(await settleCorrection(go, id, because, me)) }; }
        catch (e) { if (!(e instanceof CandidateError)) throw e; const m = e.message.split(/\. (?=[A-Z])/)[0]!; throw new Fault(422, lower(m.replace(/\brow\b/g, "feature")), /page/.test(m) ? { field: "page" } : {}); }
      }
      case "inputs": {
        only(a, ["seen", ...LISTS, "appetite", "ownRows"]); const { brief, trouble } = this.brief(); if (trouble) throw new Fault(422, "the file with your inputs cannot be read, and KILN does not write over it"); if (a.seen !== digestOf(JSON.stringify(brief))) throw new Fault(409, "your inputs were changed since you read them. Look at them again", { stale: true });
        const next: RoadmapBrief = { ...brief }; for (const k of LISTS) { const v = this.list(a, k, 200, 2000); if (v) next[k] = v; } if (a.appetite !== undefined) next.appetite = text(a, "appetite", 2000, false)?.trim() ?? ""; const own = this.list(a, "ownRows", 200, 300); if (own) next.ownRows = own.map((short) => brief.ownRows.find((r) => r.short === short) ?? { short });
        return this.write(next, "inputs");
      }
      case "answer": {
        only(a, ["seen", "text"]); const said = flat(text(a, "text", 2000, true, "write an answer first")!), { brief, trouble } = this.brief(); if (trouble) throw new Fault(422, "the file with your inputs cannot be read, and KILN does not write over it"); const q = await this.openQuestion(brief, await rowProposals(this.d.storeDir)); if (!q || q.seen !== a.seen) throw new Fault(409, "the planner asks something else now, or nothing", { stale: true });
        return this.write({ ...brief, constraints: [...brief.constraints, `${flat(q.text)} ${said}`] }, "answer");
      }
      case "plan": case "alternative": case "ask": return this.ask(a);
      default: throw new Fault(400, "KILN does not know this act");
    }
  }
  private write(b: RoadmapBrief, done: string): object { const r = writeRoadmapBrief(this.d.configDir, b); if (!r.ok) throw new Fault(422, "KILN could not write it: it does not have the form that the file needs"); return { done }; }

  /** The three things that a model is asked for here. Said first, then begun, and its answer comes to the page when it is there. */
  private async ask(a: Fields): Promise<object> {
    const what: Asking = a.act === "plan" ? "changes" : a.act === "ask" ? "question" : "alternative"; only(a, what === "changes" ? ["key"] : ["key", "text"]); const k = key(a), words = what === "changes" ? undefined : flat(text(a, "text", 2000, true, what === "question" ? "write a question first" : "say what should be different")!);
    const p = plannerIn(this.d.configDir, this.d.f.factoryId); if ("why" in p) throw new Fault(422, p.why); const c = readConfig(this.d.configDir), m = modelSaid(c, p.model), tier = (c.tiers as Record<string, string | undefined>).planner ?? "strongest", budget = (c.factories.get(this.d.f.factoryId)?.budget as { factory_usd?: number } | undefined)?.factory_usd, { brief, trouble } = this.brief(); if (trouble) throw new Fault(422, "the file with your inputs cannot be read. Repair it first");
    if (this.work?.state === "working") throw new Fault(409, "the planner is at work on something else. Ask when it is done");
    const says = [what === "changes" ? "It reads the planned features, the candidates, the approved concepts and what you gave it, and may look into the files of this factory. It proposes changes, or it asks you something." : what === "alternative" ? "It reads the planned features, the candidates, the approved concepts and what you gave it, and may look into the files of this factory. What it proposes stands beside the roadmap and replaces nothing." : "It reads the question, the planned features and what you gave it, and may look into the files of this factory. Its answer decides nothing.", ...(words ? [`You ask: ${words}`] : []), ...(what === "question" ? [] : ["If its answer cannot be used, KILN asks it once more. That costs again."]), ...(m.left ? [budget ? `This factory may spend $${budget.toFixed(2)} in all.` : "This factory has no limit of its own on what it spends."] : [])];
    return twice(a, { title: what === "changes" ? "Ask the planner for changes?" : what === "alternative" ? "Ask the planner for an alternative?" : "Ask a model?", says, model: m }, [what, words ?? null, m, tier, budget ?? null, brief], async () => {
      const f = this.d.f, me = this.d.me(), at = this.d.repoPath; if (this.work?.state === "working") throw new Fault(409, "the planner is at work on something else. Ask when it is done");
      const work: Work = { what, ...(words ? { text: words } : {}), since: Date.now(), state: "working" }; this.work = work;
      const go = what === "changes" ? f.shapeRoadmap(k, p.model, at, tier, SESSION) : what === "alternative" ? f.alternativeRoadmap(SESSION, words!, me, p.model, at, tier) : f.askRoadmap(SESSION, isSupportedTemplate(words!) ? `${words}?` : words!, {}, me, p.model, at);
      void go.then((r) => { const x = r as { status?: string; refused?: string; detail?: string; kind?: string; proposals?: unknown[] }; if (x.refused !== undefined || x.status === "refused") { work.state = "failed"; work.say = this.failedAs(x.detail ?? ""); return; } work.state = "done"; work.say = x.kind === "question" ? "The planner asks you something first." : x.proposals ? `The planner proposes ${x.proposals.length} ${x.proposals.length === 1 ? "change" : "changes"}.` : what === "question" ? "The answer is there." : "The planner made a draft."; },
        (e: unknown) => { console.error(`note: the planner did not finish: ${(e as Error).message}`); work.state = "failed"; work.say = "The planner did not finish. Nothing was changed. What went wrong is in the terminal."; });
      return { done: a.act };
    });
  }
  private failedAs(d: string): string {
    if (/was not the JSON/.test(d)) return "The planner’s answer could not be read as changes. Nothing was taken from it. Ask again."; const q = /asked a question instead of proposing something: ([\s\S]+)/.exec(d); if (q) return `The planner asks something instead: ${q[1]}`;
    return d ? `${upper(d.replace(/"?\bserves\b"?/g, "“serves”").replace(/\brows?\b/g, "feature"))}.`.replace(/\.\.$/, ".") : "The planner could not do it. Nothing was changed.";
  }

  routes(): Route[] {
    return [look("/roadmap", () => this.page()), look("/roadmap/compare", (r) => this.compare({ from: query(r, "from"), to: query(r, "to"), other: query(r, "other") })), look("/roadmap/why", async (r) => this.why({ feature: query(r, "feature"), since: query(r, "since"), entry: query(r, "entry") })), look("/roadmap/pages", () => this.findings()), act("/roadmap/act", (a) => this.act(a))];
  }
}
