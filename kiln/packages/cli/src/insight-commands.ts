// r36 T011 (FR-003, FR-070, design 7): what the pages of time and numbers show, in the terminal. It reads the record like any reader: no owner has to run, and nothing is written.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { answers } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { lasting } from "#server/in-words.ts";
import type { Journey, Round, Stop } from "#server/insight/journey.ts";
import { featureRecord, hasRecord, type FeatureRecord } from "#server/records.ts";
import { DEFAULT_CONFIG_DIR } from "./editor-service.ts";
import { factoriesOf } from "./factory-service.ts";
import { factoryHome } from "./factory-home.ts";
import { named, plain } from "./team-words.ts";
import { flags, unknown } from "./cli-flags.ts";
import { personHere } from "./web-operator.ts";

const USAGE = `usage: kiln feature journey <feature> [--in <factory>] [--store <dir>] [--host-dir <dir>] [--config-dir <dir>]    where its time went, gate by gate
       --in is needed where the workshop has more than one factory. --store names a record in place of a factory`;

export interface Of { store: string; /** The name under which its requests to models stand. */ own: string; name: string; hostDir: string; me: string }
/** Which record is meant. A text: why KILN cannot tell. */
export function recordOf(f: Record<string, string>): Of | string {
  const hostDir = resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), configDir = resolve(f["config-dir"] ?? DEFAULT_CONFIG_DIR), me = personHere(hostDir, configDir), all = existsSync(hostDir) ? factoriesOf(hostDir, configDir) : [];
  if (f.store !== undefined && f.in !== undefined) return "give --in or --store, not both";
  if (f.store !== undefined) { const store = resolve(f.store), k = all.find((x) => resolve(x.store) === store); return hasRecord(store) ? { store, own: k?.id ?? factoryHome(store)?.factoryId ?? "default", name: k?.name ?? store, hostDir, me } : `there is no record at ${store}`; }
  const some = f.in === undefined ? all : all.filter((x) => x.id === f.in || x.name.toLowerCase() === f.in!.toLowerCase()), list = all.map((x) => named(x.name)).join(", ") || "none";
  if (some.length !== 1) return f.in === undefined ? (all.length === 0 ? "this workshop has no factory. --store names a record" : `say which factory with --in: ${list}`) : some.length === 0 ? `this workshop has no factory "${named(f.in)}". It has: ${list}` : `more than one factory is called "${named(f.in)}". Give its id: ${some.map((x) => x.id).join(", ")}`;
  const k = some[0]!; return hasRecord(k.store) ? { store: k.store, own: k.id, name: k.name, hostDir, me } : `${named(k.name)} has no record yet`;
}

const clock = (at: number): string => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(",", ""), many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
const roundWords = (r: Round, own: string): [string, string, string] => r.state === "waits" ? ["● waits", "", `since ${clock(r.opened)}`] : [`${r.delegated ? "◆ " : ""}${r.move ?? "sent back"}${r.target && r.target !== own ? `, back to ${named(r.target, 40)}` : ""}${r.waited === null ? " (its wait is not known: the clock was set back)" : ""}`, named(r.by ?? "", 40), r.at === null ? "" : clock(r.at)];
const AHEAD = (s: Stop): string => s.state === "ahead" ? (s.maybe ? "ahead, if it applies" : "ahead") : s.state + (s.by && s.by !== "KILN" ? `, ${named(s.by, 40)}` : "") + (s.why ? `: ${named(s.why, 100)}` : "");
export function journeyText(r: FeatureRecord): string {
  const j: Journey | null = r.journey, l = r.line, out = [`${named(r.name)}: ${named(l.now, 200)}${l.ended === null ? "" : `, ${clock(l.ended)}`}`]; if (r.archive?.trouble) out.push(`${r.archive.trouble}. Gates, decisions and times are complete.`);
  if (!j) { out.push(l.outcome === "not admitted" ? "It was not admitted, so nothing was done for it." : "Its journey begins when it is admitted."); for (const g of r.gates) out.push(`  ${named(g.name)}  ${g.by ? `${g.move}, ${named(g.by, 40)}` : "waits"}`); return out.join("\n"); }
  const w = j.whole; out.push(`${lasting(j.to - j.from)}: KILN worked ${lasting(w.worked)}, waited for a person ${lasting(w.waited)}, neither ${lasting(w.neither)}`);
  if (w.off > 0) out.push(`  neither: ${lasting(w.off)} in which KILN did not run`); if (w.turn > 0) out.push(`  neither: ${lasting(w.turn)} in which a step waited until the model was free`);
  if (j.mostly.length > 0) out.push(`Most of it is ${many(j.mostly.length, "wait")}: ${j.mostly.map((x) => `${named(x.name, 40)}${x.round > 1 ? `, round ${x.round}` : ""}`).join("; ")}`); out.push("");
  const wide = Math.max(...j.stops.map((s) => named(s.name, 40).length)), rows = j.stops.flatMap((s) => s.rounds.map((x) => roundWords(x, s.name))), a = Math.min(60, Math.max(0, ...rows.map((x) => x[0].length))), b = Math.max(0, ...rows.map((x) => x[1].length));
  for (const s of j.stops) {
    const t = s.times, all = t ? t.worked + t.waited + t.neither : 0, head = named(s.name, 40).padEnd(wide);
    if (s.rounds.length === 0 && s.state !== "works") { out.push(`${head}  ${AHEAD(s)}`); continue; }
    out.push(`${head}  ${t && all > 0 ? `worked ${lasting(t.worked)}   waited ${lasting(t.waited)}   neither ${lasting(t.neither)}` : ""}`.trimEnd());
    for (const x of s.rounds) { const [what, who, at] = roundWords(x, s.name); out.push(`  ${s.rounds.length > 1 ? x.round : " "}  ${what.padEnd(a)}  ${who.padEnd(b)}  ${at}`.trimEnd()); if (x.note) out.push(`       “${named(x.note, 160)}”`); }
    if (s.state === "works") out.push("     ⓘ worked on now"); if (s.again) out.push("     it must be passed again"); if (s.fixes) out.push(`     repaired by itself ${s.fixes === 1 ? "once" : `${s.fixes} times`}`);
  }
  return plain(out.join("\n"));
}

export async function journeyCommand(args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; }, feature = args[0] !== undefined && !args[0].startsWith("--") ? args[0] : undefined, f = flags(feature === undefined ? args : args.slice(1));
  if ("error" in f) return usage(String(f.error)); const odd = unknown(f, ["feature", "in", "store", "host-dir", "config-dir"]); if (odd) return usage(odd); const asked = feature ?? f.feature; if (asked === undefined) return usage("name the feature");
  const of = recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
  try {
    const running = await answers(channelSocketPath(of.store)), r = await featureRecord({ store: of.store, feature: asked, factory: of.own, hostDir: of.hostDir, me: of.me, running });
    if (!r) { console.error(`the record of ${named(of.name)} has no feature "${named(asked)}"`); return 1; } console.log(journeyText(r)); return 0;
  } catch (e) { console.error(`the record cannot be read: ${e instanceof Error ? e.message : String(e)}`); return 3; }
}
