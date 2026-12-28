// r66 T029 (contracts/meet.md, design f8): other features in the terminal, by the same words and the same function of the owner as on the pages.
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { over, type OnBoard } from "#contracts/meetings.ts";
import { connect, type ChannelClient } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import type { MeetAct } from "#durable/walk/wait.ts";
import { Board } from "#server/board-port.ts";
import { gateName } from "#server/in-words.ts";
import { featuresOf } from "#server/records.ts";
import { DEFAULT_CONFIG_DIR } from "./editor-service.ts";
import { factoriesOf, meetingsOf, type Meetings, type MetSide } from "./factory-service.ts";
import { clockOf, nameOf } from "./meet-view.ts";
import { named, plain } from "./team-words.ts";
import { recordOf } from "./which-record.ts";
import { mayShow } from "./viewer.ts";
export const MEET_USAGE = `usage: kiln factories [--meetings] [--json]                              what each factory builds; with --meetings, which files two features change, and who waits for whom
       kiln factories --no-warning <file or folder> [--undo] --in <factory>  it needs no warning in this project any more; --undo takes that back
       kiln gate read [together] --in <factory>                              what other features have to do with the one at this gate
       kiln gate wait --for <feature> --in <factory>                         at Work plan and Merge: the gate waits for another feature. It decides nothing
       kiln gate wait --end --in <factory>
       kiln gate try-together [--with <feature>] --in <factory>              at Merge: try them together again
Exit: 0 done, 1 refused, 2 wrong use, 3 the factory does not run.`;
class Wrong extends Error { readonly code: number; constructor(why: string, code = 1) { super(why); this.code = code; } }
const SWITCH = ["meetings", "json", "undo", "end"], VALUE = ["in", "store", "host-dir", "config-dir", "no-warning", "for", "with", "gate"];
export function meetWords(args: string[]): { f: Record<string, string>; on: Set<string> } {
  const f: Record<string, string> = {}, on = new Set<string>();
  for (let i = 0; i < args.length; i++) { const n = args[i]!.replace(/^--/, ""); if (!args[i]!.startsWith("--")) throw new Wrong(`"${named(args[i], 40)}" is one word too many`, 2); if (SWITCH.includes(n)) on.add(n); else if (VALUE.includes(n) && args[i + 1] !== undefined) f[n] = args[++i]!; else throw new Wrong(`${named(args[i], 40)} is not known here, or has no value`, 2); }
  return { f, on };
}
const side = (s: MetSide): string => { const t = /^Task (\d+)/.exec(s.does.what); return `${s.name ?? "another feature"}   ${s.factory}   ${t ? `${s.does.more === "not begun" ? "planned as" : s.does.more.startsWith("built") ? "built as" : "changed as"} task ${t[1]}` : `${s.does.what.toLowerCase()}, ${s.does.more}`}`; };
export function meetingsText(m: Meetings): string {
  const out = m.meetings.flatMap((x) => [`${x.path}   (${x.project}${x.since ? `, since ${clockOf(x.since)}` : ""})`, ...x.sides.map((s) => `  ${side(s)}`), ...(x.waits ? [`  ${x.waits}`] : [])]);
  return [...(out.length > 0 ? out : ["No two features change the same file."]), ...m.waits, "", m.compared.length === 0 ? "No feature is under way." : `${m.compared.map((c) => `${c.features} feature${c.features === 1 ? "" : "s"} of "${c.project}"`).join(", ")} compared at ${clockOf(m.at)}.`].join("\n");
}
const boardOf = (hostDir: string): OnBoard[] => { if (!existsSync(resolve(hostDir, "workshop.sqlite"))) return []; const b = new Board(hostDir); try { return mayShow(b.all(), (o) => o.store); } finally { b.close(); } };
/** Which other feature a person means: by its name, its title, or both with its factory. */
export function meantBy(said: string, all: readonly OnBoard[], me: { store: string; feature: string }): OnBoard {
  const mine = all.find((o) => resolve(o.store) === resolve(me.store) && o.feature === me.feature), rest = all.filter((o) => o !== mine && mine !== undefined && o.project === mine.project && !over(o.state)), low = said.trim().toLowerCase(), [factory, name] = low.includes("/") ? [low.slice(0, low.indexOf("/")), low.slice(low.indexOf("/") + 1)] : [null, low];
  const hit = rest.filter((o) => o.title !== null && (factory === null || o.factory.toLowerCase() === factory) && (o.feature.toLowerCase() === name || o.title.toLowerCase() === name)), list = rest.filter((o) => o.title !== null).map((o) => `${o.factory}/${o.feature}`).join(", ") || "none";
  if (hit.length === 1) return hit[0]!; throw new Wrong(hit.length === 0 ? `no other feature "${named(said, 60)}" of this project is under way. Under way: ${list}` : `more than one feature is called that. Say it with its factory: ${hit.map((o) => `${o.factory}/${o.feature}`).join(", ")}`);
}
export interface MeetAt { client: Pick<ChannelClient, "meetAct">; store: string; hostDir: string; me: string; name: string }
/** The gate that is meant: the one that is named, or the only one that waits at one of these. */
async function gateFor(o: MeetAt, asked: string | undefined, at: readonly string[]): Promise<{ gateId: string; feature: string }> {
  const open = (await featuresOf(o.store, o.me)).filter((l) => l.gateId !== null && l.outcome === "waits").map((l) => ({ gateId: l.gateId!, feature: l.feature })), some = asked === undefined ? open.filter((x) => at.includes(x.gateId.split(":")[2]!)) : open.filter((x) => x.gateId === asked);
  if (some.length === 1) return some[0]!; const where = at.map((g) => gateName(g)).join(" or ");
  throw new Wrong(asked !== undefined ? `the gate ${named(asked, 80)} is not open here` : some.length === 0 ? `no gate ${where} is open here` : `more than one is open. Say which:\n${some.map((x) => `  --gate ${x.gateId}`).join("\n")}`);
}
/** `wait` and `try-together` of `kiln gate`, and a path of `kiln factories --no-warning`. */
export async function meeting(o: MeetAt, sub: "wait" | "try-together" | "no-warning", args: string[]): Promise<{ code: number; text: string }> {
  try {
    const { f, on } = meetWords(args), at = `--in ${o.name}`, send = async (gateId: string | null, act: MeetAct): Promise<void> => { const r = await o.client.meetAct(gateId, `cli:${randomUUID()}`, o.me, act); if (r.status === "refused") throw new Wrong(r.detail ?? r.reason); };
    if (sub === "no-warning") { const p = f["no-warning"]!, quiet = !on.has("undo"); await send(null, { do: "quiet", path: p, on: quiet }); return { code: 0, text: quiet ? `${p} needs no warning in this project. To take it back: add --undo` : `KILN warns again when two features change ${p}.` }; }
    if (sub === "wait") {
      if ((f.for === undefined) === !on.has("end")) throw new Wrong("say for which feature with --for, or end the waiting with --end", 2); const g = await gateFor(o, f.gate, ["4-plan", "9-pr"]);
      if (on.has("end")) { await send(g.gateId, { do: "end-wait" }); return { code: 0, text: "It does not wait any longer. The gate stands under \"Needs you\" again." }; }
      const to = meantBy(f.for!, boardOf(o.hostDir), { store: o.store, feature: g.feature }); await send(g.gateId, { do: "wait", for: { store: to.store, feature: to.feature } });
      return { code: 0, text: `Nothing is decided. This gate comes back when ${nameOf(to.title)} is merged, dropped or stopped.\nTo end it before:  kiln gate wait --end ${at}` };
    }
    const g = await gateFor(o, f.gate, ["9-pr"]), to = f.with === undefined ? null : meantBy(f.with, boardOf(o.hostDir), { store: o.store, feature: g.feature }); await send(g.gateId, { do: "again", ...(to ? { other: { store: to.store, feature: to.feature } } : {}) });
    return { code: 0, text: `KILN tries ${to ? "both" : "them"} together again. kiln gate read together ${at} shows what comes of it.` };
  } catch (e) { if (e instanceof Wrong) return { code: e.code, text: e.message + (e.code === 2 ? `\n${MEET_USAGE}` : "") }; throw e; }
}
async function withOwner(sub: "wait" | "try-together" | "no-warning", args: string[]): Promise<number> {
  const of = recordOf(meetWords(args).f); if (typeof of === "string") { console.error(of); return 2; }
  let client; try { client = await connect(channelSocketPath(of.store)); } catch { console.error(`${named(of.name)} does not run. kiln workshop start starts it`); return 3; }
  try { const r = await meeting({ client, store: of.store, hostDir: of.hostDir, me: of.me, name: of.name }, sub, args); (r.code === 0 ? console.log : console.error)(plain(r.text)); return r.code; } catch (e) { console.error(`KILN did not answer: ${(e as Error).message}`); return 4; } finally { client.close(); }
}
const wrong = (e: unknown): number => { if (!(e instanceof Wrong)) throw e; console.error(`${e.message}${e.code === 2 ? `\n${MEET_USAGE}` : ""}`); return e.code; };
export async function meetCommand(sub: "wait" | "try-together", args: string[]): Promise<number> { try { return await withOwner(sub, args); } catch (e) { return wrong(e); } }

