// r35 T039 (contracts/bench.md, FR-060 to FR-063): the Bench screen's own routes. Reads are GET and never ask a model. The one write takes a named act with its fields, never a command line for KILN.
// It acts as the owner of this bench: the front door runs in that person's process, behind its secret, on this machine only. What leaves the bench takes two steps: the first answers with what
// others will see and its digest, the second carries that digest. A command of an agent is allowed only by its identifier and the digest of its words as they were shown.
import { randomBytes } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { join, sep } from "node:path";
import { MOST, type CandidateCommand } from "#contracts/candidate.ts";
import type { Factory } from "#durable/factory.ts";
import type { BenchAbout, NeedsOrder, NeedsYouItem } from "#durable/types.ts";
import { captureCode, captureText, captureUpload, captureWeb } from "#bench/capture.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { noteCaptured, notePromotedToTeam, researchRequested, webContacted } from "#bench/events.ts";
import { askQuestion, editPlan, followUp, showPlan, type PlanWishes } from "#bench/plan.ts";
import { beginPromotion, cancelPromotion, confirmPromotion, redraft } from "#bench/promote.ts";
import { isLive, type Command, type Spike } from "#bench/spike/records.ts";
import { measure } from "#bench/spike/report.ts";
import { recover } from "#bench/spike/run.ts";
import type { Note } from "#bench/store.ts";
import { whatToDo } from "#bench/tend.ts";
import { readConfig } from "#record/config/read.ts";
import { researchPolicy, webPolicyFor } from "#record/config/research-policy.ts";
import { BodyTooLarge, readJsonBody, type IncomingMessage, type Route, type ServerResponse } from "#server/http.ts";
import { faultIn, mayAsk, type ActName } from "./bench-fields.ts";
import { benchModelFor } from "./bench-port.ts";
import { abandon, allow, askAgent, behindTheGuard, changeSettings, conclude, draftReport, extend, forget, keepItem, keepWork, keptBranches, mayBeGiven, refuse, reportFromRecord, runOwn, spikeModel, startSpike, steer, stopWork, tidy, UNGATED, UNGATED_MEANS } from "./bench-service.ts";
import { askedView, commandView, digestOf, noteRows, noteView, planOf, promotionView, researchRow, researchView, spikeRow, spikeView, withBench, wordsDigest, handOnView, sharedView, teamView, toShareView } from "./bench-views.ts";
import { afterwards, asKept, CandidateError, candidatesOf, change, evidenceOf, evidencePage, linkTo, mustCandidate, prepare, propose, viewsOf, type Act } from "./candidate-service.ts";
import { json } from "./concept-routes.ts";
import { focusOn, focusSeen, focusView, setFocus } from "./focus-service.ts";
import { gatesAhead, linkToGate } from "./gate-links.ts";
import { knowledgeAt, partsOf, type KnowledgeCtx } from "./knowledge-service.ts";
import { factoryTiers, teamTier, type IngestAs } from "./promotion-tiers.ts";
import { askedBy, depsFor } from "./research-commands.ts";
import { stateOf } from "./spike-commands.ts";
import { wordsIn } from "./shared-results.ts";
import { endTold, handOn, lookAtTeam, prepareHandOn, prepareShare, prepareToTeam, sayFinding, share, sharedNamed, takeOver, teamAt, tell, toTeam, waitingHere, type Sent } from "./bench-team.ts";
import { findingId } from "#bench/spike/remote.ts";
import { inPlain } from "#bench/spike/command.ts";
import { bodyOf } from "#bench/notebook.ts";

