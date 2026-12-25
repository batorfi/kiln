// r35 T029, T030: what a person can do with the candidates of a factory, once: for the terminal, and for the Bench screen after it. Reading needs no running factory, a change does.
import { answerIn, MOST, readiness, similarTo, whyNot, workDone, type Assumption, type Candidate, type CandidateCommand, type CandidateFrom, type Readiness, type SpikeAnswer, type Standing } from "#contracts/candidate.ts";
import { Refuse } from "#durable/commands.ts";
import type { CandidateResult, CommandOutcome } from "#durable/types.ts";
import { candidateDigest, readCandidates, saidLine } from "#director/roadmap/candidates.ts";
import { describePageLabels, readPageLabels } from "#record/config/page-labels.ts";
import type { Desk } from "#bench/desk.ts";
import { linkable, sendWork, type Linked } from "#bench/links.ts";
import { checkNotes, promotionsOf } from "#bench/promote.ts";
import { listPages, pageNamed, type Entry } from "#knowledge/find.ts";
import { sayFlag, type Flag } from "#knowledge/flags.ts";
import { NO_EVIDENCE, refOfShared, sharedAt, type Shared } from "./shared-results.ts";
import { judges, SCOPES, type KnowledgeCtx } from "./knowledge-service.ts";

export class CandidateError extends Error { override name = "CandidateError"; readonly stale: boolean; constructor(message: string, stale = false) { super(message); this.stale = stale; } }
/** The words as the factory will keep them, or why it will not. */
export const asKept = (what: string, text: unknown, most: number): string => { try { return saidLine(what, text, most); } catch (e) { throw e instanceof Refuse ? new CandidateError(e.refusal.detail ?? e.message) : e; } };

export interface EvidenceView { ref: string; /** Of the page; its name when it is gone. */ title: string; says: string; labels: string; /** It is what a spike found. */ spike?: true; answer?: SpikeAnswer; by: string; at: number; /** Why it does not count now. */ why?: string; flags: string[] }
export interface CandidateView extends Omit<Candidate, "assumptions" | "evidence" | "work" | "version" | "others"> {
  /** Of what is shown here: a change carries it. */ digest: string; readiness: Readiness; assumptions: (Assumption & { proven: boolean })[]; evidence: EvidenceView[]; work: ReturnType<typeof workDone>; suggests?: string;
}
const split = (ref: string): [string, string] => { const i = ref.indexOf("/"); return [ref.slice(0, i), ref.slice(i + 1)]; };
/** The pages are read once for all of them, and judged as everywhere else in KILN. */
export async function viewsOf(k: KnowledgeCtx, candidates: readonly Candidate[]): Promise<CandidateView[]> {
  const refs = [...new Set(candidates.flatMap((c) => c.evidence.map((e) => e.ref)))], known = new Map<string, { entry: Pick<Entry, "title" | "text">; flags: Flag[] }>(), gone = new Map<string, string>(), isShared = (ref: string): boolean => ref.startsWith("shared/");
  if (refs.some(isShared)) { const told = k.shared?.() ?? []; for (const ref of refs.filter(isShared)) { const x = sharedAt(told, ref); if ("gone" in x) gone.set(ref, x.gone); else known.set(ref, { entry: x.result, flags: [] }); } }
  if (!refs.every(isShared)) {
    const all = await listPages(k.bases), of = await judges(k);
    for (const ref of refs.filter((r) => !isShared(r))) { const entry = pageNamed(all, ...split(ref)); if (entry) known.set(ref, { entry, flags: await of(entry) }); }
  }
  return candidates.map((c): CandidateView => {
    const stands = new Map<string, Standing>(), state = (flags: Flag[], name: string): "no" | "yes" | "unknown" => flags.find((f) => f.flag === name)?.state ?? "no";
    for (const e of c.evidence) {
      const p = known.get(e.ref), labels = p ? readPageLabels(p.entry.text) : null, answer = (p && answerIn(p.entry.text)) ?? e.answer;
      stands.set(e.ref, { ref: e.ref, found: p !== undefined, ...(gone.has(e.ref) ? { gone: gone.get(e.ref)! } : {}), origins: labels?.origins ?? [], maturity: labels?.maturity ?? null, drifted: p ? state(p.flags, "drifted") : "no", contradicted: p ? state(p.flags, "contradicted") : "no", ...(answer ? { answer } : {}) });
    }
    const r = readiness(c.assumptions, [...stands.values()]), { version: _v, others: _o, work, ...rest } = c;
    return {
      ...rest, digest: candidateDigest(c), readiness: r, work: workDone(work), assumptions: c.assumptions.map((a) => ({ ...a, proven: !r.unproven.includes(a.text) })),
      evidence: c.evidence.map((e): EvidenceView => { const p = known.get(e.ref), s = stands.get(e.ref)!, why = whyNot(s); return { ref: e.ref, title: p?.entry.title ?? split(e.ref)[1].replace(/@\d+$/, ""), says: e.says, labels: p ? describePageLabels(readPageLabels(p.entry.text)) : "", ...(s.answer !== undefined || s.origins.includes("spike-measured") ? { spike: true as const } : {}), ...(s.answer ? { answer: s.answer } : {}), by: e.by, at: e.at, ...(why ? { why } : {}), flags: (p?.flags ?? []).filter((f) => f.flag !== "orphaned").map(sayFlag) }; }),
      ...(c.state === "open" && [...stands.values()].some((s) => s.answer === "no" && whyNot(s) === null) ? { suggests: "A spike answered no. If that settles it, close the candidate and say why." } : {}),
    };
  });
}
export const candidatesOf = readCandidates;
export async function mustCandidate(store: string, id: string): Promise<Candidate> { const c = (await readCandidates(store)).find((x) => x.id === id); if (!c) throw new CandidateError(`there is no candidate "${id}"`); return c; }

