// r43 T042 (FR-025, FR-060, contracts/explore.md): `kiln explore ask`, `questions`, `keep`, `correct` and `forget`. What a person asks is in their own store; these commands read it there and send only its identifier to the process that has the
// space open.
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { BenchStore } from "#bench/store.ts";
import { ask, confirmed, NoTrace, openPrivate, questionNamed, questionsOf, scannedMaterial, trace, type Answer, type Mine } from "#explore/ask.ts";
import type { Cited, Claim } from "#explore/claims.ts";
import { ExploreError } from "#explore/clone.ts";
import { placeOf, type Corrected, type Kept } from "#explore/keep.ts";
import { withSpace } from "#explore/serve.ts";
import { listSpaces, type Home, type Space } from "#explore/space.ts";
import { drawn, entriesOf, treeOf } from "#explore/trace.ts";
import { short, spaceAnd, Usage, type Desk } from "./explore-commands.ts";
import { budgetOf, inUse, modelFor } from "./explore-model.ts";
import { mayShow, spaceNamed } from "./viewer.ts";
const WIDTH = 100;
const wrapped = (text: string, indent: string): string => { const out = [""]; for (const w of text.split(" ")) { if (out.at(-1) !== "" && out.at(-1)!.length + w.length + 1 > WIDTH) out.push(w); else out[out.length - 1] += `${out.at(-1) === "" ? "" : " "}${w}`; } return out.join(`\n${indent}`); };
/** Files as r44 builds on: `{file, from, to, commit}`. */
const cited = (c: Cited): unknown => { if (!("file" in c)) return c; const { digest: _, ...place } = c; return place; };
const claimJson = (c: Claim): unknown => ({ ...c, citations: c.citations.map(cited) });
const answerJson = (q: Mine): unknown => ({ question: q.id, text: q.text, state: q.state, keptAs: q.keptAs, askedAt: new Date(q.askedAt).toISOString(), ...(q.answer ? { ...q.answer, known: confirmed(q.answer).length > 0, claims: q.answer.claims.map(claimJson), ...(q.answer.trace ? { drawing: drawn(q.answer.trace) } : {}) } : {}) });

export function answerText(q: Mine): string {
  const a = q.answer as Answer, sure = confirmed(a), doubted = a.claims.filter((c) => c.state === "not confirmed"), wide = Math.max(...sure.map((c) => c.label.length), 8) + 2;
  const out: string[] = [];
  if (a.answer) out.push(wrapped(a.answer, ""), "");
  else out.push(a.failed ? `I do not know: ${a.failed}.` : sure.length ? "I do not know more than what a person has said." : "I do not know. Nothing in what I read answers this.", "");
  if (a.trace) out.push(...treeOf(a.trace).map((l) => `  ${l}`), "");
  let n = 0;
  for (const c of [...sure.filter((x) => x.label === "from a person"), ...sure.filter((x) => x.label !== "from a person")]) {
    const pad = " ".repeat(wide + 2);
    if (c.gap) out.push(`  ${"gap".padEnd(wide)}${wrapped(`${c.gap}.`, pad)}`);
    const what = c.step ? `${++n}. ${c.step.does ? `${c.step.does}${c.step.target ? ` ${c.step.target}` : ""}: ` : ""}` : "";
    out.push(`  ${c.label.padEnd(wide)}${wrapped(`${what}${c.text}`, pad)}`, ...(c.replaces ? [`${pad}in place of: ${c.replaces}`] : []), ...c.citations.map((x) => `${pad}${placeOf(x)}`));
  }
  if (doubted.length) out.push(...(sure.length ? [""] : []), ...doubted.map((c) => `  not confirmed  ${wrapped(c.text, " ".repeat(17))}   (${c.why})`));
  if (out.at(-1) !== "") out.push("");
  if (a.trace) out.push("Where it stopped:", ...a.trace.stopped.map((x) => `  ${wrapped(`${x}.`, "  ")}`));
  if (a.unknown.length) out.push(`Not found: ${a.unknown.map((u) => u.replace(/[.;]+$/, "")).join("; ")}.`);
  if (!sure.some((c) => c.label !== "from a person")) out.push(a.read.length ? `Read: ${[...new Set(a.read.map((r) => r.replace(/^code:/, "").replace(/, lines (\d+)-(\d+)$/, ":$1-$2")))].join(", ")}.` : "Nothing was found to read.");
  else if (sure.some((c) => c.label === "inferred")) out.push("Each quotation was found at its place. Whether it proves the statement is for you to judge.");
  if (a.notLookedAt.length) out.push(`Not looked at: ${a.notLookedAt.join("; ")}.`);
  out.push(`Commit ${short(a.commit)}. ${q.keptAs ? `Kept as ${q.keptAs}` : `Private to you${sure.length ? `: kiln explore keep ${q.id}` : `. Delete it: kiln explore forget ${q.id}`}`}`);
  return out.join("\n");
}