export interface BenchRoutesDeps { f: Factory; storeDir: string; hostDir: string; configDir: string; repoPath: string; vaults: { factory: string; workshop: string } }
class Fault extends Error { readonly status: number; readonly more: object; constructor(status: number, message: string, more: object = {}) { super(message); this.status = status; this.more = more; } }
interface Asked { desk: Desk; by: string; k: KnowledgeCtx }
type Fields = Record<string, unknown>;
/** A file of 25 MB as base64, with room for its other fields. What a text may be is checked where it is kept. */
const MOST_BODY = 36 * 1024 * 1024;
const ENDED = ["complete", "stopped", "cancelled"];
/** What these say is meant for the person who asked. Anything else that goes wrong is KILN's own fault. */
const SAID = new Set(["SpikeError", "NotebookError", "PromotionError", "PlanError", "CandidateError", "CaptureError", "WebError", "SourceError", "Refuse", "ConfigError", "TeamError", "TeamGitError"]);
/** A page has buttons: from where a sentence turns to a command for the terminal, it is left out. */
export function inPage(text: string): string {
  const kept = text.split(/(?<=[.!?])\s+/).flatMap((s) => {
    const at = s.search(/["`(]?\bkiln [a-z]/);
    if (at < 0) return [s];
    const cut = Math.max(...[": ", "; ", ", "].map((x) => s.lastIndexOf(x, at)), s.lastIndexOf(" until you run", at), s.lastIndexOf(" (", at));
    return cut > 0 ? [`${s.slice(0, cut)}.`] : [];
  });
  return kept.join(" ") || text;
}
const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export function benchRoutes(d: BenchRoutesDeps): { routes: Route[]; /** Adds what waits at the bench of its owner. */ needs(items: readonly NeedsYouItem[], order?: NeedsOrder): NeedsYouItem[]; /** Whether its owner has focus on. */ focus(): boolean; /** Ends the person's own commands that run, and waits for what goes on behind an answer. */ stop(): Promise<void> } {
  const k = (): KnowledgeCtx => knowledgeAt({ ...d, factoryId: d.f.factoryId }, d.storeDir), act: Act = (c, by) => d.f.candidate(c, by);
  const going = new Set<Promise<void>>(), ending = new AbortController(), /** Why a promotion was not taken: it is said once more when the page asks. */ refusedBecause = new Map<string, string>();
  const open = (): Desk => openDesk({ hostDir: d.hostDir, configDir: d.configDir, vaults: d.vaults });
  async function as<T>(run: (x: Asked) => Promise<T>): Promise<T> { const desk = open(); try { return await run({ desk, by: desk.owner, k: k() }); } finally { desk.store.close(); } }
  /** Goes on after the answer, with a bench of its own. */
  function later(run: (x: Asked) => Promise<void>): Promise<void> { const p = as(run).catch((e: Error) => { if (!ending.signal.aborted) console.error(`note: something at the bench did not finish: ${e.name}`); }).finally(() => { going.delete(p); }); going.add(p); return p; }
  const about = async (): Promise<BenchAbout> => { const a = await d.f.bench.about(); if ("refused" in a) throw new Fault(409, a.detail); return a; };
  const failed = (res: ServerResponse, e: unknown): void => {
    const x = e instanceof Error ? e : new Error(String(e)), error = inPage(x.message);
    if (e instanceof BodyTooLarge) return json(res, 413, { error: "it is larger than 25 MB" });
    if (e instanceof Fault) return json(res, e.status, { error, ...e.more });
    if (x.name === "DeskError") return json(res, 403, { error });
    if (x.name === "NoteChanged" || (e instanceof CandidateError && e.stale)) return json(res, 409, { error });
    if (/^(?:no|there is no) (?:note|research|spike|command|promotion|candidate)\b/.test(x.message)) return json(res, 404, { error });
    json(res, SAID.has(x.name) || x.constructor === Error ? 422 : 500, { error });
  };
  const look = (path: string, see: (x: Asked, q: (name: string) => string) => Promise<object>): Route => ({ path, handle: async (req: IncomingMessage, res: ServerResponse) => {
    try { const p = new URL(req.url ?? "/", "http://127.0.0.1").searchParams; json(res, 200, await as((x) => see(x, (n) => p.get(n) ?? ""))); } catch (e) { failed(res, e); }
  } });

  // ── what several acts share ──
  const text = (a: Fields, key: string): string => a[key] as string, maybe = (a: Fields, key: string): string | undefined => (typeof a[key] === "string" && (a[key] as string).trim() !== "" ? (a[key] as string) : undefined), list = (a: Fields, key: string): string[] => ((a[key] as string[] | undefined) ?? []).filter((s) => s.trim() !== "");
  /** The first time it says what would be; with the digest of exactly that, it is done. */
  async function twice<T>(a: Fields, seen: object, of: unknown, go: () => Promise<T>): Promise<T | { seen: object; digest: string }> {
    const digest = digestOf(of);
    if (a.confirmed === undefined) return { seen, digest };
    if (a.confirmed !== digest) throw new Fault(409, "it would be something else now: look at it again", { seen, digest });
    return go();
  }
  const wishes = (a: Fields): PlanWishes => ({ noteIds: list(a, "notes"), codePaths: list(a, "paths"), addresses: list(a, "web"), noWeb: a.noWeb === true });
  const started = async (id: string): Promise<void> => { const r = await d.f.bench.start(id); if ("refused" in r) throw new Fault(409, r.detail); };
  const research = (desk: Desk, id: string) => { const s = desk.store.session(id); if (!s || s.kind !== "research") throw new Fault(404, `no research ${id.slice(0, 20)}`); return s; };
  const own = (s: Spike, factoryId: string): void => { if (s.factoryId !== factoryId) throw new Fault(409, `this spike is about the code of factory "${s.factoryId}", and this one is "${factoryId}"`); };
  const shown = async (x: Asked, id: string) => (await viewsOf(x.k, [await mustCandidate(d.storeDir, id)]))[0]!;
  /** What would be lost with the folder is named first. Null: it may go. */
  async function wouldBeLost(desk: Desk, s: Spike, a: Fields): Promise<object | null> { if (!isLive(s)) return null; await stopWork(desk, s.id); const { tooLarge } = await keepWork(s); return tooLarge.length > 0 && a.leave !== true ? { needs: "leave", tooLarge } : null; }
  const ingest: IngestAs = async (source, words, focus, by, tier, promotion) => (tier === "workshop" ? d.f.wikiWorkshopIngest(source, words, focus, by, promotion) : d.f.wikiIngest(source, words, focus, by, promotion)) as never;
  const keep = (desk: Desk, n: Note): object => { if (n.source !== "fed") noteCaptured(desk.workshopLog, n, desk.owner); return { id: n.id, ...(n.secretFlag ? { secret: n.secretFlag } : {}) }; };

  /** What each act does. Its fields were checked before. */
  const DO: Record<ActName, (x: Asked, a: Fields) => Promise<unknown>> = {
    // notes
    "note add": async ({ desk }, a) => {
      const { notebook } = desk, what = ["text", "web", "code", "item", "file"].filter((f) => a[f] !== undefined);
      if (what.length !== 1) throw new Fault(400, "keep one thing at a time");
      if (what[0] === "text") return keep(desk, captureText(notebook, text(a, "text")));
      if (what[0] === "file") return keep(desk, captureUpload(notebook, maybe(a, "name") ?? "file", Buffer.from(text(a, "file"), "base64")));
      if (what[0] === "item") return keep(desk, await keepItem(desk, text(a, "item"), { vaults: { ...d.vaults, team: join(desk.teamSpace, "knowledge") }, storeDir: d.storeDir }));
      if (what[0] === "web") { const p = webPolicyFor(readConfig(d.configDir), d.f.factoryId, "researcher"); return keep(desk, await captureWeb(notebook, text(a, "web"), p, (noteId, host) => webContacted(desk.workshopLog, { noteId }, host, p.policy))); }
      const m = /^(.+?)(:\d+(?:-\d+)?)$/.exec(text(a, "code")), root = realpathSync.native(d.repoPath); // a path is one of this repository: a page names no other file of this machine
      let file = ""; try { file = m ? realpathSync.native(join(root, m[1]!)) : ""; } catch { /* said below */ }
      if (!m || !file.startsWith(root + sep)) throw new Fault(422, "name a file of this repository and its lines, such as src/lease.ts:40-52");
      return keep(desk, captureCode(notebook, `${file}${m[2]}`));
    },
    "note edit": async ({ desk }, a) => { const n = desk.notebook.edit(text(a, "id"), text(a, "digest"), text(a, "text")); return { id: n.id, ...(n.secretFlag && n.clearedAt === null ? { secret: n.secretFlag } : {}) }; },
    "note delete": async ({ desk }, a) => desk.notebook.remove(text(a, "id"), text(a, "digest")),
    "note clear": async ({ desk }, a) => { const { note } = desk.notebook.read(text(a, "id")); if (!note.secretFlag) throw new Fault(422, "nothing in this note looks like a secret"); desk.store.clearNote(note.id); return { id: note.id }; },
    "note promote": async ({ desk }, a) => {
      const to = text(a, "to"); if (to !== "factory" && to !== "workshop" && to !== "team") throw new Fault(400, "it goes to the factory, the workshop or the team");
      if (to === "team" && !existsSync(desk.teamSpace)) throw new Fault(422, "this workshop is in no team");
      const { promotion, session } = beginPromotion(desk, list(a, "notes"), to, d.f.factoryId);
      if (session) {
        const r = await d.f.bench.start(session.id);
        if ("refused" in r) { cancelPromotion(desk.store, promotion.id); throw new Fault(409, r.detail); }
        void later(async (x) => { for (;;) { const s = x.desk.store.session(session.id)!; if (ENDED.includes(s.state)) { if (s.state !== "complete" && x.desk.store.promotion(promotion.id)!.state === "drafting") cancelPromotion(x.desk.store, promotion.id); return; } if (ending.signal.aborted) return; await wait(250); } });
      }
      return { promotion: promotion.id };
    },
    "note promote --edit": async ({ desk }, a) => { const p = promotion(desk, text(a, "id")), now = promotionView(desk, p); if (now.digest !== a.digest) throw new Fault(409, "the draft was changed in another place: nothing was saved"); redraft(desk.store, p.id, text(a, "text")); return promotionView(desk, desk.store.promotion(p.id)!); },
    "note promote --confirm": async ({ desk }, a) => {
      const p = promotion(desk, text(a, "id")), now = promotionView(desk, p);
      if (p.state === "cancelled" || p.state === "drafting") throw new Fault(422, p.state === "drafting" ? "it is still being drafted" : "it was given up: nothing was shared");
      if (p.state === "awaiting-confirmation" && now.digest !== a.digest) throw new Fault(409, "it would be something else now: look at it again", { now });
      refusedBecause.delete(p.id);
      const done = later(async (x) => {
        const out = await confirmPromotion(x.desk, p.id, p.tier === "team" ? teamTier(x.desk) : factoryTiers(ingest, x.by)).catch((e: Error) => ({ refused: "failed", detail: e.message, promotion: x.desk.store.promotion(p.id)! }));
        if ("refused" in out) { refusedBecause.set(p.id, inPage(out.detail ?? out.refused)); return; }
        if (p.tier === "team" && p.state !== "done") notePromotedToTeam(x.desk.workshopLog, out.promotion, out.promotion.pages, x.by);
      });
      await Promise.race([done, wait(2000)]); // a keeper that reads it takes longer: the page asks again
      return promotionView(desk, desk.store.promotion(p.id)!, refusedBecause.get(p.id));
    },
    "note promote --cancel": async ({ desk }, a) => { const p = cancelPromotion(desk.store, promotion(desk, text(a, "id")).id); return { id: p.id, state: p.state }; },
    "note suggestions --accept": async ({ desk }, a) => suggest(desk, text(a, "id"), "accepted"), "note suggestions --dismiss": async ({ desk }, a) => suggest(desk, text(a, "id"), "dismissed"),
    "note ask": async ({ desk }, a) => {
      if (text(a, "text").trim() === "") throw new Fault(422, "ask a question");
      const s = desk.store.createSession({ kind: "ask", factoryId: d.f.factoryId, question: text(a, "text") });
      try { await started(s.id); } catch (e) { desk.store.setState(s.id, "cancelled"); throw e; }
      return { id: s.id };
    },
    "note link": async ({ desk }, a) => {
      const gate = maybe(a, "gate"), candidate = maybe(a, "candidate"); if ((gate === undefined) === (candidate === undefined)) throw new Fault(400, "say to what: a candidate, or a gate of a feature");
      if (a.off === true && !gate) throw new Fault(400, "only a link to a gate can be taken off");
      return gate ? linkToGate(desk, d.storeDir, d.f.factoryId, text(a, "id"), gate, a.off === true) : linkTo(desk, d.storeDir, d.f.factoryId, act, text(a, "id"), candidate!);
    },
    "note settings": async ({ desk }, a) => { const on = (x: unknown): "on" | "off" | undefined => (x === undefined ? undefined : x === true ? "on" : "off"); if (a.focus !== undefined) setFocus(desk, a.focus === true); if (a.focusSeen === true) focusSeen(desk); changeSettings(desk, { remoteKeeper: on(a.remoteKeeper), suggestions: on(a.suggestions), folder: maybe(a, "folder") }); return settings(desk); },

    // research
    research: async ({ desk }, a) => { const v = askQuestion(await depsFor(desk, await about()), text(a, "text"), d.f.factoryId, wishes(a)); researchRequested(desk.workshopLog, v.session, desk.owner); return { id: v.session.id, plan: planOf(v) }; },
    "research plan": async ({ desk }, a) => { const s = research(desk, text(a, "id")); return { id: s.id, plan: planOf(editPlan(await depsFor(desk, await about(), askedBy(desk, s.id)), s.id, wishes(a))) }; },
    "research confirm": async ({ desk }, a) => {
      const s = research(desk, text(a, "id")), deps = await depsFor(desk, await about(), askedBy(desk, s.id)), v = showPlan(deps, s.id);
      if (v.plan.digest !== a.digest) throw new Fault(409, "the plan is not the one you were shown: this is it now", { plan: planOf(v) });
      if (deps.model.model !== v.plan.model || deps.model.locality !== v.plan.locality) throw new Fault(409, "the model changed since you were shown this plan: this is it now", { plan: planOf(editPlan(deps, s.id, { noteIds: v.plan.noteIds, codePaths: v.plan.codePaths, addresses: v.plan.web.addresses, noWeb: !v.plan.web.allowed })) });
      desk.store.confirmPlan(s.id, v.plan.digest); await started(s.id);
      return { id: s.id };
    },
    "research cancel": async ({ desk }, a) => { const s = research(desk, text(a, "id")), r = await d.f.bench.cancel(s.id); if ("refused" in r) throw new Fault(409, r.detail); return { id: s.id }; },
    "research follow-up": async ({ desk }, a) => {
      const before = research(desk, text(a, "id")), v = followUp(await depsFor(desk, await about(), askedBy(desk, before.id)), before.id, text(a, "text"), wishes(a));
      researchRequested(desk.workshopLog, v.session, desk.owner);
      if (v.confirmed) await started(v.session.id);
      return { id: v.session.id, begun: v.confirmed, plan: planOf(v) };
    },

    // spikes
    "spike start": async ({ desk }, a) => {
      const c = maybe(a, "for") ? await mustCandidate(d.storeDir, text(a, "for")) : undefined;
      if (c && ["merged", "closed"].includes(c.state)) throw new Fault(422, `the candidate is ${c.state}`);
      const { spike: s, uncommitted } = await startSpike(desk, await about(), { question: maybe(a, "question"), judgedBy: maybe(a, "judgedBy"), minutes: a.minutes as number | undefined, name: maybe(a, "name"), candidate: c?.id });
      return { id: s.id, uncommitted };
    },
    "spike ask": async ({ desk }, a) => {
      const id = text(a, "id"), at = await about(); desk.store.spikes.must(id);
      const model = spikeModel(readConfig(at.configDir), at.factoryId), go = async (): Promise<object> => ({ id, session: (await askAgent(desk, d.f.bench, at, id, text(a, "text"), model)).id });
      return model.locality === "local" ? go() : twice(a, { model: model.model, place: model.locality, leaves: "Sent to it: the question, your task, the files it reads in the spike's folder, and its commands with their output." }, [id, model.model, model.locality], go);
    },
    "spike steer": async ({ desk }, a) => { steer(desk, text(a, "id"), text(a, "text")); return { id: a.id }; },
    "spike run": async ({ desk }, a) => {
      const id = text(a, "id"), times = (a.times as number | undefined) ?? 1, env = list(a, "env"); if (times < 1 || times > 100) throw new Fault(422, "run it from 1 to 100 times");
      mayBeGiven(readConfig(d.configDir), env); await recover(desk.store, desk.store.spikes.must(id));
      const busy = async (): Promise<boolean | null> => { const r = await d.f.bench.about(); return "refused" in r ? null : (r.modelInUse ?? null); }, series = times > 1 ? `r-${randomBytes(5).toString("hex")}` : undefined;
      let said: (c: Command | Error) => void; const begun = new Promise<Command | Error>((r) => { said = r; });
      void later(async (x) => {
        try { for (let i = 0; i < times && !ending.signal.aborted; i++) { const { command: c } = await runOwn(x.desk, id, text(a, "text"), { minutes: a.limit as number | undefined, series, variables: env, busy, signal: ending.signal, onBegin: (b) => said(b) }); if (c.state !== "done") return; } } catch (e) { said(e as Error); }
      });
      const c = await begun; if (c instanceof Error) throw c;
      return { id: c.id };
    },
    "spike allow": async ({ desk }, a) => {
      const { spikes } = desk.store, c = spikes.mustCommand(text(a, "id")), s = spikes.must(c.spikeId);
      if (wordsDigest(c) !== a.digest) throw new Fault(409, "this is not the command that you were shown: nothing was run");
      if (s.warnedAt === null) { if (a.read !== true) throw new Fault(409, "say first that you read each command before you allow it", { needs: "read" }); spikes.setWarned(s.id); }
      return { id: allow(desk, c.id, c.text, a.again === true).id };
    },
    "spike refuse": async ({ desk }, a) => ({ id: refuse(desk, text(a, "id"), maybe(a, "because")).id }),
    "spike measure": async ({ desk }, a) => ({ id: measure(desk.store, text(a, "id"), { name: text(a, "name"), value: text(a, "value"), unit: maybe(a, "unit"), command: text(a, "from") }).id }),
    "spike clear": async ({ desk }, a) => { const c = desk.store.spikes.mustCommand(text(a, "id")); if (!c.secretFlag) throw new Fault(422, "nothing in this output looks like a secret"); desk.store.spikes.clear(c.id); return { id: c.id }; },
    "spike extend": async ({ desk }, a) => spikeRow(desk, extend(desk, text(a, "id"), a.minutes as number)),
    "spike pause": async ({ desk }, a) => spikeRow(desk, desk.store.spikes.pause(text(a, "id"), true)), "spike resume": async ({ desk }, a) => spikeRow(desk, desk.store.spikes.pause(text(a, "id"), false)),
    "spike stop": async ({ desk }, a) => stopWork(desk, text(a, "id")),
    "spike conclude": async ({ desk }, a) => {
      const id = text(a, "id"), answer = text(a, "answer"); if (!["yes", "no", "partly"].includes(answer)) throw new Fault(400, "the answer is yes, no or partly");
      const s = desk.store.spikes.must(id);
      if (a.noModel !== true) own(s, d.f.factoryId);
      const lost = await wouldBeLost(desk, s, a); if (lost) return lost;
      const now = await conclude(desk, id, answer); if (now.reportNote) return { id, note: now.reportNote };
      if (a.noModel === true) await reportFromRecord(desk, now, "");
      else {
        const session = await draftReport(desk, d.f.bench, now);
        if ("why" in session) await reportFromRecord(desk, now, session.why);
        else void later(async (x) => { while (!ENDED.includes(x.desk.store.session(session.id)!.state)) { if (ending.signal.aborted) return; await wait(250); } if (!x.desk.store.spikes.must(id).reportNote) await reportFromRecord(x.desk, x.desk.store.spikes.must(id), "its session ended early"); });
      }
      return { id, note: desk.store.spikes.must(id).reportNote };
    },
    "spike abandon": async ({ desk }, a) => { const s = desk.store.spikes.must(text(a, "id")); if (text(a, "because").trim() === "") throw new Fault(422, "say why"); return (await wouldBeLost(desk, s, a)) ?? spikeRow(desk, await abandon(desk, s.id, text(a, "because"))); },
    "spike forget": async ({ desk }, a) => {
      const s = desk.store.spikes.must(text(a, "id")); if (isLive(s)) throw new Fault(422, "conclude or abandon it first");
      return twice(a, { branch: s.branch }, ["forget", s.id, s.branch], async () => { await forget(desk, s.id); return { deleted: s.branch }; });
    },

    // candidates
    "candidate propose": async (x, a) => {
      const id = maybe(a, "id") ?? `cd-${randomBytes(5).toString("hex")}`; if (!/^cd-[0-9a-f]{10}$/.test(id)) throw new Fault(400, "that is no name for a candidate");
      const p = await prepare(x.desk, d.storeDir, d.f.factoryId, id, { name: text(a, "name"), sentence: text(a, "sentence"), assumptions: list(a, "assumes"), from: maybe(a, "from") }), [seen] = await viewsOf(x.k, [p.seen]), like = await viewsOf(x.k, p.like);
      return twice(a, { candidate: seen, like, private: p.link?.what ?? null }, [p.command, p.link ?? null, p.like.map((c) => [c.id, c.state])], async () => ({ id: (await propose(x.desk, d.f.factoryId, act, p)).id }));
    },
    "candidate evidence": async (x, a) => {
      const c = await mustCandidate(d.storeDir, text(a, "id")), now = await shown(x, c.id), proves = list(a, "proves"); if (!proves.every((t) => c.assumptions.some((s) => s.text === t))) throw new Fault(409, "its assumptions were changed: look at it again");
      const page = await evidencePage(x.desk, x.k, text(a, "page")), command = evidenceOf(c, now.digest, page, { says: maybe(a, "says"), proves }), [then] = await viewsOf(x.k, [afterwards(c, command, x.by)]);
      return twice(a, { page: { ...page, says: command.says }, before: now, after: then }, command, async () => { await change(act, command, x.by); return { id: c.id }; });
    },
    "candidate edit": async (x, a) => {
      const c = await mustCandidate(d.storeDir, text(a, "id")), now = await shown(x, c.id); if (now.digest !== a.seen) throw new Fault(409, "somebody changed this candidate since you opened it: nothing was changed", { now });
      const name = maybe(a, "name"), sentence = maybe(a, "sentence");
      const command: Extract<CandidateCommand, { kind: "edit" }> = { kind: "edit", id: c.id, seen: now.digest, ...(name !== undefined ? { name: asKept("the name", name, MOST.name) } : {}), ...(sentence !== undefined ? { sentence: asKept("the sentence", sentence, MOST.sentence) } : {}), ...(a.assumes ? { assumptions: [...new Set(list(a, "assumes").map((t) => asKept("an assumption", t, MOST.assumption)))] } : {}), ...(list(a, "unproven").length > 0 ? { unproven: list(a, "unproven") } : {}), ...(list(a, "without").length > 0 ? { without: list(a, "without") } : {}) };
      const [then] = await viewsOf(x.k, [afterwards(c, command, x.by)]);
      return twice(a, { before: now, after: then }, command, async () => { await change(act, command, x.by); return { id: c.id }; });
    },
    "candidate merge": async (x, a) => { const from = await shown(x, text(a, "id")), into = await shown(x, text(a, "into")), command: CandidateCommand = { kind: "merge", id: from.id, seen: from.digest, into: into.id, intoSeen: into.digest }; return twice(a, { from, into }, command, async () => { await change(act, command, x.by); return { id: into.id }; }); },
    "candidate to-roadmap": async (x, a) => {
      const now = await shown(x, text(a, "id")); if (now.state !== "open") throw new Fault(409, "it does not stand open any more");
      const command: CandidateCommand = { kind: "to-roadmap", id: now.id, seen: now.digest, serves: list(a, "serves") };
      return twice(a, { candidate: now }, command, async () => { await change(act, command, x.by); return { id: now.id, row: (await mustCandidate(d.storeDir, now.id)).row }; });
    },
    // in a team
    "team tell": async ({ desk }, a) => sentOn(await tell(desk, d.configDir, text(a, "text"))),
    "team end": async ({ desk }, a) => sentOn(await endTold(desk, d.configDir, text(a, "id"))),
    "team look": async ({ desk }) => { const r = await lookAtTeam(desk, d.configDir); return { ...teamView(desk, d.configDir), ...(r.unreachable ? { unreachable: inPage(r.unreachable) } : {}) }; },
    "team share": async ({ desk }, a) => { const s = prepareShare(desk, d.configDir, text(a, "id")); return twice(a, toShareView(s), s, async () => sentOn(await share(desk, d.configDir, s))); },
    "spike hand-on": async ({ desk }, a) => {
      const x = await prepareHandOn(desk, d.configDir, text(a, "id"), { to: text(a, "to"), outputs: a.outputs === true, notSecret: list(a, "notSecret") });
      if (x.findings.length > 0) return { findings: x.findings.map((f) => ({ id: findingId(f), says: inPlain(sayFinding(f)).text })) };
      return twice(a, handOnView(x), [x.handed, x.goesTo, x.tooLarge], async () => sentOn(await handOn(desk, d.configDir, x)));
    },
    "spike take": async ({ desk }, a) => ({ id: (await takeOver(desk, d.configDir, await about(), text(a, "id"), a.minutes as number | undefined)).id }),
    "candidate to-team": async ({ desk, k: c }, a) => { const item = await prepareToTeam(desk, d.configDir, d.storeDir, c, text(a, "id")); return twice(a, { item }, item, async () => { const r = await toTeam(desk, d.configDir, item); return { ...sentOn(r), inForce: r.inForce, asked: r.asked }; }); },
    "candidate close": (x, a) => withReason(x, a, "close"), "candidate reopen": (x, a) => withReason(x, a, "reopen"),
  };
  const sentOn = (r: Sent): object => ({ id: r.id, arrived: r.arrived, ...(r.why ? { why: inPage(r.why) } : {}) });
  async function withReason(x: Asked, a: Fields, kind: "close" | "reopen"): Promise<object> { await change(act, { kind, id: text(a, "id"), seen: text(a, "seen"), because: asKept("the reason", text(a, "because"), MOST.because) }, x.by); return { id: a.id }; }
  const promotion = (desk: Desk, id: string) => { const p = desk.store.promotion(id); if (!p) throw new Fault(404, `no promotion ${id.slice(0, 20)}`); return p; };
  async function suggest(desk: Desk, id: string, answer: "accepted" | "dismissed"): Promise<object> {
    const s = desk.store.suggestion(id); if (!s) throw new Fault(404, "there is no such suggestion");
    if (!desk.store.answerSuggestion(id, answer) && s.state !== answer) throw new Fault(409, `it was already ${s.state}`);
    return { id, type: s.type, notes: s.noteIds, ...(answer === "accepted" ? { todo: s.type === "ready" ? "" : whatToDo(s) } : {}) };
  }
  const settings = (desk: Desk): object => ({ notebook: desk.notebook.folder(), ownVault: desk.notebook.isOwnVault, remoteKeeper: desk.store.setting("remoteKeeper") === "on", suggestions: desk.store.setting("suggestions") !== "off" });
  const modelFor = (role: string): object => { try { const m = benchModelFor(readConfig(d.configDir), d.f.factoryId, role); return { model: m.model, where: m.locality }; } catch (e) { return { why: inPage((e as Error).message) }; } };

  const routes: Route[] = [
    look("/bench", async ({ desk, by, k: c }) => {
      const all = await candidatesOf(d.storeDir), { spikes } = desk.store, sessions = desk.store.sessions({ kind: "research" }).toReversed(), at = await about(), caps = researchPolicy(readConfig(d.configDir)).caps;
      for (const s of spikes.spikes()) { if (isLive(s)) await recover(desk.store, s); else await tidy(desk, s).catch(() => { /* another look will do */ }); }
      const names = new Map(noteRows(desk, all, await gatesAhead(d.storeDir)).map((n) => [n.id, n]));
      return {
        you: by.replace(/^human@/, ""), factory: d.f.factoryId, team: existsSync(desk.teamSpace), member: teamAt(desk, d.configDir)?.member ?? null, handed: waitingHere(desk, d.configDir).length, notes: [...names.values()].map(({ text: _t, ...n }) => n), suggestions: desk.store.setting("suggestions") === "off" ? [] : desk.store.suggestions("open").map((s) => ({ id: s.id, type: s.type, text: s.text, target: s.target, notes: s.noteIds.map((id) => ({ id, title: names.get(id)?.title ?? id })) })),
        research: sessions.map((s) => researchRow(desk, s)), asked: desk.store.sessions({ kind: "ask" }).toReversed().slice(0, 10).map((s) => ({ id: s.id, state: s.state, question: s.question, at: s.createdAt })), spikes: spikes.spikes().map((s) => spikeRow(desk, s)), candidates: await viewsOf(c, all),
        waiting: spikes.waiting().map((x) => ({ id: x.id, spike: x.spikeId, question: spikes.must(x.spikeId).question })), today: desk.store.spentToday(), caps, repo: { modelInUse: at.modelInUse ?? null }, researcher: modelFor("researcher"), keeper: modelFor("notebook-keeper"), engineer: modelFor("spike-engineer"), settings: settings(desk),
      };
    }),
    look("/bench/search", async ({ desk }, q) => { const words = q("q").toLowerCase().split(/\s+/).filter(Boolean); if (words.length === 0) throw new Fault(400, "say what to look for"); return { ids: noteRows(desk, []).filter((n) => { const t = `${n.text}\n${n.from}`.toLowerCase(); return words.every((w) => t.includes(w)); }).map((n) => n.id) }; }),
    look("/bench/note", async ({ desk }, q) => { const gates = await gatesAhead(d.storeDir); return { ...noteView(desk, q("id"), await candidatesOf(d.storeDir), gates), gates }; }),
    look("/bench/focus", async ({ desk }) => focusView(desk, withBench(await d.f.needs(), desk))),
    look("/bench/promotion", async ({ desk }, q) => { const p = promotion(desk, q("id")); return promotionView(desk, p, refusedBecause.get(p.id)); }),
    look("/bench/asked", async ({ desk }, q) => { const s = desk.store.session(q("id")); if (!s || s.kind !== "ask") throw new Fault(404, "there is no such question"); return askedView(desk, s); }),
    look("/bench/research", async ({ desk }, q) => {
      const s = research(desk, q("id")), v = s.state === "planned" ? showPlan(await depsFor(desk, await about(), askedBy(desk, s.id)), s.id) : null, at = s.state === "waiting" ? await d.f.bench.status(s.id).catch(() => null) : null;
      return { ...researchView(desk, s, v), ...(at && "waitingFor" in at && at.waitingFor ? { waitingFor: at.waitingFor } : {}) };
    }),
    look("/bench/spike", async ({ desk }, q) => { const s = desk.store.spikes.must(q("id")); if (isLive(s)) await recover(desk.store, s); else await tidy(desk, s).catch(() => { /* another look will do */ }); return { ...(await spikeView(desk, desk.store.spikes.must(s.id), await behindTheGuard(desk, s).catch(() => null))), engineer: modelFor("spike-engineer") }; }),
    look("/bench/command", async ({ desk }, q) => commandView(desk.store.spikes.mustCommand(q("id")))),
    look("/bench/candidate", async ({ desk, ...x }, q) => ({ ...(await shown({ desk, ...x }, q("id"))), mine: desk.store.links.all(q("id")).map((l) => ({ id: l.id, what: l.what })) })),
    look("/bench/team", async ({ desk }) => teamView(desk, d.configDir)),
    look("/bench/shared", async ({ desk }, q) => { const x = sharedNamed(desk, q("id")), me = teamAt(desk, d.configDir)?.member; return { ...sharedView(desk, x, x.member === me), parts: partsOf(wordsIn(x)), ...(x.kind === "item" ? { fed: x.text } : {}) }; }),
    look("/bench/branches", async ({ desk }) => ({ means: UNGATED_MEANS, ungated: UNGATED, branches: (await keptBranches(desk)).map((b) => ({ branch: b.branch, commits: b.commits, bytes: b.bytes, at: b.at, spike: b.spike ? { id: b.spike.id, question: b.spike.question, live: isLive(b.spike), says: stateOf(b.spike) } : null })) })),
    { path: "/bench/act", method: "POST", handle: async (req, res) => {
      try {
        const body = await readJsonBody(req, MOST_BODY).catch((e) => { if (e instanceof BodyTooLarge) throw e; return null; }), { command, ...a } = (body ?? {}) as Fields;
        if (typeof command !== "string" || !Object.hasOwn(mayAsk, command)) throw new Fault(400, "that is not something this page can ask for");
        const wrong = faultIn(mayAsk[command as ActName], a); if (wrong) throw new Fault(400, `"${command}" ${wrong}`);
        json(res, 200, { done: (await as((x) => DO[command as ActName](x, a))) ?? null });
      } catch (e) { failed(res, e); }
    } },
  ];
  return {
    routes,
    needs(items, order) { let desk: Desk; try { desk = open(); } catch { return [...items]; } try { return withBench(items, desk, order); } finally { desk.store.close(); } },
    focus() { let desk: Desk; try { desk = open(); } catch { return false; } try { return focusOn(desk) !== null; } finally { desk.store.close(); } },
    async stop() { ending.abort(); await Promise.all(going); },
  };
}
