// r44 T029 (FR-010 to FR-012, FR-051, contracts/editor.md, design 5): `kiln here`, for a task of an editor and for any terminal. It is run in a folder of a repository and finds the factory or the explore space by itself. It reads, and opens a page of KILN in the browser. It decides and changes nothing.
import { existsSync, realpathSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { answers, connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { orderNeeds } from "#durable/needs/order.ts";
import type { NeedsYouItem } from "#durable/types.ts";
import { pageParts } from "#knowledge/page-parts.ts";
import { listPages } from "#knowledge/find.ts";
import { git } from "#scan/git.ts";
import { readAddress } from "#server/door/address.ts";
import { needOf } from "#server/door/at-hand.ts";
import { gateName } from "#server/in-words.ts";
import { featuresOf, hasRecord, type FeatureLine } from "#server/records.ts";
import { AgentAnswers } from "./agent-answers.ts";
import { No } from "./agent-rules.ts";
import { benchArgs } from "./bench-args.ts";
import { findBrowser, openPage } from "./editor.ts";
import { DEFAULT_CONFIG_DIR } from "./editor-service.ts";
import { fileIn, folderOf, thingsHere, whichOf, type Found, type Here } from "./here.ts";
import { withOwnBench } from "./needs-commands.ts";
import { TeamService } from "./team-service.ts";
import { named as short, plain } from "./team-words.ts";
import { personHere } from "./web-operator.ts";

const USAGE = `usage: kiln here needs                                                what waits for you in the factory of this folder
       kiln here status                                               what its features do now
       kiln here gate                                                 the open gate of this branch, opened in the browser
       kiln here ask <file:line>                                      opens a question about this place in the browser
       kiln here known <file>                                         the module of this file, and its page in the browser
       all: [--factory <name>] [--host-dir <dir>] [--config-dir <dir>]    a factory or explore space, where there are several`;

/** What a command says. `faint`: what helps to go on. `bad`: it could not do what it was asked. */
export interface Said { title: string; lines?: string[]; faint?: string[]; bad?: true }
export interface HerePlay { browser?: () => string | null; open?: typeof openPage; cwd?: string; now?: () => number }
interface At { hostDir: string; configDir: string; play: HerePlay }

const START = "kiln workshop start", many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`, same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();
const MINUTE = 60_000, clock = (d: Date): string => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
/** `5 min`, `2 h`, `since yesterday, 16:05`, `since Dec 3, 16:05`. */
export function since(at: number, now: number): string {
  if (!(at > 0)) return ""; const min = Math.max(0, Math.floor((now - at) / MINUTE)), d = new Date(at), day = new Date(now); day.setHours(0, 0, 0, 0); if (min < 1) return "just now"; if (min < 60) return `${min} min`; if (at >= day.getTime()) return `${Math.floor(min / 60)} h`;
  const before = new Date(day); before.setDate(before.getDate() - 1); return `since ${at >= before.getTime() ? "yesterday" : d.toLocaleDateString("en", { month: "short", day: "numeric", ...(d.getFullYear() === day.getFullYear() ? {} : { year: "numeric" }) })}, ${clock(d)}`;
}
/** One under the other, so that a column begins at the same place. */
const columns = (rows: [string, string][]): string[] => { const w = Math.min(70, Math.max(0, ...rows.map(([a]) => a.length))); return rows.map(([a, b]) => (b ? `${a.padEnd(w)}   ${b}` : a)); };

/** Where the pages of a factory are now, without the secret. Null: neither the workshop nor this factory runs. */
async function doorOf(d: At, f: Found): Promise<string | null> {
  for (const dir of [d.hostDir, ...(f.t.kind === "factory" ? [f.t.store] : [])]) { const { port } = existsSync(join(dir, "front-door.json")) ? readAddress(dir).address : { port: null }; if (port !== null && (await answers(channelSocketPath(dir)))) return `http://127.0.0.1:${port}`; }
  return null;
}
const inFactory = (f: Found, page: string): string => `/f/${encodeURIComponent(f.t.key.slice("factory:".length))}/${page}`, inSpace = (f: Found, page: string): string => `/explore#/${encodeURIComponent(f.t.name)}/${page}`;
/** Opens a page, or says why not, and where it is. */
async function show(d: At, f: Found, page: string, what: string): Promise<{ opened: boolean; faint: string[] }> {
  const door = await doorOf(d, f); if (door === null) return { opened: false, faint: [`KILN is not running, so ${what} cannot open.`, `Start it with: ${START}`] };
  const url = `${door}${page}`, browser = (d.play.browser ?? findBrowser)(), opened = browser !== null && (await (d.play.open ?? openPage)(browser, url)); return { opened, faint: opened ? [] : [`Open it in your browser: ${url}`] };
}
const NOT_RUNNING = (what: string): Said => ({ title: `KILN is not running, so ${what} cannot open.`, lines: [`Start it with: ${START}`], bad: true });

async function linesOf(f: Found): Promise<FeatureLine[]> { return hasRecord(f.t.store) ? featuresOf(f.t.store) : []; }
const live = (l: FeatureLine): boolean => l.ended === null || l.outcome === "stopped", quoted = (n: string): string => `“${short(n)}”`;
const inExplore = (f: Found, what: string): Said => ({ title: `${plain(f.t.name)} is only in Explore: ${what}`, lines: ["KILN looks at this repository and builds nothing in it.", "To make a factory of it: kiln init"] });

// ── what waits, and the state ──
async function needs(d: At, f: Found): Promise<Said> {
  if (f.t.space) return inExplore(f, "nothing waits for you there.");
  const now = (d.play.now ?? Date.now)(), name = plain(f.t.name), features = await linesOf(f), called = new Map(features.map((l) => [l.feature, l.name])), client = await connect(channelSocketPath(f.t.store), { timeoutMs: 3000 }).catch(() => null);
  if (!client) {
    const waits = features.filter((l) => l.gateId !== null && live(l));
    return { title: `${name} is not running now.`, lines: waits.length > 0 ? ["Its record says that these wait for you:", ...waits.map((l) => `${gateOf(l.gateId!)} of ${quoted(l.name)}`)] : ["Its record names no gate that waits."], faint: ["What else waits is only known while it runs.", `Start it with: kiln owner --store ${shellWord(f.t.store)}`] };
  }
  let items: NeedsYouItem[]; try { items = await client.needs(); const about = await client.bench.about().catch(() => null); if (about && !("refused" in about)) items = withOwnBench(items, about); } finally { client.close(); }
  const me = personHere(d.hostDir, d.configDir), asked = new TeamService({ hostDir: d.hostDir, configDir: d.configDir, me: () => me, factories: () => [], changed: () => {} }).asked();
  const rows: [string, string][] = [...orderNeeds(items).filter((i) => i.section === "waiting-on-you" && !i.held).map((i): [string, string] => { const m = i.gateId ? /^gate:([^:]+):([^:]+):/.exec(i.gateId) : null, w = m ? `${gateName(m[2]!)} of ${quoted(called.get(m[1]!) ?? m[1]!)}` : needOf(i, { id: f.t.key, name: f.t.name }, called, me).text; return [short(w, 200), since(i.waitingSince, now)]; }), ...asked.map((a): [string, string] => [short(a.text, 200), since(a.since, now)])];
  const door = await doorOf(d, f), faint = door ? [`Open ${rows.length === 1 ? "it" : "them"}: ${door}/needs`] : [];
  return rows.length === 0 ? { title: `Nothing waits for you in ${name}.` } : { title: `${many(rows.length, "thing")} wait${rows.length === 1 ? "s" : ""} for you in ${name}`, lines: columns(rows), faint };
}
const gateOf = (id: string): string => { const m = /^gate:[^:]+:([^:]+):/.exec(id); return m ? gateName(m[1]!) : "A gate"; };
/** For a command that a person copies. */
const shellWord = (p: string): string => (/^[\w./@%+=:-]+$/.test(p) ? p : `'${p.replaceAll("'", `'\\''`)}'`);

async function status(d: At, f: Found): Promise<Said> {
  const door = await doorOf(d, f), name = plain(f.t.name);
  if (f.t.space) { const s = await lookUp(d, f, "kiln_status", {}); return { title: `${name} is in Explore`, lines: [s.text.replace(/^[^:]*: /, "").replace(/^./, (c) => c.toUpperCase())], faint: door ? [`Open it: ${door}${inSpace(f, "map")}`] : [] }; }
  const runs = await answers(channelSocketPath(f.t.store)), all = (await linesOf(f)).filter(live);
  return { title: `${name} ${runs ? "is running" : "is not running now"}`, lines: all.length > 0 ? columns(all.map((l) => [quoted(l.name), l.now])) : ["No feature is under way."], faint: door ? [`Open it: ${door}${inFactory(f, "")}`] : runs ? [] : [`Start it with: kiln owner --store ${shellWord(f.t.store)}`] };
}

// ── the gate of this branch ──
/** As a branch names it: without what stands before a slash, and without a number at its start. */
const slug = (s: string): string => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");
const ofBranch = (branch: string, l: FeatureLine): boolean => { const last = branch.split("/").at(-1)!, names = new Set([slug(branch), slug(last), slug(last).replace(/^\d+-/, "")]); return names.has(slug(l.feature)) || names.has(slug(l.name)); };
async function gate(d: At, f: Found, folder: string): Promise<Said> {
  if (f.t.space) return inExplore(f, "it has no gates.");
  const branch = await git(folder, ["symbolic-ref", "--quiet", "--short", "HEAD"]).then((t) => t.trim(), () => ""), all = (await linesOf(f)).filter(live), name = plain(f.t.name);
  // KILN builds all features of a factory on one branch, `kiln/<factory>`. A person's own branch is for the feature of its name.
  const works = branch !== "" && f.at.repo !== null && branch === (await git(f.at.repo, ["symbolic-ref", "--quiet", "--short", "HEAD"]).then((t) => t.trim(), () => "")), mine = works ? all : all.filter((l) => branch !== "" && ofBranch(branch, l)), waits = mine.filter((l) => l.gateId !== null), say = branch === "" ? "No branch is checked out here." : `No gate waits for the branch ${plain(branch)}.`;
  if (waits.length === 1) {
    const l = waits[0]!, what = `${gateOf(l.gateId!)} of ${quoted(l.name)}`, s = await show(d, f, inFactory(f, `gate#/${encodeURIComponent(l.gateId!)}`), "its page");
    return s.opened ? { title: `${what} waits for you`, lines: ["Its brief is open in your browser."] } : { title: `${what} waits for you`, lines: s.faint, bad: true };
  }
  if (waits.length > 1) return { title: `${waits.length} gates wait on the branch ${plain(branch)}.`, lines: waits.map((l) => `${gateOf(l.gateId!)} of ${quoted(l.name)}`), faint: await (async () => { const door = await doorOf(d, f); return door ? [`Open them: ${door}/needs`] : [`Start KILN with: ${START}`]; })() };
  if (mine.length > 0) return { title: say, lines: mine.map((l) => `Its feature ${quoted(l.name)}: ${l.now}.`) };
  const others = all.filter((l) => l.gateId !== null); return { title: say, lines: [branch === "" ? "KILN finds the feature by the name of the branch." : `${name} has no feature of that name under way.`, ...(others.length > 0 ? ["", `Open in ${name}:`, ...others.map((l) => `  ${gateOf(l.gateId!)} of ${quoted(l.name)}`)] : [])] };
}

