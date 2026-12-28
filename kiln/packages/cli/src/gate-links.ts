// r35 T044 (FR-065): work at the bench that is meant for a gate. The link is private, as the work is. A brief shows pages only: what somebody made of linked work, at the moment the brief is read. It reads the bench of the person whose
// factory runs, so a link is never written into the record. What one could look into first follows from pages, open questions and findings, by rules. No model is asked, and nothing starts.
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import { withReader } from "#durable/record/tools.ts";
import { standing, type Correction } from "#durable/roadmap/corrections.ts";
import type { RoadmapRowDocData } from "#durable/types.ts";
import type { WalkDoc } from "#durable/walk/doc.ts";
import { readCandidates } from "#director/roadmap/candidates.ts";
import { describePageLabels, readFront, readPageLabels } from "#record/config/page-labels.ts";
import type { Desk } from "#bench/desk.ts";
import { gateLink, linkable, type Linked } from "#bench/links.ts";
import { listPages, pageNamed, type Entry } from "#knowledge/find.ts";
import { sayFlag } from "#knowledge/flags.ts";
import { linksIn, pageParts } from "#knowledge/page-parts.ts";
import { CandidateError, firstWords, pagesFrom } from "./candidate-service.ts";
import { judges, type KnowledgeCtx } from "./knowledge-service.ts";

export interface FeatureGates { id: string; name: string; gates: { key: string; name: string }[] }
/** The features that still have gates before them, with the flow each one follows. The Roadmap gate is none of theirs. */
export async function gatesAhead(store: string): Promise<FeatureGates[]> {
  const { rows, walks } = await withReader(store, async (r) => ({ rows: (await r.docs<RoadmapRowDocData>("kiln.roadmap-row")).map((d) => d.value).filter((x) => !x.dropped), walks: new Map((await r.docs<WalkDoc>("kiln.walk")).map((d) => [d.key, d.value])) }));
  const ids = new Set([...walks.keys(), ...rows.flatMap((r) => r.id ?? [])]);
  return [...ids].filter((id) => !["done", "failed", "left-lane"].includes(walks.get(id)?.status ?? "")).map((id) => ({
    id, name: rows.find((r) => r.id === id)?.short ?? id, gates: (walks.get(id)?.pinnedFlow ?? flowOf(CURRENT_FLOW)).gates.filter((g) => g.key !== "gate0").map((g) => ({ key: g.key, name: g.name })),
  }));
}
/** `<feature>:<gate>`: the feature by its id or its name, the gate by its key or its name. */
export async function mustGate(store: string, given: string): Promise<{ feature: string; featureName: string; gate: string; gateName: string }> {
  const at = given.lastIndexOf(":"), [feature, gate] = at < 1 ? [given, ""] : [given.slice(0, at).trim(), given.slice(at + 1).trim()], same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
  if (gate === "") throw new CandidateError("name the feature and its gate, such as exports:2-architecture");
  if (same(gate, "gate0") || same(gate, "roadmap")) throw new CandidateError("the Roadmap gate shows what speaks for each feature: link this to a candidate");
  const all = await gatesAhead(store), found = all.filter((f) => f.id === feature).concat(all.filter((f) => f.id !== feature && same(f.name, feature)));
  if (found.length === 0) throw new CandidateError(`no feature "${feature}" has a gate before it`);
  if (found.length > 1 && found[0]!.id !== feature) throw new CandidateError(`several features are named "${feature}": ${found.map((f) => f.id).join(", ")}`);
  const f = found[0]!, g = f.gates.find((x) => x.key === gate) ?? f.gates.find((x) => same(x.name, gate));
  if (!g) throw new CandidateError(`"${f.name}" has no gate "${gate}". It has ${f.gates.map((x) => x.key).join(", ")}`);
  return { feature: f.id, featureName: f.name, gate: g.key, gateName: g.name };
}
export async function linkToGate(desk: Desk, store: string, factoryId: string, id: string, given: string, off = false): Promise<{ what: Linked; id: string; to: string; feature: string; gate: string; /** What the brief shows of it already. */ pages: string[] }> {
  const l = linkable(desk.store, id);
  if (l.factoryId !== null && l.factoryId !== factoryId) throw new CandidateError(`${id} is about factory "${l.factoryId}", and this one is "${factoryId}"`);
  if (off) { // the feature may be over by now: what was linked can always be taken off
    const at = given.lastIndexOf(":"), exact = gateLink(given.slice(0, at), given.slice(at + 1)), mine = desk.store.links.all().filter((x) => x.id === l.id && x.factoryId === factoryId), g = mine.some((x) => x.to === exact) ? null : await mustGate(store, given), to = g ? gateLink(g.feature, g.gate) : exact, link = mine.find((x) => x.to === to);
    if (!link) throw new CandidateError(`${id} is not linked to that gate`);
    desk.store.links.drop(link.key);
    return { what: l.what, id: l.id, to, feature: g?.featureName ?? given.slice(0, at), gate: g?.gateName ?? given.slice(at + 1), pages: [] };
  }
  const g = await mustGate(store, given), to = gateLink(g.feature, g.gate);
  desk.store.links.add({ what: l.what, id: l.id, to, factoryId });
  return { what: l.what, id: l.id, to, feature: g.featureName, gate: g.gateName, pages: l.note ? pagesFrom(desk, l.note) : [] };
}
/** The pages that were made of what is linked to a gate. What is still private is left out, and not even counted. */
export function pagesFor(desk: Desk, factoryId: string, feature: string, gateKey: string): string[] {
  return [...new Set(desk.store.links.all(gateLink(feature, gateKey)).filter((l) => l.factoryId === factoryId).flatMap((l) => { try { const { note } = linkable(desk.store, l.id); return note ? pagesFrom(desk, note) : []; } catch { return []; /* the note was deleted */ } }))];
}

