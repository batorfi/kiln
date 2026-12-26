// r36 T028 (FR-030 to FR-034, FR-070, design 7): the past in the terminal. `kiln record at` shows a factory, or all of them, as they were; `kiln record why` shows what led to an entry. It reads the record like any reader: no owner has to run, and nothing is written.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { factoryAt, NoMoment, whyOf, type Asked, type FactoryThen, type Then } from "#server/past.ts";
import { hasRecord } from "#server/records.ts";
import { DEFAULT_CONFIG_DIR } from "./editor-service.ts";
import { factoriesOf } from "./factory-service.ts";
import { flags, unknown } from "./cli-flags.ts";
import { named, plain } from "./team-words.ts";
import { personHere } from "./web-operator.ts";
import { recordOf } from "./which-record.ts";

const USAGE = `usage: kiln record at <entry|"18 Dec 03:12"> [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]    a factory as it was. With a time and neither --in nor --store: every factory of the workshop
       kiln record why <entry> [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]    what led to an entry`;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
/** An entry by its number, or a day and time of this machine: "18 Dec 03:12", "18 December 2026 03:12:41" or "2026-12-18 03:12". Without a year it is the last such day. A minute is meant with all its seconds. Null: KILN cannot tell. */
export function momentSaid(text: string, now = Date.now()): Asked | null {
  const t = text.trim(); if (/^\d{1,12}$/.test(t)) return { entry: Number(t) };
  const a = /^(\d{4})-(\d{2})-(\d{2})[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t), b = /^(\d{1,2})\.? ([a-z]{3,9})\.?(?: (\d{4}))?,? (\d{1,2}):(\d{2})(?::(\d{2}))?$/i.exec(t); if (!a && !b) return null;
  const month = a ? Number(a[2]) - 1 : MONTHS.findIndex((m) => b![2]!.toLowerCase().startsWith(m)), day = Number(a ? a[3] : b![1]), [h, m, s] = [(a ?? b)![4], (a ?? b)![5], (a ?? b)![6]], year = a ? Number(a[1]) : b![3] ? Number(b![3]) : null; if (month < 0) return null;
  const at = (y: number): number => { const d = new Date(y, month, day, Number(h), Number(m), s === undefined ? 59 : Number(s), 999); return d.getMonth() === month && d.getDate() === day && d.getHours() === Number(h) && d.getMinutes() === Number(m) && (s === undefined || d.getSeconds() === Number(s)) ? d.getTime() : NaN; };
  const y = new Date(now).getFullYear(), time = year !== null ? at(year) : at(y) - 59_999 <= now ? at(y) : at(y - 1); return Number.isFinite(time) ? { time } : null;
}
const at = (t: number, seconds = false): string => new Date(t).toLocaleString("en-GB", { day: "numeric", month: "long", ...(new Date(t).getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }), hour: "2-digit", minute: "2-digit", ...(seconds ? { second: "2-digit" } : {}) }).replace(" at ", " ").replace(",", "");
/** The day only where it is another one. */
const since = (t: number, then: number): string => new Date(t).toDateString() === new Date(then).toDateString() ? new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : at(t);
const lineOf = (f: Then, then: number): string => `${named(f.now, 120)}, since ${since(f.since, then)}`;
function thenText(name: string, p: FactoryThen): string {
  const m = p.moment!, wide = Math.max(0, ...p.features.map((f) => named(f.name, 40).length)), out = [`${named(name)} after entry ${m.entry}, ${at(p.written, true)}. ${m.entry === p.last!.seq ? "This is the last entry." : "This is the past."}`];
  for (const f of p.features) out.push(`${named(f.name, 40).padEnd(wide)}  ${lineOf(f, m.at)}`); if (p.features.length === 0) out.push("No feature was under way.");
  out.push(`Finished until then: ${p.finished}. The lane: ${p.lane ? `held by ${named(p.lane.model ?? "a model that the record does not name", 60)}` : "free"}. Waits its turn: ${p.turn.length === 0 ? "nothing" : p.turn.map((t) => named(t.does, 60)).join("; ")}.`);
  if (p.again !== null) out.push(`KILN wrote nothing more until it was started again on ${at(p.again)}.`); out.push(...p.today, `kiln record why ${m.entry} shows what led to it.`); return plain(out.join("\n"));
}
export async function pastCommand(sub: "at" | "why", args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; }, said = args[0] !== undefined && !args[0].startsWith("--") ? args[0] : undefined, f = flags(said === undefined ? args : args.slice(1));
  if ("error" in f) return usage(String(f.error)); const odd = unknown(f, ["in", "store", "host-dir", "config-dir"]); if (odd) return usage(odd); if (said === undefined) return usage(sub === "at" ? "say an entry, or a day and a time" : "say which entry");
  const q = momentSaid(said); if (q === null || (sub === "why" && q.entry === undefined)) return usage(sub === "at" ? `KILN cannot tell which moment "${named(said, 60)}" is` : `"${named(said, 60)}" is not the number of an entry`);
  try {
    const hostDir = resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), configDir = resolve(f["config-dir"] ?? DEFAULT_CONFIG_DIR), all = f.in === undefined && f.store === undefined && existsSync(hostDir) ? factoriesOf(hostDir, configDir) : [];
    if (sub === "at" && q.time !== undefined && all.length > 1) {
      const me = personHere(hostDir, configDir), out = [`The workshop on ${at(q.time)}. This is the past. Each factory at its own last entry before that time.`]; let read = 0;
      for (const k of all) {
        if (!hasRecord(k.store)) { out.push("", `${named(k.name)}: it has no record yet`); continue; } let p; try { p = await factoryAt(k.store, q, me); read++; } catch { out.push("", `${named(k.name)}: its record cannot be read now`); continue; }
        if (!p.moment) { out.push("", `${named(k.name)}: it did not exist yet`); continue; } out.push("", `${named(k.name)}, entry ${p.moment.entry}`); for (const x of p.features) out.push(`  ${named(x.name, 40)}: ${lineOf(x, q.time)}`); if (p.features.length === 0) out.push("  nothing was under way"); if (p.again !== null) out.push(`  KILN wrote nothing from ${at(p.written)} until it was started again on ${at(p.again)}`);
      }
      out.push("", "Names of factories and features are today’s. A record does not keep older names."); console.log(plain(out.join("\n"))); return read > 0 ? 0 : 3;
    }
    const of = recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
    if (sub === "at") { const p = await factoryAt(of.store, q, of.me); if (!p.moment) { console.error(p.first ? `the record of ${named(of.name)} begins later, on ${at(p.first.at, true)}` : `the record of ${named(of.name)} has no entry yet`); return 1; } console.log(thenText(of.name, p)); return 0; }
    const w = await whyOf(of.store, q.entry!, of.me), HOW = { named: "  (the next one names it as its cause)", step: "", before: "  (the next one names no cause: this is the decision before it)" }, out = w.links.map((l) => `${String(l.seq).padStart(String(q.entry).length)}  ${at(l.at)}  ${named(l.says, 160)}${l.how === null ? "  ← this entry" : HOW[l.how]}`);
    if (w.more) out.unshift("It goes back further. These are the nearest entries."); if (w.links.length === 1) out.push("The record names no cause for it, and there was no decision before it in the same feature."); console.log(plain(out.join("\n"))); return 0;
  } catch (e) { if (e instanceof NoMoment) { console.error(e.message); return 1; } console.error(`the record cannot be read: ${e instanceof Error ? e.message : String(e)}`); return 3; }
}