/** What can be traced. No model. */
export async function entries(d: Desk, words: string[]): Promise<number> {
  const { s, rest } = words.length === 0 ? { s: await spaceNamed(d.home), rest: undefined } : await spaceAnd(d, words);
  const { m } = await scannedMaterial(s), low = rest?.toLowerCase(), all = (await entriesOf(m)).filter((e) => low === undefined || `${e.kind} ${e.name} ${e.handler ?? ""} ${e.file}`.toLowerCase().includes(low));
  const title = { http: "Requests", job: "Jobs", event: "Events", command: "Commands" }, out: string[] = [];
  for (const kind of ["http", "job", "event", "command"] as const) {
    const mine = all.filter((e) => e.kind === kind), wide = Math.min(50, Math.max(0, ...mine.map((e) => e.name.length)));
    if (mine.length > 0) out.push(`${title[kind]} (${mine.length})`, ...mine.map((e) => `  ${e.name.padEnd(wide)}  ${e.file}:${e.line}${e.handler ? `  ${e.handler}` : ""}`), "");
  }
  if (all.length === 0) out.push(rest === undefined ? "KILN found no entry point: it knows those of common web frameworks, job runners and event libraries, and commands." : `No entry point has "${rest}" in it. All of them: kiln explore entries ${s.name}`, "");
  out.push(`Follow one: kiln explore trace ${s.name} "<name>". Any line of code works too: <file>:<line>. Commit ${short(m.commit)}.`);
  d.say(out.join("\n"), { space: s.name, commit: m.commit, entries: all });
  return 0;
}

export const traceIt = (d: Desk, words: string[]): Promise<number> => asked(d, words, "trace", "name what to follow: an entry point, or <file>:<line>");
export const askIt = (d: Desk, words: string[]): Promise<number> => asked(d, words, "ask", "say what you want to know, in quotes");
async function asked(d: Desk, words: string[], mode: "ask" | "trace", missing: string): Promise<number> {
  if (words.length === 0) throw new Usage(missing);
  const { s, rest } = await spaceAnd(d, words);
  if (rest === undefined) throw new Usage(missing);
  const stopped = new AbortController(), stop = (): void => stopped.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const how = {
      by: d.by, signal: stopped.signal, budgetReached: budgetOf(d.configDir, d.hostDir, s), model: modelFor({ configDir: d.configDir, hostDir: d.hostDir, say: d.tell }), modelId: inUse(s)?.id,
      onWait: () => d.tell("Waiting for the model: it is being loaded, or busy with other work."),
    };
    const q = mode === "trace" ? await trace(d.home, s.name, { ...how, from: rest }) : await ask(d.home, s.name, { ...how, question: rest });
    d.say(`\n${answerText(q)}`, answerJson(q));
    return q.answer?.failed ? 1 : 0;
  } catch (e) {
    if (!(e instanceof NoTrace)) throw e;
    d.say(`${e.message}.\n\nWhat KILN found by itself, without saying what each step does:\n\n${treeOf(e.outline).map((l) => `  ${l}`).join("\n")}${e.outline.stopped.map((x) => `\n\n${x}.`).join("")}`, { error: e.message, outline: e.outline, drawing: drawn(e.outline) });
    return 1;
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}

export async function questions(d: Desk, name: string | undefined): Promise<number> {
  const s = await spaceNamed(d.home, name), store = openPrivate(d.hostDir, d.by);
  try {
    const all = questionsOf(store, s), state = (q: Mine): string => (q.keptAs ? `kept as ${q.keptAs}` : q.state === "complete" ? (q.answer && confirmed(q.answer).length > 0 ? "answered" : "not known") : { waiting: "waiting", running: "being answered", stopped: "stopped, no answer", cancelled: "stopped" }[q.state] ?? "not begun");
    d.say(all.length === 0 ? `You have asked nothing about "${s.name}". Ask: kiln explore ask ${s.name} "<question>"` : `${all.map((q) => `${q.id}  ${q.mode === "trace" ? "trace of " : ""}${q.text.replace(/\s+/g, " ")}\n          ${new Date(q.askedAt).toISOString().slice(0, 10)}, ${state(q)}`).join("\n")}\n\nOnly you can see these. Delete one: kiln explore forget <question>`, all.map(answerJson));
    return 0;
  } finally {
    store.close();
  }
}

