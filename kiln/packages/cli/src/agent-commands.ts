// r44 T023 (contracts/editor.md): `kiln mcp` is what another agent starts, and speaks its protocol. `kiln agent` is for the person: which ones may ask, about what, and what each was given. It does the same as the page Other agents, by the same service.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { PLUGIN_FITS } from "./acting.ts";
import { AgentAnswers } from "./agent-answers.ts";
import { clearUp } from "./agent-ask.ts";
import { serveTools } from "./agent-protocol.ts";
import { AgentService, goodName, type AnswerLine, type ClientLine } from "./agent-service.ts";
import { named, thingsOf, thingWords } from "./agent-things.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Fault } from "./confirm.ts";
import { keptClosed } from "./shown.ts";
import { plain } from "./team-words.ts";
import { personHere } from "./web-operator.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const MCP_USAGE = "usage: kiln mcp --client <name> [--host-dir <dir>] [--config-dir <dir>]    another agent starts this. What it may ask, a person says first: kiln agent allow";
const USAGE = `usage: kiln agent list
       kiln agent show <name>                                             what it may, what it was given, and the text for its settings
       kiln agent allow <name> --about <factory or space>… --runs here|elsewhere [--yes]    shows first what it would be given; add --yes
       kiln agent change <name> --about <factory or space>… --runs here|elsewhere [--yes]
       kiln agent end <name>                                              it may not ask any more
       kiln agent leave <name>                                            one that nobody allowed is not shown any more
       kiln agent fits <number>                                           whether the plugin of Claude Code and KILN fit each other. 0 yes, 1 no
       kiln agent may-open <file>…                                        for the guard of that plugin. 0 yes, 3 KILN holds one of them back
       all: [--host-dir <dir>] [--config-dir <dir>] [--json]`;
const dirs = (a: BenchArgs): { hostDir: string; configDir: string } => ({ hostDir: resolve(a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH), configDir: resolve(a.one("config-dir") ?? DEFAULT_CONFIG_DIR) });

export async function mcpCommand(args: string[]): Promise<number> {
  const a = benchArgs(args, { values: ["client", "host-dir", "config-dir"], switches: [] }), wrong = (why: string): number => { process.stderr.write(`${why}\n${MCP_USAGE}\n`); return 2; };
  if ("error" in a) return wrong(a.error); const client = a.one("client"); if (a.words.length > 0 || client === undefined) return wrong("say which agent this is: --client <name>"); if (!goodName(client)) return wrong("a name has at most 40 letters and numbers, with spaces, dots or hyphens between them");
  const d = dirs(a); if (!existsSync(d.hostDir)) { process.stderr.write(`There is no KILN at ${d.hostDir}.\n`); return 1; }
  // only messages of the protocol go to the output: whatever else would write there goes to where errors go
  const out = process.stdout, say = (...x: unknown[]): void => { process.stderr.write(`${x.map(String).join(" ")}\n`); }; console.log = say; console.info = say; console.debug = say;
  const me = (): string => personHere(d.hostDir, d.configDir), stop = new AbortController(), end = (): void => stop.abort(); for (const s of ["SIGTERM", "SIGINT", "SIGHUP"] as const) process.once(s, end);
  try { clearUp({ hostDir: d.hostDir, by: me() }); } catch { /* it is tried again before the next question */ }
  await serveTools(new AgentAnswers({ ...d, client, me }), process.stdin, out, stop.signal); if (!out.destroyed) await new Promise<void>((done) => { out.write("", () => done()); }); process.stdin.destroy(); return 0;
}

const when = (at: number): string => new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }), WHERE = { here: "its model runs on this machine", elsewhere: "its model runs elsewhere" };
const lineOf = (c: ClientLine): string => `${plain(c.name)}: ${WHERE[c.where]}; may ask about ${c.about.map(plain).join(", ") || "nothing that is still there"}; asked ${c.asked} time${c.asked === 1 ? "" : "s"} this week${c.last ? `, last ${when(c.last)}` : ""}${c.held > 0 ? `; ${c.held} time${c.held === 1 ? "" : "s"} something was held back` : ""}`;
const STATE: Record<AnswerLine["state"], string> = { answered: "answered", held: "part held back", refused: "refused", prepared: "prepared" };

