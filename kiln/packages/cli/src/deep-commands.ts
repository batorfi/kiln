// r67 T031 (FR-031, d11, contracts/research.md): a deep research in the terminal: `kiln research new`, and what a person does with an id that begins with `r-`. The single question stays with `research-commands.ts`.
import { createInterface } from "node:readline/promises";
import { join } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { DeepError, LENGTHS, missingIn, type Length } from "#bench/deep/brief.ts";
import { factsOf } from "#bench/deep/facts.ts";
import type { Deep } from "#bench/deep/records.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Usage, withFactory } from "./bench-client.ts";
import { benchVaults } from "./bench-port.ts";
import { DeepChanged, DeepService, type BriefGiven } from "./deep-service.ts";
import { briefText, changesText, dollars, howLong, many, pageText, planEdited, planText, planToEdit } from "./deep-words.ts";
import { editText } from "./editor.ts";
import { plain } from "./spike-commands.ts";

const DEFAULT_CONFIG_DIR = join(import.meta.dirname, "../../../../kiln.config");
export const DEEP_USAGE = `usage: kiln research new ["what it is about"] --store <dir> [--question "…"]... [--length short|standard|deep] [--for "who reads it"] [--sources industrial|academic|both] [--web <address>]... [--note <id>]... [--from-concept <name>] [--no-factory] [--without <page>]...    asks for what is missing
       kiln research brief <id> --store <dir>    with the same options, changes it
       kiln research answer <id> ["…"] --store <dir> [--take] [--skip] [--enough]
       kiln research plan <id> --store <dir> [--edit] [--again "what shall be different"]
       kiln research approve <id> --store <dir> [--digest <digest>] [--wait]
       kiln research list --store <dir>
       kiln research read <id> --store <dir> [--part <part>] [--version <n>]
       kiln research diff <id> --store <dir> [--from <n>]
       kiln research comment <id> <part> "…" --store <dir> [--words "…"] [--take-back <n>]
       kiln research edit <id> <part> ["your words"] --store <dir>    without them, in your editor
       kiln research revise <id> --store <dir> [--wait]
       kiln research back-to <id> <version> --store <dir>
       kiln research again <id> --store <dir>    writes once more what it means for the factory
       kiln research source <id> <number> <industrial or academic> --store <dir>
       kiln research stop <id> --store <dir>
       kiln research go-on <id> --store <dir> [--most <dollars>] [--write-now] [--wait]
       kiln research complete <id> --store <dir> [--digest <digest>] [--name <page>]
       kiln research take-back <id> --store <dir>
       kiln research drop <id> --store <dir>
       all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]`;
const VALUES = ["store", "question", "length", "for", "sources", "web", "note", "from-concept", "without", "again", "digest", "part", "version", "from", "words", "take-back", "most", "name", "by", "host-dir", "config-dir"];
const SWITCHES = ["json", "wait", "no-factory", "take", "skip", "enough", "edit", "write-now"];
const SUBS = ["new", "brief", "answer", "approve", "list", "read", "diff", "comment", "edit", "revise", "back-to", "again", "source", "stop", "go-on", "complete", "take-back", "drop"];
/** Whether these words are for a deep research. `plan` is for both kinds: the id tells which. */
export const isDeep = (args: readonly string[]): boolean => SUBS.includes(args[0] ?? "") || (["plan", "confirm", "cancel", "status", "show"].includes(args[0] ?? "") && /^r-/.test(args[1] ?? ""));
const OTHER: Record<string, string> = { confirm: "approve", cancel: "stop", status: "list", show: "read" };

export interface Played { ask?: (q: string) => Promise<string>; edit?: (text: string, name: string) => Promise<string | null> }
interface At { s: DeepService; a: BenchArgs; ask: ((q: string) => Promise<string>) | null; edit: (text: string, name: string) => Promise<string | null>; say(text: string, data: unknown): void; /** Beside the answer: only where a person watches. */ tell(text: string): void; waits: boolean }