export type Act = (c: CandidateCommand, by: string) => Promise<CommandOutcome<CandidateResult> | { refused: string; detail?: string } | { status: "refused"; reason: string; detail?: string }>;
/** One change through the running factory. Fails with its reason. */
export async function change(act: Act, c: CandidateCommand, by: string): Promise<CandidateResult> {
  const r = await act(c, by);
  if ("refused" in r) throw new CandidateError(r.detail ?? r.refused);
  if (r.status === "refused") throw new CandidateError(r.detail ?? r.reason, r.reason === "stale");
  return (r as { result: CandidateResult }).result;
}
/** What a candidate would be after a change, so that it can be looked at before it is made. */
export function afterwards(c: Candidate, change: Extract<CandidateCommand, { kind: "evidence" | "edit" }>, by: string): Candidate {
  if (change.kind === "evidence") {
    const there = c.evidence.some((e) => e.ref === change.ref);
    return { ...c, evidence: there ? c.evidence : [...c.evidence, { ref: change.ref, says: change.says, ...(change.answer ? { answer: change.answer } : {}), by, at: Date.now() }], assumptions: c.assumptions.map((s) => (change.proves.includes(s.text) ? { ...s, proof: change.ref } : s)) };
  }
  const without = change.without ?? [], unproven = change.unproven ?? [], kept = change.assumptions ?? c.assumptions.map((s) => s.text);
  return { ...c, name: change.name ?? c.name, sentence: change.sentence ?? c.sentence, evidence: c.evidence.filter((e) => !without.includes(e.ref)), assumptions: kept.map((t) => { const s = c.assumptions.find((y) => y.text === t); return s?.proof && !unproven.includes(t) && !without.includes(s.proof) ? { ...s } : { text: t }; }) };
}
/** The page and what it would add. One that is there already can still prove an assumption, but does not say something else. */
export function evidenceOf(c: Candidate, seen: string, page: { ref: string; says: string; answer?: SpikeAnswer }, o: { says?: string; proves: string[] }): Extract<CandidateCommand, { kind: "evidence" }> {
  const there = c.evidence.find((e) => e.ref === page.ref);
  if (there && (o.proves.length === 0 || o.says !== undefined)) throw new CandidateError(`${page.ref} is evidence of ${c.id} already. It can still prove an assumption`);
  return { kind: "evidence", id: c.id, seen, ref: page.ref, says: there ? there.says : asKept("what it says", o.says ?? page.says, MOST.says), ...(page.answer ? { answer: page.answer } : {}), proves: o.proves };
}
/** The totals of linked work that the factory does not have yet. What it will never take is not offered again. */
export const tellWork = (desk: Pick<Desk, "store" | "owner">, factoryId: string, act: Act): Promise<number> => sendWork(desk.store, factoryId, async (id, key, work) => {
  const r = await act({ kind: "work", id, key, work }, desk.owner);
  if ("refused" in r) return false;
  if (r.status === "refused") { if (r.reason === "invalid-move") return false; throw new Error(r.detail ?? r.reason); }
  return true;
});

