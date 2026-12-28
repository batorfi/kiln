// r56 T037 (contracts/knowledge.md, FR-040 to FR-042, FR-076): the Knowledge screen's own routes. Reads are GET and never ask a model. The one write takes a named act with its fields, never a command line.
// It acts as the owner of this bench: the front door runs in that person's process, behind its secret, on this machine only. What a person asks or searches for is written nowhere but in their private store.
import { mayAsk, type ActFields, type Kind } from "./knowledge-fields.ts";
import type { Factory } from "#durable/factory.ts";
import { openDesk, DeskError, type Desk } from "#bench/desk.ts";
import { bare } from "#knowledge/concepts/page.ts";
import { currentCommit } from "#knowledge/code.ts";
import { changedElsewhere } from "#knowledge/edit-page.ts";
import { sayRight } from "#record/config/knowledge-rights.ts";
import { readConfig } from "#record/config/read.ts";
import { BodyTooLarge, readJsonBody, type IncomingMessage, type Route, type ServerResponse } from "#server/http.ts";
import { json, withoutCommands } from "./concept-routes.ts";
import { ActError, KnowledgeActs, type Ingest } from "./knowledge-acts.ts";
import { begin, draftPage, ENDED, forget, keeperOf, named, QuestionError, shown, viewOf } from "./knowledge-questions.ts";
import { modelLocalityOf } from "#record/config/locality.ts";
import { resolveModelFor } from "./real-workers.ts";
import type { FactoryPlaces } from "./place-service.ts";
import { readFile } from "node:fs/promises";
import { knowledgeAt, mayWrite, openFindings, overview, pageView, partsOf, search, SCOPES, SCOPE_WORDS, type KnowledgeCtx, type Right } from "./knowledge-service.ts";
import type { ModelChoice } from "#bench/promote.ts";
import type { Base, Scope } from "#knowledge/find.ts";
import { fromHome } from "./editor-service.ts";
import { addForZed, EXTENSION, forZed, newestSpec, SETTINGS } from "./for-zed.ts";

export interface KnowledgeRoutesDeps { f: Factory; storeDir: string; hostDir: string; configDir: string; repoPath: string; vaults: { factory: string; workshop: string }; /** r44. Left out: places are shown as text. */ places?: FactoryPlaces }
type Own = "factory" | "workshop";
/** Its one field that is no text. */
const closed = (a: ActFields): { restricted?: true } => ((a as Record<string, unknown>).restricted === true ? { restricted: true } : {});
const many = (a: ActFields, name: string): string[] => ((a as Record<string, unknown>)[name] as string[] | undefined) ?? [];
/** Relations as they were shown: each with its digest, so that one that has changed since is left. */
const shownOnes = (a: ActFields): { key: string; digest?: string }[] => many(a, "relations").map((x) => { const [key, digest] = x.split(" "); return { key: key ?? "", ...(digest ? { digest } : {}) }; });
const money = (s: string): number => { const n = Number(s); if (!/^\d{1,4}(\.\d{1,4})?$/.test(s) || !Number.isFinite(n)) throw new ActError(400, "say in dollars what it may cost at most, for example 0.30"); return n; };
interface Asked { ctx: KnowledgeCtx; desk: Desk; by: string }
const own = (s: string): Own => { if (s === "factory" || s === "workshop") return s; throw new ActError(s === "team" ? 403 : 400, s === "team" ? changedElsewhere("team", "")! : `there is no knowledge base "${s.slice(0, 40)}"`); };
const scopeIn = (s: string): Scope => { const found = SCOPES.find((x) => x === s); if (!found) throw new ActError(400, `there is no knowledge base "${s.slice(0, 40)}"`); return found; };
/** A text of 1 MB, written as JSON, with room for its other fields. What the text itself may be is checked where it is taken. */
const MOST_BODY = 3 * 1024 * 1024;