export async function deepCommand(args: string[], played: Played = {}): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${DEEP_USAGE}`); return 2; }, a = benchArgs(args, { values: VALUES, switches: SWITCHES });
  if ("error" in a) return usage(a.error);
  const [said, id, ...rest] = a.words, sub = OTHER[said!] ?? said!, json = a.has("json");
  let desk: Desk | undefined, rl: ReturnType<typeof createInterface> | undefined;
  const people = !json && (played.ask !== undefined || process.stdin.isTTY === true), ask = !people ? null : (played.ask ?? ((q: string) => (rl ??= createInterface({ input: process.stdin, output: process.stdout })).question(plain(q))));
  try {
    const d = (desk = openDesk({ hostDir: a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir: a.one("config-dir") ?? DEFAULT_CONFIG_DIR, by: a.one("by"), vaults: benchVaults() }));
    return await withFactory(a, d, async (c, about) => {
      const s = new DeepService({ desk: d, about, storeDir: a.one("store")!, port: c.bench, ingest: (source, text, focus, by, tier, p) => c.wikiIngest(source, text, focus || undefined, by, tier, p) as never, revert: (unit, by, tier) => c.wikiRevert(unit, by, tier) as never });
      const x: At = { s, a, ask, edit: async (t, n) => { rl?.close(); rl = undefined; return (played.edit ?? editText)(t, n); }, say: (text, data) => console.log(json ? JSON.stringify(data) : plain(text)), tell: (text) => { if (!json) console.log(plain(text)); }, waits: people || a.has("wait") };
      if (sub === "new") return begin(x, a.words.slice(1).join(" "));
      if (sub === "list") return list(x);
      if (id === undefined) throw new Usage("name one research: kiln research list shows them");
      s.must(id); // its sentence says what is wrong with a name
      return run(x, sub, id, rest);
    });
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    if (json) console.log(JSON.stringify({ error: (e as Error).message, ...(e instanceof DeepChanged ? { now: e.now } : {}) })); else console.error(plain((e as Error).message));
    return 1;
  } finally { rl?.close(); desk?.store.close(); }
}
const mine = (x: At): string => ` --store ${x.a.one("store")}`;
const number = (v: string | undefined, what: string): number => { if (v === undefined || !/^\d{1,6}$/.test(v)) throw new Usage(`${what} is a number`); return Number(v); };
const none = (rest: string[]): void => { if (rest.length > 0) throw new Usage(`"${rest[0]}" was not expected`); };

async function run(x: At, sub: string, id: string, rest: string[]): Promise<number> {
  const { s, a, say } = x;
  switch (sub) {
    case "brief": none(rest); return changeBrief(x, id);
    case "answer": return answer(x, id, rest.join(" "));
    case "plan": none(rest); return plan(x, id);
    case "approve": none(rest); return approve(x, id);
    case "read": none(rest); return read(x, id);
    case "diff": { none(rest); const c = s.changes(id, a.has("from") ? number(a.one("from"), "a version") : undefined); say(changesText(c), c); return 0; }
    case "comment": {
      if (a.has("take-back")) { none(rest); s.uncomment(id, number(a.one("take-back"), "a comment")); say("The comment is taken back.", { id }); return 0; }
      const [part, ...words] = rest; if (!part || words.length === 0) throw new Usage(`say which part, and what about it: kiln research comment ${id} answers/2 "…"`);
      const c = s.comment(id, { part, text: words.join(" "), ...(a.has("words") ? { words: a.one("words")! } : {}) }); say(`Comment ${c.n} stands beside ${part}. When all are there: kiln research revise ${id}${mine(x)}`, c); return 0;
    }
    case "edit": return edit(x, id, rest);
    case "revise": none(rest); await s.revise(id); return follow(x, id, "KILN revises the page: only the parts that your comments are about.");
    case "back-to": { const v = s.backTo(id, number(rest[0], "a version")); none(rest.slice(1)); say(`The page is as version ${rest[0]} was. It is version ${v.n} now, and nothing is lost.`, { id, version: v.n }); return 0; }
    case "again": none(rest); await s.meaningAgain(id); return follow(x, id, "KILN writes once more what it means for the factory.");
    case "source": { const n = number(rest[0], "a source"), kind = rest[1] ?? ""; none(rest.slice(2)); s.source(id, n, kind); say(`Source ${n} is ${kind}.`, { id, source: n, kind }); return 0; }
    case "stop": { none(rest); const r = await s.stop(id); say(r.state === "review" ? "The revision is stopped. The page is as it was." : `It is stopped, and what was found is kept. Go on: kiln research go-on ${id}${mine(x)}`, { id, state: r.state }); return 0; }
    case "go-on": {
      none(rest); const most = a.one("most"), usd = most === undefined ? undefined : Number(most.replace(/^\$/, ""));
      if (usd !== undefined && !(usd > 0)) throw new Usage("--most is an amount in dollars, such as 2.50");
      if (a.has("write-now")) { if (usd !== undefined) throw new Usage("--most is to go on, --write-now to end it with what is there"); await s.writeNow(id); return follow(x, id, "KILN writes the page from what is there."); }
      await s.goOn(id, usd); return follow(x, id, "It goes on.");
    }
    case "complete": none(rest); return complete(x, id);
    case "take-back": none(rest); await s.takeBack(id); say(`It is out of the knowledge base, and waits for your review again: kiln research read ${id}${mine(x)}`, { id, state: "review" }); return 0;
    case "drop": {
      none(rest); const { ask } = x, sure = ask ? /^y(es)?$/i.test((await ask(`Drop ${id} with all that was found? It cannot be undone. [y]es, [n]o: `)).trim()) : true;
      if (!sure) { say("It is kept.", { id }); return 1; } await s.drop(id); say(`${id} is dropped.`, { id, dropped: true }); return 0;
    }
    default: throw new Usage(`"${sub}" is not known`);
  }
}

// ── the brief ──
function given(x: At, scope = ""): BriefGiven {
  const { a } = x, sources = a.one("sources");
  if (sources !== undefined && !["industrial", "academic", "both"].includes(sources)) throw new Usage("--sources is industrial, academic or both");
  return {
    ...(scope ? { scope } : {}), ...(a.has("question") ? { questions: a.all("question") } : {}), ...(a.has("length") ? { length: a.one("length")! } : {}), ...(a.has("for") ? { audience: a.one("for")! } : {}), ...(sources ? { sources: sources === "both" ? ["industrial", "academic"] : [sources] } : {}),
    ...(a.has("web") ? { addresses: a.all("web") } : {}), ...(a.has("note") ? { notes: a.all("note") } : {}), ...(a.has("from-concept") ? { concept: a.one("from-concept")! } : {}), ...(a.has("no-factory") ? { factory: false } : {}),
  };
}
/** The pages that are offered, without those that the person takes out. */
async function withPages(x: At, g: BriefGiven, concept?: string): Promise<BriefGiven> {
  if (!x.a.has("without")) return g;
  const out = x.a.all("without"), pages = (await x.s.offer(concept)).pages, odd = out.find((n) => !pages.some((p) => p.id === n));
  if (odd) throw new DeepError(`"${odd.slice(0, 60)}" is not among the pages it would read: ${pages.map((p) => p.id).join(", ") || "none"}`);
  return { ...g, pages: pages.filter((p) => p.read && !out.includes(p.id)).map((p) => p.id) };
}
async function begin(x: At, scope: string): Promise<number> {
  const { s, a, ask } = x; let g = given(x, scope);
  const offer = await s.offer(g.concept);
  if (ask) {
    const said = async (q: string): Promise<string> => (await ask(q)).trim();
    if (!g.scope) g.scope = await said("What is it about, and what does not belong to it? ");
    if (!g.questions) { g.questions = []; for (let n = 1; n <= 3; n++) { const q = await said(`Question ${n}${n > 1 ? " (Enter to leave it out)" : ""}: `); if (q === "") break; g.questions.push(q); } }
    if (!g.length) { for (const l of offer.lengths) x.tell(`  ${l.length}: about ${l.pages} pages, at most ${l.sources} sources${l.minutes ? `, ${howLong(l.minutes)}` : ""}${"why" in offer.model || offer.model.locality === "local" ? "" : `, at most ${dollars(l.mostUsd)}`}`); const l = (await said("Length [s]hort, s[t]andard, [d]eep: ")).toLowerCase(); g.length = ({ s: "short", t: "standard", d: "deep", "": "standard" } as Record<string, string>)[l] ?? l; if (!Object.hasOwn(LENGTHS, g.length as Length)) throw new DeepError(`a length is short, standard or deep, and not "${l.slice(0, 20)}"`); }
    if (!g.audience) g.audience = await said("Who reads it? ");
    if (!g.sources) { const k = (await said("Sources [i]ndustrial, [a]cademic, [b]oth: ")).toLowerCase(); g.sources = k.startsWith("i") ? ["industrial"] : k.startsWith("a") ? ["academic"] : ["industrial", "academic"]; }
    if (g.factory === undefined && !a.has("without")) {
      const f = await said(`Is it for the factory ${offer.factory}? KILN then says what it means there. [y]es, [n]o: `); g.factory = !/^n/i.test(f);
      const reads = offer.pages.filter((p) => p.read);
      if (g.factory && reads.length > 0) {
        x.tell(`  It reads: ${reads.map((p) => `${p.id} (${p.title}, version ${p.version})`).join("; ")}${"why" in offer.model ? "" : `. They go to ${offer.model.model}, at ${offer.model.at}`}.`);
        const out = (await said("  Names of those it shall not read (Enter for none): ")).split(/[,\s]+/).filter(Boolean), odd = out.find((n) => !reads.some((p) => p.id === n)); if (odd) throw new DeepError(`"${odd.slice(0, 60)}" is not among them`);
        g.pages = reads.filter((p) => !out.includes(p.id)).map((p) => p.id);
      }
    }
  } else {
    const missing = [...(g.scope ? [] : ["what it is about"]), ...(g.questions ? [] : ["--question"]), ...(g.audience ? [] : ["--for"])];
    if (missing.length > 0) throw new Usage(`the brief needs ${missing.join(", ")}`);
  }
  g = await withPages(x, g, g.concept);
  const r = await s.start(g), missing = missingIn(s.deep.brief(r.id));
  if (missing.length > 0) { x.say(`${r.id} is kept as a brief. It does not say yet: ${missing.join(", ")}. Add it: kiln research brief ${r.id}${mine(x)}`, { id: r.id, state: "brief", missing }); return 1; }
  await s.brief(r.id, {}, true);
  return follow(x, r.id, `${r.id}: KILN reads your brief, and asks what is not clear. Nothing is searched yet.`);
}
async function changeBrief(x: At, id: string): Promise<number> {
  const g = await withPages(x, given(x), x.a.one("from-concept") ?? x.s.deep.brief(id).concept?.id);
  if (Object.keys(g).length === 0) { const b = x.s.deep.brief(id); x.say(`${id}\n${briefText(b)}`, { id, brief: b }); return 0; }
  const r = await x.s.brief(id, g), b = x.s.deep.brief(id), missing = missingIn(b);
  if (missing.length > 0) { x.say(`${briefText(b)}\nIt does not say yet: ${missing.join(", ")}.`, { id, state: r.state, missing }); return 1; }
  if (r.state === "brief") await x.s.brief(id, {}, true);
  return follow(x, id, `${briefText(b)}\nKILN reads the brief as it is now.`);
}

// ── its questions and the plan ──
const openQuestion = (s: DeepService, id: string) => s.deep.questions(id).find((q) => q.decided === null);
async function answer(x: At, id: string, words: string): Promise<number> {
  const hows = (["take", "skip", "enough"] as const).filter((k) => x.a.has(k)), q = openQuestion(x.s, id);
  if (hows.length + (words ? 1 : 0) > 1) throw new Usage("one answer at a time");
  if (hows.length === 0 && !words) { if (!q) throw new DeepError("KILN has no question now"); sayQuestion(x, id); return 0; }
  await x.s.answer(id, q?.n ?? 0, words ? { say: words } : hows[0]!);
  return follow(x, id);
}
function sayQuestion(x: At, id: string): void {
  const all = x.s.deep.questions(id), q = openQuestion(x.s, id)!;
  x.say(`KILN asks, ${q.n} of ${all.length}\n${q.question}\n  ${q.why}\n  Suggested: ${q.suggestion}${x.ask ? "" : `\nAnswer: kiln research answer ${id} "…"${mine(x)}, or --take, --skip, --enough`}`, { id, state: "asking", question: q });
}
function sayPlan(x: At, id: string): void {
  const p = x.s.planOf(id); if (!p) throw new DeepError(`${id} has no plan yet`);
  x.say(`${id}\n${planText(p)}${p.approvedAt ? "" : `\nApprove it: kiln research approve ${id} --digest ${p.digest.slice(0, 8)}${mine(x)}\nChange it:  kiln research plan ${id} --edit${mine(x)}`}`, { id, state: x.s.must(id).state, plan: p });
}
async function plan(x: At, id: string): Promise<number> {
  const { s, a } = x;
  if (a.has("again")) { if (a.has("edit")) throw new Usage("--edit or --again"); await s.planAgain(id, a.one("again")!); return follow(x, id, "KILN makes another plan."); }
  if (a.has("edit")) {
    const p = s.planOf(id); if (!p || s.must(id).state !== "plan") throw new DeepError("there is no plan that could be changed now");
    const was = planToEdit(p.title, p.sections), next = await x.edit(was, "plan.md");
    if (next === null) throw new DeepError("no editor is set: set EDITOR to the one you use, such as EDITOR=vim");
    if (next !== was) { if (s.planOf(id)!.digest !== p.digest) throw new DeepError("the plan was changed in another place meanwhile: read it again"); const e = planEdited(next); s.changePlan(id, e.sections, e.title); }
  }
  sayPlan(x, id); return 0;
}
async function approve(x: At, id: string): Promise<number> {
  const { s, a, ask } = x, p = s.planOf(id); let digest = a.one("digest");
  if (!p) throw new DeepError(`${id} has no plan yet`);
  if (digest !== undefined && digest.length < 8) throw new Usage("a digest has at least 8 characters");
  if (digest === undefined) {
    sayPlan(x, id); if (!ask || p.approvedAt) return p.approvedAt ? 0 : 1;
    if (!/^y(es)?$/i.test((await ask("Nothing has been searched yet. Start it? [y]es, [n]o: ")).trim())) { x.tell("Nothing was started."); return 1; }
    digest = p.digest;
  }
  await s.approve(id, digest);
  return follow(x, id, `${id} runs. Work on features goes first. You can leave with Ctrl-C: it goes on.`);
}

// ── what it does now ──
const RUNS: Deep["state"][] = ["planning", "researching", "writing", "revising"];
export function where(s: DeepService, id: string): string {
  const r = s.must(id), row = s.list().find((l) => l.id === id)!, read = s.deep.approved(id) ? `, ${many((s.progress(id) as { sources: unknown[] }).sources.length, "source")}, ${dollars(row.usd)}` : "";
  return { brief: "a brief that is not finished", asking: row.waits ? "KILN has a question" : "KILN reads the brief", planning: "KILN makes a plan", plan: "its plan waits for you", researching: `${row.sections?.[0]} of ${row.sections?.[1]} sections${read}`, writing: `KILN writes the page${read}`, review: "the page waits for your review", revising: "KILN revises the page", stopped: `stopped: ${r.says ?? ""}`, completed: `in the knowledge base: ${row.page}` }[r.state];
}
/** Goes with it until a person is next. Where nobody watches it says where it stands, unless `--wait` was given. */
async function follow(x: At, id: string, first?: string): Promise<number> {
  const { s } = x; if (first) x.tell(first);
  if (!x.waits) { x.say(`${id}: ${where(s, id)}`, { id, state: s.must(id).state }); return 0; }
  let said = "";
  for (;;) {
    const r = s.must(id), q = r.state === "asking" ? openQuestion(s, id) : undefined;
    if (q) {
      sayQuestion(x, id); if (!x.ask) return 0;
      const w = (await x.ask("[t]ake it, [s]kip, [n]o more questions, or your own answer: ")).trim(), how = ({ t: "take", s: "skip", n: "enough" } as const)[w.toLowerCase() as "t"];
      if (w !== "") await s.answer(id, q.n, how ?? { say: w });
      continue;
    }
    if (r.state === "plan") { sayPlan(x, id); return 0; }
    if (r.state === "review") { x.say(`The page is ready: kiln research read ${id}${mine(x)}`, { id, state: r.state, version: s.deep.version(id)?.n }); return 0; }
    if (r.state === "stopped") { x.say(`It is stopped: ${r.says ?? "nobody said why"}. What was found is kept. Go on: kiln research go-on ${id}${mine(x)}`, { id, state: r.state, why: r.why, says: r.says }); return 1; }
    if (r.state === "completed" || r.state === "brief") { x.say(where(s, id), { id, state: r.state }); return 0; }
    const now = where(s, id); if (now !== said && RUNS.includes(r.state)) { x.tell(`  ${now}`); said = now; }
    await new Promise((w) => setTimeout(w, 400));
  }
}
function list(x: At): number {
  const all = x.s.list();
  x.say(all.length === 0 ? `No research yet. Begin one: kiln research new${mine(x)}` : all.map((r) => `${r.id}  ${r.title}\n    ${r.length}; ${where(x.s, r.id)}`).join("\n"), all);
  return 0;
}

// ── the page ──
function read(x: At, id: string): number {
  const { s, a } = x, n = a.has("version") ? number(a.one("version"), "a version") : undefined, v = s.deep.version(id, n);
  if (!v) throw new DeepError(n === undefined ? `${id} has no page yet: ${where(s, id)}` : `there is no version ${n}`);
  const last = s.deep.version(id)!.n === v.n, comments = s.deep.comments(id).filter((c) => c.version === v.n || (last && c.state === "open"));
  x.say(`${pageText(v, factsOf(s.h.desk.store, id), s.deep.brief(id).factory, comments, a.one("part"))}${a.has("part") || s.must(id).state !== "review" || !last ? "" : `\n\nOnly you see this page.\nComment on it: kiln research comment ${id} answers/1 "…"${mine(x)}\nComplete it:   kiln research complete ${id}${mine(x)}`}`, { id, version: v, comments });
  return 0;
}
async function edit(x: At, id: string, [part, ...words]: string[]): Promise<number> {
  const { s } = x, v = s.deep.version(id), p = v?.parts.find((q) => q.id === part);
  if (!part) throw new Usage(`say which part: kiln research edit ${id} summary`); if (!v || !p) throw new DeepError(`${id} has no part "${part.slice(0, 40)}"`);
  const text = words.length > 0 ? words.join(" ") : await x.edit(p.text, "part.md");
  if (text === null) throw new DeepError("no editor is set: give your words after the part, or set EDITOR to the editor you use");
  const next = s.edit(id, { part, text, digest: v.digest });
  x.say(next.n === v.n ? "Nothing was changed." : `${part} has your words now. A revision leaves them as they are. The page is version ${next.n}.`, { id, version: next.n }); return 0;
}
async function complete(x: At, id: string): Promise<number> {
  const { s, a, ask } = x, name = a.one("name"); let digest = a.one("digest");
  if (digest !== undefined && digest.length < 8) throw new Usage("a digest has at least 8 characters");
  if (digest === undefined && s.must(id).state !== "completed") {
    const c = await s.completing(id, name), open = s.deep.comments(id, "open").length;
    x.say([
      `The page "${c.name}" for the knowledge base of this workshop. Everybody in the workshop can read it.`, "", c.text, ...(c.meaning ? ["", "── Kept with the factory, for its people alone ──", c.meaning] : []), "",
      ...(c.names.length > 0 ? ["People without this factory would read:", ...c.names.map((n) => `  "${n.word}", in ${n.part}`)] : []), ...(open > 0 ? [`${many(open, "comment")} ${open === 1 ? "is" : "are"} open: nothing was done about ${open === 1 ? "it" : "them"} yet.`] : []), ...(c.restricted ? ["It is marked as restricted."] : []),
      ...(c.may.workshop !== true ? [c.may.workshop] : []), ...(c.meaning && c.may.factory !== true ? [`The part about the factory is left out: ${c.may.factory}`] : []), ...(c.taken ? [`The workshop has a page "${c.name}" already: choose another name with --name`] : []),
      ...(ask ? [] : [`Complete it: kiln research complete ${id} --digest ${c.digest.slice(0, 12)}${name ? ` --name ${name}` : ""}${mine(x)}`]),
    ].join("\n"), c);
    if (!ask || c.taken || c.may.workshop !== true) return 1;
    if (!/^y(es)?$/i.test((await ask("Put it into the knowledge base? [y]es, [n]o: ")).trim())) { x.tell("Nothing was added."); return 1; }
    digest = c.digest;
  }
  const k = await s.complete(id, digest ?? "", name);
  x.say(`It is in the knowledge base of this workshop: ${k.page}${k.meaning ? `\nWhat it means for this factory: ${k.meaning.page}` : ""}\nKILN looks now which pages belong with it, and which concepts could lead to it: kiln concept links${mine(x)}`, k); return 0;
}
