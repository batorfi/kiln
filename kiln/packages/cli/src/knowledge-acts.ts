// r56 (FR-060 to FR-077, research R7): what a person does to the knowledge base from a screen, through the running factory: the same acts as `kiln wiki`. What takes a model's time is started and answers at once; what became of it is read from the record.
import { createHash, randomUUID } from "node:crypto";
import { actorFor } from "#contracts/events/grammar.ts";
import type { Factory } from "#durable/factory.ts";
import { collect, fromReader, readRecord } from "#durable/record/read.ts";
import { withReader } from "#durable/record/tools.ts";
import type { RelatedCommand, WikiLearningDocData } from "#durable/types.ts";
import { documentFault } from "#knowledge/document.ts";
import { changedElsewhere, pageSource, savePage, type NotSaved, type Saved } from "#knowledge/edit-page.ts";
import { listPages, pageNamed, type Scope } from "#knowledge/find.ts";
import { markRestricted } from "#knowledge/labels.ts";
import { pageIsRestricted } from "#knowledge/lint.ts";
import { isLooking } from "#knowledge/related/after-adding.ts";
import type { Decided } from "#knowledge/related/decide.ts";
import type { LookNow } from "#knowledge/related/look.ts";
import { linksToTake } from "#knowledge/related/take.ts";
import { planTakeBack, type TakenBack } from "#knowledge/take-back.ts";
import { readVaultFile, waitsToWrite } from "#knowledge/vault.ts";
import { git } from "#scan/git.ts";
import { isMarkedRestricted } from "#record/config/restricted.ts";
import { sayRight } from "#record/config/knowledge-rights.ts";
import type { ModelChoice } from "#bench/promote.ts";
import { feedDocument } from "./feed-document.ts";
import { looksNow, ofAddition, requestsIn, turnedDown, waiting, type Looks, type OfAddition, type RelationLine } from "./related-service.ts";
import { mayWrite, openFindings, partsOf, type FindingLine, type KnowledgeCtx, type ShownPart } from "./knowledge-service.ts";

type Own = "factory" | "workshop";
/** `status` is what a browser is told; the terminal says the words. */
export class ActError extends Error {
  override name = "ActError";
  readonly status: 400 | 403 | 404 | 409 | 413 | 422; readonly more: Record<string, unknown>;
  constructor(status: ActError["status"], why: string, more: Record<string, unknown> = {}) { super(why); this.status = status; this.more = more; }
}
const FAULTS = { name: 400, empty: 400, "not-text": 400, "too-large": 413, secret: 422 } as const;
const NOT_SAVED = { "not-here": 403, "not-found": 404, taken: 409, changed: 409, "too-large": 413, secret: 422, refused: 400 } as const;
export interface Ingest { in: Own; name: string; text: string; focus?: string; restricted?: boolean }
export interface IngestPlan { id: string; name: string; scope: Own; model: string; where: ModelChoice["locality"]; signs: number; restricted: boolean; /** Nothing would be sent: it may not leave this machine, and the model is not on it. It can be kept as a page. */ stays: boolean; /** Confirms exactly this: the text, the place and the model. */ digest: string }
export interface Work { id: string; what: "ingest" | "lint" | "learning"; scope: Own; name: string; by: string; model: string | null; where: string | null; state: "waiting" | "running" | "done" | "failed"; at: number; pages: string[]; found?: number; reason?: string; reverted?: true; unit?: string; /** r64: what belongs with its pages. */ related?: OfAddition; /** What its model and the one that links cost. */ usd?: number }
interface Mine extends Work { over: boolean }
export interface ActDeps {
  f: Factory; store: string; hostDir: string; vaults: Record<Own, string>;
  ctx(): KnowledgeCtx;
  /** Throws when none is configured. */
  modelOf(role: "keeper" | "wiki-lint"): ModelChoice;
  /** r64: the model of the role `page-linker`. Null: none is set. */
  linker?(): string | null;
}
const own = (s: string): Own => { if (s !== "factory" && s !== "workshop") throw new ActError(s === "team" ? 403 : 400, s === "team" ? changedElsewhere("team", "")! : `there is no knowledge base "${s.slice(0, 40)}"`); return s; };
const idOf = (scope: Own, name: string): string => `${scope}:${name}`;
const words = (e: unknown): string => (e instanceof Error ? e.message : String(e)).split("\n")[0].slice(0, 300);

