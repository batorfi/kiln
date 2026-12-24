// r56 (contracts/knowledge.md): `kiln wiki query`, `questions`, `file`, `stop` and `forget`. A question and its answer are in the private store of the person who asks; the factory hears an identifier. Only a filed page is for others.
import { createInterface } from "node:readline/promises";
import { resolve } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import type { BenchAbout } from "#durable/types.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import type { KnowledgeQuestion } from "#bench/store.ts";
import { whyNotNamed } from "#knowledge/file-answer.ts";
import { sayFlag } from "#knowledge/flags.ts";
import type { Scope } from "#knowledge/find.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Usage, withFactory, type Client } from "./bench-client.ts";
import { benchVaults } from "./bench-port.ts";
import { factoryHome } from "./factory-home.ts";
import { begin, draftPage, ENDED, forget, keeperOf, named, sayWho, shown, viewOf, type Draft, type QuestionView } from "./knowledge-questions.ts";
import { knowledgeAt, mayWrite, openKnowledge, SCOPE_WORDS, SCOPES, type KnowledgeCtx } from "./knowledge-service.ts";
import { WIKI_USAGE } from "./wiki-usage.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const VALUES = ["store", "question", "vault", "feature", "file-as", "as", "by", "host-dir", "config-dir"];
/** What a page or a model says goes to a terminal as text: nothing in it may move the cursor or colour what follows. */
export const plain = (s: string): string => s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, " ");
const lines = (s: string): string => s.split("\n").map(plain).join("\n");
const count = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;

/** The words of contracts/knowledge.md, the same as on the screen. */
export function sayQuestion(v: QuestionView): string {
  const out: string[] = [], pages = (xs: { scope: string; page: string }[]): string => xs.map((p) => `${p.page} (${SCOPE_WORDS[p.scope as Scope]})`).join(", ");
  if (v.state === "answered") out.push(v.text!, "", "Drawn from:", ...v.cited!.map((c) => [`- ${c.title}  (${SCOPE_WORDS[c.scope]}, ${c.page})${c.exists ? "" : ", which is gone now"}`, ...c.flags.map((f) => `    ${sayFlag(f)}`)].join("\n")));
  else if (v.state === "not-found") out.push("The knowledge base does not answer this.", v.read!.length > 0 ? `Read: ${pages(v.read!)}` : "No page was found for it.");
  else if (v.state === "unchecked") out.push(v.removed!.length > 0 || v.cited!.length === 0 ? "This rests on no page that KILN could check. These are the model's words:" : "The model's reply was not in the form KILN can check. These are its words:", "", v.text === "" ? "(it answered nothing)" : v.text!);
  else out.push(v.state === "stopped" ? `There is no answer: ${v.why}.` : v.state === "cancelled" ? "It was stopped." : v.state === "running" ? "It is being answered." : "It waits. Work on features goes first.");
  if (v.missing) out.push("", `Not found: ${v.missing}`);
  for (const [why, words] of [["no such page", "the page does not exist"], ["not read", "the page was not read"]] as const) { const r = v.removed?.filter((x) => x.why === why) ?? []; if (r.length > 0) out.push("", `KILN removed ${count(r.length, "citation")}: ${words} (${r.map((x) => x.name).join(", ")}).`); }
  if (v.heldBack) out.push("", `${count(v.heldBack, "restricted page")} ${v.heldBack === 1 ? "was" : "were"} not sent to ${v.model}. The answer may be incomplete.`);
  if (v.filed) out.push("", `Filed as "${v.filed.page}" in the knowledge of ${SCOPE_WORDS[v.filed.scope as Scope]}.`);
  return lines(out.join("\n"));
}
const asJson = (v: QuestionView, filed?: { page: string; commit: string }): object => ({ ...v, answer: v.text ?? "", citedPages: (v.cited ?? []).map((c) => `${c.scope}:${c.page}`), filedAsPage: v.filed?.page ?? null, commit: filed?.commit ?? null });

