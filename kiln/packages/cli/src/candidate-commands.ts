// `kiln candidate` (r35 T029, contracts/bench.md): possible features of a factory, with what is known about each. Nothing here changes the roadmap. What others will see is shown before it is sent.
import { randomBytes } from "node:crypto";
import { MOST, type Candidate, type CandidateCommand } from "#contracts/candidate.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { inPlain } from "#bench/spike/command.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Usage, withFactory, type Client } from "./bench-client.ts";
import { benchVaults } from "./bench-port.ts";
import { afterwards, asKept, candidatesOf, change, evidenceOf, evidencePage, mustCandidate, prepare, propose as send, type Act, type CandidateView, type Proposal, viewsOf } from "./candidate-service.ts";
import { agreed, arrival } from "./bench-team-commands.ts";
import { prepareToTeam, toTeam } from "./bench-team.ts";
import { knowledgeAt, openKnowledge, type KnowledgeCtx } from "./knowledge-service.ts";
import { terminal, type Asker } from "./spike-commands.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln candidate list [--all]                                 --all: merged and closed ones too
       kiln candidate show <candidate>
       kiln candidate propose --name "…" --sentence "…" [--assumes "…"]... [--from <note, research or spike>] [--yes]
       kiln candidate evidence <candidate> --page <page> | --shared <id> [--says "…"] [--proves <number of an assumption>]... [--yes]
       kiln candidate edit <candidate> [--name "…"] [--sentence "…"] [--assumes "…"]... [--drop <number>]... [--unproven <number>]... [--without <page>]... [--yes]
       kiln candidate merge <candidate> --into <candidate> [--yes]
       kiln candidate close <candidate> --because "…" | reopen <candidate> --because "…"
       kiln candidate to-roadmap <candidate> [--serves <requirement>]... [--yes]      a proposed row that waits for a person
       kiln candidate to-team <candidate> [--yes]                                     a proposal that the Deciders of the team sign
       all: --store <dir> [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]
       all but list and show need the factory running (--vault-path <dir>: its knowledge, for a list without it). Work that belongs to a candidate: kiln note link`;
const VALUES = ["name", "sentence", "assumes", "from", "page", "shared", "says", "proves", "drop", "unproven", "without", "into", "because", "serves", "store", "vault-path", "by", "host-dir", "config-dir"];
interface At { a: BenchArgs; desk: Desk; asker: Asker; store: string; say(text: string, data: unknown): void }

export async function candidateCommand(args: string[], asker: Asker = terminal): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; };
  const a = benchArgs(args, { values: VALUES, switches: ["all", "yes", "json"] });
  if ("error" in a) return usage(a.error);
  const [sub, ...rest] = a.words, act = sub === undefined || !Object.hasOwn(ACTS, sub) ? undefined : ACTS[sub], store = a.one("store");
  if (!act) return usage(sub === undefined ? "say what to do" : `"${sub}" is not something a candidate can do`);
  if (!store) return usage("name the factory with --store <dir>");
  let desk: Desk | undefined;
  try {
    desk = openDesk({ hostDir: a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir: a.one("config-dir") ?? DEFAULT_CONFIG_DIR, by: a.one("by"), vaults: benchVaults() });
    return await act({ a, desk, asker, store, say: (text, data) => console.log(a.has("json") ? JSON.stringify(data) : text) }, rest);
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    if (a.has("json")) console.log(JSON.stringify({ error: (e as Error).message }));
    else console.error((e as Error).message);
    return 1;
  } finally { desk?.store.close(); }
}
const only = (rest: string[]): string => { if (rest.length !== 1) throw new Usage("name one candidate"); return rest[0]!; };
export const actOf = (c: Client): Act => (command, by) => c.candidate(command, by);

// ── words ──
const plain = (t: string): string => inPlain(t).text.replaceAll("\n", " ");
const who = (p: string): string => plain(p.replace(/^human@/, ""));
const day = (at: number): string => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const FROM: Record<Candidate["from"], string> = { note: "from a note", research: "from a research", spike: "from a spike", page: "from a knowledge page", feed: "from the Feed", gap: "from a gap that the planner named", person: "" };
export const took = (w: CandidateView["work"]): string => (w.research + w.spikes === 0 ? "" : `${[w.research > 0 ? plural(w.research, "research", "researches") : "", w.spikes > 0 ? plural(w.spikes, "spike") : ""].filter(Boolean).join(", ")}: ${w.minutes < 60 ? `${w.minutes} min` : `${Math.floor(w.minutes / 60)} h ${w.minutes % 60} min`}, $${w.usd.toFixed(2)}`);
const stateLine = (c: CandidateView): string => (c.state === "closed" ? `Closed by ${who(c.closed!.by)} on ${day(c.closed!.at)}: "${plain(c.closed!.because)}"` : c.state === "merged" ? `Merged into ${c.into}` : c.state === "proposed" ? `Proposed for the roadmap, as ${c.row}. A person decides` : c.state === "on-roadmap" ? `On the roadmap${c.row ? `, as row ${c.row}` : ""}` : "");
/** What everybody in the factory sees of it. */
export function text(c: CandidateView): string {
  const work = took(c.work), state = stateLine(c);
  return [
    `${plain(c.name)}`, `${plain(c.sentence)}\n`, ...(state ? [`${state}\n`] : []), c.readiness.because, ...(c.suggests ? [c.suggests] : []),
    ...(c.evidence.length > 0 ? [`\nEvidence\n${c.evidence.map((e) => `  ${plain(e.title)}  (${plain(e.ref)})\n${[e.labels, plain(e.says), ...e.flags.map(plain), ...(e.why ? [`It does not count towards "ready": ${e.why}`] : [])].filter(Boolean).map((l) => `    ${l}`).join("\n")}`).join("\n")}`] : []),
    ...(c.assumptions.length > 0 ? [`\nAssumptions\n${c.assumptions.map((x, i) => `  ${i + 1}  ${plain(x.text)}  ${x.proven ? `(proven by ${plain(x.proof!)})` : x.proof ? `(unproven: ${plain(x.proof)} no longer counts)` : "(unproven)"}`).join("\n")}`] : []),
    `\nProposed by ${who(c.by)}${FROM[c.from] ? `, ${FROM[c.from]}` : ""}, on ${day(c.at)}`, ...(c.reopened && c.state === "open" ? [`Opened again by ${who(c.reopened.by)} on ${day(c.reopened.at)}: "${plain(c.reopened.because)}"`] : []), ...(work ? [`Work so far: ${work}`] : []),
  ].join("\n");
}

/** A running factory says itself where its knowledge is. One that does not run is read as `kiln wiki search` reads it. */
async function knowledge({ a, desk, store }: At): Promise<KnowledgeCtx> {
  const running = await connect(channelSocketPath(store)).catch(() => null);
  if (running) try { const about = await running.bench.about(); if (!("refused" in about)) return knowledgeAt(about, store); } finally { running.close(); }
  return openKnowledge({ store, configDir: a.one("config-dir"), hostDir: desk.hostDir, vaultPath: a.one("vault-path") });
}
/** Shown first, then sent. The answer is a person's at the terminal, or --yes. */
async function agree({ a, asker, say }: At, shown: string, question: string, data: object): Promise<boolean> {
  if (a.has("yes")) { if (!a.has("json")) console.log(`${shown}\n`); return true; }
  const answer = a.has("json") ? null : await asker.ask(`${shown}\n\n${question} [y/N] `);
  if (answer !== null && /^y(es)?$/i.test(answer)) return true;
  say(answer === null ? `${shown}\n\nNothing was done. To agree: --yes` : "Nothing was done.", { needs: "yes", ...data });
  return false;
}
const numbered = (a: BenchArgs, flag: string, c: Candidate): string[] => a.all(flag).map((n) => { const x = c.assumptions[Number(n) - 1]; if (!/^\d+$/.test(n) || !x) throw new Usage(`--${flag} takes the number of an assumption, as "kiln candidate show ${c.id}" lists them`); return x.text; });
const after = async (x: At, k: KnowledgeCtx, id: string, words: string): Promise<number> => { const [v] = await viewsOf(k, [await mustCandidate(x.store, id)]); x.say(words, v); return 0; };

// ── acts ──
async function list(x: At, rest: string[]): Promise<number> {
  if (rest.length > 0) throw new Usage(`"${rest[0]}" was not expected`);
  const all = (await candidatesOf(x.store)).filter((c) => x.a.has("all") || !["merged", "closed"].includes(c.state)), views = await viewsOf(await knowledge(x), all);
  x.say(views.length === 0 ? (x.a.has("all") ? "no candidate yet" : "no candidate is open (merged and closed ones: --all)") : `${views.map((v) => `${v.id}  ${plain(v.name)}\n               ${stateLine(v) || v.readiness.because}`).join("\n")}\n\nThis list has no order and decides nothing. Only a person at the Roadmap gate adds a feature.`, views);
  return 0;
}
async function show(x: At, rest: string[]): Promise<number> {
  const c = await mustCandidate(x.store, only(rest)), [v] = await viewsOf(await knowledge(x), [c]), mine = x.desk.store.links.all(c.id).map((l) => l.id);
  x.say(`${v!.id}  ${text(v!)}${mine.length > 0 ? `\n\nOnly you see this: it is linked to ${mine.join(", ")}` : ""}`, { ...v, mine });
  return 0;
}
/** What a person confirms: the words that others will see, and what is like it already. */
export async function proposalText(k: KnowledgeCtx, p: Proposal): Promise<{ shown: string; candidate: CandidateView; like: CandidateView[] }> {
  const [seen] = await viewsOf(k, [p.seen]), like = await viewsOf(k, p.like);
  const shown = [
    `What others will see:\n\n${text(seen!)}`,
    ...(p.link ? [`\n${p.link.what === "feed" ? "The item itself" : p.link.id} stays private. Others see that there is one, not what it says.${p.link.what === "note" || p.link.what === "feed" ? "" : " Its time and cost count into the totals of the candidate, without your name."}`] : []),
    ...like.map((c) => `\n${c.state === "closed" ? "Something like it was closed before" : "Something like it is there already"}: ${c.id}  ${plain(c.name)}${c.state === "closed" ? `\n${stateLine(c)}` : ""}`),
  ].join("\n");
  return { shown, candidate: seen!, like };
}
async function propose(x: At, rest: string[]): Promise<number> {
  const { a, desk, store } = x;
  if (rest.length > 0 || !a.has("name") || !a.has("sentence")) throw new Usage("give it a name and one sentence");
  return withFactory(a, desk, async (client, about) => {
    const p = await prepare(desk, store, about.factoryId, `cd-${randomBytes(5).toString("hex")}`, { name: a.one("name"), sentence: a.one("sentence"), assumptions: a.all("assumes"), from: a.one("from") }), k = knowledgeAt(about, store);
    const { shown, candidate, like } = await proposalText(k, p);
    if (!(await agree(x, shown, "Propose it?", { candidate, like }))) return 1;
    const made = await send(desk, about.factoryId, actOf(client), p);
    return after(x, k, made.id, `${made.id} is a candidate now. Everybody in this factory sees it.\nAdd what is known: kiln candidate evidence ${made.id} --page <page> --store ${store}`);
  });
}
async function evidence(x: At, rest: string[]): Promise<number> {
  const { a, desk, store } = x, id = only(rest);
  if (a.has("page") === a.has("shared")) throw new Usage("name a page that others can read, --page factory/<page>, or a result that was shared with the team, --shared <id>");
  const given = a.has("page") ? a.one("page")! : `shared/${a.one("shared")!.replace(/^shared\//, "")}`;
  return withFactory(a, desk, async (client, about) => {
    const k = knowledgeAt(about, store), c = await mustCandidate(store, id), proves = numbered(a, "proves", c), page = await evidencePage(desk, k, given), [now] = await viewsOf(k, [c]), command = evidenceOf(c, now!.digest, page, { says: a.one("says"), proves }), says = command.says, [then] = await viewsOf(k, [afterwards(c, command, desk.owner)]);
    const shown = [`For ${c.id}, ${plain(c.name)}:\n`, `  ${plain(page.title)}  (${plain(page.ref)})`, `    ${page.labels}`, `    ${plain(says)}`, ...proves.map((t) => `    proves: ${plain(t)}`), `\nBefore  ${now!.readiness.because}`, `After   ${then!.readiness.because}`].join("\n");
    if (!(await agree(x, shown, "Add it?", { candidate: now, after: then }))) return 1;
    await change(actOf(client), command, desk.owner);
    return after(x, k, id, `Added. ${then!.readiness.because}`);
  });
}
async function edit(x: At, rest: string[]): Promise<number> {
  const { a, desk, store } = x, id = only(rest);
  if (!["name", "sentence", "assumes", "drop", "unproven", "without"].some((f) => a.has(f))) throw new Usage("say what to change");
  return withFactory(a, desk, async (client, about) => {
    const k = knowledgeAt(about, store), c = await mustCandidate(store, id), [now] = await viewsOf(k, [c]), drop = numbered(a, "drop", c), more = a.all("assumes").map((t) => asKept("an assumption", t, MOST.assumption)), unproven = numbered(a, "unproven", c), without = a.all("without");
    const command: Extract<CandidateCommand, { kind: "edit" }> = {
      kind: "edit", id, seen: now!.digest, ...(a.has("name") ? { name: asKept("the name", a.one("name"), MOST.name) } : {}), ...(a.has("sentence") ? { sentence: asKept("the sentence", a.one("sentence"), MOST.sentence) } : {}),
      ...(drop.length + more.length > 0 ? { assumptions: [...new Set([...c.assumptions.map((s) => s.text).filter((t) => !drop.includes(t)), ...more])] } : {}), ...(unproven.length > 0 ? { unproven } : {}), ...(without.length > 0 ? { without } : {}),
    };
    const [then] = await viewsOf(k, [afterwards(c, command, desk.owner)]);
    if (!(await agree(x, `Now:\n\n${text(now!)}\n\nAfterwards:\n\n${text(then!)}`, "Change it?", { candidate: now, after: then }))) return 1;
    await change(actOf(client), command, desk.owner);
    return after(x, k, id, `${id} is changed.`);
  });
}
async function merge(x: At, rest: string[]): Promise<number> {
  const { a, desk, store } = x, id = only(rest), into = a.one("into");
  if (!into) throw new Usage("say which one it becomes part of: --into <candidate>");
  return withFactory(a, desk, async (client, about) => {
    const k = knowledgeAt(about, store), [from, to] = await viewsOf(k, [await mustCandidate(store, id), await mustCandidate(store, into)]);
    const shown = `${id}  ${plain(from!.name)}\nbecomes part of\n${into}  ${plain(to!.name)}\n\n${into} keeps its name and its sentence, and takes over ${plural(from!.evidence.length, "piece")} of evidence and ${plural(from!.assumptions.length, "assumption")}. This cannot be undone.`;
    if (!(await agree(x, shown, "Merge them?", { candidate: from, into: to }))) return 1;
    await change(actOf(client), { kind: "merge", id, seen: from!.digest, into, intoSeen: to!.digest }, desk.owner);
    return after(x, k, into, `${id} is part of ${into} now.`);
  });
}
async function toRoadmap(x: At, rest: string[]): Promise<number> {
  const { a, desk, store } = x, id = only(rest);
  return withFactory(a, desk, async (client, about) => {
    const k = knowledgeAt(about, store), [now] = await viewsOf(k, [await mustCandidate(store, id)]);
    if (now!.state !== "open") throw new Error(`${id}: ${stateLine(now!)}`);
    const shown = `A new row is proposed:\n\n  ${plain(now!.name)}\n  ${plain(now!.sentence)}\n\n${now!.readiness.because}\nThe roadmap does not change until a person accepts it, and nothing is built until the Roadmap gate is approved.`;
    if (!(await agree(x, shown, "Propose it?", { candidate: now }))) return 1;
    await change(actOf(client), { kind: "to-roadmap", id, seen: now!.digest, serves: a.all("serves") }, desk.owner);
    const c = await mustCandidate(store, id);
    return after(x, k, id, `It waits as ${c.row}. To decide: kiln roadmap proposal accept|decline ${c.row} --store ${store} --by <person>`);
  });
}
const withReason = (kind: "close" | "reopen", words: (id: string) => string) => async (x: At, rest: string[]): Promise<number> => {
  const { a, desk, store } = x, id = only(rest);
  if (!a.has("because")) throw new Usage('say why, for those who propose it again: --because "…"');
  return withFactory(a, desk, async (client, about) => {
    const k = knowledgeAt(about, store), [now] = await viewsOf(k, [await mustCandidate(store, id)]);
    await change(actOf(client), { kind, id, seen: now!.digest, because: asKept("the reason", a.one("because"), MOST.because) }, desk.owner);
    return after(x, k, id, words(id));
  });
};

/** FR-073: the team decides over its own roadmap. Here the candidate stays as it is. */
async function toTheTeam(x: At, rest: string[]): Promise<number> {
  const { a, desk, store } = x, id = only(rest), configDir = a.one("config-dir") ?? DEFAULT_CONFIG_DIR;
  const item = await prepareToTeam(desk, configDir, store, await knowledge(x), id), c = item.candidate!;
  const shown = [`This is what everybody in the team will see:\n`, plain(item.short), plain(c.sentence), `\n${c.readiness}`, ...(c.evidence.length > 0 ? [`\nEvidence\n${c.evidence.map((e) => `  ${plain(e.title)}  (${plain(e.ref)})\n    ${[e.labels, plain(e.says), ...(e.why ? [`It does not count: ${plain(e.why)}`] : [])].filter(Boolean).join("\n    ")}`).join("\n")}`] : []), ...(c.assumptions.length > 0 ? [`\nAssumptions\n${c.assumptions.map((s) => `  ${plain(s.text)}  (${s.proven ? "proven" : "unproven"})`).join("\n")}`] : []), `\nProposed here by ${who(c.by)}. It is on the team's roadmap once enough of its Deciders have signed.`].join("\n");
  if (!(await agreed(x, shown, "Propose it to the team?", { item }))) return 1;
  const sent = await toTeam(desk, configDir, item);
  x.say(`${sent.inForce ? "It is on the team's roadmap: yours was the only signature it needed." : `Proposed as ${sent.proposal}. It waits for ${sent.asked.join(", ")}. They read it with kiln team roadmap show ${sent.proposal}, and sign it with kiln team roadmap vote ${sent.proposal}`}${arrival(sent)}`, sent);
  return 0;
}
const ACTS: Record<string, (x: At, rest: string[]) => Promise<number>> = {
  list, show, propose, evidence, edit, merge, "to-team": toTheTeam, "to-roadmap": toRoadmap, close: withReason("close", (id) => `${id} is closed. It stays in the list, with your reason: kiln candidate list --all`), reopen: withReason("reopen", (id) => `${id} is open again.`),
};