export function knowledgeRoutes(d: KnowledgeRoutesDeps): { routes: Route[]; acts: KnowledgeActs } {
  const about = { ...d, factoryId: d.f.factoryId }, ctx = (): KnowledgeCtx => knowledgeAt(about, d.storeDir);
  /** Documents and checks run on the model that the factory itself takes for the role; questions on that of the bench, which a factory may set apart. */
  const modelOf = (role: "keeper" | "wiki-lint"): ModelChoice => {
    const c = readConfig(d.configDir), id = resolveModelFor(c, role, about.factoryId), m = id === null ? undefined : c.models.get(id);
    if (!m) throw new Error(c.roles.has(role) ? `no model is configured for the role "${role}"` : `this factory has no role "${role}": add agents/${role}.md to its settings`);
    return { model: id!, locality: modelLocalityOf(c, m) ?? "remote" };
  };
  const acts = new KnowledgeActs({ f: d.f, store: d.storeDir, hostDir: d.hostDir, vaults: d.vaults, ctx, modelOf, linker: () => { try { return resolveModelFor(readConfig(d.configDir), "page-linker", about.factoryId); } catch { return null; } } });
  /** Which model it is, and where, in words. Null with the reason when none is set. */
  const modelNow = (of: () => ModelChoice): { model: string; where: string; place: string } | { why: string } => {
    try {
      const m = of(), provider = readConfig(d.configDir).models.get(m.model)?.provider;
      return { model: m.model, where: m.locality, place: m.locality === "local" ? "on this machine" : typeof provider === "string" ? `at ${provider}` : "on another machine" };
    } catch (e) { return { why: withoutCommands((e as Error).message) }; }
  };
  const failed = (res: ServerResponse, e: unknown): void => {
    const error = withoutCommands(e instanceof Error ? e.message : String(e));
    if (e instanceof BodyTooLarge) return json(res, 413, { error: "it is larger than 1 MB: add it in parts" });
    if (e instanceof ActError) return json(res, e.status, { error, ...e.more });
    if (e instanceof QuestionError) return json(res, e.status, { error });
    json(res, e instanceof DeskError ? 403 : 500, { error });
  };
  async function as<T>(run: (x: Asked) => Promise<T>): Promise<T> {
    const desk = openDesk({ hostDir: d.hostDir, configDir: d.configDir, vaults: {} });
    try { return await run({ ctx: ctx(), desk, by: desk.owner }); } finally { desk.store.close(); }
  }
  const look = (path: string, see: (x: Asked, q: (name: string) => string) => Promise<object | null>): Route => ({ path, handle: async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const p = new URL(req.url ?? "/", "http://127.0.0.1").searchParams, found = await as((x) => see(x, (n) => p.get(n) ?? ""));
      if (found === null) throw new ActError(404, "this page is gone: it was deleted or renamed");
      json(res, 200, found);
    } catch (e) { failed(res, e); }
  } });
  const told = (r: Right): { may: boolean; why?: string; who?: string[] } => (r.may ? { may: true } : { may: false, why: sayRight(r), who: r.who });
  const waitsFor = async (sessionId: string): Promise<string | undefined> => { const s = await d.f.bench.status(sessionId).catch(() => null); return s && !("refused" in s) ? s.waitingFor : undefined; };

  /** What each act does. Its fields were checked before. */
  const DO: Record<keyof typeof mayAsk, (x: Asked, a: ActFields) => Promise<unknown>> = {
    ask: async ({ ctx: c, desk }, a: ActFields) => {
      const q = begin(desk.store, c, { factoryId: about.factoryId, text: a.text, keeper: keeperOf(about), ...(a.in ? { scopes: (a.in as unknown as string[]).map(scopeIn) } : {}) }), s = await d.f.bench.start(q.sessionId);
      if ("refused" in s) { desk.store.forgetKnowledge(q.sessionId); throw new ActError(409, s.detail); } // it was never begun
      return { id: shown(q.sessionId) };
    },
    stop: async ({ desk }, a: ActFields) => {
      const q = named(desk.store, a.id);
      if (ENDED.includes(desk.store.session(q.sessionId)!.state)) throw new ActError(409, "it has ended already");
      const r = await d.f.bench.cancel(q.sessionId); if ("refused" in r) throw new ActError(409, r.detail); return { id: a.id };
    },
    forget: async ({ desk }, a: ActFields) => { forget(desk.store, named(desk.store, a.id)); return { id: a.id }; },
    draft: async ({ ctx: c, desk, by }, a: ActFields) => {
      const into = own(a.in); allowed(c, into, by);
      const p = await draftPage(desk.store, c, named(desk.store, a.id), { into, name: a.name, by }); return { in: into, name: p.page.name, digest: p.page.digest, restricted: p.restricted, parts: partsOf(p.page.text) };
    },
    file: async ({ ctx: c, desk, by }, a: ActFields) => {
      const into = own(a.in); allowed(c, into, by);
      const q = named(desk.store, a.id), p = await draftPage(desk.store, c, q, { into, name: a.name, by });
      if (p.page.digest !== a.digest) throw new ActError(409, "the page would be another one now, because a page it rests on was changed: look at it again");
      const r = (await d.f.wikiFile(p.page, by, into)) as unknown as { refused?: string; detail?: string; page: string; commit: string };
      if (r.refused !== undefined) throw new ActError(r.refused === "not-authorized" ? 403 : 409, r.detail ?? r.refused);
      desk.store.setKnowledgeFiled(q.sessionId, { scope: into, page: a.name });
      return { in: into, name: a.name, commit: r.commit };
    },
    link: async ({ by }, a: ActFields) => acts.link({ finding: a.finding, digest: a.digest, ...(a.to ? { to: a.to } : {}), ...((a as Record<string, unknown>).remove === true ? { remove: true } : {}) }, by),
    links: async ({ by }, a: ActFields) => acts.links(many(a, "findings"), by),
    // r64
    "accept-links": ({ by }, a: ActFields) => acts.related(a.in, { do: "accept", relations: shownOnes(a) }, by), "turn-down-links": ({ by }, a: ActFields) => acts.related(a.in, { do: "turn-down", relations: shownOnes(a) }, by),
    "bring-back-links": ({ by }, a: ActFields) => acts.related(a.in, { do: "bring-back", relations: shownOnes(a) }, by), "remove-links": ({ by }, a: ActFields) => acts.related(a.in, { do: "remove", relations: shownOnes(a) }, by),
    "undo-links": ({ by }, a: ActFields) => acts.related(a.in, { do: "undo", decision: a.decision }, by),
    "look-for-links": ({ by }, a: ActFields) => acts.look(a.in, { do: "look", model: a.model, mostUsd: money(a.most), ...((a as Record<string, unknown>).all === true ? { all: true } : {}) }, by),
    "stop-look": ({ by }, a: ActFields) => acts.look(a.in, { do: "stop", look: a.look }, by), "leave-look": ({ by }, a: ActFields) => acts.look(a.in, { do: "leave", look: a.look }, by),
    "go-on-look": ({ by }, a: ActFields) => acts.look(a.in, { do: "go-on", look: a.look, ...(a.model ? { model: a.model } : {}), ...(a.most ? { mostUsd: money(a.most) } : {}) }, by), "look-again": ({ by }, a: ActFields) => acts.lookAgain(a.id, by),
    unlink: async ({ by }, a: ActFields) => acts.unlink(a.finding, by),
    settle: async ({ by }, a: ActFields) => { await acts.settle(a.finding, by); return { finding: a.finding }; },
    ingest: ({ by }, a) => take(document(a), a, by),
    "from-feed": ({ by }, a: ActFields) => take({ ...acts.fromFeed({ item: a.item, in: own(a.in), ...(a.name ? { name: a.name } : {}) }), ...closed(a) }, a, by),
    keep: ({ by }, a) => acts.keep(document(a), by),
    lint: ({ by }, a: ActFields) => acts.lint(a.in, by),
    revert: ({ by }, a: ActFields) => acts.revert(a.id, a.digest, by),
    maturity: ({ by }, a: ActFields) => acts.maturity({ in: a.in, name: a.name, to: a.to, ...(a.against ? { against: a.against } : {}) }, by),
    propose: ({ by }, a: ActFields) => acts.propose(a.learning, by),
    "for-zed": async ({ ctx: c, by }, a: ActFields) => {
      const b = baseOf(c, a.in); if (b.scope !== "team") allowed(c, b.scope, by);
      if (!(await addForZed(b, a.digest))) throw new ActError(409, "it is not as it was shown any more, so KILN added nothing. Look at it again");
      return { in: b.scope, file: SETTINGS };
    },
    preview: async (_x, a: ActFields) => ({ parts: acts.preview(a.text) }),
    save: ({ by }, a: ActFields) => acts.save({ in: a.in, name: a.name, text: a.text, ...(a.digest ? { digest: a.digest } : {}), ...closed(a) }, by),
  };
  const baseOf = (c: KnowledgeCtx, s: string): Base => { const b = c.bases.find((x) => x.scope === scopeIn(s)); if (!b) throw new ActError(404, "there is no such knowledge base here"); return b; };
  const allowed = (c: KnowledgeCtx, scope: Own, by: string): void => { const r = mayWrite(c, scope, by); if (!r.may) throw new ActError(403, sayRight(r), { who: r.who }); };
  const document = (a: ActFields): Ingest => ({ in: own(a.in), name: a.name, text: a.text, ...(a.focus ? { focus: a.focus } : {}), ...closed(a) });
  /** FR-061: first what would be sent, and to whom; then, with what was confirmed, the same again. */
  async function take(o: Ingest, a: ActFields, by: string): Promise<unknown> {
    if (a.confirmed) return { work: await acts.ingest(o, a.confirmed, by) };
    const plan = await acts.plan(o, by), m = modelNow(() => modelOf("keeper"));
    return { plan: { ...plan, place: "place" in m ? m.place : "" }, ...(a.item ? { text: o.text } : {}) };
  }

  return { acts, routes: [
    look("/knowledge", async ({ ctx: c, by }) => {
      const [all, found, work] = await Promise.all([overview(c), openFindings(c), acts.work()]), last = work.find((w) => w.what === "lint" && w.state === "done");
      return { ...all, you: bare(by), factory: about.factoryId, bases: c.bases.map((b) => ({ scope: b.scope, words: SCOPE_WORDS[b.scope], pages: all.kinds.flatMap((k) => k.pages).filter((p) => p.scope === b.scope).length, ...told(mayWrite(c, b.scope, by)) })), keeper: modelNow(() => keeperOf(about)), reader: modelNow(() => modelOf("keeper")), checker: modelNow(() => modelOf("wiki-lint")), findings: found && found.length, busy: work.filter((w) => w.state === "running" || w.state === "waiting").length, ...(last ? { checked: last.at } : {}), completed: await acts.completed() };
    }),
    look("/knowledge/page", async ({ ctx: c, by }, q) => {
      const p = await pageView(c, q("in"), q("name")); if (!p) return null;
      const elsewhere = changedElsewhere(p.scope, p.path);
      const head = await currentCommit(d.repoPath).catch(() => null); // what "checked against the code" would name
      const places = d.places && p.scope === "factory" ? await d.places.named(await readFile(p.file, "utf8").catch(() => ""), p.cites) : {}; // r44: a page of the workshop or the team can be about another repository
      return { ...p, places, words: SCOPE_WORDS[p.scope], ...(head ? { head } : {}), edit: elsewhere === null ? told(mayWrite(c, p.scope, by)) : { may: false, why: withoutCommands(elsewhere) } };
    }),
    look("/knowledge/search", async ({ ctx: c }, q) => { if (q("q").trim() === "") throw new ActError(400, "say what to look for"); return search(c, q("q"), q("in") === "" ? undefined : scopeIn(q("in"))); }),
    look("/knowledge/questions", async ({ desk }) => ({ questions: await Promise.all(desk.store.knowledgeQuestions().map(async (k) => { const v = await viewOf(desk.store, k); return { id: v.id, question: v.question, state: v.state, askedAt: v.askedAt, filed: v.filed }; })) })),
    look("/knowledge/question", async ({ ctx: c, desk }, q) => { const k = named(desk.store, q("id")), v = await viewOf(desk.store, k, c), f = v.state === "waiting" || v.state === "planned" ? await waitsFor(k.sessionId) : undefined; return { ...v, ...(f ? { waitingFor: f } : {}) }; }),
    look("/knowledge/findings", async ({ by, ctx: c }) => ({ findings: await acts.findings(), settle: told(mayWrite(c, "factory", by)) })),
    look("/knowledge/for-zed", async ({ ctx: c, by }, q) => {
      const b = baseOf(c, q("in")), z = forZed(b), opens = async (repo: string, own: string | null, file: string): Promise<object | null> => (d.places && own !== null ? d.places.service.at({ about: `factory:${about.factoryId}`, repo, own, copy: "own" }, { file, from: 0, to: 0 }) : null);
      const mine = d.places ? (await d.places.origin("own")).own ?? d.repoPath : null, spec = mine === null ? null : newestSpec(mine);
      return { ...z, folder: fromHome(z.folder), extension: EXTENSION, words: SCOPE_WORDS[b.scope], factory: about.factoryId, ...(b.scope === "team" ? { may: false } : told(mayWrite(c, b.scope, by))), place: d.places ? d.places.service.at({ about: "", repo: b.path, own: b.path, copy: "own" }, { file: "", from: 0, to: 0 }) : null, spec: spec === null ? null : { file: spec, place: await opens(mine!, mine, spec) } };
    }),
    look("/knowledge/related", async ({ ctx: c, by }, q) => {
      const r = await acts.relatedNow(q("in") || "factory"), at = (id: string): string => { const provider = readConfig(d.configDir).models.get(id)?.provider; return typeof provider === "string" ? `at ${provider}` : "on another machine"; }, put = <T extends object>(o: T): T => ("where" in o && "model" in o ? { ...o, place: o.where === "local" ? "on this machine" : at(o.model as string) } : o);
      return { ...r, offer: put(r.offer), full: put(r.full), look: r.look && put(r.look), ...told(mayWrite(c, r.in, by)) };
    }),
    look("/knowledge/work", async () => ({ work: await acts.work(), turns: acts.turns() })),
    look("/knowledge/revert", (_x, q) => acts.whatGoes(q("id"))),
    look("/knowledge/learnings", async () => ({ learnings: await acts.learnings() })),
    look("/knowledge/document", ({ by }, q) => acts.original(q("id"), by)),
    look("/knowledge/source", ({ by }, q) => acts.source(q("in"), q("name"), by)),
    { path: "/knowledge/act", method: "POST", handle: async (req, res) => {
      try {
        const body = await readJsonBody(req, MOST_BODY).catch((e) => { if (e instanceof BodyTooLarge) throw e; return null; }), { command, ...a } = (body ?? {}) as Record<string, unknown>;
        if (typeof command !== "string" || !Object.hasOwn(mayAsk, command)) throw new ActError(400, "that is not something this page can ask for");
        const wrong = faultIn(mayAsk[command as keyof typeof mayAsk], a);
        if (wrong) throw new ActError(400, `"${command}" ${wrong}`);
        json(res, 200, { done: (await as((x) => DO[command as keyof typeof mayAsk](x, a as ActFields))) ?? null });
      } catch (e) { failed(res, e); }
    } },
  ] };
}
/** Every field is one that the act has, of its kind; those it needs are there. */
function faultIn(fields: Record<string, Kind>, a: Record<string, unknown>): string | null {
  for (const [k, v] of Object.entries(a)) {
    if (!Object.hasOwn(fields, k)) return `does not take "${k.slice(0, 40)}"`;
    const kind = fields[k].replace("?", "");
    if (kind === "text" ? typeof v !== "string" : kind === "yes" ? typeof v !== "boolean" : !Array.isArray(v) || v.length === 0 || v.length > (kind === "many" ? 200 : 3) || !v.every((s) => typeof s === "string")) return `takes "${k}" in another form`;
  }
  const none = Object.entries(fields).find(([k, kind]) => !kind.endsWith("?") && (a[k] === undefined || (kind === "text" && k !== "text" && a[k] === "")));
  return none ? `needs "${none[0]}"` : null;
}