export interface Proposal { command: Extract<CandidateCommand, { kind: "propose" }>; /** As everybody would see it. */ seen: Candidate; /** What of the person's own it came from. Others never learn which. */ link?: { what: Linked; id: string }; /** Others that may mean the same. */ like: Candidate[] }
/** FR-041: exactly what others would see. Nothing is written. */
export async function prepare(desk: Desk, store: string, factoryId: string, id: string, o: { name?: string; sentence?: string; assumptions?: string[]; from?: string; /** r54: the item of the Feed that it comes from. */ fed?: string }): Promise<Proposal> {
  const assumptions = (o.assumptions ?? []).map((t) => asKept("an assumption", t, MOST.assumption));
  if (new Set(assumptions).size > MOST.assumptions) throw new CandidateError(`a candidate has up to ${MOST.assumptions} assumptions`);
  let from: CandidateFrom = "person", link: Proposal["link"];
  if (o.fed !== undefined) { from = "feed"; link = { what: "feed", id: o.fed }; }
  else if (o.from !== undefined) {
    const l = linkable(desk.store, o.from);
    if (l.factoryId !== null && l.factoryId !== factoryId) throw new CandidateError(`${o.from} is about factory "${l.factoryId}", and this one is "${factoryId}"`);
    if (l.note) checkNotes([desk.notebook.read(l.note).note], "made a candidate", "factory");
    from = l.what === "session" ? "research" : l.what as "note" | "spike"; link = { what: l.what, id: l.id };
  }
  const seenAs = (made: Extract<CandidateCommand, { kind: "propose" }>): Candidate => ({ ...made, assumptions: made.assumptions.map((text) => ({ text })), evidence: [], by: desk.owner, at: Date.now(), state: "open", others: false, version: 1, work: {} });
  const command = { kind: "propose" as const, id, name: asKept("the name", o.name, MOST.name), sentence: asKept("the sentence", o.sentence, MOST.sentence), assumptions: [...new Set(assumptions)], from };
  return { command, seen: seenAs(command), ...(link ? { link } : {}), like: similarTo(command, (await readCandidates(store)).filter((c) => c.state !== "merged")) };
}
export async function propose(desk: Desk, factoryId: string, act: Act, p: Proposal): Promise<CandidateResult> {
  const link = p.link && desk.store.links.add({ ...p.link, to: p.command.id, factoryId }); // first: it is private, and a link to nothing does no harm
  let made: CandidateResult;
  try { made = await change(act, p.command, desk.owner); } catch (e) { if (link && e instanceof CandidateError) desk.store.links.drop(link.key); throw e; }
  await tellWork(desk, factoryId, act).catch(() => { /* the running factory asks for it again */ });
  return made;
}
/** FR-045: this work counts into the totals of the candidate, once it has ended. */
export async function linkTo(desk: Desk, store: string, factoryId: string, act: Act, id: string, candidate: string): Promise<{ what: Linked; id: string; counted: boolean }> {
  const l = linkable(desk.store, id), c = await mustCandidate(store, candidate);
  if (l.factoryId !== null && l.factoryId !== factoryId) throw new CandidateError(`${id} is about factory "${l.factoryId}", and this one is "${factoryId}"`);
  const link = desk.store.links.add({ what: l.what, id: l.id, to: c.state === "merged" && c.into ? c.into : c.id, factoryId });
  await tellWork(desk, factoryId, act);
  return { what: l.what, id: l.id, counted: desk.store.links.all().find((x) => x.key === link.key)!.sent !== null };
}

