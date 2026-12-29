// r44 T018 (FR-031, FR-032, FR-036): which other agents may ask KILN, about what, and what each one was given. Once, for the page Other agents and for `kiln agent`. What KILN keeps of an answer is names, places and numbers.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CLIENT_NAME } from "#contracts/events/catalog/client.ts";
import { appendEvent, readEvents } from "#durable/record/simple-log.ts";
import { WorkshopStore, type AllowedClient } from "#server/factory-registry.ts";
import type { Route } from "#server/http.ts";
import { CLAUDE_CODE } from "./acting.ts";
import { termsFor, type Where } from "./agent-rules.ts";
import { thingsOf, thingWords, whereIs, type Thing } from "./agent-things.ts";
import { COMMANDS, filled } from "./command-list.ts";
import { Fault, twice } from "./confirm.ts";
import { act, look, only, query, text, type Fields } from "./web-acts.ts";

export interface Served { pages?: string[]; files?: { file: string; from: number; to: number; commit?: string }[]; claims?: string[]; features?: string[] }
export type ClientEvent =
  | { type: "client.allowed" | "client.changed"; data: { name: string; where: Where; about: string[] } }
  | { type: "client.ended"; data: { name: string } }
  | { type: "client.answered"; data: { name: string; tool: string; /** r68: with the tool "kiln": the command. */ command?: string; about?: string; held: boolean; left?: number; served: Served; model?: string; seconds?: number } }
  | { type: "client.prepared"; data: { name: string; command: string; number: number; about?: string } }
  | { type: "client.confirmed"; data: { name: string; command: string; number: number; about?: string; outcome: "done" | "refused" } }
  | { type: "client.dropped"; data: { name: string; command: string; number: number; about?: string; why: "thrown-away" | "older-state" | "too-old" | "over" } }
  | { type: "client.refused"; data: { name: string; tool: string; command?: string; why: string; about?: string; more?: number } };
type ClientEventType = "client.prepared" | "client.confirmed" | "client.dropped" | "client.allowed" | "client.changed" | "client.ended" | "client.answered" | "client.refused";
export async function recordClient(hostDir: string, actor: string, e: ClientEvent): Promise<void> { const type: ClientEventType = e.type; await appendEvent(join(hostDir, "events.jsonl"), { type, subject: `client:${e.data.name}`, actor, data: e.data }); }

const NAME = new RegExp(CLIENT_NAME, "u"), WEEK = 7 * 86_400_000, SHOWN = 200;
export const goodName = (name: string): boolean => NAME.test(name) && name === name.trim();
export const atClients = <T>(hostDir: string, use: (s: WorkshopStore) => T): T => { const s = new WorkshopStore(hostDir); try { return use(s); } finally { s.close(); } };
/** r68: the one agent that runs the commands of KILN itself. */
export const isClaudeCode = (name: string): boolean => name.toLowerCase() === CLAUDE_CODE.toLowerCase();
/** What it may ask about now: of what it was allowed, that which is still there. */
export const stillThere = (c: Pick<AllowedClient, "about">, all: readonly Thing[]): Thing[] => all.filter((t) => c.about.some((a) => a.key === t.key && a.place === t.place));

