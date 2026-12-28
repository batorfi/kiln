// r67 T032 (FR-020, contracts/research.md): a deep research as the Bench screen asks for it. Reads are GET and never ask a model. The one write takes a named act with its fields. It acts as the owner of this bench,
// as `bench-routes.ts` does: nobody else gets an answer. What starts a search, changes the page or puts it before others carries the digest of what was shown.
import type { Factory } from "#durable/factory.ts";
import { factsOf } from "#bench/deep/facts.ts";
import { cited, inOrder, kindOfPart, methodText, numbering, runsOf } from "#bench/deep/page.ts";
import type { Part, Version } from "#bench/deep/records.ts";
import { openDesk } from "#bench/desk.ts";
import { readJsonBody, type IncomingMessage, type Route, type ServerResponse } from "#server/http.ts";
import { faultIn, type Kind } from "./bench-fields.ts";
import { inPage, type BenchRoutesDeps } from "./bench-routes.ts";
import { json } from "./concept-routes.ts";
import { Fault } from "./confirm.ts";
import { DeepChanged, DeepService, type BriefGiven } from "./deep-service.ts";

const brief = { scope: "text?", questions: "list?", length: "text?", audience: "text?", sources: "list?", addresses: "list?", notes: "list?", concept: "text?", factory: "yes?", pages: "list?" } as const;
/** What the screen may ask for, and with which fields. What is not here cannot be asked. */
export const mayAskDeep = {
  start: { ...brief, go: "yes?" }, brief: { id: "text", ...brief, go: "yes?" }, answer: { id: "text", n: "number", say: "text?", how: "text?" },
  plan: { id: "text", title: "text?", digest: "text?", again: "text?" }, approve: { id: "text", digest: "text" }, stop: { id: "text" }, "go-on": { id: "text", most: "text?" }, "write-now": { id: "text" },
  edit: { id: "text", part: "text", text: "text", digest: "text" }, comment: { id: "text", part: "text", words: "text?", text: "text" }, uncomment: { id: "text", n: "number" }, revise: { id: "text" }, "back-to": { id: "text", n: "number" }, "meaning-again": { id: "text" },
  source: { id: "text", n: "number", kind: "text" }, complete: { id: "text", digest: "text", name: "text?" }, "take-back": { id: "text" }, drop: { id: "text" },
} satisfies Record<string, Record<string, Kind>>;
export type DeepAct = keyof typeof mayAskDeep;
type Fields = Record<string, unknown>;
const MOST_BODY = 256 * 1024;
const SAID = new Set(["DeepError", "PlanError", "Refuse", "ConfigError", "ModelUnavailableError", "WebError"]);

/** A part as the page shows it: words that stand out are apart, and each number is that of a source. `text` is what a person changes. */
function partView(p: Part, of: ReadonlyMap<number, number>): object {
  const { passages: _p, findings: _f, ...rest } = p;
  return { ...rest, of: kindOfPart(p.id), runs: runsOf(p, of, true), ...(p.why ? { why: cited(p.why, of) } : {}) };
}
function pageView(s: DeepService, id: string, v: Version): object {
  const f = factsOf(s.h.desk.store, id), { of, sources } = numbering(v.parts, f.findings), quotes = new Map<number, string[]>();
  for (const x of f.findings) { const at = of.get(x.n); if (at !== undefined && !x.dropped) quotes.set(at, [...(quotes.get(at) ?? []), x.quote]); }
  return { n: v.n, by: v.by, at: v.at, digest: v.digest, title: f.title, parts: inOrder(v.parts).map((p) => partView(p, of)), method: methodText(f, sources), sources: sources.map((n, i) => ({ ...f.metas.get(n)!, at: i + 1, quotes: quotes.get(i + 1) ?? [] })) };
}

