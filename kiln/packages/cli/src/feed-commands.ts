// `kiln feed` (r53, r54; contracts/feed.md): what a person dropped, what KILN drafted for it, and where they sent it. Every act is `feed-service.ts`; here it is only asked for and shown.
// Text that is fed can come from anywhere, so nothing of it reaches the terminal with a character that a terminal obeys.
import { readFileSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { FEED_STEPS } from "#contracts/feed.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import type { BenchAbout } from "#durable/types.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { codeLines } from "#bench/capture.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { SORTER } from "#bench/feed-session.ts";
import { inPlain } from "#bench/spike/command.ts";
import { readConfig } from "#record/config/read.ts";
import { mayHoldSecret, sortingSetting, type FeedOrigin, type FeedRouting, type SortingSetting } from "#server/feed-store.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Usage } from "./bench-client.ts";
import { benchModelFor, benchVaults } from "./bench-port.ts";
import { actOf, proposalText } from "./candidate-commands.ts";
import { textOf } from "./feed-document.ts";
import { knowledgeAt } from "./knowledge-service.ts";
import { FEED_CAP_BYTES, FeedService, FeedUnreachable, isPlace, kindOfFile, PLACES, placesOf, READ_BY_OTHERS, type FeedView, type Place, type Reach, type Standing } from "./feed-service.ts";
import { terminal, type Asker } from "./spike-commands.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln feed capture --text "…" | --file <path> | < input
       kiln feed capture --code <file>:<first>-<last>          lines of a file, with their commit. From an editor: --code <file>:<line> --selected "…"
       kiln feed list [--waiting | --unsorted | --dealt-with]
       kiln feed item --id <item>                              the original, the draft, where it went, and what can be chosen
       kiln feed sort --id <item>                              again, or now; the running factory does it
       kiln feed route --id <item> --destination <place> [--target <gate or step>] [--feature <feature>] [--yes]
       kiln feed route --id <item> --destination candidate [--name "…"] [--sentence "…"] [--assumes "…"]... --store <dir> [--yes]
                                                               what you leave out is taken from KILN's draft
       kiln feed unroute --routing <choice>
       kiln feed share --id <item> [--store <dir>] [--yes]     its text goes to the team, signed by you. --store: of a factory whose restricted pages are looked at
       kiln feed clear --id <item>                             you looked, and it holds no secret
       kiln feed settings [--sorting local|elsewhere|off] [--folder <path> [--yes] | --folder off]
                                                               every new file in this folder is fed; KILN only reads there
       places: ${Object.keys(PLACES).join(", ")}
       ${Object.entries(PLACES).filter(([, p]) => p.factory).map(([k]) => k).join(", ")}: with --store <dir> of the running factory
       all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]`;
const VALUES = ["text", "file", "code", "selected", "name", "sentence", "assumes", "id", "destination", "target", "feature", "routing", "sorting", "folder", "state", "store", "by", "host-dir", "config-dir"];
const SWITCHES = ["waiting", "unsorted", "dealt-with", "yes", "json"];

interface At { a: BenchArgs; feed: FeedService; hostDir: string; owner: string; asker: Asker; say(text: string, data: unknown): void }
const plain = (t: string): string => inPlain(t.replace(/\r\n/g, "\n").replace(/\t/g, "    ")).text;
const line = (t: string): string => plain(t).replace(/\s*\n\s*/g, " ");
const when = (at: number): string => { const d = new Date(at), p = (n: number): string => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const who = (p: string): string => line(p.replace(/^human@/, ""));
const id = (a: BenchArgs): string => { const v = a.one("id"); if (!v) throw new Usage("name the item with --id"); return v; };

export async function feedCommand(sub: string | undefined, args: string[], asker: Asker = terminal): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; };
  const a = benchArgs(args, { values: VALUES, switches: SWITCHES });
  if ("error" in a) return usage(a.error);
  const act = sub !== undefined && Object.hasOwn(ACTS, sub) ? ACTS[sub] : undefined;
  if (!act) return usage(sub === undefined ? "say what to do" : `unknown feed command "${sub}"`);
  if (a.words.length > 0) return usage(`"${a.words[0]}" was not expected`);
  const hostDir = a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir = resolve(a.one("config-dir") ?? DEFAULT_CONFIG_DIR), json = a.has("json");
  let feed: FeedService | undefined, desk: Desk | undefined;
  try {
    desk = openDesk({ hostDir, configDir, by: a.one("by"), vaults: benchVaults() });
    feed = new FeedService({ hostDir, configDir, owner: desk.owner, desk, vaults: benchVaults(), sorter: () => { try { return benchModelFor(readConfig(configDir), "", SORTER); } catch { return null; } } });
    await feed.carryOn(); // what needs no factory, and was ended half way
    return await act({ a, feed, hostDir, owner: desk.owner, asker, say: (text, data) => console.log(json ? JSON.stringify(data) : text) });
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    const gone = e instanceof FeedUnreachable, detail = (e as Error).message;
    if (json) console.log(JSON.stringify({ error: gone ? "unreachable" : "refused", detail }));
    else console.error(line(detail));
    return gone ? 3 : 1;
  } finally { feed?.close(); desk?.store.close(); }
}

/** The running factory, asked before anything is saved. */
export async function reached<T>(store: string, hostDir: string, run: (r: Reach, about: BenchAbout | null) => Promise<T>): Promise<T> {
  const c = await connect(channelSocketPath(store)).catch((e: Error) => { throw new FeedUnreachable(`the factory at ${store} is not running, so nothing was done (start it with: kiln owner --store ${store}): ${e.message}`); });
  try {
    const said = await c.bench.about(), about = "refused" in said ? null : said;
    if (about && resolve(about.hostDir) !== resolve(hostDir)) throw new Error(`that factory uses another bench: add --host-dir ${about.hostDir}`);
    return await run({ store: resolve(store), ...(about ? { factoryId: about.factoryId, candidate: actOf(c) } : {}), act: (key, command, by) => c.feedAct(key, command, by), ingest: (n, t, f, by) => c.wikiIngest(n, t, f, by) as ReturnType<NonNullable<Reach["ingest"]>> }, about);
  } finally { c.close(); }
}

// ── feeding ──
async function capture({ a, feed, say }: At): Promise<number> {
  const text = a.one("text"), file = a.one("file"), code = a.one("code");
  if ([text, file, code].filter((x) => x !== undefined).length > 1) throw new Usage("feed one thing at a time: --text, --file or --code");
  if (a.has("selected") && code === undefined) throw new Usage("--selected belongs to --code <file>:<line>");
  let content: Buffer, origin: FeedOrigin | undefined;
  if (code !== undefined) {
    const c = codeLines(code, a.one("selected"));
    if (!c.root) throw new Error("this file is in no repository, so nothing was fed. For a file as it is: --file");
    content = Buffer.from(c.text, "utf8");
    origin = { file: c.file, lines: c.lines, ...(c.commit ? { commit: c.commit } : {}), ...(c.uncommitted ? { uncommitted: true } : {}), repo: basename(c.root) };
  } else if (text !== undefined) content = Buffer.from(text, "utf8");
  else if (file !== undefined) {
    const size = statSync(file).size;
    if (size > FEED_CAP_BYTES) return tooLarge(size, say);
    content = readFileSync(file);
  } else content = readFileSync(0);
  if (content.length > FEED_CAP_BYTES) return tooLarge(content.length, say);
  const item = feed.capture({ bytes: content, kind: file === undefined ? "text" : kindOfFile(file), source: origin && "file" in origin ? `code:${origin.file}:${origin.lines}` : file !== undefined ? `cli-file:${file}` : text !== undefined ? "cli-text" : "cli-stdin", way: origin ? "editor" : "terminal", ...(origin ? { origin } : {}) });
  const v = feed.view(item);
  say([`${item.id}  ${v.fedAgain > 0 ? "was fed before, so it is still one item" : "is in your Feed"}`, ...(mayHoldSecret(item) ? ["It may hold a secret. It stays on this machine."] : []), ...(v.note ? [v.note] : [])].join("\n"), item);
  return 0;
}
function tooLarge(size: number, say: At["say"]): number {
  const detail = `it is ${size} bytes: at most ${FEED_CAP_BYTES} (25 MB) can be fed`;
  say(detail, { error: "refused", detail, cap: FEED_CAP_BYTES });
  return 1;
}

// ── looking ──
const STATE: Record<Standing, string> = { waiting: "waiting for you", unsorted: "not sorted", "dealt-with": "dealt with" };
async function list({ a, feed, say }: At): Promise<number> {
  const chosen = (["waiting", "unsorted", "dealt-with"] as const).filter((s) => a.has(s));
  if (chosen.length > 1) throw new Usage("one filter at a time");
  const views = feed.list(chosen[0]).filter((v) => a.one("state") === undefined || v.item.state === a.one("state"));
  say(views.length === 0 ? (chosen.length > 0 ? `nothing is ${STATE[chosen[0]!]}` : "nothing was fed yet") : views.map((v) => `${v.item.id}  ${line(v.title)}\n    ${STATE[v.standing]}, ${v.item.kind}, fed ${when(v.item.capturedAt)}${v.standing === "unsorted" && v.note ? `\n    ${v.note}` : ""}`).join("\n"), views.map((v) => ({ ...v.item, standing: v.standing })));
  return 0;
}
const BECAME: Record<FeedRouting["state"], string> = { sending: "is being sent", active: "stands", "taken-back": "taken back", used: "was used", withdrawn: "its place is gone", failed: "failed" };
/** Where it was before it was fed. */
export const originLine = (o: FeedOrigin): string => ("page" in o ? `Fed from the page ${line(o.page)}` : `From ${o.repo ? `${line(o.repo)}, ` : ""}${line(o.file)}${o.lines ? `, lines ${o.lines.replace("-", " to ")}` : ""}${o.commit ? `, at ${o.commit.slice(0, 7)}${o.uncommitted ? ", with changes that were not committed" : ""}` : ", not committed"}`);
const placeName = (r: { destination: string; target: string | null; made?: string | null }): string => `${isPlace(r.destination) ? PLACES[r.destination].name : line(r.destination)}${r.target ? ` (${line(r.target)})` : r.made && (r.destination === "note" || r.destination === "candidate") ? ` (${r.made})` : ""}`;
const trailLine = (r: FeedRouting): string => `  ${r.id}  ${placeName(r)}: ${BECAME[r.state]}${r.detail.why ? `, ${line(r.detail.why)}` : ""}. By ${who(r.routedBy)}, ${when(r.routedAt)}${r.unroutedAt ? `, until ${when(r.unroutedAt)}` : ""}`;
async function item(x: At): Promise<number> {
  const { a, feed, hostDir, owner, say } = x, v = feed.view(feed.must(id(a))), text = textOf(hostDir, v.item), store = a.one("store");
  const places = store ? await reached(store, hostDir, (r) => placesOf(r, actorFor(owner))) : null, p = v.proposal, { shared } = feed.sharing(v.item.id);
  say([
    `${v.item.id}  ${line(v.title)}`, `${STATE[v.standing]}, ${v.item.kind}, fed ${when(v.item.capturedAt)}${v.fedAgain > 0 ? `, and ${v.fedAgain} more time${v.fedAgain === 1 ? "" : "s"}` : ""}`,
    ...(v.item.origin ? [originLine(v.item.origin)] : []), ...(mayHoldSecret(v.item) ? ["It may hold a secret. If you looked and it holds none: kiln feed clear"] : []), ...(v.note ? [v.note] : []),
    `\nThe original\n${text === null ? "  (no text that KILN can read)" : plain(text).split("\n").map((l) => `  ${l}`).join("\n")}`,
    ...(p ? [`\nDraft by ${line(p.model)}${p.locality === "local" ? ", on this machine" : p.locality ? ", elsewhere" : ""}, ${when(p.sortedAt)}\n  ${line(p.gist)}`, ...p.destinations.map((d) => `  ${placeName(d)}: ${line(d.wording)}${d.name ? `\n      ${line(d.name)}: ${line(d.sentence ?? "")}` : ""}`)] : []),
    ...(v.trail.length > 0 ? [`\nWhere it went\n${v.trail.map(trailLine).join("\n")}`] : []),
    ...(shared ? [`\nShared with the team: version ${shared.version}, ${when(shared.at)}`] : []),
    `\nWhat you can choose (kiln feed route --id ${v.item.id} --destination …)\n${Object.entries(PLACES).map(([k, d]) => `  ${k}: ${d.does} ${d.back}`).join("\n")}`,
    ...(places ? [`  gates that are open: ${places.gates.map((g) => `${g.id} (${line(g.title)})`).join(", ") || "none"}`] : ["  the gates that are open: add --store <dir>"]), `  steps: ${Object.entries(FEED_STEPS).map(([k, s]) => `${k} (${s.name})`).join(", ")}`,
  ].join("\n"), { item: v.item, proposal: p, trail: v.trail, standing: v.standing, note: v.note, shared, ...(places ? { places } : {}) });
  return 0;
}

// ── acts ──
async function route(x: At): Promise<number> {
  const { a, feed, asker, say } = x, it = id(a), to = a.one("destination") ?? "", store = a.one("store"), target = a.one("target") ?? null, feature = a.one("feature") ?? null;
  if (!isPlace(to)) throw new Usage(`--destination is one of ${Object.keys(PLACES).join(", ")}`);
  if (PLACES[to].factory && !store) throw new Usage(`${to} is a place in a factory: name the running one with --store <dir>`);
  if (feature !== null && to !== "step-question") throw new Usage("--feature belongs to step-question");
  if (target === null && (to === "gate-evidence" || to === "step-question")) throw new Usage(to === "gate-evidence" ? "name the gate with --target (kiln feed item --id … --store … lists them)" : `name the step with --target: ${Object.keys(FEED_STEPS).join(", ")}`);
  if (to !== "candidate" && ["name", "sentence", "assumes"].some((f) => a.has(f))) throw new Usage("--name, --sentence and --assumes belong to candidate");
  if (to === "candidate") return candidate(x, it, store!);
  if (to === "gate-evidence" || to === "step-question") {
    const shown = plain(feed.shown(it, to, target, feature));
    if (a.has("yes")) { if (!a.has("json")) console.log(`${shown}\n`); } else {
      const answer = a.has("json") ? null : await asker.ask(`${shown}\n\nSend it? [y/N] `);
      if (answer === null || !/^y(es)?$/i.test(answer)) { say(answer === null ? `${shown}\n\nNothing was done. To agree: --yes` : "Nothing was done.", { needs: "yes", shown }); return 1; }
    }
  }
  const out = PLACES[to].factory ? await reached(store!, x.hostDir, (r) => feed.route(it, to, { target, feature, reach: async () => r })) : await feed.route(it, to, { target });
  const r = out.routing;
  if (r?.state === "sending") return onItsWay(x, r, out.item);
  say(!r ? "Put aside. Nothing was created." : `${r.id}\n${placeName(r)}: done. ${PLACES[to].back}${to === "note" || to === "roadmap-input" || to === "suggestion" || READ_BY_OTHERS.includes(to) ? ` (kiln feed unroute --routing ${r.id}${store ? ` --store ${store}` : ""})` : ""}`, { routing: r, item: out.item, ...(out.effect !== undefined ? { effect: out.effect } : {}) });
  return 0;
}
function onItsWay({ say }: At, r: FeedRouting, item: object): number { say(`${r.id}\nIt is not there yet. KILN carries it on by itself.`, { routing: r, item }); return 0; }
/** FR-021: the exact words first, and nothing before the yes. */
async function candidate(x: At, it: string, store: string): Promise<number> {
  const { a, feed, asker, say } = x;
  return reached(store, x.hostDir, async (r, about) => {
    if (!about) throw new Error("this factory keeps no candidates");
    const p = await feed.candidate(it, r, { name: a.one("name"), sentence: a.one("sentence"), assumptions: a.all("assumes") }), s = await proposalText(knowledgeAt(about, store), p), shown = { shown: s.shown, candidate: s.candidate, like: s.like };
    if (a.has("yes")) { if (!a.has("json")) console.log(`${s.shown}\n`); } else {
      const answer = a.has("json") ? null : await asker.ask(`${s.shown}\n\nPropose it? [y/N] `);
      if (answer === null || !/^y(es)?$/i.test(answer)) { say(answer === null ? `${s.shown}\n\nNothing was done. To agree: --yes` : "Nothing was done.", { needs: "yes", ...shown }); return 1; }
    }
    const { name, sentence, assumptions } = p.command, out = await feed.route(it, "candidate", { words: { name, sentence, assumptions }, reach: async () => r }), c = out.routing!;
    if (c.state === "sending") return onItsWay(x, c, out.item);
    say(`${c.id}\n${c.made} is a candidate now. Everybody in this factory sees it. ${PLACES.candidate.back} (kiln feed unroute --routing ${c.id} --store ${store})`, { routing: c, item: out.item });
    return 0;
  });
}
async function unroute({ a, feed, hostDir, say }: At): Promise<number> {
  const choice = a.one("routing");
  if (!choice) throw new Usage("name the choice with --routing");
  const before = feed.store.getRouting(choice), at = before?.detail.store ?? a.one("store");
  const work = (r?: Reach): Promise<FeedRouting> => feed.unroute(choice, r ? async () => r : undefined);
  const r = at !== undefined && before?.detail.store !== undefined ? await reached(at, hostDir, work) : await work();
  say(`${placeName(r)}: taken back.${r.detail.why ? ` But ${line(r.detail.why)}.` : ""}${feed.view(feed.must(r.itemId)).standing === "dealt-with" ? "" : " The item waits again."}`, r);
  return 0;
}
const told = (v: FeedView): string => `${v.item.id}  ${line(v.title)}\n${v.note ?? STATE[v.standing]}`;
const sort = async ({ a, feed, say }: At): Promise<number> => { const v = feed.sort(id(a)); say(told(v), v.item); return 0; };
const clear = async ({ a, feed, say }: At): Promise<number> => { const v = feed.clear(id(a)); say(`${told(v)}\nIt counts as holding no secret, because you looked.`, v.item); return 0; };
/** FR-030 to FR-034: one item, exactly as the others will have it, and only after a yes. */
async function share({ a, feed, hostDir, asker, say }: At): Promise<number> {
  const it = id(a), store = a.one("store"), s = store ? await reached(store, hostDir, (_r, about) => feed.prepareShare(it, about?.vaults as { factory: string; workshop: string } | undefined)) : await feed.prepareShare(it);
  const shown = `This is what leaves:\n\n${line(s.title)}\n\n${plain(s.text).trimEnd()}\n\nNo secret was found, and nothing restricted. It is signed by you (${s.member}). It changes no roadmap, knowledge or rule of the team.\nYou cannot take it back completely: the team space keeps its history.${s.version > 1 ? `\nIt takes the place of version ${s.version - 1}.` : ""}`;
  if (a.has("yes")) { if (!a.has("json")) console.log(`${shown}\n`); } else {
    const answer = a.has("json") ? null : await asker.ask(`${shown}\n\nShare it? [y/N] `);
    if (answer === null || !/^y(es)?$/i.test(answer)) { say(answer === null ? `${shown}\n\nNothing was sent. To agree: --yes` : "Nothing was sent.", { needs: "yes", shown }); return 1; }
  }
  const r = await feed.share(it, s);
  say(`Shared as ${r.id}, version ${r.version}.${r.arrived ? "" : `\nSigned and ready. It leaves with the next exchange with the team (kiln team publish), because their repository does not answer now: ${line(r.why ?? "no reason was given")}`}`, r);
  return 0;
}
const SORTING: Record<SortingSetting, string> = { local: "with a model on this machine only", elsewhere: "also with a model elsewhere, but never what may hold a secret", off: "turned off" };
async function settings({ a, feed, asker, say }: At): Promise<number> {
  const to = a.one("sorting");
  if (to !== undefined && !Object.hasOwn(SORTING, to)) throw new Usage(`--sorting is one of ${Object.keys(SORTING).join(", ")}`);
  const folder = a.one("folder");
  if (folder === "") throw new Usage("name the folder, or: --folder off");
  const plan = folder === undefined || folder === "off" ? null : feed.planFolder(folder.startsWith("~") ? folder : resolve(folder));
  const already = plan !== null && feed.folder().path === plan.path;
  if (plan && !already) {
    const now = sortingSetting(feed.store), shown = [`Watch ${line(plan.path)}?`, "  Every file you put there from now on is copied into your Feed.", plan.files === 0 ? "  No file is there now." : `  The ${plan.files === 1 ? "file that is there now is" : `${plan.files} files that are there now are`} not.`, "  KILN only reads there. Your files stay as they are.", `  ${WHERE_SORTED[now]}`, "  This is recorded, and others see it without the name of the folder."].join("\n");
    if (a.has("yes")) { if (!a.has("json")) console.log(`${shown}\n`); } else {
      const answer = a.has("json") ? null : await asker.ask(`${shown}\n\nTurn it on? [y/N] `);
      if (answer === null || !/^y(es)?$/i.test(answer)) { say(answer === null ? `${shown}\n\nNothing was done. To agree: --yes` : "Nothing was done.", { needs: "yes", shown, ...plan }); return 1; }
    }
  }
  const s = feed.sorting(to as SortingSetting | undefined), f = folder === "off" ? feed.setFolder(null) : plan && !already ? feed.setFolder(plan.path) : feed.folder(), said = (x: { by: string | null; at: number | null }): string => (x.by ? ` (${who(x.by)}, ${when(x.at!)})` : "");
  say([
    `Sorting: ${SORTING[s.sorting]}${said(s)}`, `Watched folder: ${f.path === null ? "off" : line(f.path)}${said(f)}`,
    ...(f.state === "gone" ? ["  It is not there. KILN creates nothing, and goes on when it is back."] : f.state === "refused" ? [`  KILN does not read it. ${line(f.why!)}`] : f.state === "on" ? ["  A running factory looks there every few seconds."] : []),
    ...(f.left.length > 0 ? ["  Left out:", ...f.left.map((l) => `    ${line(l.name)}: ${l.why}`)] : []),
  ].join("\n"), { ...s, folder: f });
  return 0;
}
const WHERE_SORTED: Record<SortingSetting, string> = { local: "What you feed is sorted on this machine.", elsewhere: "What you feed may be sorted by a model elsewhere, as you allowed.", off: "Nothing is sorted, because you turned that off." };
const ACTS: Record<string, (x: At) => Promise<number>> = { capture, list, item, sort, route, unroute, clear, share, settings };