// ── a file, and a place in it ──
const lookUp = (d: At, f: Found, name: Parameters<AgentAnswers["forPerson"]>[1], args: Record<string, unknown>): Promise<{ text: string; data: any }> => new AgentAnswers({ hostDir: d.hostDir, configDir: d.configDir, client: "", me: () => personHere(d.hostDir, d.configDir) }).forPerson(f.t, name, args);
async function ask(d: At, f: Found, file: string, line: number): Promise<Said> {
  const spot = `${file}${line > 0 ? `:${line}` : ""}`, s = await show(d, f, f.t.space ? inSpace(f, `ask-about/${encodeURIComponent(spot)}`) : inFactory(f, `knowledge#/questions/about/${encodeURIComponent(spot)}`), "the page");
  return s.opened ? { title: `A question about ${plain(spot)}`, lines: ["The page is open in your browser. Write there what you want to know."] } : s.faint[0]!.startsWith("KILN is not") ? NOT_RUNNING("the page") : { title: `A question about ${plain(spot)}`, lines: s.faint, bad: true };
}
/** The first sentence or two that a page says about the module. */
const firstWords = (text: string): string | null => { const p = pageParts(text).find((x) => x.kind === "paragraph") as { text: string } | undefined, t = p && short(p.text.replace(/\s*\[(?:measured|inferred|verified)[^\]]*\]/gi, ""), 300); return t && !t.startsWith("No model has described") ? t : null; };
async function known(d: At, f: Found, file: string): Promise<Said> {
  const [m, who] = await Promise.all([lookUp(d, f, "kiln_module", { file }).then((g) => g.data, (e: unknown) => { if (e instanceof No) return { why: e.message }; throw e; }), f.t.space ? null : lookUp(d, f, "kiln_who_builds", { paths: [file] }).then((g) => g.data, () => null)]);
  const builds: string[] = who ? [...(who.team?.claims ?? []).map((c: { by: string; item: string }) => `${c.by === "this workshop" ? "This workshop" : `${plain(c.by)}’s workshop`} works on this path: ${quoted(c.item)}`), ...who.features.map((x: { name: string }) => `${plain(f.t.name)} works on this path: ${quoted(x.name)}`)] : [], show_ = plain(file);
  if ("why" in m) return { title: `KILN knows no module of ${show_}`, lines: [m.why.replace(/:? ?it is not in that commit.*$/, ". It is not in that commit, or it was left out."), ...builds] };
  if (m.module === null) return { title: `${show_} belongs to no module`, lines: [`KILN measured the code at commit ${m.commit.slice(0, 8)} and found none around this file.`, ...builds] };
  const page = m.page ? (await listPages(f.at.bases)).find((p) => p.scope === "factory" && p.path === m.page.path) : undefined, says = page ? firstWords(page.text) : null, s = page ? await show(d, f, f.t.space ? inSpace(f, `page/${encodeURIComponent(page.name)}`) : inFactory(f, `knowledge#factory/${page.name.split("/").map(encodeURIComponent).join("/")}`), "its page") : null;
  return { title: `${show_} belongs to the module ${plain(m.module)}`, lines: [...(says ? [says] : page ? ["No model has described it."] : ["There is no page about it."]), `Used by: ${m.usedBy.map(plain).join(", ") || "no other module"}`], faint: [...builds, ...(s ? (s.opened ? ["The page is open in your browser."] : s.faint) : [])] };
}