export async function factoriesText(hostDir: string, configDir: string, meetings: boolean, json: boolean): Promise<string> {
  const all = existsSync(hostDir) ? factoriesOf(hostDir, configDir) : [], m = await meetingsOf(hostDir, all.map((f) => ({ id: f.id, store: f.store, runs: false }))); if (meetings) return json ? JSON.stringify({ ...m, meetings: m.meetings.map((x) => ({ ...x, sides: x.sides.map(({ runs: _, ...s }) => s) })) }, null, 2) : meetingsText(m); // whether one runs is not asked here
  const board = boardOf(hostDir).filter((o) => !over(o.state)), rows = all.map((f) => ({ factory: f.name, id: f.id, store: f.store, features: board.filter((o) => resolve(o.store) === resolve(f.store)).map((o) => ({ name: o.title, project: o.projectName, gate: o.gateName, state: o.state, waitsFor: o.waitsFor && { name: o.waitsFor.title, factory: o.waitsFor.factory } })) }));
  if (json) return JSON.stringify(rows, null, 2); if (rows.length === 0) return "This workshop has no factory.";
  return [...rows.flatMap((r) => [r.factory, ...(r.features.length === 0 ? ["  nothing is under way"] : r.features.map((x) => `  ${x.name ?? "a restricted feature"}   ${x.project}   ${x.gate}${x.waitsFor ? `, waits for ${nameOf(x.waitsFor.name)} in ${x.waitsFor.factory}` : x.state === "stands-still" ? ", stands still" : ""}`))]), ...(m.meetings.length > 0 ? ["", `${m.meetings.length} file${m.meetings.length === 1 ? " is" : "s are"} changed by two features. kiln factories --meetings shows which.`] : [])].join("\n");
}
export async function factoriesCommand(args: string[]): Promise<number> {
  try {
    const { f, on } = meetWords(args); if (f["no-warning"] !== undefined) { if (f.in === undefined && f.store === undefined) throw new Wrong("say with --in which factory this project belongs to", 2); return await withOwner("no-warning", args); } if (on.has("undo")) throw new Wrong("--undo goes with --no-warning", 2);
    console.log(plain(await factoriesText(resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), resolve(f["config-dir"] ?? DEFAULT_CONFIG_DIR), on.has("meetings"), on.has("json")))); return 0;
  } catch (e) { return wrong(e); }
}
