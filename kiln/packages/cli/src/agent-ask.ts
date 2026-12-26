// r44 T022 (FR-037, research R9): a question of another agent that needs a model. Only a model on this machine answers, one question at a time for all agents of the machine, and after the work of the factories. The question and everything that was read
// for it are in the private store while it is answered, on none of the person's lists, and are deleted at the end, also when the program that asked was killed: the next one clears up.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { outcomeOf } from "#bench/knowledge/question.ts";
import type { BenchStore } from "#bench/store.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { defaultPidAlive } from "#durable/owner-lock.ts";
import { ask, openPrivate, type Answer } from "#explore/ask.ts";
import { ExploreError } from "#explore/clone.ts";
import type { SpaceModel } from "#explore/model.ts";
import { homeOf, type Space } from "#explore/space.ts";
import { No, type About, type Given } from "./agent-rules.ts";
import { atClients, type Served } from "./agent-service.ts";
import { budgetOf, inUse, modelFor } from "./explore-model.ts";
import { begin, ENDED, keeperOf } from "./knowledge-questions.ts";
import { knowledgeAt } from "./knowledge-service.ts";

/** For tests: a model that is not asked over a network. */
export interface AskPlay { model?: (s: Space) => Promise<SpaceModel | undefined>; everyMs?: number }
interface Asking { hostDir: string; configDir: string; by: string; signal: AbortSignal; play?: AskPlay }

const forget = (store: BenchStore, id: string): void => { const kind = store.session(id)?.kind; if (kind === "knowledge") store.forgetKnowledge(id); else if (kind === "explore") store.forgetExplore(id); };
/** What a killed program left behind: its place in the queue, and its question. */
export function clearUp(o: Pick<Asking, "hostDir" | "by">): void {
  const left = atClients(o.hostDir, (s) => s.agentQuestion()); if (!left || defaultPidAlive(left.pid)) return;
  if (left.session !== null) { const store = openPrivate(o.hostDir, o.by); try { const s = store.session(left.session); if (s && !ENDED.includes(s.state)) store.setState(left.session, "cancelled"); forget(store, left.session); } finally { store.close(); } }
  atClients(o.hostDir, (s) => s.endAgentQuestion(left.token));
}
const HERE = "KILN answers another agent only with a model on this machine";

export async function askFor(x: About, question: string, o: Asking): Promise<Given> {
  if (!x.terms.texts) throw new No("rules", `The rules of ${x.t.name} let no text of pages or code leave this machine, so a question cannot be answered for you. The other tools name places.`);
  clearUp(o); const token = randomUUID(), began = Date.now();
  if (!atClients(o.hostDir, (s) => s.beginAgentQuestion({ token, pid: process.pid, since: began, place: x.t.place }))) throw new No("busy", "Another question is being answered. KILN answers one at a time for all agents. Ask again later, or use the other tools.");
  const note = (session: string): void => atClients(o.hostDir, (s) => s.nameAgentQuestion(token, session));
  try { const given = await (x.t.space ? askSpace(x, x.t.space, question, o, note) : askFactory(x, question, o, note)); return { ...given, seconds: Math.round((Date.now() - began) / 1000) }; }
  finally { atClients(o.hostDir, (s) => s.endAgentQuestion(token)); }
}

async function askFactory(x: About, question: string, o: Asking, note: (id: string) => void): Promise<Given> {
  const client = existsSync(x.t.store) ? await connect(channelSocketPath(x.t.store), { timeoutMs: 5000 }).catch(() => null) : null; if (!client) throw new No("no model", `${x.t.name} does not run now, and its model is asked through it. The other tools work all the same.`);
  const store = openPrivate(o.hostDir, o.by); let id: string | undefined;
  try {
    const about = await client.bench.about(); if ("refused" in about || resolve(about.hostDir) !== resolve(o.hostDir)) throw new No("no model", `${x.t.name} cannot answer questions now.`);
    const keeper = keeperOf(about); if (keeper.locality !== "local") throw new No("no model", `${HERE}. The model that answers for ${x.t.name} runs elsewhere.`);
    const ctx = knowledgeAt(about, x.t.store); if (ctx.bases.length === 0) throw new No("not known", "There is no knowledge base here yet.");
    id = begin(store, ctx, { factoryId: about.factoryId, text: question, keeper, agent: { elsewhere: x.client.where === "elsewhere" } }).sessionId; note(id);
    const started = await client.bench.start(id); if ("refused" in started) throw new No("no model", `${x.t.name} could not begin: ${started.detail}`);
    let gone = false; void client.ended.then(() => { gone = true; });
    while (!ENDED.includes(store.session(id)?.state ?? "cancelled")) { if (o.signal.aborted) { await client.bench.cancel(id); throw new No(null, "It was stopped"); } if (gone) throw new No("no model", `${x.t.name} was stopped before there was an answer.`); await new Promise((r) => setTimeout(r, o.play?.everyMs ?? 250)); }
    const q = store.knowledgeQuestion(id), a = q && store.session(id)!.state === "complete" ? outcomeOf(q) : null; if (!a) throw new No("no model", "The model gave no answer.");
    if (a.read.some((r) => !x.terms.path(`pages/${r.page}.md`))) throw new No("rules", "The answer was drawn from something that is held back, so you do not get it.");
    const said = a.state === "answered" ? x.terms.words(a.text) : null, held = a.heldBack > 0 || (a.state === "answered" && said === null); if (a.state === "answered" && said === null) throw new No("rules", "The rules hold this answer back.");
    const pages = said === null ? [] : a.cited.map((c) => ({ page: c.page, of: c.scope, title: c.title }));
    const text = said === null ? (a.state === "not-found" ? "The knowledge base does not say this." : "The model gave an answer, but it names no page that it was drawn from, so KILN does not pass it on.") : [said, "", "Drawn from these pages by a model, so inferred:", ...pages.map((p) => `- ${p.title} (${p.page})`)].join("\n");
    return { text, held, model: keeper.model, served: { pages: pages.map((p) => `${p.of}:${p.page}`) }, data: { state: a.state, answer: said, how: "inferred", pages, model: keeper.model } };
  } finally {
    if (id !== undefined) { const s = store.session(id); if (s && !ENDED.includes(s.state)) { await client.bench.cancel(id).catch(() => undefined); for (let i = 0; i < 40 && !ENDED.includes(store.session(id)?.state ?? "cancelled"); i++) await new Promise((r) => setTimeout(r, 50)); } forget(store, id); }
    client.close(); store.close();
  }
}