export async function agentCommand(args: string[]): Promise<number> {
  const a = benchArgs(args, { values: ["about", "runs", "host-dir", "config-dir"], switches: ["yes", "json"] }), wrong = (why: string): number => { process.stderr.write(`${why}\n${USAGE}\n`); return 2; };
  if ("error" in a) return wrong(a.error); const [does = "list", name, ...more] = a.words;
  if (does === "fits") { // r68 T024: the plugin asks before anything else
    if (more.length > 0 || !/^\d{1,6}$/.test(name ?? "")) return wrong("give the number of the plugin"); const n = Number(name), fits = n === PLUGIN_FITS;
    process.stdout.write(`${a.has("json") ? JSON.stringify({ fits, plugin: n, kiln: PLUGIN_FITS }) : fits ? "The plugin and KILN fit each other." : n < PLUGIN_FITS ? "The plugin is older than KILN. In Claude Code: /plugin marketplace update kiln" : "KILN is older than the plugin. Bring KILN up to date."}\n`); return fits ? 0 : 1;
  }
  if (does === "may-open") { if (name === undefined) return wrong("name the files"); const no = await keptClosed([name, ...more], dirs(a)); process.stdout.write(`${a.has("json") ? JSON.stringify({ closed: no }) : no.length === 0 ? "KILN holds none of them back." : `KILN holds back: ${no.map(plain).join(", ")}`}\n`); return no.length === 0 ? 0 : 3; }
  if (more.length > 0) return wrong("name one agent. A name with spaces goes in quotes"); if (does === "list" ? name !== undefined : name === undefined) return wrong(does === "list" ? "list takes no name" : "name the agent");
  const d = dirs(a), s = new AgentService({ ...d, me: () => personHere(d.hostDir, d.configDir) }), say = (text: string, data: unknown): number => { process.stdout.write(`${a.has("json") ? JSON.stringify(data, null, 2) : text}\n`); return 0; };
  try {
    if (does === "list") {
      const l = await s.list(); return say([...(l.asked.length > 0 ? ["Asked, and got nothing, because nobody has allowed it:", ...l.asked.map((k) => `- ${plain(k.name)}: ${k.times} time${k.times === 1 ? "" : "s"}, last ${when(k.lastAt)}`), ""] : []), ...(l.allowed.length > 0 ? ["Allowed:", ...l.allowed.map((c) => `- ${lineOf(c)}`)] : ["No agent is allowed to ask KILN."]), "", `To allow one: kiln agent allow <name> --about <${l.things.map((t) => plain(t.name)).join(" | ") || "factory or space"}> --runs here|elsewhere`].join("\n"), l);
    }
    if (does === "show") {
      const c = await s.one(name!); return say([lineOf(c), c.ended ? `It may not ask any more, since ${when(c.ended)}.` : `Allowed by ${plain(c.by)} on ${when(c.since)}.`, "", ...(c.given.length === 0 ? ["It has asked nothing yet."] : ["What it was given:", ...c.given.slice(0, 30).map((g) => `- ${when(g.at)}  ${g.asked}${g.about ? `, ${plain(g.about)}` : ""}: ${plain(g.got)}${g.model ? ` (${g.model}, ${g.seconds ?? 0} s)` : ""}  [${STATE[g.state]}]`)]), "KILN keeps no words of a question or an answer.", ...(c.ended || !c.settings ? [] : ["", "For the settings of Zed:", c.settings.zed, "", "For the settings of most others:", c.settings.others])].join("\n"), c);
    }
    if (does === "end" || does === "leave") { await s.act({ act: does, name }); return say(does === "end" ? `${name} may not ask any more.` : `${name} is not shown any more. It still gets nothing.`, { done: does, name }); }
    if (does !== "allow" && does !== "change") return wrong(`"${does}" is none of these`);
    if (a.all("about").length === 0 || (a.one("runs") !== "here" && a.one("runs") !== "elsewhere")) return wrong("say what it may ask about, and where its model runs. If you do not know: --runs elsewhere");
    const all = await thingsOf(d.hostDir, d.configDir), about: string[] = []; for (const x of a.all("about")) { const t = named(all, x); if (!t) { process.stderr.write(`There is no factory and no space called "${plain(x)}", or more than one. There are: ${all.map((y) => `${plain(thingWords(y))} (${y.key})`).join(", ") || "none"}\n`); return 1; } about.push(t.key); }
    const body = { act: does, name, where: a.one("runs"), about }, first = await s.act(body) as { seen: { title: string; says: string[]; held: string[]; recorded: string }; digest: string };
    if (!a.has("yes")) return say([plain(first.seen.title), ...first.seen.says.map(plain), "", `Held back: ${first.seen.held.map(plain).join("; ")}.`, `Recorded: ${first.seen.recorded}.`, "It is your consent, and no wall: a program that you start can read your files without KILN.", "", "Nothing was changed. To allow it: the same with --yes"].join("\n"), first);
    const did = await s.act({ ...body, confirmed: first.digest }) as { settings?: { zed: string; others: string } }; if (!did.settings) return say(`${name} may ask now. It runs the commands of KILN itself, and needs no settings.`, did);
    return say([`${name} may ask now. Put this into its settings.`, "", "Zed:", did.settings.zed, "", "Most others:", did.settings.others].join("\n"), did);
  } catch (e) { if (!(e instanceof Fault)) throw e; process.stderr.write(`${plain(e.message)}\n`); return 1; }
}