interface At { a: BenchArgs; desk: Desk; say(text: string, data: unknown): void; /** Beside the answer: what must be read before it. */ note(text: string): void }
export async function questionCommand(sub: "query" | "questions" | "file" | "stop" | "forget", args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${WIKI_USAGE}`); return 2; };
  const a = benchArgs(args, { values: VALUES, switches: ["json", "yes"] });
  if ("error" in a) return usage(a.error);
  let desk: Desk | undefined;
  try {
    const store = a.one("store"), home = store === undefined ? undefined : factoryHome(store);
    if (sub !== "questions" && sub !== "forget" && store === undefined) return usage("name the running factory with --store <dir>");
    desk = openDesk({ hostDir: a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir: a.one("config-dir") ?? home?.configDir ?? DEFAULT_CONFIG_DIR, by: a.one("by"), vaults: benchVaults() });
    const at: At = { a, desk, say: (text, data) => console.log(a.has("json") ? JSON.stringify(data) : text), note: (text) => (a.has("json") ? console.error(text) : console.log(text)) };
    return await { query, questions, file, stop, forget: drop }[sub](at);
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    if (a.has("json")) console.log(JSON.stringify({ error: (e as Error).message }));
    else console.error((e as Error).message);
    return 1;
  } finally {
    desk?.store.close();
  }
}
const scopeOf = (a: BenchArgs): Scope | undefined => { const v = a.one("vault"), s = SCOPES.find((x) => x === v); if (v !== undefined && !s) throw new Usage(`--vault must be "factory", "workshop" or "team", got "${v}"`); return s; };
const only = (a: BenchArgs, what: string): string => { if (a.words.length !== 1) throw new Usage(what); return a.words[0]; };
/** Where a page may be filed by this person, or why not. Known before a question is sent. */
function target(ctx: KnowledgeCtx, scope: Scope, by: string): "factory" | "workshop" {
  const right = mayWrite(ctx, scope, by);
  if (!right.may) throw new Error(`${right.why}${right.who.length > 0 ? `: ${right.who.join(", ")}` : ""}`);
  return scope as "factory" | "workshop";
}

async function query(x: At): Promise<number> {
  const { a, desk } = x, scope = scopeOf(a), text = a.one("question") ?? a.words.join(" "), as = a.one("file-as"), store = resolve(a.one("store")!);
  if (text.trim() === "") throw new Usage("say what you want to know");
  if (a.has("question") && a.words.length > 0) throw new Usage("ask one question");
  return withFactory(a, desk, async (c, about) => {
    const ctx = knowledgeAt(about, store), into = as === undefined ? undefined : target(ctx, scope ?? "factory", desk.owner), base = ctx.bases.find((b) => b.scope === into);
    if (as !== undefined && base) { const why = await whyNotNamed(base.path, base.scope, as); if (why) throw new Error(why); }
    const keeper = keeperOf(about), q = begin(desk.store, ctx, { factoryId: about.factoryId, text, keeper, ...(scope ? { scopes: [scope] } : {}), ...(a.has("feature") ? { feature: a.one("feature")! } : {}) });
    x.note(plain(sayWho(keeper, q.scopes as Scope[])));
    if (a.has("feature") && as === undefined) x.note(`The brief of "${plain(a.one("feature")!)}" lists the answer once it is filed.`);
    const started = await c.bench.start(q.sessionId);
    if ("refused" in started) { desk.store.forgetKnowledge(q.sessionId); throw new Error(started.detail); } // it was never begun
    x.note(`${shown(q.sessionId)}: you can leave; it goes on. Look again: kiln wiki questions ${shown(q.sessionId)}\n`);
    while (!ENDED.includes(desk.store.session(q.sessionId)?.state ?? "cancelled")) await new Promise((r) => setTimeout(r, 200));
    const now = desk.store.knowledgeQuestion(q.sessionId);
    if (!now) throw new Error("the question was deleted");
    const v = await viewOf(desk.store, now, ctx);
    if (as === undefined || v.state !== "answered") {
      x.say(`${sayQuestion(v)}${as !== undefined ? "\n\nNothing was filed." : v.state === "answered" ? `\n\nOnly you see this. For everybody: kiln wiki file ${v.id} --as <page> --store ${a.one("store")}` : ""}`, asJson(v));
      return ENDED.slice(1).includes(v.state) || (as !== undefined) ? 1 : 0;
    }
    x.note(`${sayQuestion(v)}\n`);
    return put(x, c, ctx, now, into!, as);
  });
}

/** The page is shown, a person says yes, and then it is written. */
async function put(x: At, c: Client, ctx: KnowledgeCtx, q: KnowledgeQuestion, into: "factory" | "workshop", name: string): Promise<number> {
  const { a, desk } = x, d: Draft = await draftPage(desk.store, ctx, q, { into, name, by: desk.owner, ...(a.has("feature") ? { feature: a.one("feature")! } : {}) }), id = shown(q.sessionId);
  x.note(`This would be the page "${name}" in the knowledge of ${SCOPE_WORDS[into]}:\n\n${lines(d.page.text)}${d.restricted ? "\nIt is restricted, because a page that was read for the answer is.\n" : ""}`);
  if (!a.has("yes")) {
    const yes = process.stdin.isTTY && !a.has("json") && (await (async () => { const rl = createInterface({ input: process.stdin, output: process.stdout }); try { return /^y(es)?$/i.test((await rl.question("Write it? [y/N] ")).trim()); } finally { rl.close(); } })());
    if (!yes) { x.say(`Nothing was written. To write it: kiln wiki file ${id} --as ${name}${into === "workshop" ? " --vault workshop" : ""} --yes --store ${a.one("store")}`, { ...asJson(await viewOf(desk.store, q, ctx)), draft: d.page.text }); return 1; }
  }
  const r = (await c.wikiFile(d.page, desk.owner, into)) as { refused?: string; detail?: string; page: string; commit: string };
  if (r.refused !== undefined) throw new Error(r.detail ?? r.refused);
  desk.store.setKnowledgeFiled(q.sessionId, { scope: into, page: name });
  x.say(`Filed: ${r.page} in the knowledge of ${SCOPE_WORDS[into]}, commit ${r.commit.slice(0, 7)}.`, asJson(await viewOf(desk.store, desk.store.knowledgeQuestion(q.sessionId)!, ctx), r));
  return 0;
}
async function file(x: At): Promise<number> {
  const { a, desk } = x, id = only(a, "name one question: kiln wiki questions"), as = a.one("as"), scope = scopeOf(a) ?? "factory";
  if (as === undefined) throw new Usage("name the page: --as <page>");
  const q = named(desk.store, id);
  return withFactory(a, desk, (c, about: BenchAbout) => { const ctx = knowledgeAt(about, resolve(a.one("store")!)); return put(x, c, ctx, q, target(ctx, scope, desk.owner), as); });
}

async function questions(x: At): Promise<number> {
  const { a, desk } = x;
  const ctx = openKnowledge({ store: a.one("store"), configDir: a.one("config-dir"), hostDir: a.one("host-dir") });
  if (a.words.length > 0) { const v = await viewOf(desk.store, named(desk.store, only(a, "name one question")), ctx); x.say(`${plain(v.question)}\n\n${sayQuestion(v)}`, asJson(v)); return 0; }
  const all = await Promise.all(desk.store.knowledgeQuestions().map((q) => viewOf(desk.store, q)));
  x.say(all.length === 0 ? "You have asked nothing yet." : all.map((v) => `${v.id}  ${v.state.padEnd(10)}  ${plain(v.question).slice(0, 80)}`).join("\n"), all.map((v) => asJson(v)));
  return 0;
}
const stop = async (x: At): Promise<number> => {
  const q = named(x.desk.store, only(x.a, "name one question"));
  return withFactory(x.a, x.desk, async (c) => { const r = await c.bench.cancel(q.sessionId); if ("refused" in r) throw new Error(r.detail); x.say(`${shown(q.sessionId)} is stopped. Nothing more is sent for it.`, { id: shown(q.sessionId), state: "cancelled" }); return 0; });
};
const drop = async (x: At): Promise<number> => {
  const q = named(x.desk.store, only(x.a, "name one question")), filed = q.filed;
  forget(x.desk.store, q);
  x.say(`${shown(q.sessionId)} is deleted, with its answer and what was read for it.${filed ? ` The page "${filed.page}" stays.` : ""}`, { id: shown(q.sessionId), forgotten: true });
  return 0;
};