async function askSpace(x: About, space: Space, question: string, o: Asking, note: (id: string) => void): Promise<Given> {
  const now = inUse(space); if (!o.play?.model && now?.locality !== "local") throw new No("no model", now === null ? `${space.name} has no model yet. A person chooses one in Explore.` : `${HERE}. The model of ${space.name} runs elsewhere.`);
  let id: string | undefined;
  try {
    const q = await ask(homeOf(o.hostDir), space.name, { by: o.by, hostDir: o.hostDir, question, signal: o.signal, agent: { elsewhere: x.client.where === "elsewhere" }, model: o.play?.model ?? modelFor({ configDir: o.configDir, hostDir: o.hostDir, say: () => {} }), budgetReached: budgetOf(o.configDir, o.hostDir, space), ...(o.play?.everyMs ? { everyMs: o.play.everyMs } : {}), onAsked: (s) => { id = s; note(s); } });
    return told(x, q.answer!);
  } catch (e) { if (o.signal.aborted) throw new No(null, "It was stopped"); if (e instanceof ExploreError) throw new No("no model", `${e.message.split("\n")[0]}.`); throw e; }
  finally { if (id !== undefined) { const store = openPrivate(o.hostDir, o.by); try { for (let i = 0; i < 40 && !ENDED.includes(store.session(id)?.state ?? "cancelled"); i++) await new Promise((r) => setTimeout(r, 50)); forget(store, id); } finally { store.close(); } } }
}
/** Statement by statement, each with its places. What was drawn from a file that is held back is not told at all. */
function told(x: About, a: Answer): Given {
  let held = false; const served: { pages: string[]; files: NonNullable<Served["files"]> } = { pages: [], files: [] }, readHeld = a.read.some((r) => { const m = /^code:([\s\S]*), lines \d+-\d+$/.exec(r); return m !== null && !x.terms.path(m[1]!); }); if (readHeld) throw new No("rules", "The answer was drawn from something that is held back, so you do not get it.");
  const statements = a.claims.flatMap((c) => {
    const text = x.terms.words(c.text); if (text === null) { held = true; return []; }
    const places = c.citations.flatMap((p): { file?: string; page?: string; from?: number; to?: number; commit?: string }[] => { if ("file" in p) { served.files.push({ file: p.file, from: p.from, to: p.to, commit: p.commit }); return [{ file: p.file, from: p.from, to: p.to, commit: p.commit }]; } if ("page" in p && "from" in p) { served.pages.push(p.page); return [{ page: p.page, from: p.from, to: p.to }]; } return "subject" in p ? [{ commit: p.commit }] : []; });
    return [{ text, how: c.state === "not confirmed" ? "not confirmed" : c.label, places }];
  });
  if (statements.length === 0 && held) throw new No("rules", "The rules hold this answer back."); const answer = a.answer === "" ? null : x.terms.words(a.answer); if (a.answer !== "" && answer === null) held = true;
  const text = [...(answer ? [answer, ""] : []), ...(statements.length === 0 ? ["KILN found nothing in the code that shows an answer."] : statements.map((s) => `- [${s.how}] ${s.text}${s.places.length > 0 ? ` (${s.places.map((p) => (p.file ? `${p.file}:${p.from}${p.to === p.from ? "" : `-${p.to}`}` : p.page ? `page ${p.page}` : `commit ${p.commit!.slice(0, 8)}`)).join(", ")})` : ""}`)), "", `At commit ${a.commit.slice(0, 8)}.`].join("\n");
  return { text, held, model: a.model, served, data: { answer, statements, commit: a.commit, model: a.model } };
}