/** The first words of a page, for the line that says what it found. Its author changes it or confirms it. */
export function firstWords(text: string): string {
  const body = text.replace(/\r\n/g, "\n").replace(/^---\n[\s\S]*?\n---\n/, ""), para = body.split(/\n{2,}/).map((p) => p.trim()).find((p) => p !== "" && !/^(?:#|\||```|~~~|>|<|!\[)/.test(p)) ?? "";
  const plain = para.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a: string, b?: string) => b ?? a).replace(/\s*\[(?:M\d+|c-[0-9a-f]{10}|n-[0-9a-f]+)\]/g, "").replace(/[*`_]{1,3}(?=\S)|(?<=\S)[*`_]{1,3}/g, "").replace(/\s+/g, " ").trim();
  return plain.length <= MOST.says ? plain : `${plain.slice(0, MOST.says - 1).replace(/\s+\S*$/, "")}…`;
}
/** The pages that were made from a note, as `factory/<page>`. */
export const pagesFrom = (desk: Desk, note: string): string[] => [...new Set(promotionsOf(desk.store, note).flatMap((p) => p.pages.map((page) => `${p.tier}/${page.replace(/^(?:pages|knowledge)\//, "").replace(/\.md$/, "")}`)))];
/** `n-1`, `ann--n-1`, with or without its version. */
export function sharedResult(all: readonly Shared[], given: string): Shared {
  const [name, version] = given.split("@"), found = all.filter((x) => `${x.member}--${x.id}` === name || x.id === name);
  if (found.length === 0) throw new CandidateError(`there is no shared result "${name}" here. A newer one comes with the next look at the team space: kiln team shared --look`);
  if (found.length > 1) throw new CandidateError(`more than one member shared "${name}": ${found.map((x) => `${x.member}--${x.id}`).join(", ")}`);
  if (version !== undefined && Number(version) !== found[0]!.version) throw new CandidateError(`${found[0]!.member} has shared another version of it since: look at it again`);
  return found[0]!;
}
/** FR-042: a page that others can read. What is still private is named with the way to promote it. */
export async function evidencePage(desk: Desk, k: KnowledgeCtx, given: string): Promise<{ ref: string; title: string; labels: string; says: string; answer?: SpikeAnswer }> {
  let ref = given.replace(/\.md$/i, "").replace(/^\[\[|\]\]$/g, "");
  if (/^(?:n|s|sp|c|p)-[0-9a-f]{10}$/.test(ref)) {
    if (/^[cp]-/.test(ref)) throw new CandidateError(`${ref} is ${ref.startsWith("c-") ? "a command of a spike" : "a promotion"}. Evidence is a page: name the page`);
    const { what, note } = linkable(desk.store, ref);
    if (!note) throw new CandidateError(what === "spike" ? `${ref} has no report yet: conclude it first, with "kiln spike conclude ${ref}", and promote the report` : `${ref} has no result yet`);
    const pages = pagesFrom(desk, note);
    if (pages.length === 0) throw new CandidateError(`${ref} is private, so it is no evidence yet. Make it knowledge first: kiln note promote ${note} --to factory --store <dir>, or share it with the team: kiln team share ${note}`);
    if (pages.length > 1) throw new CandidateError(`${ref} is in several pages. Name one: ${pages.join(", ")}`);
    ref = pages[0]!;
  }
  if (ref.startsWith("shared/")) {
    const x = sharedResult(k.shared?.() ?? [], ref.slice(7));
    if (x.kind === "item") throw new CandidateError(`${ref} cannot stand there: ${NO_EVIDENCE}`);
    const answer = answerIn(x.text);
    return { ref: refOfShared(x), title: x.title, labels: describePageLabels(readPageLabels(x.text)), says: firstWords(x.text) || x.title, ...(answer ? { answer } : {}) };
  }
  const all = await listPages(k.bases), scoped = (SCOPES as readonly string[]).includes(split(ref)[0]), entry = scoped ? pageNamed(all, ...split(ref)) : pageNamed(all, "factory", ref.replace(/^pages\//, ""));
  if (!entry) throw new CandidateError(`there is no page "${ref}" in this factory's knowledge, the workshop's or the team's. Find it with "kiln wiki search"`);
  const answer = answerIn(entry.text);
  return { ref: `${entry.scope}/${entry.name}`, title: entry.title, labels: describePageLabels(readPageLabels(entry.text)), says: firstWords(entry.text) || entry.title, ...(answer ? { answer } : {}) };
}
