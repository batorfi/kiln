// r56 (FR-020 to FR-032): a person's questions to the knowledge base, from the side of that person: asked, looked at again, stopped, deleted, and filed as a page. For the terminal and the screen alike. They are in the private store.
import type { BenchAbout, FiledAnswer } from "#durable/types.ts";
import { readConfig } from "#record/config/read.ts";
import { readPageLabels, type Origin } from "#record/config/page-labels.ts";
import { KEEPER, MOST_SIGNS, outcomeOf, type Outcome } from "#bench/knowledge/question.ts";
import { shelfOf } from "#bench/knowledge/reader.ts";
import type { ModelChoice } from "#bench/promote.ts";
import { whyStopped } from "#bench/research.ts";
import type { BenchStore, KnowledgeQuestion } from "#bench/store.ts";
import { composeAnswerPage, digestOfPage, whyNotNamed } from "#knowledge/file-answer.ts";
import type { Flag } from "#knowledge/flags.ts";
import type { Scope } from "#knowledge/find.ts";
import { benchModelFor } from "./bench-port.ts";
import { judges, SCOPE_WORDS, type KnowledgeCtx } from "./knowledge-service.ts";

export class QuestionError extends Error { override name = "QuestionError"; readonly status: 400 | 404 | 409; constructor(why: string, status: 400 | 404 | 409 = 400) { super(why); this.status = status; } }
export const ENDED = ["complete", "stopped", "cancelled"];
export const shown = (sessionId: string): string => `q-${sessionId.slice(2)}`;

/** The model that would answer now, and where it runs. */
export const keeperOf = (about: Pick<BenchAbout, "configDir" | "factoryId">): ModelChoice => benchModelFor(readConfig(about.configDir), about.factoryId, KEEPER);
/** FR-020: said before anything is sent. */
export function sayWho(k: ModelChoice, scopes: readonly Scope[]): string {
  const where = { local: "on this machine", private: "on a server of yours, not on this machine", remote: "elsewhere, not on this machine" }[k.locality], may = `It may read the knowledge of ${scopes.map((s) => SCOPE_WORDS[s]).join(", ")}.`;
  return `${k.model} answers. It runs ${where}. ${may}${k.locality === "local" ? "" : " Your question and the pages it reads go there. Restricted pages do not."}`;
}

export function begin(store: BenchStore, ctx: KnowledgeCtx, o: { factoryId: string; text: string; scopes?: Scope[]; feature?: string; keeper: ModelChoice; /** r44: another agent asks. */ agent?: { elsewhere: boolean } }): KnowledgeQuestion {
  const text = o.text.trim(), scopes = o.scopes ?? ctx.bases.map((b) => b.scope), none = scopes.find((s) => !ctx.bases.some((b) => b.scope === s));
  if (text === "") throw new QuestionError("say what you want to know");
  if (text.length > MOST_SIGNS) throw new QuestionError("a question can have at most 2,000 characters");
  if (none !== undefined || scopes.length === 0) throw new QuestionError(none === undefined ? "there is no knowledge base here yet" : `there is no knowledge base of ${SCOPE_WORDS[none] ?? none} here`);
  return store.askKnowledge({ factoryId: o.factoryId, text, scopes, model: o.keeper.model, place: o.keeper.locality, ...(o.feature ? { feature: o.feature } : {}), ...(o.agent ? { agent: o.agent } : {}) });
}
export function named(store: BenchStore, name: string): KnowledgeQuestion {
  const id = name.replace(/^[qs]-/, ""), all = /^[0-9a-f]{4,10}$/.test(id) ? store.knowledgeQuestions().filter((q) => q.sessionId.startsWith(`s-${id}`)) : [];
  if (all.length !== 1) throw new QuestionError(all.length > 1 ? `"${name}" could be ${all.length} questions: give more of its letters` : `you have no question "${name.slice(0, 40)}"`, 404);
  return all[0];
}