export function deepRoutes(d: BenchRoutesDeps & { f: Pick<Factory, "bench" | "wikiIngest" | "wikiWorkshopIngest" | "wikiRevert" | "wikiWorkshopRevert"> }): Route[] {
  async function as<T>(run: (s: DeepService) => Promise<T>): Promise<T> {
    const desk = openDesk({ hostDir: d.hostDir, configDir: d.configDir, vaults: d.vaults });
    try {
      const about = await d.f.bench.about(); if ("refused" in about) throw new Fault(409, about.detail);
      return await run(new DeepService({ desk, about, storeDir: d.storeDir, port: d.f.bench,
        ingest: (source, text, focus, by, tier, p) => (tier === "workshop" ? d.f.wikiWorkshopIngest(source, text, focus || undefined, by, p) : d.f.wikiIngest(source, text, focus || undefined, by, p)) as never,
        revert: (unit, by, tier) => (tier === "workshop" ? d.f.wikiWorkshopRevert(unit, by) : d.f.wikiRevert(unit, by)) as never }));
    } finally { desk.store.close(); }
  }
  const failed = (res: ServerResponse, e: unknown): void => {
    const x = e instanceof Error ? e : new Error(String(e)), error = inPage(x.message);
    if (e instanceof Fault) return json(res, e.status, { error, ...e.more });
    if (x.name === "BodyTooLarge") return json(res, 413, { error: "it is too large" });
    if (x.name === "DeskError") return json(res, 403, { error });
    if (e instanceof DeepChanged) return json(res, 409, { error, now: e.now });
    if (x.name === "DeepError" && /^there is no research\b/.test(x.message)) return json(res, 404, { error });
    json(res, SAID.has(x.name) ? 422 : 500, { error: SAID.has(x.name) ? error : "KILN could not do it, because of a fault of its own" });
  };
  const look = (path: string, see: (s: DeepService, q: (name: string) => string) => Promise<object>): Route => ({ path, handle: async (req: IncomingMessage, res: ServerResponse) => {
    try { const p = new URL(req.url ?? "/", "http://127.0.0.1").searchParams; json(res, 200, await as((s) => see(s, (n) => p.get(n) ?? ""))); } catch (e) { failed(res, e); }
  } });
  const number = (v: string, what: string): number => { if (!/^\d{1,6}$/.test(v)) throw new Fault(400, `${what} is a number`); return Number(v); };

  async function one(s: DeepService, q: (name: string) => string): Promise<object> {
    const id = q("id"), r = s.view(id), v = s.deep.version(id, q("version") ? number(q("version"), "a version") : undefined), last = s.deep.version(id)?.n;
    if (q("version") && !v) throw new Fault(404, `there is no version ${q("version")}`);
    return {
      ...r, progress: r.plan?.approvedAt ? s.progress(id) : null, last: last ?? null, version: v ? pageView(s, id, v) : null,
      versions: Array.from({ length: last ?? 0 }, (_x, i) => { const w = s.deep.version(id, i + 1)!; return { n: w.n, by: w.by, at: w.at, from: w.from }; }), comments: s.deep.comments(id),
      changes: v && v.n === last ? changesView(s, id, q("from") ? number(q("from"), "a version") : undefined) : null, newer: v ? await s.newer(id) : [],
    };
  }
  function changesView(s: DeepService, id: string, from?: number): object | null {
    const c = s.changes(id, from); if (!c) return null;
    const { of } = numbering(s.deep.version(id)!.parts, factsOf(s.h.desk.store, id).findings), text = (p: Part | null): string | null => p && cited(p.text, of);
    return { from: c.from, to: c.to, parts: c.changes.map((x) => ({ id: x.id, before: text(x.before), after: text(x.after) })) };
  }

  const text = (a: Fields, k: string): string => a[k] as string;
  const given = ({ id: _i, go: _g, ...a }: Fields): BriefGiven => a as BriefGiven;
  const state = (r: { id: string; state: string }): object => ({ id: r.id, state: r.state });
  const DO: Record<DeepAct, (s: DeepService, a: Fields) => Promise<unknown>> = {
    start: async (s, a) => { const r = await s.start(given(a)); return state(a.go === true ? await s.brief(r.id, {}, true) : r); },
    brief: async (s, a) => state(await s.brief(text(a, "id"), given(a), a.go === true)),
    answer: async (s, a) => {
      const how = a.how as string | undefined; if ((how === undefined) === (a.say === undefined) || (how !== undefined && !["take", "skip", "enough"].includes(how))) throw new Fault(400, "one answer: your words, the suggestion, or none");
      return state(await s.answer(text(a, "id"), a.n as number, how === undefined ? { say: text(a, "say") } : (how as "take" | "skip" | "enough")));
    },
    plan: async (s, a) => {
      if ((a.again === undefined) === (a.sections === undefined)) throw new Fault(400, "a changed plan, or what shall be different");
      if (a.again !== undefined) return state(await s.planAgain(text(a, "id"), text(a, "again")));
      const now = s.planOf(text(a, "id")); if (now && now.digest !== a.digest) throw new DeepChanged("the plan was changed in another place: read it again", { plan: now });
      return state(s.changePlan(text(a, "id"), a.sections, a.title as string | undefined));
    },
    approve: async (s, a) => { if (text(a, "digest").length < 8) throw new Fault(400, "a digest has at least 8 characters"); return state(await s.approve(text(a, "id"), text(a, "digest"))); },
    stop: async (s, a) => state(await s.stop(text(a, "id"))),
    "go-on": async (s, a) => { const most = a.most === undefined ? undefined : Number(a.most); if (most !== undefined && !(most > 0)) throw new Fault(400, "the limit is an amount in dollars"); return state(await s.goOn(text(a, "id"), most)); },
    "write-now": async (s, a) => state(await s.writeNow(text(a, "id"))),
    edit: async (s, a) => { const v = s.edit(text(a, "id"), { part: text(a, "part"), text: text(a, "text"), digest: text(a, "digest") }); return { version: v.n }; },
    comment: async (s, a) => s.comment(text(a, "id"), { part: text(a, "part"), text: text(a, "text"), ...(a.words ? { words: text(a, "words") } : {}) }),
    uncomment: async (s, a) => { s.uncomment(text(a, "id"), a.n as number); },
    revise: async (s, a) => state(await s.revise(text(a, "id"))),
    "back-to": async (s, a) => ({ version: s.backTo(text(a, "id"), a.n as number).n }),
    "meaning-again": async (s, a) => state(await s.meaningAgain(text(a, "id"))),
    source: async (s, a) => { s.source(text(a, "id"), a.n as number, text(a, "kind")); },
    complete: async (s, a) => s.complete(text(a, "id"), text(a, "digest"), a.name as string | undefined),
    "take-back": async (s, a) => state(await s.takeBack(text(a, "id"))),
    drop: async (s, a) => { await s.drop(text(a, "id")); },
  };
  return [
    look("/bench/deep", async (s) => ({ research: s.list(), month: s.month() })),
    look("/bench/deep/offer", async (s, q) => s.offer(q("concept") || undefined)),
    look("/bench/deep/one", one),
    look("/bench/deep/completing", async (s, q) => s.completing(q("id"), q("name") || undefined)),
    { path: "/bench/deep/act", method: "POST", handle: async (req, res) => {
      try {
        const body = (await readJsonBody(req, MOST_BODY).catch((e: Error) => { if (e.name === "BodyTooLarge") throw e; return null; })) as Fields | null, { act, ...a } = body ?? {};
        if (typeof act !== "string" || !Object.hasOwn(mayAskDeep, act)) throw new Fault(400, "that is not something this page can ask for");
        const { sections, ...rest } = a, wrong = act === "plan" ? faultIn(mayAskDeep.plan, rest) : faultIn(mayAskDeep[act as DeepAct], a);
        if (wrong) throw new Fault(400, `"${act}" ${wrong}`);
        if (act === "plan" && sections !== undefined && (!Array.isArray(sections) || sections.length > 12)) throw new Fault(400, "a plan has at most 12 sections");
        json(res, 200, { done: (await as((s) => DO[act as DeepAct](s, a))) ?? null });
      } catch (e) { failed(res, e); }
    } },
  ];
}
