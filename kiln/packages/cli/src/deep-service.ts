// r67 T025 (FR-001 to FR-009, FR-013, FR-020 to FR-023, FR-029, FR-030; R7, R8): what a person can do with a deep research, once: the terminal calls it, and so does the Bench screen. The private store
// is shared with the running factory, which does the work. Completing writes at most two pages: one of the workshop, and one of the factory with what it means there.
import { createHash } from "node:crypto";
import { basename } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { withReader } from "#durable/record/tools.ts";
import type { BenchAbout, BenchPort, PromotionInfo } from "#durable/types.ts";
import type { Snapshot } from "#durable/concept/documents.ts";
import { briefOf, DeepError, LENGTHS, missingIn, type Brief, type BriefPage, type Length } from "#bench/deep/brief.ts";
import { correctKind, factsOf, kindsOn, notReadOf, searchesOf, sourcesOf } from "#bench/deep/facts.ts";
import { nextFor } from "#bench/deep/driver.ts";
import { changes, kindOfPart, renderMeaning, renderPage } from "#bench/deep/page.ts";
import { addPlan, readPlan, reckoned, sectionsOf, unserved, webOf, type DeepPlan, type PlanDeps } from "#bench/deep/plan.ts";
import type { Comment, Deep, DeepRecords, Kept, Version } from "#bench/deep/records.ts";
import * as review from "#bench/deep/review.ts";
import type { Desk } from "#bench/desk.ts";
import { researchEvent } from "#bench/events.ts";
import { sourceInfo } from "#bench/search.ts";
import { readVaultFile } from "#knowledge/vault.ts";
import { mayWriteKnowledge, sayRight } from "#record/config/knowledge-rights.ts";
import { readConfig } from "#record/config/read.ts";
import { findSecretLike } from "#record/config/secrets.ts";
import { researchPolicy, SEARCHES_PER_MONTH, webPolicyFor } from "#record/config/research-policy.ts";
import { deepModel } from "./bench-port.ts";
import { factoryPages, proposed } from "./deep-pages.ts";
import type { IngestAs } from "./promotion-tiers.ts";

export interface DeepHost {
  desk: Desk; about: BenchAbout; storeDir: string; port: Pick<BenchPort, "start" | "cancel" | "status" | "moveOn">;
  ingest: IngestAs; revert(unit: string, by: string, tier: "factory" | "workshop"): Promise<{ refused?: string; detail?: string; commit?: string }>;
}
/** The page or the plan is not the one that was shown. `now`: what it is. */
export class DeepChanged extends DeepError { readonly now: object; constructor(message: string, now: object) { super(message); this.now = now; } }
export interface BriefGiven { scope?: string; questions?: string[]; length?: string; audience?: string; sources?: string[]; addresses?: string[]; notes?: string[]; /** Its name. "": none. */ concept?: string; /** Whether it is for this factory. */ factory?: boolean; /** Names of its pages that may be read. */ pages?: string[] }
export interface Completing { digest: string; name: string; text: string; meaning: string | null; /** Words of the factory that people without it would read. */ names: { word: string; part: string }[]; /** Another page has this name. */ taken: boolean; restricted: boolean; may: { workshop: true | string; factory: true | string } }
const sha256 = (s: string): string => createHash("sha256").update(s).digest("hex");
const MOST_NAME = 80;
export const nameFrom = (title: string): string => title.normalize("NFKD").replace(/\p{M}+/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, MOST_NAME).replace(/^-+|-+$/g, "") || "research";
const NAME = /^[a-z0-9][a-z0-9-]{0,79}$/;
/** Names that say nothing about anybody's factory. */
const COMMON = new Set(["default", "factory", "main", "app", "repo", "product", "project"]);
const PART_WORDS: Record<string, string> = { chapter: "a chapter", insights: "a key insight", answers: "an answer", summary: "the summary", disagree: "where sources disagree", "not-found": "what was not found" };