/** How many questions this person has about a space. Another person's are not counted, and not mentioned. */
export function askedAbout(hostDir: string, by: string, s: Space): number {
  if (!existsSync(join(hostDir, "bench", "bench.db"))) return 0;
  try { const store = openPrivate(hostDir, by); try { return questionsOf(store, s).length; } finally { store.close(); } } catch { return 0; }
}

/** The space that a question was asked about. */
async function spaceOf(d: Desk, question: string): Promise<string> {
  const store = openPrivate(d.hostDir, d.by);
  try {
    const q = questionNamed(store, question), s = mayShow(await listSpaces(d.home), (x) => x.store).find((x) => x.id === q.space);
    if (!s) throw new ExploreError(`the space that "${question}" was asked about is not here any more`);
    return s.name;
  } finally {
    store.close();
  }
}

export async function keepIt(d: Desk, question: string | undefined): Promise<number> {
  if (question === undefined) throw new Usage("name the question to keep");
  const name = await spaceOf(d, question), as = d.a.one("as"), s = await spaceNamed(d.home, name);
  const k = (await withSpace(d.home, name, { by: d.by }, (x) => x.run({ do: "keep", question, ...(as === undefined ? {} : { as }) }))) as unknown as Kept;
  d.say(`${k.already ? "It is a page already" : "Kept. Everyone who can read this knowledge base can now read the question and the answer"}: ${join(s.knowledge, k.page)}`, { space: name, ...k, path: join(s.knowledge, k.page) });
  return 0;
}

export async function correctIt(d: Desk, words: string[]): Promise<number> {
  const replaces = d.a.one("replaces"), text = d.a.one("with");
  if (words.length === 0) throw new Usage("name the page to correct");
  if (replaces === undefined || text === undefined) throw new Usage('say what is wrong and what is right: --replaces "<text>" --with "<text>"');
  const { s, rest } = await spaceAnd(d, words);
  if (rest === undefined) throw new Usage("name the page to correct");
  const c = (await withSpace(d.home, s.name, { by: d.by }, (x) => x.run({ do: "correct", page: rest, replaces, text }))) as unknown as Corrected;
  d.say(`${c.already ? "This correction was there already" : `Corrected, as said by ${d.by}. It stays when the code is scanned again, and later answers follow it`}: ${join(s.knowledge, c.page)}${c.against === "measured" ? "\nKILN read the replaced statement from the code. If it finds it again, the page shows both, yours first." : ""}`, { space: s.name, ...c, path: join(s.knowledge, c.page) });
  return 0;
}

/** Deletes questions with their answers. One that is being answered is stopped first. */
export async function letGo(home: Home, by: string, store: BenchStore, which: { sessionId: string; state: string; space?: string }[]): Promise<void> {
  const spaces = mayShow(await listSpaces(home), (s) => s.store);
  for (const q of which) {
    const s = spaces.find((x) => x.id === q.space);
    if (["waiting", "running"].includes(q.state)) { if (s) await withSpace(home, s.name, { by }, (x) => x.run({ do: "stop", session: q.sessionId })).catch(() => {}); if (["waiting", "running"].includes(store.session(q.sessionId)?.state ?? "")) store.setState(q.sessionId, "cancelled"); }
    store.forgetExplore(q.sessionId);
  }
}
export async function forget(d: Desk, question: string | undefined): Promise<number> {
  const all = d.a.has("all");
  if ((question === undefined) === !all) throw new Usage(all ? "name one question, or --all, not both" : "name the question to delete, or --all");
  const store = openPrivate(d.hostDir, d.by);
  try {
    const which = all ? store.sessions({ kind: "explore" }).map((s) => ({ sessionId: s.id, state: s.state as string, space: store.exploreQuestion(s.id)?.space, keptAs: store.exploreQuestion(s.id)?.keptAs ?? null })) : [questionNamed(store, question!)];
    await letGo(d.home, d.by, store, which);
    const kept = which.filter((q) => q.keptAs).length;
    d.say(which.length === 0 ? "There was nothing to delete." : `Deleted: ${which.length === 1 ? "the question, its answer and what was read for it" : `${which.length} questions, their answers and what was read for them`}.${kept ? ` ${kept === 1 ? "The page that was kept stays" : `The ${kept} pages that were kept stay`}.` : ""}`, { deleted: which.length, pagesLeft: kept });
    return 0;
  } finally {
    store.close();
  }
}