// ── which one it is ──
function refuse(h: Here, w: Exclude<ReturnType<typeof whichOf>, { one: Found }>, said: string | undefined): Said {
  if ("wrong" in w) return { title: w.wrong === "elsewhere" ? `${plain(said!)} is not about this repository.` : `KILN knows no factory or explore space ${plain(said!)}.`, lines: h.found.length > 0 ? ["Here there is:", ...h.found.map((f) => `  ${plain(f.t.name)}${f.t.space ? ", in Explore" : ""}`)] : ["Run this in a folder of its repository."], bad: true };
  if ("several" in w) return { title: `${w.several.length === 2 ? "Two" : w.several.length} ${w.kind === "factory" ? "factories work on" : "explore spaces are of"} this repository.`, lines: ["Say which one, with --factory:", ...w.several.map((n) => `  ${plain(n)}`)], bad: true };
  if (w.none === "no repository") return { title: "This folder is in no git repository.", lines: ["Run this in a folder of the repository that you mean."], bad: true };
  return { title: "KILN does not know this repository.", lines: [`To understand it:        ${START}, then Explore`, "To make a factory of it: kiln init"], bad: true, faint: h.unsure.length > 0 ? [`KILN cannot tell it of ${h.unsure.map(plain).join(", ")}, which ${h.unsure.length === 1 ? "is" : "are"} not running.`] : h.all.length > 0 ? ["Is this another copy of a repository that KILN knows? Name it under Models & policy, Zed."] : [] };
}