export class KnowledgeActs {
  readonly #d: ActDeps; readonly #mine = new Map<string, Mine>();
  constructor(d: ActDeps) { this.#d = d; }

  #may(scope: Own, by: string): void { const r = mayWrite(this.#d.ctx(), scope, by); if (!r.may) throw new ActError(403, sayRight(r), { who: r.who }); }
  #model(role: "keeper" | "wiki-lint"): ModelChoice { try { return this.#d.modelOf(role); } catch (e) { throw new ActError(409, words(e)); } }
  /** Started, and not waited for. What it comes to is in the record; what it failed with, before anything was recorded, only here. */
  #begin(w: Mine, run: () => Promise<unknown>): Work {
    this.#mine.set(w.id, w);
    void run().then((r) => {
      const o = r as { refused?: string; detail?: string; pagesWritten?: string[]; findings?: number; unit?: string; status?: string };
      if (o.refused !== undefined || o.status === "refused-restricted") { w.state = "failed"; w.reason = o.detail ?? "it rests on a restricted page, and stays in this factory"; } else { w.state = "done"; w.pages = o.pagesWritten ?? []; if (o.findings !== undefined) w.found = o.findings; if (o.unit) w.unit = o.unit; }
    }, (e) => { w.state = "failed"; w.reason = words(e); }).finally(() => { w.over = true; });
    return this.#shown(w);
  }
  #shown(w: Mine): Work { const { over: _over, ...rest } = w; return { ...rest, pages: [...w.pages] }; }