export interface QuestionView extends Omit<Partial<Outcome>, "cited" | "state"> {
  id: string; question: string; scopes: string[]; feature: string | null; askedAt: number; model: string; where: string; ms: number; usd: number; filed: KnowledgeQuestion["filed"];
  /** Of the session until it is complete, then of the answer. */ state: "planned" | "waiting" | "running" | "cancelled" | "stopped" | Outcome["state"]; why?: string; cited?: (Outcome["cited"][number] & { flags: Flag[]; exists: boolean })[];
}
/** `ctx`: with it the cited pages have their flags as they are now. */
export async function viewOf(store: BenchStore, q: KnowledgeQuestion, ctx?: KnowledgeCtx): Promise<QuestionView> {
  const s = store.session(q.sessionId)!, o = outcomeOf(q), base = { id: shown(q.sessionId), question: q.text, scopes: q.scopes, feature: q.feature, askedAt: q.askedAt, model: s.model ?? "", where: q.place, ...store.spentBy(q.sessionId), filed: q.filed };
  if (!o || s.state !== "complete") return { ...base, state: s.state as QuestionView["state"], ...(s.state === "stopped" ? { why: `${whyStopped(s.stopCode ?? "internal")}${s.stopCode === "model-unavailable" && s.errorDetail?.includes("the keeper now uses") ? ": the keeper's model was changed since you asked" : s.stopCode === "model-unavailable" && s.errorDetail?.includes("not enough credit") ? ": the provider says there is not enough credit" : ""}` } : {}) };
  const all = ctx && o.cited.length > 0 ? (await shelfOf(ctx.bases)).all : [], of = ctx && (await judges(ctx));
  const cited = await Promise.all(o.cited.map(async (c) => { const e = all.find((x) => x.scope === c.scope && x.name === c.page); return { ...c, exists: ctx === undefined || e !== undefined, flags: e && of ? await of(e) : [] }; }));
  return { ...base, ...o, cited };
}

export function forget(store: BenchStore, q: KnowledgeQuestion): void {
  if (!ENDED.includes(store.session(q.sessionId)!.state)) throw new QuestionError(`it is still being answered: stop it first (kiln wiki stop ${shown(q.sessionId)})`, 409);
  store.forgetKnowledge(q.sessionId);
}

export interface Draft { page: FiledAnswer; into: "factory" | "workshop"; /** Why it stays on this machine. */ restricted: boolean }
/** The page as it would be. Nothing is written. */
export async function draftPage(store: BenchStore, ctx: KnowledgeCtx, q: KnowledgeQuestion, o: { into: "factory" | "workshop"; name: string; by: string; feature?: string }): Promise<Draft> {
  const a = outcomeOf(q), base = ctx.bases.find((b) => b.scope === o.into), feature = o.feature ?? q.feature ?? undefined;
  if (!a || store.session(q.sessionId)!.state !== "complete") throw new QuestionError("there is no answer to file", 409);
  if (a.state !== "answered") throw new QuestionError("only an answer that names a page it was drawn from can be filed", 409);
  if (q.filed) throw new QuestionError(`it is filed already, as "${q.filed.page}" in the knowledge of ${SCOPE_WORDS[q.filed.scope as Scope]}`, 409);
  if (!base) throw new QuestionError(`there is no knowledge base of ${SCOPE_WORDS[o.into]} here`);
  const { all, closed } = await shelfOf(ctx.bases), page = (r: { scope: string; page: string }) => all.find((e) => e.scope === r.scope && e.name === r.page), cited = a.cited.map((c) => ({ c, e: page(c) })), gone = cited.find((x) => !x.e);
  if (gone) throw new QuestionError(`the page "${gone.c.page}" that the answer was drawn from is gone: ask again`, 409);
  // words of a page that was read can be in an answer that does not name it, so every page that was read counts here
  const restricted = a.read.some((r) => { const e = page(r); return e === undefined || closed(e); });
  const text = composeAnswerPage({ into: o.into, question: q.text, answer: a.text, by: o.by, model: store.session(q.sessionId)!.model ?? "unknown", restricted, drawn: cited.map(({ c, e }) => ({ scope: c.scope, page: c.page, title: e!.title, origins: (readPageLabels(e!.text)?.origins ?? []) as Origin[] })) });
  const why = await whyNotNamed(base.path, o.into, o.name, text);
  if (why) throw new QuestionError(why, 409);
  return { into: o.into, restricted, page: { name: o.name, text, digest: digestOfPage(text), session: q.sessionId, ...(feature ? { feature } : {}) } };
}