export async function hereSays(args: string[], play: HerePlay = {}): Promise<Said | { usage: string }> {
  const a = benchArgs(args, { values: ["factory", "host-dir", "config-dir"], switches: [] }); if ("error" in a) return { usage: a.error };
  const [what, about] = a.words, takes = what === "ask" || what === "known" ? 2 : 1; if (!["needs", "status", "gate", "ask", "known"].includes(what ?? "")) return { usage: "say what you want to see" }; if (a.words.length !== takes) return { usage: takes === 1 ? `"${what}" takes nothing else` : `name one file${what === "ask" ? " and a line, such as src/a.ts:12" : ""}` };
  const d: At = { hostDir: resolve(a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH), configDir: resolve(a.one("config-dir") ?? DEFAULT_CONFIG_DIR), play }, cwd = play.cwd ?? process.cwd(); let path: string | null = null, line = 0;
  if (takes === 2) { path = resolve(cwd, about!); if (what === "ask") { const m = /^(.+):([1-9]\d{0,6})(?::\d+)?$/s.exec(about!); if (m && !existsSync(path)) { path = resolve(cwd, m[1]!); line = Number(m[2]); } } if (!existsSync(path) || !existsSync(dirname(path))) return { title: `There is no file ${plain(about!)}.`, bad: true }; }
  const folder = path === null ? cwd : folderOf(path), h = existsSync(d.hostDir) || existsSync(d.configDir) ? await thingsHere(realpathSync(folder), d.hostDir, d.configDir) : null; if (!h) return { title: `There is no KILN at ${plain(d.hostDir)}.`, bad: true };
  const w = whichOf(h, a.one("factory")); if (!("one" in w)) return refuse(h, w, a.one("factory")); const f = w.one; let out: Said;
  if (path !== null) { const file = fileIn(h.repository!, f, path); if (file === null) return { title: `${plain(about!)} is outside of what ${plain(f.t.name)} works on.`, bad: true }; out = what === "ask" ? await ask(d, f, file, line) : await known(d, f, file); }
  else out = what === "needs" ? await needs(d, f) : what === "status" ? await status(d, f) : await gate(d, f, folder);
  return w.also.length > 0 && path !== null ? { ...out, faint: [...(out.faint ?? []), `Also in Explore: ${w.also.map(plain).join(", ")}. For that one add --factory space:${plain(w.also[0]!)}`] } : out;
}
export async function hereCommand(args: string[], play: HerePlay = {}): Promise<number> {
  let s; try { s = await hereSays(args, play); } catch (e) { s = { title: "KILN could not look this up.", lines: [plain((e as Error).message)], bad: true as const }; }
  if ("usage" in s) { process.stderr.write(`${s.usage}\n${USAGE}\n`); return 2; }
  const out = s.bad ? process.stderr : process.stdout, on = out.isTTY === true && process.env.NO_COLOR === undefined, paint = (code: string, t: string): string => (on ? `\x1b[${code}m${t}\x1b[0m` : t);
  out.write([paint("1;36", s.title), ...(s.lines?.length ? ["", ...s.lines] : []), ...(s.faint?.length ? ["", ...s.faint.map((l) => paint("2", l))] : [])].join("\n") + "\n"); return s.bad ? 1 : 0;
}
