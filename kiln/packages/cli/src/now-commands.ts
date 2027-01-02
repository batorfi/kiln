// r63 T046 (FR-040, FR-041, design 5): `kiln now`, the same as the page Now, in words: where each feature is, whose turn it is, and since when. The factory that runs says it. Nothing here moves.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { ask } from "#server/door/pass-on.ts";
import { benchArgs } from "./bench-args.ts";
import { DEFAULT_CONFIG_DIR } from "#record/places.ts";
import { factoriesOf } from "./factory-service.ts";
import { named, plain } from "./team-words.ts";
import type { TrackState, TrackView } from "./track-view.ts";
import { recordOf } from "./which-record.ts";

const USAGE = `usage: kiln now [--in <factory>|--store <dir>] [--json]     where each feature is, whose turn it is, and since when
       all: [--host-dir <dir>] [--config-dir <dir>]`;
const HERE: Record<TrackState, string> = { works: "●", judge: "●", back: "↻", builds: "●", waits: "!", limit: "!", stopped: "!", host: "…", idle: "Ⅱ" }, DO: Partial<Record<TrackState, string>> = { works: "Nothing needs you.", judge: "Nothing needs you.", back: "Nothing needs you.", builds: "Nothing needs you.", host: "Nothing needs you." };
/** `2 min 10`, `3 h 05`. */
export function lasted(ms: number): string { const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), two = (n: number): string => String(n).padStart(2, "0"); return m < 1 ? `${s} s` : m < 60 ? `${m} min ${two(s % 60)}` : m < 1440 ? `${Math.floor(m / 60)} h ${two(m % 60)}` : `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`; }
export function nowText(name: string, t: TrackView, now: number, /** Why it stands still. */ why: string | null = null): string[] {
  const i = t.gates.findIndex((g) => g.state === "now"), to = i < 0 ? t.gates.length : i + 1, left = t.gates.slice(to).filter((g) => g.state !== "out").length;
  const line = [...t.gates.slice(0, to).map((g) => `${g.state === "now" ? HERE[t.is] : g.state === "done" ? "✓" : g.state === "out" ? "–" : g.state === "back" ? "↻" : "○"} ${g.name}`), ...(left > 0 ? [`○ ${left} more`] : [])].join("  ");
  return [name, line, `${t.word}: ${t.line}${t.since ? ` For ${lasted(now - t.since)}.` : ""}`, ...(why && t.is === "stopped" ? [`Why: ${/[.!?]$/.test(why) ? why : `${why}.`}`] : []), ...(t.more ? [t.more] : []), ...(DO[t.is] ? [DO[t.is]!] : [])];
}
interface Said { factory: string; runs: boolean; features: { feature: string; name: string; track: TrackView; gate: { gateId: string } | null; stop?: { why: string } | null; stopped?: { why: string | null } | null }[] }
const whyOf = (f: Said["features"][number]): string | null => f.stop?.why || f.stopped?.why || null;
async function sayOf(name: string, store: string): Promise<Said> {
  const client = await connect(channelSocketPath(store)).catch(() => null); if (!client) return { factory: name, runs: false, features: [] };
  try { const door = await client.webDoor(), now = door && (await ask<{ features?: Said["features"] }>(door, "/now")); if (!Array.isArray(now?.features)) throw new Error(`${named(name)} runs, and did not say what it does. Ask it again`); return { factory: name, runs: true, features: now.features.filter((f) => f.track) }; } finally { client.close(); }
}
/** r32 (FR-024): what KILN does just now, and how many gates wait. A factory that runs and does not say it counts as one that works. */
export async function workNow(hostDir: string, configDir: string): Promise<{ does: string[]; gates: number }> {
  const all = await Promise.all(factoriesOf(hostDir, configDir).map(async (k) => ({ name: k.name, said: await sayOf(k.name, k.store).catch(() => null) })));
  return { does: all.flatMap(({ name, said }) => (said === null ? [`${name} runs, and did not say what it does`] : said.features.filter((f) => f.track.moves).map((f) => plain(`${f.track.line.replace(/[.\s]*$/, "")}, in ${name}`)))), gates: all.reduce((n, x) => n + (x.said?.features.filter((f) => f.gate !== null).length ?? 0), 0) };
}
export async function nowCommand(args: string[]): Promise<number> {
  const a = benchArgs(args, { values: ["in", "store", "host-dir", "config-dir"], switches: ["json"] }), wrong = (why: string): number => { process.stderr.write(`${why}\n${USAGE}\n`); return 2; }; if ("error" in a) return wrong(a.error); if (a.words.length > 0) return wrong("name the factory with --in");
  const f = Object.fromEntries(["in", "store", "host-dir", "config-dir"].flatMap((n) => { const v = a.one(n); return v === undefined ? [] : [[n, v]]; })) as Record<string, string>, hostDir = resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), configDir = resolve(f["config-dir"] ?? DEFAULT_CONFIG_DIR);
  let which: { name: string; store: string }[]; if (f.in !== undefined || f.store !== undefined) { const one = recordOf(f); if (typeof one === "string") return wrong(one); which = [one]; } else which = existsSync(hostDir) ? factoriesOf(hostDir, configDir).map((k) => ({ name: k.name, store: k.store })) : [];
  if (which.length === 0) { process.stderr.write("This workshop has no factory yet. kiln init makes one. A factory elsewhere is named with --store and its folder.\n"); return 1; }
  try {
    const all = await Promise.all(which.map((w) => sayOf(w.name, w.store))); if (a.has("json")) { process.stdout.write(`${JSON.stringify({ factories: all.map((x) => ({ ...x, features: x.features.map((y) => ({ feature: y.feature, name: y.name, track: y.track, gate: y.gate, why: whyOf(y) })) })) }, null, 2)}\n`); return 0; }
    const out = all.flatMap((x, i) => {
      const at = `--store ${which[i]!.store}`, body = !x.runs ? ["It is not running. It goes on where it was when you start it:", `kiln owner ${at}`] : x.features.length === 0 ? ["Nothing is worked on."] : x.features.flatMap((y, n) => [...(n > 0 ? [""] : []), ...nowText(y.name, y.track, Date.now(), whyOf(y)), ...(y.stop ? [`kiln feature go-on ${at} --feature ${y.feature}`] : []), ...(y.gate ? [`kiln gate ${y.gate.gateId.includes(":gate0:") ? "brief" : "read"} ${at} --gate ${y.gate.gateId}`] : [])]);
      return [...(i > 0 ? [""] : []), ...(all.length > 1 || !x.runs || x.features.length === 0 ? [`── ${x.factory} ──`] : []), ...body];
    });
    process.stdout.write(`${plain(out.join("\n"))}\n`); return all.some((x) => x.runs) ? 0 : 3;
  } catch (e) { process.stderr.write(`${plain((e as Error).message)}\n`); return 4; }
}
