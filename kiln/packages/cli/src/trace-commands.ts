// r36 T032, T035 (FR-040, FR-050, FR-070): the trace of a feature in the terminal, how long its tools are kept, and whether it goes to a program beside KILN. To look needs no owner and writes nothing.
import { answers } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { lasting } from "#server/in-words.ts";
import { toolsOf } from "#server/insight/tools-file.ts";
import { traceSettings } from "#server/insight/trace-settings.ts";
import { traceOf, type Trace, type TraceGate, type TraceStep } from "#server/insight/trace.ts";
import { featureRecord } from "#server/records.ts";
import { flags, unknown } from "./cli-flags.ts";
import { named, plain } from "./team-words.ts";
import { recordOf } from "./which-record.ts";

const TRACE = `usage: kiln feature trace <feature> [--step <number>] [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]    its gates, steps, requests and tools, in the order of time
       --step lists the requests and tools of one step, one by one`;
const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`, clock = (at: number): string => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(",", ""), time = (at: number): string => new Date(at).toLocaleTimeString("en-GB"), usd = (n: number): string => `$${n > 0 && n < 0.01 ? n.toFixed(4) : n.toFixed(2)}`;
export const exactly = (ms: number): string => ms < 50 ? "under 0.1 s" : ms < 10_000 ? `${(Math.round(ms / 100) / 10).toFixed(1)} s` : ms < 60_000 ? `${Math.round(ms / 1000)} s` : ms < 3_600_000 ? `${Math.floor(Math.round(ms / 1000) / 60)} min ${Math.round(ms / 1000) % 60} s` : lasting(ms);
const counted = (all: string[]): string => { const by = new Map<string, number>(); for (const x of all) by.set(x, (by.get(x) ?? 0) + 1); return [...by].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => `${named(k, 40)} ${n}`).join(", "); };
const total = (all: { ms: number | null }[]): number => all.reduce((n, x) => n + (x.ms ?? 0), 0), who = (s: TraceStep): string => [...new Set(s.requests.map((q) => `${named(q.role.replaceAll("-", " "), 40)} on ${named(q.model, 60)}`))].join(", ");

export function traceText(t: Trace, now: string, keepDays: number, unit?: number): string {
  const out = [`${named(t.name)}: ${named(now, 200)}`], title = (g: TraceGate): string => `${named(g.name, 40)}${t.gates.some((o) => o.key === g.key && o.round > 1) ? `, round ${g.round}` : ""}`;
  if (unit !== undefined) {
    const s = t.gates.flatMap((g) => g.steps).find((x) => x.unit === unit); if (!s) return "";
    out.push(`Step ${s.unit}: ${named(s.name, 80)}, for ${title(t.gates.find((g) => g.steps.includes(s))!)}. Began ${clock(s.from)}, worked ${lasting(s.worked)}${s.to === null ? " so far" : ""}${s.entry === null ? "" : `, entry ${s.entry}`}`, "");
    const rows = [...s.requests.map((q) => ({ at: q.from, text: `request no. ${q.no}`, took: exactly(q.ms ?? 0), more: `${named(q.model, 60)}, ${q.where}   ${q.asked} in, ${q.answered} out   ${usd(q.usd)}` })), ...s.tools.map((u) => ({ at: u.from, text: `${named(u.tool, 40)}, no. ${u.no}`, took: exactly(u.ms), more: u.failed ? "failed" : "" }))].sort((a, b) => a.at - b.at), wide = Math.max(0, ...rows.map((r) => r.text.length));
    for (const r of rows) out.push(`  ${time(r.at)}  ${r.text.padEnd(wide)}  ${r.took.padStart(12)}  ${r.more}`.trimEnd()); if (rows.length === 0) out.push("  No request and no tool is noted for it."); if (t.goneAt !== null) out.push("", `The tools were kept until ${clock(t.goneAt)}.`); return plain(out.join("\n"));
  }
  if (t.older > 0) out.push(`${many(t.older, "request")} from before KILN noted which step asked: ${t.older === 1 ? "it stands" : "they stand"} at the end.`); if (t.goneAt !== null) out.push(`The tools of each step were kept until ${clock(t.goneAt)}. Gates, steps and requests are here for good.`);
  for (const g of t.gates) {
    out.push("", `${title(g)}   ${clock(g.from)}${g.worked > 0 ? `   KILN worked ${lasting(g.worked)}` : ""}`);
    for (const s of g.steps) {
      out.push(`  ${named(s.name, 80)}   ${lasting(s.worked)}${s.to === null ? " so far" : ""}${s.state === "failed" ? "   failed" : ""}   (step ${s.unit})`); for (const [a, b] of s.off) out.push(`    KILN did not run for ${lasting(b - a)}. Then it was taken up again`);
      if (s.requests.length > 0) { const x = s.requests.reduce((m, q) => ((q.ms ?? 0) > (m.ms ?? 0) ? q : m)); out.push(`    ${many(s.requests.length, "request")}, ${who(s)}   ${exactly(total(s.requests))}${s.requests.length > 1 ? `, the longest no. ${x.no} with ${exactly(x.ms ?? 0)}` : ""}`); }
      if (s.tools.length > 0) out.push(`    ${many(s.tools.length, "tool")}: ${counted(s.tools.map((u) => u.tool))}   ${exactly(total(s.tools))}`);
    }
    if (g.opened !== null && (g.waited === null || g.waited > 0)) out.push(`  ${g.to === null ? "● waits" : "waited"} for a person   ${g.waited === null ? "not known: the clock was set back" : lasting(g.waited)}`);
  }
  if (t.loose.length > 0) out.push("", `${many(t.loose.length, "request")} of which no step is known`); if (t.gates.length === 0) out.push("Nothing has happened yet.");
  if (t.again) out.push("", "A request that had not ended when KILN stopped is not in the trace."); out.push("", `Kept: times, names, numbers. Never what was asked or answered. Tools for ${many(keepDays, "day")}: kiln trace keep changes it.`); return plain(out.join("\n"));
}
export async function featureTrace(args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${TRACE}`); return 2; }, feature = args[0] !== undefined && !args[0].startsWith("--") ? args[0] : undefined, f = flags(feature === undefined ? args : args.slice(1));
  if ("error" in f) return usage(String(f.error)); const odd = unknown(f, ["feature", "step", "in", "store", "host-dir", "config-dir"]); if (odd) return usage(odd); const asked = feature ?? f.feature; if (asked === undefined) return usage("name the feature"); if (f.step !== undefined && !/^\d{1,12}$/.test(f.step)) return usage("--step is the number of a step");
  const of = recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
  try {
    const now = Date.now(), r = await featureRecord({ store: of.store, feature: asked, factory: of.own, hostDir: of.hostDir, me: of.me, running: await answers(channelSocketPath(of.store)) }); if (!r) { console.error(`the record of ${named(of.name)} has no feature "${named(asked)}"`); return 1; }
    const text = traceText(traceOf(r, toolsOf(of.hostDir, of.own, asked, now), of.own, now), r.line.now, traceSettings(of.hostDir, of.own).keepDays, f.step === undefined ? undefined : Number(f.step)); if (text === "") { console.error(`${named(asked)} has no step ${f.step}`); return 1; } console.log(text); return 0;
  } catch (e) { console.error(`the record cannot be read: ${e instanceof Error ? e.message : String(e)}`); return 3; }
}