  /** FR-061: what would be sent, and to which model. Nothing is written. */
  async plan(o: Ingest, by: string): Promise<IngestPlan> {
    const scope = own(o.in); this.#may(scope, by);
    if (o.name.includes("/")) throw new ActError(400, "the name of a document has no folders in it");
    const fault = documentFault(o.name, o.text);
    if (fault) throw new ActError(FAULTS[fault.code], fault.detail, fault.line ? { line: fault.line } : {});
    const text = textOf(o), restricted = isMarkedRestricted(text), keeper = this.#model("keeper"), there = await readVaultFile(this.#d.vaults[scope], `raw/${o.name}.md`), before = (await this.work()).find((w) => w.id === idOf(scope, o.name));
    if (before && (before.state === "running" || before.state === "waiting")) throw new ActError(409, `"${o.name}" is being read already`);
    if (there !== undefined && (there !== text || before?.state !== "failed")) throw new ActError(409, `there is a source "${o.name}" already, and a source is never rewritten: choose another name`);
    return { id: idOf(scope, o.name), name: o.name, scope, model: keeper.model, where: keeper.locality, signs: o.text.length, restricted, stays: restricted && keeper.locality !== "local", digest: createHash("sha256").update(JSON.stringify([scope, o.name, text, o.focus ?? "", keeper.model, keeper.locality])).digest("hex").slice(0, 16) };
  }
  async ingest(o: Ingest, digest: string, by: string): Promise<Work> {
    const p = await this.plan(o, by);
    if (p.digest !== digest) throw new ActError(409, "this is not what was confirmed: the text or the model is another one now", { plan: p });
    if (p.stays) throw new ActError(409, `it is marked restricted, and ${p.model} does not run on this machine: nothing was sent. It can be kept as a page, word for word`, { plan: p });
    return this.#read(p.scope, p.name, textOf(o), o.focus, actorFor(by), p);
  }
  #read(scope: Own, name: string, text: string, focus: string | undefined, by: string, m: { model: string | null; where: string | null }): Work {
    const id = idOf(scope, name), run = scope === "workshop" ? this.#d.f.wikiWorkshopIngest : this.#d.f.wikiIngest;
    return this.#begin({ id, what: "ingest", scope, name, by, model: m.model, where: m.where, state: "running", at: Date.now(), pages: [], over: false }, () => run(name, text, focus, by));
  }
  /** FR-064: no model may read it, and the person wants it in the knowledge base all the same. */
  async keep(o: Ingest, by: string): Promise<Saved> {
    const scope = own(o.in); this.#may(scope, by);
    const fault = documentFault(o.name, o.text);
    if (fault) throw new ActError(FAULTS[fault.code], fault.detail, fault.line ? { line: fault.line } : {});
    const text = textOf(o);
    return saved(await savePage(this.#d.f, this.#d.vaults[scope], scope, { name: o.name, text: /^# /m.test(text) ? text : text.replace(/^(---\n[\s\S]*?\n---\n)?/, (front) => `${front}# ${o.name}\n\n`), origin: "external" }, by));
  }
  /** After a start: what a person gave and nobody finished. The unit's own work is kept by the factory; its pages were not committed yet. */
  async resume(): Promise<string[]> {
    // the person confirmed one model (FR-061). When it is another one now, nothing goes to it unasked: the work stays as stopped, and can be begun again
    const same = (w: Work, role: "keeper" | "wiki-lint"): boolean => { try { const m = this.#d.modelOf(role); return m.model === w.model && m.locality === w.where; } catch { return false; } };
    const open = (await this.work()).filter((w) => w.what === "ingest" && w.reason === LEFT && same(w, "keeper")), begun: string[] = [];
    for (const w of open) { const text = await readVaultFile(this.#d.vaults[w.scope], `raw/${w.name}.md`); if (text !== undefined) { this.#read(w.scope, w.name, text, undefined, w.by, w); begun.push(w.id); } }
    for (const w of (await this.work()).filter((x) => x.what === "lint" && x.reason === LEFT && same(x, "wiki-lint"))) { try { begun.push((await this.lint(w.scope, w.by)).id); } catch { /* they may not any more, or no model is named: it stays as it is told */ } }
    return begun;
  }

  /** r66 T028 (design f7): the bases where this factory waits longer than two seconds for its turn, and who writes there. */
  turns(): { in: Own; who: string; since: number }[] { return (["factory", "workshop"] as const).flatMap((s) => { const w = waitsToWrite(this.#d.vaults[s]); return w && Date.now() - w.since >= 2000 ? [{ in: s, who: w.who, since: w.since }] : []; }); }
  readonly #completed: { in: Own; added: number; at: number; commit: string | null }[] = [];
  /** FR-020: pages that were missing in a list and were added to it, in the last week, with their names. As `work` read it last. */
  async completed(): Promise<{ in: Own; added: number; at: number; pages: string[] }[]> {
    return Promise.all(this.#completed.filter((c) => Date.now() - c.at < 7 * 86_400_000).slice(-3).reverse().map(async ({ commit, ...c }) => ({ ...c, pages: commit === null || !/^[0-9a-f]{7,64}$/.test(commit) ? [] : [...(await git(this.#d.vaults[c.in], ["show", "--format=", "--unified=0", "--no-ext-diff", "--no-textconv", commit, "--", "index.md"]).catch(() => "")).matchAll(/^\+(?!\+\+).*?\[\[([^\]|]+)/gm)].map((m) => m[1]!).slice(0, 200) })));
  }

  /** FR-065: ingests and checks that people started, on whichever surface. The newest first. */
  async work(): Promise<Work[]> {
    const [events, tasks] = await Promise.all([withReader(this.#d.store, (r) => collect(readRecord(fromReader(r)))), this.#d.f.tasks.list()]), out = new Map<string, Work>(), status = new Map(tasks.map((t) => [String(t.id), t]));
    const done = new Map(events.filter((e) => e.type === "wiki.ingest-completed").map((e) => [String((e.data as { unit: string }).unit), e.data as { pagesWritten: string[] }])), back = new Set(events.filter((e) => e.type === "wiki.reverted").map((e) => String((e.data as { ingest: string }).ingest)));
    this.#completed.splice(0, Infinity, ...events.filter((e) => e.type === "wiki.index-completed").map((e) => { const d = e.data as { scope: Own; added: number; commit: string | null }; return { in: d.scope, added: d.added, commit: d.commit, at: typeof e.time === "string" ? Date.parse(e.time) : Number(e.time) }; }));
    for (const e of events) {
      const d = e.data as { unit: string; source: string; scope?: Own; model?: string; where?: string; kind?: string };
      if (e.type !== "wiki.ingest-started" || d.kind !== "document") continue;
      const scope = d.scope ?? "factory", t = status.get(d.unit), fin = done.get(d.unit), at = typeof e.time === "string" ? Date.parse(e.time) : Number(e.time);
      const w: Work = { id: idOf(scope, d.source), what: "ingest", scope, name: d.source, by: e.actor, model: d.model ?? null, where: d.where ?? null, state: "running", at, pages: [], unit: d.unit };
      if (fin) { w.state = "done"; w.pages = fin.pagesWritten; if (back.has(d.unit)) w.reverted = true; }
      else if (this.#mine.get(w.id)?.over === false) w.state = t?.status === "pending" || t?.status === "waiting" ? "waiting" : "running"; // before the last attempt's failure: this one goes on
      else if (t && t.status === "terminal" && t.outcome?.status !== "completed") { w.state = "failed"; w.reason = t.outcome?.message?.split("\n")[0].slice(0, 300) ?? t.outcome?.reason ?? "the model did not finish"; }
      else { w.state = "failed"; w.reason = LEFT; }
      out.set(w.id, w);
    }
    const checked = new Map(events.filter((e) => e.type === "wiki.lint-completed").map((e) => { const d = e.data as { unit: string; findings: number }; return [d.unit, d.findings] as const; })), live = [...this.#mine.values()].filter((m) => m.what === "lint");
    for (const e of events) {
      if (e.type !== "wiki.lint-started") continue;
      const d = e.data as { unit: string; scope: Own; model?: string; where?: string }, t = status.get(d.unit), found = checked.get(d.unit);
      if (live.some((m) => m.unit === d.unit || (m.scope === d.scope && !m.over && found === undefined))) continue; // it is shown as what this process runs
      const failed = t?.status === "terminal" && t.outcome?.status !== "completed";
      out.set(`lint:${d.unit}`, { id: `lint:${d.unit}`, what: "lint", scope: d.scope, name: d.scope, by: e.actor, model: d.model ?? null, where: d.where ?? null, state: found !== undefined ? "done" : "failed", at: typeof e.time === "string" ? Date.parse(e.time) : Number(e.time), pages: [], unit: d.unit, ...(found !== undefined ? { found } : { reason: failed ? t?.outcome?.message?.split("\n")[0].slice(0, 300) ?? "the model did not finish" : LEFT }) });
    }
    for (const m of this.#mine.values()) { const w = out.get(m.id); if (!w || (m.over && m.state === "failed" && w.state === "failed")) out.set(m.id, this.#shown(m)); }
    // r64: what came of linking, and what both models cost
    const said = new Map<string, { set: number; suggested: number; failed?: boolean; model?: string; usd?: number }>(), cost = new Map<string, number>();
    for (const e of events) if (e.type === "wiki.related-found") { const d = e.data as { from: string; set: number; suggested: number; usd?: number }; said.set(String(d.from), { ...d, usd: (said.get(String(d.from))?.usd ?? 0) + (d.usd ?? 0) }); } // every try costs
    for (const r of requestsIn(this.#d.hostDir, this.#d.f.factoryId)()) if (r.unit !== null && r.usd > 0) cost.set(String(r.unit), (cost.get(String(r.unit)) ?? 0) + r.usd);
    const added = [...out.values()].filter((w) => w.what === "ingest" && w.unit && w.state === "done"), views = new Map(await Promise.all([...new Set(added.map((w) => w.scope))].map(async (s) => [s, (await this.#d.ctx().view?.(s)) ?? null] as const)));
    for (const w of added) { const v = views.get(w.scope), r = v && ofAddition(v, w.unit!, w.pages, said.get(w.unit!), isLooking(this.#d.f, w.unit!)); if (r) w.related = r; }
    for (const w of out.values()) { const usd = (w.unit ? cost.get(w.unit) ?? 0 : 0) + (w.related?.usd ?? 0); if (usd > 0) w.usd = usd; }
    return [...out.values()].sort((a, b) => b.at - a.at);
  }

  /** FR-072. One check of a knowledge base at a time: asking for a second one gives the first. */
  async lint(scopeName: string, by: string): Promise<Work> {
    const scope = own(scopeName); this.#may(scope, by);
    const running = [...this.#mine.values()].find((w) => w.what === "lint" && w.scope === scope && !w.over);
    if (running) return this.#shown(running);
    const m = this.#model("wiki-lint"), actor = actorFor(by);
    return this.#begin({ id: `lint:${randomUUID().slice(0, 8)}`, what: "lint", scope, name: scope, by: actor, model: m.model, where: m.locality, state: "running", at: Date.now(), pages: [], over: false }, () => (scope === "workshop" ? this.#d.f.wikiWorkshopLint(actor) : this.#d.f.wikiLint(actor)));
  }
  findings(): Promise<FindingLine[] | null> { return openFindings(this.#d.ctx()); }
  async settle(id: string, by: string): Promise<void> {
    this.#may("factory", by);
    const r = (await this.#d.f.wikiResolveFinding(id, actorFor(by))) as { detail?: string; refused?: string };
    if (r.refused && /^there is no finding/.test(r.detail ?? "")) throw new ActError(404, r.detail!);
    heard(r);
  }
  /** Whose knowledge a finding is about says who may set its link right. */
  async #scopeOf(id: string, by: string): Promise<Own> {
    const f = ((await this.#d.ctx().findings()) ?? []).find((x) => x.id === id), scope = f?.scope ?? "factory";
    this.#may(scope, by);
    if (!f) throw new ActError(404, `there is no finding ${id.slice(0, 80)}`);
    return scope;
  }
  async link(o: { finding: string; digest: string; to?: string; remove?: boolean }, by: string): Promise<{ finding: string; page: string; commit: string | null }> {
    const scope = await this.#scopeOf(o.finding, by), { finding, ...how } = o;
    return heard(await this.#d.f.wikiLink(finding, how, actorFor(by), scope));
  }
  /** Those a person saw as ready, one after the other. Two on one page: the second is asked again as it stands then, because only the first has changed the page. */
  async links(findings: string[], by: string): Promise<{ done: string[]; left: { finding: string; page: string | null; why: string }[] }> {
    if (findings.length === 0 || findings.length > 200) throw new ActError(400, "name the links to update");
    const done: string[] = [], left: { finding: string; page: string | null; why: string }[] = [], now = (await this.findings()) ?? [], seen = new Map<string, string>(now.flatMap((x) => (x.link?.digest ? [[x.id, x.link.digest] as const] : []))), pageOf = new Map(now.map((x) => [x.id, x.page?.title ?? x.gone ?? null] as const));
    for (const one of findings) {
      const [finding, digest] = one.split(" ");
      try {
        const scope = await this.#scopeOf(finding, by);
        if (!digest || seen.get(finding) !== digest) throw new ActError(409, "the page has changed since you saw it"); // looked at once, before the first change
        heard(await this.#d.f.wikiLink(finding, {}, actorFor(by), scope)); done.push(finding);
      } catch (e) { if (!(e instanceof ActError) || e.status === 403) throw e; left.push({ finding, page: pageOf.get(finding) ?? null, why: e.message }); }
    }
    return { done, left };
  }
  /** r64 (contracts/related.md): what a person does with links that they were shown, or with a look through a base. */
  async related<T = Decided>(scopeName: string, command: RelatedCommand, by: string): Promise<T> { const scope = own(scopeName); this.#may(scope, by); return heard(await this.#d.f.wikiRelated(randomUUID(), command, actorFor(by), scope)); }
  look(scopeName: string, command: RelatedCommand, by: string): Promise<LookNow> { return this.related<LookNow>(scopeName, command, by); }
  async lookAgain(id: string, by: string): Promise<unknown> { const w = await this.#ingested(id); return this.related(w.scope, { do: "again", unit: w.unit }, by); }
  /** The suggestions of one base, what was turned down, and what a look would cost. */
  async relatedNow(scopeName: string): Promise<{ in: Own; waiting: RelationLine[]; down: RelationLine[] } & Looks> {
    const scope = own(scopeName), v = await this.#d.ctx().view?.(scope); if (!v) throw new ActError(409, "what KILN knows of related pages cannot be read now");
    return { in: scope, waiting: waiting(v), down: turnedDown(v), ...(await looksNow({ f: this.#d.f, vaults: this.#d.vaults, storeDir: this.#d.store, model: () => this.#d.linker?.() ?? null, requests: requestsIn(this.#d.hostDir, this.#d.f.factoryId) }, scope)) };
  }
  async unlink(finding: string, by: string): Promise<{ finding: string; page: string }> { const scope = await this.#scopeOf(finding, by); return heard(await this.#d.f.wikiLink(finding, { undo: true }, actorFor(by), scope)); }
  async maturity(o: { in: string; name: string; to: string; against?: string }, by: string): Promise<{ page: string; from: string; to: string; commit: string }> {
    const scope = own(o.in); this.#may(scope, by);
    const e = pageNamed(await listPages([{ scope, path: this.#d.vaults[scope] }]), scope, o.name);
    if (!e) throw new ActError(404, `there is no page "${o.name.slice(0, 80)}"`);
    return heard(await this.#d.f.wikiMaturity(e.path, o.to, o.against, actorFor(by), scope));
  }
  async #ingested(id: string): Promise<Work & { unit: string }> {
    const w = (await this.work()).find((x) => x.id === id && x.what === "ingest");
    if (!w) throw new ActError(404, "there is no such ingest");
    if (w.reverted) throw new ActError(409, "this ingest was taken back already");
    if (w.state !== "done" || !w.unit) throw new ActError(409, "this ingest is not finished: there is nothing to take back yet");
    return w as Work & { unit: string };
  }
  /** FR-074: which pages go, and which change back. */
  async whatGoes(id: string): Promise<{ id: string; changes: TakenBack[]; digest: string }> {
    const w = await this.#ingested(id), p = await planTakeBack(this.#d.vaults[w.scope], w.unit, linksToTake({ f: this.#d.f, vaults: this.#d.vaults, scope: w.scope, storeDir: this.#d.store }));
    if ("why" in p) throw new ActError(409, p.why, p.conflicts ? { conflicts: p.conflicts } : {});
    return { id, changes: p.changes, digest: p.digest };
  }
  async revert(id: string, digest: string, by: string): Promise<{ commit: string }> {
    const w = await this.#ingested(id); this.#may(w.scope, by);
    return heard(await (w.scope === "workshop" ? this.#d.f.wikiWorkshopRevert : this.#d.f.wikiRevert)(w.unit, actorFor(by), digest));
  }
  /** FR-075: what was learned, the newest first, and whether it may leave this factory. */
  async learnings(): Promise<{ id: string; page: string; title: string | null; status: string; at: number; stays: boolean }[]> {
    const all = await withReader(this.#d.store, async (r) => (await r.docs<WikiLearningDocData>("kiln.wiki-learning")).map((x) => x.value)), pages = await listPages([{ scope: "factory", path: this.#d.vaults.factory }]);
    return (await Promise.all(all.filter((l) => l.id && l.factoryPage).map(async (l) => ({ id: l.id!, page: l.factoryPage!, title: pages.find((p) => p.path === l.factoryPage)?.title ?? null, status: l.status ?? "recorded", at: l.recordedAt ?? 0, stays: await pageIsRestricted(this.#d.vaults.factory, l.factoryPage!) })))).sort((a, b) => b.at - a.at);
  }
  async propose(id: string, by: string): Promise<Work> {
    this.#may("workshop", by);
    const l = (await this.learnings()).find((x) => x.id === id), key = `learning:${id}`, running = this.#mine.get(key);
    if (!l) throw new ActError(404, "there is no such learning");
    if (l.status === "accepted") throw new ActError(409, "it is in the workshop's knowledge already");
    if (running && !running.over) return this.#shown(running);
    const m = this.#model("keeper"), actor = actorFor(by);
    return this.#begin({ id: key, what: "learning", scope: "workshop", name: l.title ?? l.page, by: actor, model: m.model, where: m.locality, state: "running", at: Date.now(), pages: [], over: false }, () => this.#d.f.wikiProposeLearning(id, actor));
  }

  /** The original that a person gave, as it was kept: to be read, given once more, or made a page of. */
  async original(id: string, by: string): Promise<{ scope: Own; name: string; text: string }> {
    const w = (await this.work()).find((x) => x.id === id && x.what === "ingest"), text = w && (await readVaultFile(this.#d.vaults[w.scope], `raw/${w.name}.md`));
    if (!w || text === undefined) throw new ActError(404, "there is no such document here");
    this.#may(w.scope, by);
    return { scope: w.scope, name: w.name, text };
  }
  async source(scopeName: string, name: string, by: string): Promise<{ path: string; text: string; digest: string }> {
    if (scopeName !== "team") this.#may(own(scopeName), by);
    const s = await pageSource(scopeName === "team" ? "" : this.#d.vaults[own(scopeName)], own(scopeName), name);
    if ("code" in s) throw refusal(s);
    return s;
  }
  /** How a text would read, by the reader that shows every page. */
  preview(text: string): ShownPart[] { return partsOf(text); }
  async save(o: { in: string; name: string; text: string; digest?: string; restricted?: boolean }, by: string): Promise<Saved> {
    const scope = own(o.in); this.#may(scope, by);
    return saved(await savePage(this.#d.f, this.#d.vaults[scope], scope, { name: o.name, text: o.restricted ? markRestricted(o.text) : o.text, ...(o.digest ? { digest: o.digest } : {}) }, by));
  }
  /** FR-066: a Feed item's whole text, as a document. */
  fromFeed(o: { item: string; in: Own; name?: string }): Ingest {
    const d = feedDocument(this.#d.hostDir, o.item);
    if ("why" in d) throw new ActError(d.missing ? 404 : 400, d.why);
    return { in: o.in, name: o.name ?? d.name, text: d.text };
  }
}
const LEFT = "KILN was stopped before it was finished";
const textOf = (o: Ingest): string => (o.restricted ? markRestricted(o.text) : o.text);
const refusal = (n: NotSaved): ActError => new ActError(NOT_SAVED[n.code], n.why, { ...(n.line ? { line: n.line } : {}), ...(n.now ? { now: n.now } : {}) });
const saved = (r: Saved | NotSaved): Saved => { if ("code" in r) throw refusal(r); return r; };
function heard<T>(r: unknown): T { const o = r as { refused?: string; detail?: string }; if (o.refused !== undefined) throw new ActError(o.refused === "not-authorized" ? 403 : 409, o.detail ?? o.refused); return r as T; }