export class DeepService {
  readonly h: DeepHost; readonly deep: DeepRecords;
  constructor(h: DeepHost) { this.h = h; this.deep = h.desk.store.deep; }
  readonly #read: Snapshot = (name, key) => withReader(this.h.storeDir, (r) => r.snapshot(name, key)) as never;
  #event(r: Pick<Deep, "id" | "factoryId">, e: Parameters<typeof researchEvent>[3]): void { researchEvent(this.h.desk.workshopLog, r, this.h.desk.owner, e); }
  must(id: string): Deep {
    const r = this.deep.must(id);
    if (r.factoryId !== this.h.about.factoryId) throw new DeepError(`${id} is a research of the factory "${r.factoryId}", and this one is "${this.h.about.factoryId}"`);
    return r;
  }
  planDeps(): PlanDeps {
    const c = readConfig(this.h.about.configDir), research = researchPolicy(c);
    return { records: this.deep, model: deepModel(c, this.h.about.factoryId), web: webPolicyFor(c, this.h.about.factoryId, "researcher"), research, hasKey: this.h.about.searchKey === true };
  }
  /** The factory looks what is next. It does so by itself as well, so a failure here loses nothing. */
  async #go(): Promise<void> { await this.h.port.moveOn?.(); }
  async #halt(id: string): Promise<void> { for (const s of this.deep.steps(id)) if (s.state === "running") await this.h.port.cancel(s.sessionId); }

  /** Searches of this month, over everything on this machine. Null: no search is set. */
  month(): { used: number; most: number; at: string } | null { const s = researchPolicy(readConfig(this.h.about.configDir)).search; return s ? { used: this.h.desk.store.searchesThisMonth(), most: s.perMonth ?? SEARCHES_PER_MONTH, at: sourceInfo(s).name } : null; }