const ASKED: Record<string, string> = { kiln_who_builds: "who is building a path", kiln_search: "in the knowledge base", kiln_module: "the module of a file", kiln_calls: "what calls what", kiln_territory: "where it may write", kiln_status: "its state", kiln_ask: "a question that needs a model" };
export const WHY: Record<string, string> = { "not allowed": "you have not allowed it", "not this one": "you have not allowed it to ask about that", rules: "the rules hold it back", busy: "another one was being answered", "no model": "there was no model on this machine for it", "not known": "KILN does not know it" };
export interface AnswerLine { at: number; asked: string; about: string | null; got: string; model: string | null; seconds: number | null; state: "answered" | "held" | "refused" | "prepared" }
const some = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`, short = (all: string[]): string => (all.length > 3 ? `${all.slice(0, 3).join(", ")} and ${all.length - 3} more` : all.join(", "));
function gotOf(tool: string, s: Served): string {
  const files = s.files ?? [], out = [...(s.claims?.length ? [some(s.claims.length, "claim")] : []), ...(s.features?.length ? [some(s.features.length, "feature")] : []), ...(s.pages?.length ? [short(s.pages.map((p) => p.replace(/^\w+:/, "")))] : [])];
  if (files.length > 0) out.push(tool === "kiln_module" ? files[0]!.file : `${some(files.length, "place")} in ${some(new Set(files.map((f) => f.file)).size, "file")}`);
  return out.join(" · ") || "that nothing is known of it";
}
const NOTED = new Set(["client.answered", "client.refused", "client.prepared", "client.confirmed", "client.dropped"]), ENDED = new Set(["client.confirmed", "client.dropped"]), isAsking = (e: Noted): boolean => !ENDED.has(e.type);
const NOT_DONE: Record<string, string> = { "thrown-away": "you threw it away", "older-state": "not done: things had changed since", "too-old": "not done: nobody confirmed it in seven days", over: "not done: its gate was over" };
/** What a command does, without what was said with it. */
const commandSays = (name: unknown): string => { const c = COMMANDS[String(name)]; return c ? filled(c.does, []) : "a command"; };
/** What became of a step that it prepared. */
function becameOf(own: readonly Noted[], n: unknown): string {
  const e = own.findLast((x) => ENDED.has(x.type) && x.data.number === n); if (!e) return "it waits for you"; if (e.type === "client.dropped") return NOT_DONE[String(e.data.why)] ?? "not done";
  return `you confirmed it at ${new Date(e.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}${e.data.outcome === "refused" ? ", and KILN refused it" : ""}`;
}
interface Noted { type: string; at: number; data: Record<string, unknown> }
const notedOf = (hostDir: string): Noted[] => readEvents(join(hostDir, "events.jsonl")).filter((e) => NOTED.has(e.type)).map((e) => ({ type: e.type, at: Date.parse(e.time), data: e.data as Record<string, unknown> }));
const ofName = (all: Noted[], name: string): Noted[] => all.filter((e) => String(e.data.name).toLowerCase() === name.toLowerCase());

export interface AgentDeps { hostDir: string; configDir: string; me: () => string; changed?: () => void; now?: () => number }
export interface ClientLine { name: string; where: Where; about: string[]; /** Of what it was allowed, that which is not there any more. */ gone: number; asked: number; held: number; last: number | null; by: string; since: number; ended: number | null; /** It runs the commands of KILN itself, and prepares what is for the person. */ commands?: true }
export class AgentService {
  private readonly d: AgentDeps;
  constructor(d: AgentDeps) { this.d = d; }
  private now(): number { return (this.d.now ?? Date.now)(); }
  private line(c: AllowedClient, all: Thing[], noted: Noted[]): ClientLine { const own = ofName(noted, c.name).filter(isAsking), here = stillThere(c, all); return { name: c.name, where: c.where, about: here.map(thingWords), gone: c.about.length - here.length, asked: own.filter((e) => e.at >= this.now() - WEEK).length, held: own.filter((e) => e.data.held === true).length, last: own.at(-1)?.at ?? null, by: c.allowedBy.replace(/^human@/, ""), since: c.allowedAt, ended: c.endedAt, ...(isClaudeCode(c.name) ? { commands: true as const } : {}) }; }

  async list(): Promise<{ asked: { name: string; times: number; lastAt: number }[]; allowed: ClientLine[]; ended: ClientLine[]; things: { key: string; name: string }[] }> {
    const all = await thingsOf(this.d.hostDir, this.d.configDir), noted = notedOf(this.d.hostDir), { clients, knocks } = atClients(this.d.hostDir, (s) => ({ clients: s.clients(), knocks: s.knocks() })), lines = clients.map((c) => this.line(c, all, noted));
    return { asked: knocks, allowed: lines.filter((c) => c.ended === null), ended: lines.filter((c) => c.ended !== null), things: all.map((t) => ({ key: t.key, name: thingWords(t) })) };
  }
  private known(name: string): AllowedClient { const c = atClients(this.d.hostDir, (s) => s.client(name)); if (!c) throw new Fault(404, "no agent of this name was allowed", { stale: true }); return c; }
  async one(name: string): Promise<ClientLine & { keys: string[]; given: AnswerLine[]; settings: { zed: string; others: string } | null }> {
    const c = this.known(name), all = await thingsOf(this.d.hostDir, this.d.configDir), noted = notedOf(this.d.hostDir), nameOf = (key: unknown): string | null => (typeof key === "string" ? (all.find((t) => t.key === key)?.name ?? key.replace(/^\w+:/, "")) : null);
    const own = ofName(noted, c.name), given = own.filter(isAsking).slice(-SHOWN).reverse().map(({ type, at, data }): AnswerLine => ({ at, asked: type === "client.prepared" ? `prepared: ${commandSays(data.command)}` : data.tool === "kiln" ? commandSays(data.command) : ASKED[String(data.tool)] ?? "something", about: nameOf(data.about), model: typeof data.model === "string" ? data.model : null, seconds: typeof data.seconds === "number" ? data.seconds : null, ...(type === "client.prepared" ? { got: becameOf(own, data.number), state: "prepared" as const } : type === "client.refused" ? { got: `nothing, ${WHY[String(data.why)] ?? "KILN refused it"}`, state: "refused" as const } : { got: `${data.tool === "kiln" && !(data.served as Served).pages?.length ? "an answer" : gotOf(String(data.tool), data.served as Served)}${typeof data.left === "number" && data.left > 0 ? `. ${data.left} ${data.left === 1 ? "was" : "were"} left out` : ""}`, state: data.held === true ? "held" as const : "answered" as const }) }));
    return { ...this.line(c, all, noted), keys: stillThere(c, all).map((t) => t.key), given, settings: isClaudeCode(c.name) ? null : this.settings(c.name) };
  }
  /** For the settings of the agent. The folders are named, because the agent starts KILN from wherever it is. */
  settings(name: string): { zed: string; others: string } {
    const kiln = { command: process.execPath, args: [fileURLToPath(new URL("./main.ts", import.meta.url)), "mcp", "--client", name, "--host-dir", this.d.hostDir, "--config-dir", this.d.configDir] };
    return { zed: JSON.stringify({ context_servers: { kiln } }, null, 2), others: JSON.stringify({ mcpServers: { kiln } }, null, 2) };
  }
  /** What stays here, in words, as the rules are now. */
  private async heldFor(t: Thing, where: Where): Promise<string[]> {
    if (where === "here") return [];
    const at = await whereIs(t, this.d.hostDir, this.d.configDir), terms = termsFor({ where, name: t.name, kind: t.kind, configDir: at.configDir, own: at.own, excluded: () => false }); if (terms.nothing !== null) return [`everything about ${t.name}: it works only on this machine, or its rules cannot be read`];
    return [...(terms.texts ? [] : [`what pages and lines of code say in ${t.name}: its rules let no such text leave`]), ...terms.patterns.map((p) => `what fits ${p} in ${t.name}`)];
  }
  private async set(a: Fields, does: "allow" | "change"): Promise<object> {
    only(a, ["name", "where", "about"]); const name = text(a, "name", 60, true, "write the name of the agent")!.trim(), where = a.where, keys = a.about;
    if (!goodName(name)) throw new Fault(400, "a name has at most 40 letters and numbers, with spaces, dots or hyphens between them", { field: "name" });
    if (where !== "here" && where !== "elsewhere") throw new Fault(400, "say where its model runs", { field: "where" });
    if (isClaudeCode(name) && where === "here") throw new Fault(400, "the model of Claude Code does not run on this machine", { field: "where" });
    if (!Array.isArray(keys) || keys.length === 0 || keys.length > 200) throw new Fault(400, "choose what it may ask about", { field: "about" });
    const all = await thingsOf(this.d.hostDir, this.d.configDir), things = [...new Set(keys)].map((k) => { const t = all.find((x) => x.key === k); if (!t) throw new Fault(409, "one of these is not there any more", { field: "about", stale: true }); return t; });
    const was = atClients(this.d.hostDir, (s) => s.client(name)), live = was !== null && was.endedAt === null;
    if (does === "allow" && live) throw new Fault(409, `an agent called ${was.name} is allowed already. Give this one another name, or change what that one may ask`, { field: "name" }); if (does === "change" && !live) throw new Fault(404, "this agent is not allowed any more", { stale: true });
    const list = things.map(thingWords), about = list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`, held = [...(where === "elsewhere" ? ["pages that are marked as restricted"] : []), "everything that looks like a secret", ...(await Promise.all(things.map((t) => this.heldFor(t, where)))).flat()];
    const seen = { title: `${name} may read what KILN knows about ${about}.`, says: ["Knowledge pages, places in the code, claims of the team, territory and state.", where === "here" ? "You say that its model runs on this machine." : "Its model runs elsewhere, or you do not know. KILN has no say in where the text goes from there."], held, recorded: "what it asked for and what it got, by name and not by text" };
    return twice(a, seen, [does, name, where, things.map((t) => [t.key, t.place]), held, was], async () => {
      const by = this.d.me(), at = this.now(); atClients(this.d.hostDir, (s) => s.setClient({ name, where, about: things.map((t) => ({ key: t.key, place: t.place })), allowedBy: by, allowedAt: does === "change" ? was!.allowedAt : at }));
      await recordClient(this.d.hostDir, by, { type: does === "allow" ? "client.allowed" : "client.changed", data: { name, where, about: things.map((t) => t.key) } }); this.d.changed?.();
      return { done: does, name, ...(isClaudeCode(name) ? {} : { settings: this.settings(name) }) };
    });
  }
  /** Taking a right away needs no second yes: it can be given again, and until then nothing gets out. */
  private async end(a: Fields): Promise<object> {
    only(a, ["name"]); const c = this.known(text(a, "name", 60, true)!); if (!atClients(this.d.hostDir, (s) => s.endClient(c.name, this.now()))) throw new Fault(409, "this agent is not allowed any more", { stale: true });
    await recordClient(this.d.hostDir, this.d.me(), { type: "client.ended", data: { name: c.name } }); this.d.changed?.(); return { done: "end", name: c.name };
  }
  private async leave(a: Fields): Promise<object> { only(a, ["name"]); const name = text(a, "name", 60, true)!; if (!atClients(this.d.hostDir, (s) => s.hideKnock(name))) throw new Fault(404, "this agent is not on the list any more", { stale: true }); this.d.changed?.(); return { done: "leave", name }; }
  async act(a: Fields): Promise<object> { if (a.act === "allow" || a.act === "change") return this.set(a, a.act); if (a.act === "end") return this.end(a); if (a.act === "leave") return this.leave(a); throw new Fault(400, "KILN does not know this here"); }
  routes(): Route[] { return [look("/agents", () => this.list()), look("/agents/one", (req) => this.one(query(req, "name"))), act("/agents/act", (a) => this.act(a))]; }
}
