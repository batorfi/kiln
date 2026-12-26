// r36 T011 (FR-003, FR-070, design 7): what the pages of time and numbers show, in the terminal. It reads the record like any reader: no owner has to run, and nothing is written.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { answers } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { lasting } from "#server/in-words.ts";
import { FULL_FROM, type Case, type Group, type Unit } from "#server/insight/form.ts";
import { Insights, NoSuch, type Ask } from "#server/insight/insights.ts";
import { NOT_MEASURED, type Measure, type Tab } from "#server/insight/measures.ts";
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

// ── r36 T019, T020: numbers over all features ──
const INSIGHTS = `usage: kiln insights [gates|time|models|judges] [--in <factory>|--store <dir>] [--days 30|90|365|0] [--cases <name>] [--host-dir <dir>] [--config-dir <dir>]    what the record says in numbers
       --cases lists what is behind a number, as --cases "Code review". --days 0 counts everything. KILN changes nothing because of a number`;
const TABS: Record<Tab, string> = { gates: "Gates", time: "Time", models: "Models", judges: "Judges and fixes" };
const usd = (n: number): string => `$${n > 0 && n < 0.01 ? n.toFixed(4) : n.toFixed(2)}`, spell = (u: Unit, v: number): string => (u === "ms" ? (v <= 0 ? "0 min" : lasting(v)) : u === "usd" ? usd(v) : String(Math.round(v * 10) / 10));
const said = (m: { kind: string; unit: Unit }, g: Group): string => g.form === "list" ? `${many(g.cases, "case")}: ${g.list.map((c) => (m.kind === "value" ? spell(m.unit, c.value!) : c.what)).join(", ")}` : `${"middle" in g ? `${spell(m.unit, g.middle).padEnd(10)} ${m.unit === "count" ? "the middle of" : "of"} ${g.cases}` : `${`${g.hits} of ${g.cases}`.padEnd(10)} ${g.percent}%`}${g.cases < FULL_FROM ? "   small sample" : ""}`;
const title = (m: Measure, g: Group): string => (g.name === "All" ? (m.words ? m.words[0].charAt(0).toUpperCase() + m.words[0].slice(1) : "All of them") : named(g.name, 40));
function measureText(m: Measure): string[] {
  const wide = Math.max(12, ...m.groups.map((g) => title(m, g).length)), out = [m.name, `  ${m.means}`]; if (m.groups.length === 0) out.push(m.since === "none" ? "  KILN records this from now on. There is no case yet." : "  No case in this time.");
  for (const g of m.groups) out.push(`  ${title(m, g).padEnd(wide)}  ${said(m, g)}`); if (typeof m.since === "number") out.push(`  Recorded since ${clock(m.since)}.`); for (const l of m.leftOut) out.push(`  Left out: ${many(l.cases, "case")}, because ${l.why}.`); if (m.note) out.push(`  ${m.note}`); return [...out, ""];
}
export async function insightsCommand(args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${INSIGHTS}`); return 2; }, tab = args[0] !== undefined && !args[0].startsWith("--") ? args[0] : undefined, f = flags(tab === undefined ? args : args.slice(1)); if ("error" in f) return usage(String(f.error)); const odd = unknown(f, ["in", "store", "days", "cases", "host-dir", "config-dir"]); if (odd) return usage(odd);
  if (tab !== undefined && !Object.hasOwn(TABS, tab)) return usage(`there is no part "${named(tab)}"`); const days = f.days === undefined ? 90 : /^\d{1,3}$/.test(f.days) ? Number(f.days) : NaN; if (![0, 30, 90, 365].includes(days)) return usage("--days is 30, 90, 365, or 0 for all");
  const hostDir = resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), configDir = resolve(f["config-dir"] ?? DEFAULT_CONFIG_DIR), one = f.in !== undefined || f.store !== undefined ? recordOf(f) : null; if (typeof one === "string") { console.error(one); return 2; }
  const all = one ? [{ id: one.own, own: one.own, name: one.name, store: one.store }] : existsSync(hostDir) ? factoriesOf(hostDir, configDir).map((k) => ({ id: k.id, own: k.id, name: k.name, store: k.store })) : []; if (all.length === 0) { console.error("this workshop has no factory. --store names a record"); return 2; }
  try {
    const list = await Promise.all(all.map(async (x) => ({ ...x, running: await answers(channelSocketPath(x.store)) }))), me = personHere(hostDir, configDir), i = new Insights({ hostDir, me: () => me, factories: () => list }), q: Ask = { days }, d = (await i.all(q)) as Awaited<ReturnType<Insights["all"]>> & Record<string, any>;
    const time = days === 0 ? "in all this time" : `in the last ${days} days`, out = [`${d.counted.length === 1 ? named(d.counted[0].name) : many(d.counted.length, "factory").replace("factorys", "factories")}, ${time}: ${many(d.begun.all, "feature")} begun, ${d.begun.merged} merged, ${d.begun.givenUp} given up, ${d.begun.open} under way`]; for (const l of d.left) out.push(`${named(l.name)} is left out: ${l.why}`); out.push("");
    if (f.cases !== undefined) {
      const want = f.cases.toLowerCase(), hits = d.measures.filter((m) => tab === undefined || m.tab === tab).flatMap((m) => m.groups.filter((g) => g.name.toLowerCase() === want || (g.name === "All" && (m.name.toLowerCase() === want || title(m, g).toLowerCase() === want))).map((g) => ({ m, g }))); if (hits.length === 0) { console.error(`no number is called "${named(f.cases)}" ${time}. Give a name as kiln insights prints it`); return 1; }
      for (const { m, g } of hits) { out.push(`${g.name === "All" ? "" : `${named(g.name, 40)}: `}${m.name}`, `  ${said(m, g)}`); let from: number | null = 0; while (from !== null) { const c = (await i.cases({ ...q, measure: m.id, group: g.key, from })) as { cases: Case[]; more: number | null }; for (const x of c.cases) out.push(`  ${clock(x.at).padEnd(13)}  ${named(x.name, 40)}  ${x.round && x.round > 1 ? `round ${x.round}  ` : ""}${named(x.what, 80)}${x.value !== undefined ? `, ${spell(m.unit, x.value)}` : ""}${x.by ? `, by ${x.by}` : ""}${x.seq ? `  entry ${x.seq}` : ""}${d.counted.length > 1 ? `  ${named(x.factoryName, 40)}` : ""}`); from = c.more; } out.push(""); }
      console.log(plain(out.join("\n").trimEnd())); return 0;
    }
    if (d.few !== null) { out.push(d.begun.all === 0 ? "No feature was begun, so there is no number." : `KILN shows them one by one. Rates begin at ${d.limits.rate} cases, trends at ${d.limits.full}.`); for (const x of d.few) out.push(`  ${named(x.name, 40)}  ${x.ms === null ? x.state : `${lasting(x.ms)} from admission to merge`}${x.back.length ? `, sent back at ${x.back.map((b: { gate: string; times: number }) => named(b.gate, 40)).join(", ")}` : ""}, ${usd(x.usd)}`); console.log(plain(out.join("\n"))); return 0; }
    for (const t of Object.keys(TABS) as Tab[]) {
      if (tab !== undefined && t !== tab) continue; out.push(`── ${TABS[t]} ──`, ""); for (const m of d.measures) if (m.tab === t && !m.id.endsWith("-model")) out.push(...measureText(m));
      if (t === "gates") out.push("Your own decisions", `  ${many(d.own.decided, "gate")} decided${d.own.cases ? `. Waited for you: ${said({ kind: "value", unit: "ms" }, d.own)}` : ""}`, "  Only you see this. KILN shows no figures about other people.", "");
      if (t === "models") { for (const c of d.compared) { out.push(`The same role on ${c.models.length} models: ${named(c.name)}`, "  Side by side, for you to judge. Never as a winner."); for (const m of c.models) { out.push(`  ${named(m.model, 60)}, ${m.place}: ${many(m.steps, "step")}`); for (const x of d.measures) if (x.id.endsWith("-model")) { const g = x.groups.find((y) => y.key === m.key); if (g) out.push(`    ${x.name.replace(/, by (?:role and )?model$/, "")}: ${said(x, g)}`); } } if (c.differ) out.push(`  ${plain(c.differ)}`); out.push(""); } if (d.used.length) { out.push("What models were used for"); for (const u of d.used) out.push(`  ${named(u.role, 40)}  ${named(u.model, 60)}, ${u.place}: ${many(u.requests, "request")}, ${u.tokens} tokens, ${usd(u.usd)}`); out.push(""); } }
    }
    if (tab === undefined) out.push("Not measured", ...NOT_MEASURED.map((n) => `  ${n.name}: ${n.why}`), ""); out.push('--cases "Code review" lists what is behind a number.'); console.log(plain(out.join("\n"))); return 0;
  } catch (e) { if (e instanceof NoSuch) { console.error(e.message); return 1; } console.error(`the record cannot be read: ${e instanceof Error ? e.message : String(e)}`); return 3; }
}
/** After a brief in the terminal: how it usually goes at this gate. With no --host-dir it counts the factory of this gate alone. Nothing is said where it cannot be counted: a brief never fails because of it. */
export async function usually(store: string, key: string, host?: string, config?: string): Promise<string> {
  try {
    const at = resolve(store), all = host === undefined ? [] : factoriesOf(resolve(host), resolve(config ?? DEFAULT_CONFIG_DIR)), list = (all.some((k) => resolve(k.store) === at) ? all : [{ id: "this", name: "this", store: at }]).map((k) => ({ id: k.id, own: k.id, name: k.name, store: k.store }));
    const r = await new Insights({ hostDir: null, me: () => "", factories: () => list }).gate(key, all.length > 0 && list.length === all.length ? "workshop" : "factory"); return r.says ? `\n\nGood to know, only for your information\n  ${plain(r.says.join(" "))}\n  How this is counted: kiln insights gates --days 0` : "";
  } catch { return ""; }
}