  // ── the brief ──
  /** What a brief can begin with: the lengths with what they may take, the pages of the factory, and what is missing. */
  async offer(concept?: string): Promise<{ lengths: { length: Length; pages: number; sources: number; mostUsd: number; likelyUsd?: number; minutes?: number }[]; factory: string; pages: BriefPage[]; concepts: BriefPage[]; model: { model: string; locality: string; at: string } | { why: string }; without: string | null; begins?: BriefPage }> {
    const all = await factoryPages(this.h.about.vaults.factory, this.#read), open = all.filter((p) => !p.restricted), page = (p: (typeof all)[number]): BriefPage => ({ id: p.id, title: p.title, version: p.version, read: false });
    let d: PlanDeps | undefined, model: { model: string; locality: string; at: string } | { why: string };
    try { d = this.planDeps(); model = { model: d.model.model, locality: d.model.locality, at: d.model.locality === "local" ? "this machine" : (d.model.at ?? "another machine") }; } catch (e) { if ((e as Error).name !== "ModelUnavailableError") throw e; model = { why: (e as Error).message }; }
    const lengths = (Object.keys(LENGTHS) as Length[]).map((length) => {
      const s = LENGTHS[length], took = this.deep.all().filter((r) => r.length === length && r.model === d?.model.model).flatMap((r) => this.deep.note<{ minutes: number }>(r.id, "around", "took") ?? []).map((t) => t.minutes).toSorted((a, b) => a - b);
      const usd = d && reckoned(d.model.locality === "local" ? { input: 0, output: 0 } : d.model.price, s.sections, s.sources, true, 0);
      return { length, pages: s.pages, sources: s.sources, mostUsd: s.usd, ...(usd === undefined ? {} : { likelyUsd: Math.min(usd, s.usd) }), ...(took.length > 0 ? { minutes: Math.max(1, Math.round(took[Math.floor((took.length - 1) / 2)]!)) } : {}) };
    });
    const from = concept ? all.find((p) => p.id === concept) : undefined;
    if (concept && !from) throw new DeepError(`there is no approved concept "${concept.slice(0, 60)}"`);
    return { lengths, factory: this.h.about.factoryId, pages: proposed(all, concept), concepts: open.map(page), model, without: d ? webOf(d, briefOf({ scope: "x" })).without : null, ...(from ? { begins: { ...page(from), read: true } } : {}) };
  }
  /** What a screen or the terminal gave, with the pages as the factory has them now. What is not given stays as it was. */
  async #brief(g: BriefGiven, was?: Brief): Promise<Brief> {
    const { factoryId, vaults } = this.h.about, needs = g.concept || g.factory || g.pages, all = needs ? await factoryPages(vaults.factory, this.#read) : [], concept = g.concept === undefined ? undefined : g.concept === "" ? null : all.find((p) => p.id === g.concept);
    if (g.concept && !concept) throw new DeepError(`there is no approved concept "${g.concept.slice(0, 60)}"`);
    const factory = g.factory === undefined ? (was ? was.factory : factoryId) : g.factory ? factoryId : null, start = concept === undefined ? was?.concept : concept && { id: concept.id, title: concept.title, version: concept.version, read: true };
    const known = all.length > 0 ? all : await factoryPages(vaults.factory, this.#read), shut = (g.pages ?? []).find((id) => known.find((p) => p.id === id)?.restricted), odd = (g.pages ?? []).find((id) => !known.some((p) => p.id === id));
    if (shut) throw new DeepError(`"${shut}" is restricted: a research does not read it`); if (odd) throw new DeepError(`this factory has no approved page "${odd.slice(0, 60)}"`);
    const offered = proposed(known, start?.id), more = known.filter((p) => g.pages?.includes(p.id) && !offered.some((x) => x.id === p.id)).map(({ id, title, version }) => ({ id, title, version, read: true }));
    const pages = !factory ? [] : g.pages ? [...offered.map((p) => ({ ...p, read: g.pages!.includes(p.id) })), ...more] : (was?.factory ? was.pages : offered);
    for (const n of g.notes ?? []) if (!this.h.desk.store.note(n)) throw new DeepError(`there is no note ${n.slice(0, 40)}`);
    const given = Object.fromEntries((["scope", "questions", "length", "audience", "sources", "addresses", "notes"] as const).flatMap((k) => (g[k] === undefined ? [] : [[k, g[k]]])));
    return briefOf({ ...was, ...given, concept: start ?? null, factory, pages });
  }
  async start(g: BriefGiven): Promise<Deep> { const b = await this.#brief(g); return this.deep.add({ factoryId: this.h.about.factoryId, brief: b, limitUsd: LENGTHS[b.length].usd }); }
  /** `go`: KILN reads it and asks. */
  async brief(id: string, g: BriefGiven, go = false): Promise<Deep> {
    const r = this.must(id), was = this.deep.brief(id), b = await this.#brief(g, was);
    if (JSON.stringify(b) !== JSON.stringify(was)) { this.deep.setBrief(id, b); await this.#halt(id); this.deep.set(id, { limitUsd: LENGTHS[b.length].usd }); } // a step for other words is of no use
    if (go) {
      this.planDeps(); // says at once when no model is set
      const first = this.deep.must(id).state === "brief" && !this.deep.note(id, "told", "started");
      review.start(this.deep, id);
      if (first) { this.#event(r, { type: "research.started", data: { length: b.length } }); this.deep.put(id, "told", "started", true); }
      await this.#go();
    }
    return this.deep.must(id);
  }
  async answer(id: string, n: number, how: "take" | "skip" | "enough" | { say: string }): Promise<Deep> {
    const r = this.must(id);
    if (r.state !== "asking") throw new DeepError("KILN has no question now");
    if (how === "enough") this.deep.skipRest(id);
    else if (!this.deep.answer(id, n, how === "take" ? "suggested" : how === "skip" ? "skipped" : "person", typeof how === "object" ? how.say : undefined)) throw new DeepError(`question ${n} is decided already`);
    await this.#go(); return this.deep.must(id);
  }

  // ── the plan ──
  changePlan(id: string, sections: unknown, title?: string): Deep {
    const r = this.must(id), p = this.deep.plan(id);
    if (r.state !== "plan" || !p) throw new DeepError("there is no plan that could be changed now");
    const brief = this.deep.brief(id), was = readPlan(p), next = sectionsOf(sections, brief, "person");
    if (!next) throw new DeepError("a plan has at least one section, and each has a title");
    if ([title ?? "", ...next.flatMap((s) => [s.title, s.looksInto])].some((t) => findSecretLike(t))) throw new DeepError("it holds what looks like a password or a key: take it out before anything is sent");
    const said = (s: DeepPlan["sections"][number]): string => JSON.stringify([s.title, s.looksInto, s.questions, s.sources]), had = new Map(was.sections.map((s) => [said(s), s.by]));
    addPlan(this.planDeps(), id, title ?? was.title, next.map((s) => ({ ...s, by: had.get(said(s)) ?? "person" })));
    return this.deep.must(id);
  }
  async planAgain(id: string, wish: string): Promise<Deep> { this.must(id); review.planAgain(this.deep, id, wish); await this.#go(); return this.deep.must(id); }
  /** FR-009: exactly the plan that was shown, with what holds now. */
  async approve(id: string, digest: string): Promise<Deep> {
    const r = this.must(id), row = this.deep.plan(id);
    if (!row) throw new DeepError(`${id} has no plan yet`);
    if (!row.approvedAt) {
      const was = readPlan(row), again = `${JSON.stringify({ ...was, likely: null })}`; let fresh = row;
      const d = this.planDeps(), { web, without } = webOf(d, this.deep.brief(id));
      if (JSON.stringify([was.web, was.without, was.model, was.locality, was.at]) !== JSON.stringify([web, without, d.model.model, d.model.locality, d.model.locality === "local" ? "this machine" : (d.model.at ?? d.model.model)])) fresh = addPlan(d, id, was.title, was.sections, row.asked ?? undefined); // a key, a rule or the model is another one than when it was made
      if (fresh !== row && `${JSON.stringify({ ...readPlan(fresh), likely: null })}` !== again) throw new DeepChanged("the plan is another one now, because a setting changed. Nothing was started: read it again", { plan: this.#plan(id) });
    }
    const said = this.deep.approve(id, digest);
    if (said === "changed") throw new DeepChanged("the plan is another one now. Nothing was started: read it again", { plan: this.#plan(id) });
    if (said === "approved") { const p = readPlan(this.deep.plan(id)!); this.#event(r, { type: "research.plan-approved", data: { sections: p.sections.length, searches: p.limits.searches, sources: p.limits.sources, mostUsd: p.limits.usd, model: p.model, locality: p.locality } }); }
    await this.#go(); return this.deep.must(id);
  }

  // ── while it runs ──
  async stop(id: string): Promise<Deep> {
    const r = this.must(id), after = review.stop(this.deep, id);
    if (after.state === "stopped" && r.state !== "stopped") { this.#event(r, { type: "research.stopped", data: { why: "person" } }); this.deep.put(id, "told", "stopped", true); }
    await this.#halt(id); await this.#go(); return after;
  }
  async goOn(id: string, mostUsd?: number): Promise<Deep> {
    const r = this.must(id); review.goOn(this.deep, id, mostUsd); this.deep.forgetNote(id, "told", "tried");
    this.#event(r, { type: "research.went-on", data: { mostUsd: this.deep.must(id).limitUsd } }); await this.#go(); return this.deep.must(id);
  }
  async writeNow(id: string): Promise<Deep> { const r = this.must(id); review.writeNow(this.deep, id); this.#event(r, { type: "research.went-on", data: { mostUsd: r.limitUsd } }); await this.#go(); return this.deep.must(id); }
  async drop(id: string): Promise<void> {
    const r = this.must(id);
    if (r.state === "completed") throw new DeepError(`${id} is completed: take it back first`);
    if (this.deep.note(id, "complete", "now")) throw new DeepError("it was being completed when KILN ended: complete it, or take it back, before you drop it");
    await this.#halt(id); this.deep.drop(id); this.#event(r, { type: "research.dropped", data: {} }); await this.#go();
  }

  // ── the review ──
  comment(id: string, c: { part: string; words?: string; text: string }): Comment { this.must(id); return review.comment(this.deep, id, c); }
  uncomment(id: string, n: number): void { this.must(id); if (!this.deep.takeComment(id, n)) throw new DeepError(`there is no open comment ${n}`); }
  edit(id: string, e: { part: string; text: string; digest: string }): Version { this.must(id); return review.edit(this.deep, id, e, actorFor(this.h.desk.owner)); }
  async revise(id: string): Promise<Deep> {
    const r = this.must(id), parts = new Set(this.deep.comments(id, "open").map((c) => c.part)).size, version = this.deep.version(id)?.n ?? 0;
    review.revise(this.deep, id); this.#event(r, { type: "research.revised", data: { version, parts } }); await this.#go(); return this.deep.must(id);
  }
  backTo(id: string, n: number): Version { this.must(id); return review.backTo(this.deep, id, n, actorFor(this.h.desk.owner)); }
  async meaningAgain(id: string): Promise<Deep> { this.must(id); review.meaningAgain(this.deep, id); await this.#go(); return this.deep.must(id); }
  source(id: string, n: number, kind: string): void {
    const r = this.must(id);
    if (kind !== "industrial" && kind !== "academic") throw new DeepError("a source is industrial or academic"); if (r.state === "completed") throw new DeepError("it is completed: take it back first");
    correctKind(this.h.desk.store, id, n, kind);
  }

  // ── completing (R8) ──
  async completing(id: string, wanted?: string): Promise<Completing> {
    const r = this.must(id), v = this.deep.version(id), { about, desk } = this.h;
    if (r.state !== "review" || !v) throw new DeepError(r.state === "completed" ? `${id} is completed` : `${id} has no page that could be completed now`);
    const now = this.deep.note<Now>(id, "complete", "now"), f = factsOf(desk.store, id), name = wanted?.trim() || now?.name || nameFrom(f.title);
    if (!NAME.test(name)) throw new DeepError("the name of a page has small letters, digits and dashes, and at most 80 characters");
    const page = renderPage(v.parts, f), points = renderMeaning(v.parts, f, { factory: about.factoryId, page: `research/${name}` }), brief = this.deep.brief(id);
    const text = `---\nresearch: ${JSON.stringify(id)}\nreaders: ${JSON.stringify(brief.audience.replace(/\s+/g, " "))}\n---\n${page}`;
    const meaning = points && `---\nresearch-for: ${JSON.stringify(`research/${name}`)}\n---\n${points}`;
    const may = (scope: "workshop" | "factory"): true | string => { const x = mayWriteKnowledge(about.configDir, scope, actorFor(desk.owner)); return x.may ? true : sayRight(x); };
    const rights = { workshop: may("workshop"), factory: may("factory") }, names = await this.#names(v, `${f.title}\n${brief.audience}`, brief.questions, f.method.open);
    const there = (await readVaultFile(about.vaults.workshop, `pages/research/${name}.md`)) ?? (meaning && rights.factory === true ? await readVaultFile(about.vaults.factory, `pages/research/${name}-for-this-factory.md`) : undefined);
    return { digest: sha256(JSON.stringify([v.digest, name, r.restricted, text, meaning, rights])), name, text, meaning, names, taken: there !== undefined && now?.name !== name, restricted: r.restricted, may: rights };
  }
  /** R7, FR-016d: names that only people of this factory know. */
  async #names(v: Version, head: string, questions: string[], open: string[]): Promise<Completing["names"]> {
    const { about } = this.h, titles = (await factoryPages(about.vaults.factory, this.#read)).map((p) => p.title).filter((t) => /\s/.test(t.trim()));
    const words = [...new Set([about.factoryId, basename(about.repoPath), ...titles])].filter((w) => w.length > 2 && !COMMON.has(w.toLowerCase()));
    const texts = [{ part: "the title or the readers", text: head }, { part: "a question", text: questions.join("\n") }, { part: "how it was researched", text: open.join("\n") }, ...v.parts.filter((p) => kindOfPart(p.id) !== "meaning").map((p) => ({ part: PART_WORDS[kindOfPart(p.id)] ?? p.id, text: `${p.text}\n${p.why ?? ""}` }))];
    return words.flatMap((word) => { const at = new RegExp(`(?<![\\p{L}\\p{N}_])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}_])`, "iu"), hit = texts.find((t) => at.test(t.text)); return hit ? [{ word, part: hit.part }] : []; });
  }
  /** One name for each addition, so that asking again after a kill finds what is there. */
  #promotion(r: Deep, times: number, tier: "factory" | "workshop", page: string): PromotionInfo & { source: string } {
    const id = `p-${sha256(`${r.id}|${r.createdAt}|${times}|${tier}`).slice(0, 10)}`, notes = this.deep.brief(r.id).notes.length > 0;
    return { id, source: `bench/${id}`, origins: tier === "factory" ? ["factory-produced", "research step"] : ["external", ...(notes ? ["human research"] : []), "research step"], promotedFrom: [`deep research ${r.id}`], asWritten: true, page, ...(r.restricted ? { restricted: true } : {}) };
  }
  async complete(id: string, digest: string, wanted?: string): Promise<Kept> {
    const r = this.must(id), { deep } = this, by = actorFor(this.h.desk.owner);
    if (r.state === "completed" && r.kept) return r.kept;
    const c = await this.completing(id, wanted), v = deep.version(id)!;
    if (digest.length < 8 || !c.digest.startsWith(digest)) throw new DeepChanged("the page would be another one now: read it again", { completing: c });
    if (c.may.workshop !== true) throw new DeepError(c.may.workshop);
    if (c.taken) throw new DeepError(`there is a page "${c.name}" already: choose another name`);
    let now = deep.note<Now>(id, "complete", "now"), times = deep.note<number>(id, "complete", "times") ?? 0;
    if (now && now.digest !== c.digest) { await this.#undo(r, times); deep.put(id, "complete", "times", ++times); now = undefined; } // a kill came between, and the page was changed since
    if (!now) deep.put(id, "complete", "now", { name: c.name, digest: c.digest } satisfies Now);
    const add = async (tier: "factory" | "workshop", page: string, text: string): Promise<{ page: string; source: string }> => {
      const { source, ...p } = this.#promotion(r, times, tier, page), out = await this.h.ingest(source, text, "", by, tier, p);
      if (out.refused) throw new DeepError(out.detail ?? out.refused);
      return { page: page.replace(/^pages\/|\.md$/g, ""), source: unitOf(source) };
    };
    const first = await add("workshop", `pages/research/${c.name}.md`, c.text), second = c.meaning && c.may.factory === true ? await add("factory", `pages/research/${c.name}-for-this-factory.md`, c.meaning) : undefined;
    const kept: Kept = { ...first, version: v.n, at: Date.now(), ...(second ? { meaning: second } : {}) }, f = factsOf(this.h.desk.store, id), kinds = kindsOn(v.parts, f), took = deep.note<{ minutes: number }>(id, "around", "took")?.minutes ?? 0;
    deep.together(() => { deep.set(id, { kept }); deep.forgetNote(id, "complete", "now"); deep.move(id, "completed"); });
    this.#event(r, { type: "research.completed", data: { page: c.name, industrial: kinds.industrial, academic: kinds.academic, findings: f.findings.filter((x) => !x.dropped).length, dropped: f.method.dropped, searches: f.method.searches, minutes: took, usd: deep.spent(id) } });
    return kept;
  }
  /** Both additions go, the workshop's first. One that is not there is no fault. */
  async #undo(r: Deep, times: number): Promise<void> {
    const alone = !r.kept?.meaning && !mayWriteKnowledge(this.h.about.configDir, "factory", actorFor(this.h.desk.owner)).may; // then there never was a page of the factory
    for (const tier of alone ? (["workshop"] as const) : (["workshop", "factory"] as const)) {
      const out = await this.h.revert(unitOf(this.#promotion(r, times, tier, "").source), actorFor(this.h.desk.owner), tier);
      if (out.refused && !/no vault commit is known|taken back already|nothing of this ingest is left/.test(out.detail ?? "")) throw new DeepError(out.detail ?? out.refused);
    }
  }
  async takeBack(id: string): Promise<Deep> {
    const r = this.must(id), { deep } = this, half = deep.note(id, "complete", "now") !== undefined;
    if (r.state !== "completed" && !half) throw new DeepError(`${id} is not in the knowledge base`);
    const may = mayWriteKnowledge(this.h.about.configDir, "workshop", actorFor(this.h.desk.owner)); if (!may.may) throw new DeepError(sayRight(may));
    const times = deep.note<number>(id, "complete", "times") ?? 0;
    await this.#undo(r, times);
    return deep.together(() => { deep.put(id, "complete", "times", times + 1); deep.forgetNote(id, "complete", "now"); deep.set(id, { kept: null }); return deep.move(id, "review"); });
  }

  // ── reading ──
  #plan(id: string): (DeepPlan & { n: number; digest: string; approvedAt: number | null; unserved: number[] }) | null { const p = this.deep.plan(id); if (!p) return null; const c = readPlan(p); return { ...c, n: p.n, digest: p.digest, approvedAt: p.approvedAt, unserved: unserved(this.deep.brief(id), c.sections) }; }
  list(): { id: string; title: string; state: Deep["state"]; why: string | null; says: string | null; length: Length; sections: [number, number] | null; usd: number; createdAt: number; endedAt: number | null; page: string | null; waits: boolean }[] {
    return this.deep.all(this.h.about.factoryId).map((r) => {
      const p = this.deep.approved(r.id), n = p ? readPlan(p).sections.length : 0;
      return { id: r.id, title: r.title ?? (this.deep.brief(r.id).scope.split("\n")[0]!.slice(0, 120) || "A brief without a scope"), state: r.state, why: r.why, says: r.says, length: r.length, sections: p ? [n - review.openSections(this.deep, r.id).length, n] : null, usd: this.deep.spent(r.id), createdAt: r.createdAt, endedAt: r.endedAt, page: r.kept?.page ?? null, waits: r.state !== "brief" && "wait" in nextFor(this.deep, r) && r.state !== "completed" };
    });
  }
  /** Pages of the factory that are newer than what the part about it was written from. */
  async newer(id: string): Promise<{ id: string; title: string; was: number; now: number }[]> {
    const rests = (this.deep.version(id)?.parts ?? []).flatMap((p) => (p.rests ? [p.rests] : []));
    if (rests.length === 0) return [];
    const all = await factoryPages(this.h.about.vaults.factory, this.#read), brief = this.deep.brief(id), read = [...(brief.concept ? [brief.concept] : []), ...brief.pages];
    return [...new Map(rests.flatMap((x) => { const from = read.find((p) => p.id === x.page || p.title === x.title), p = all.find((y) => y.id === from?.id); return p && p.version > x.version ? [[p.id, { id: p.id, title: p.title, was: x.version, now: p.version }] as const] : []; })).values()];
  }
  progress(id: string): object {
    const { store } = this.h.desk, { deep } = this, plan = deep.approved(id), sources = sourcesOf(store, id), found = deep.findings(id), step = deep.steps(id).find((s) => s.state === "running"), limited = deep.note(id, "limit", "reached") !== undefined;
    const doing = step && deep.notes(id, step.name).filter((n) => n.name.startsWith("asked/")).at(-1)?.content as string | undefined, reads = /^source\/(\d+)$/.exec(doing ?? "")?.[1];
    const sections = plan ? readPlan(plan).sections.map((s, i) => {
      const n = i + 1, state = deep.step(id, `section/${n}`)?.state, mine = found.filter((f) => f.section === n);
      return { n, title: s.title, state: state === "running" ? "now" : state === "done" ? "done" : state === "closed" || limited ? "open" : "waits", sources: new Set(mine.map((f) => f.source)).size, findings: mine.filter((f) => !f.dropped).length, dropped: mine.filter((f) => f.dropped).length };
    }) : [];
    return { sections, step: step?.name ?? null, reads: reads ? (sources.find((s) => s.n === Number(reads)) ?? { title: `source ${reads}`, address: null }) : null, sources, notRead: notReadOf(store, id), searches: searchesOf(store, id) };
  }
  changes(id: string, from?: number): { from: number; to: number; changes: ReturnType<typeof changes> } | null {
    const v = this.deep.version(id), before = v && this.deep.version(id, from ?? v.n - 1);
    return v && before ? { from: before.n, to: v.n, changes: changes(before.parts, v.parts) } : null;
  }
  view(id: string): Omit<Deep, "kept"> & { brief: Brief; missing: string[]; questions: ReturnType<DeepRecords["questions"]>; plan: ReturnType<DeepService["planOf"]>; spent: number; open: number[]; limited: boolean; page: string | null; meaning: string | null } {
    const { kept, ...r } = this.must(id), brief = this.deep.brief(id);
    return { ...r, brief, missing: missingIn(brief), questions: this.deep.questions(id), plan: this.#plan(id), spent: this.deep.spent(id), open: review.openSections(this.deep, id), limited: this.deep.note(id, "limit", "reached") !== undefined, page: kept?.page ?? null, meaning: kept?.meaning?.page ?? null };
  }
  planOf(id: string): (DeepPlan & { n: number; digest: string; approvedAt: number | null; unserved: number[] }) | null { return this.#plan(id); }
}
interface Now { name: string; digest: string }
/** As `runIngest` names the unit of a source that is kept as it is. */
const unitOf = (source: string): string => `kept-${source.replaceAll("/", "-")}`;