export interface GatePage { ref: string; title: string; labels: string; says: string; flags: string[] }
export interface LookInto { /** What it is, in words. */ why: string; text: string; ref?: string; /** The question, for a page. */ ask: string }
export interface ForGate { linked: GatePage[]; look: LookInto[]; note: string }
export const LOOK_NOTE = "Suggestions. Nothing starts by itself.";
const MOST_OF_A_KIND = 3;
const split = (ref: string): [string, string] => { const i = ref.indexOf("/"); return [ref.slice(0, i), ref.slice(i + 1)]; };
const codeOf = (e: Entry): Set<string> => { const c = readFront(e.text).data.code; return new Set((Array.isArray(c) ? c.flat(3) : [c]).filter((x): x is string => typeof x === "string").map((x) => x.replace(/@[0-9a-f]+$/i, ""))); };
const lastOf = (name: string): string => name.split("/").at(-1)!.toLowerCase();
/** The points under "What stays open" or "Open questions". */
function openIn(e: Entry): string[] {
  const out: string[] = []; let inside = false;
  for (const p of pageParts(e.text)) { if (p.kind === "heading") inside = /^(?:what stays open|open questions)$/i.test(p.text.trim()); else if (inside && p.kind === "item") out.push(p.text.replace(/\s+/g, " ").trim()); }
  return out.filter(Boolean);
}
/** Null: there is nothing to show and nothing to suggest. */
export async function forGate(k: KnowledgeCtx, store: string, feature: string, linked: string[], findings: string[]): Promise<ForGate | null> {
  const [{ rows, corrections }, candidates, all] = await Promise.all([
    withReader(store, async (r) => ({ rows: (await r.docs<RoadmapRowDocData>("kiln.roadmap-row")).map((d) => d.value), corrections: (await r.docs<Correction>("kiln.roadmap-correction")).map((d) => d.value) })), readCandidates(store), listPages(k.bases)]);
  const row = rows.find((r) => r.id === feature), at = (refs: readonly string[]): Entry[] => refs.flatMap((ref) => pageNamed(all, ...split(ref)) ?? []), mine = at(linked), known = [...new Set([...mine, ...at(candidates.find((c) => c.id === row?.candidate)?.evidence.map((e) => e.ref) ?? [])])];
  const of = mine.length > 0 ? await judges(k) : null;
  const pages = await Promise.all(mine.map(async (e): Promise<GatePage> => ({ ref: `${e.scope}/${e.name}`, title: e.title, labels: describePageLabels(readPageLabels(e.text)), says: firstWords(e.text) || e.title, flags: (await of!(e)).filter((f) => f.state !== "no" && f.flag !== "orphaned") /* housekeeping of the knowledge base is nothing for a gate */.map(sayFlag) })));
  const code = new Set(known.flatMap((e) => [...codeOf(e)])), named = new Set(known.flatMap((e) => linksIn(pageParts(e.text)).map(lastOf))), names = new Set(known.map((e) => lastOf(e.name)));
  const near = known.length === 0 ? [] : all.filter((e) => !known.includes(e) && e.kind !== "concept").flatMap((e): LookInto[] => {
    const why = [...codeOf(e)].some((c) => code.has(c)) ? "a page that speaks about the same code" : named.has(lastOf(e.name)) ? "a page these link to" : linksIn(pageParts(e.text)).some((l) => names.has(lastOf(l))) ? "a page that links to these" : null;
    return why ? [{ why, text: e.title, ref: `${e.scope}/${e.name}`, ask: `What does "${e.title}" mean for "${row?.short ?? feature}"?` }] : [];
  });
  const open = known.flatMap((e) => openIn(e).map((text): LookInto => ({ why: `open in "${e.title}"`, text, ref: `${e.scope}/${e.name}`, ask: text })));
  const against = standing(corrections, rows).filter((c) => c.row === feature).map((c): LookInto => ({ why: "a finding that speaks against this feature", text: c.why, ref: c.ref, ask: c.why }));
  const judged = findings.map((text): LookInto => ({ why: "found by the judge", text, ask: text })), look = [judged, against, open, near].flatMap((x) => x.slice(0, MOST_OF_A_KIND));
  return pages.length + look.length === 0 ? null : { linked: pages, look, note: LOOK_NOTE };
}
