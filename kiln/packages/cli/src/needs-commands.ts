// `kiln needs` / `kiln status` (DIR-6/WEB-6, specs/018-gates-on-the-web/research.md R10): thin channel reads —
// the SAME Needs you / workshop-status projections the browser shows, over the owner's channel for a
// separate CLI process (WEB-6: the kiln CLI as an equal terminal surface). A completer never opens the
// store: one request to the owner, one JSON line out — the same discipline gateCommand already follows.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { orderNeeds } from "#durable/needs/order.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { DEFAULT_CONFIG_DIR } from "#record/places.ts";
import { needOf, type Need } from "#server/door/at-hand.ts";
import { featuresOf } from "#server/records.ts";
import { benchArgs } from "./bench-args.ts";
import { factoriesOf } from "./factory-service.ts";
import { named, plain } from "./team-words.ts";
import { personHere } from "./web-operator.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { NEEDS_ORDERS, type BenchAbout, type NeedsOrder, type NeedsYouItem } from "#durable/types.ts";
import { openDesk } from "#bench/desk.ts";
import { withBench } from "./bench-views.ts";
import { GATE_USAGE } from "./gate-usage.ts";
import { flags, need } from "./cli-flags.ts";

function usage(why: string): number {
  console.error(`${why}\n${GATE_USAGE}`);
  return 2;
}

async function connectOrReport(store: string): Promise<Awaited<ReturnType<typeof connect>> | number> {
  try {
    return await connect(channelSocketPath(store));
  } catch (e) {
    console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
    return 3;
  }
}

/** r35 (FR-061): what waits at the bench of the person at this terminal. It is read from their private store here, and the factory never has it. */
export function withOwnBench(items: NeedsYouItem[], about: BenchAbout, order?: NeedsOrder): NeedsYouItem[] {
  let desk: ReturnType<typeof openDesk> | undefined;
  try { desk = openDesk({ hostDir: about.hostDir, configDir: about.configDir, vaults: about.vaults }); return withBench(items, desk, order); } catch { return items; } finally { desk?.store.close(); }
}

/** r32 (FR-013, design p6): what waits, in words, over every factory of the workshop or the one named with --in. */
const DAY = 86_400_000, since = (at: number, now = Date.now()): string => { const d = new Date(at), clock = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); return new Date(now).toDateString() === d.toDateString() ? clock : now - at < 6 * DAY ? `${d.toLocaleDateString("en-GB", { weekday: "long" })} ${clock}` : d.toLocaleDateString("en-GB", { day: "numeric", month: "long" }); };
interface Heard { items: { item: NeedsYouItem; of: { id: string; name: string } }[]; silent: { name: string; why: string }[]; called: Map<string, Map<string, string>> }
async function hearAll(which: { id: string; name: string; store: string }[]): Promise<Heard> {
  const out: Heard = { items: [], silent: [], called: new Map() };
  await Promise.all(which.map(async (k) => {
    const client = await connect(channelSocketPath(k.store)).catch(() => null); if (!client) { out.silent.push({ name: k.name, why: "is not running" }); return; }
    try {
      const items = await client.needs(), about = await client.bench.about().catch(() => null), all = about && !("refused" in about) ? withOwnBench(items, about) : items;
      out.called.set(k.id, new Map((await featuresOf(k.store).catch(() => [])).map((l) => [l.feature, l.name]))); for (const item of all) out.items.push({ item, of: k });
    } catch { out.silent.push({ name: k.name, why: "does not answer now" }); } finally { client.close(); }
  }));
  out.silent.sort((a, b) => a.name.localeCompare(b.name)); return out;
}
const inOneLine = (n: Need): string => { const name = /^Is (.*) good enough to go on\?$/.exec(n.text)?.[1]; return n.kind === "gate" && n.about && name ? `${n.about} of "${name}" waits since ${since(n.since)}` : `${n.text}${n.about && n.kind !== "team" ? ` (${n.about})` : ""}, since ${since(n.since)}`; };
async function needsInWords(args: string[]): Promise<number> {
  const a = benchArgs(args, { values: ["in", "order", "host-dir", "config-dir"], switches: ["json"] }); if ("error" in a) return usage(a.error); if (a.words.length > 0) return usage("name the factory with --in");
  const order = a.one("order"); if (order !== undefined && !(NEEDS_ORDERS as readonly string[]).includes(order)) return usage(`--order must be one of ${NEEDS_ORDERS.join("|")}`);
  const hostDir = resolve(a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH), configDir = resolve(a.one("config-dir") ?? DEFAULT_CONFIG_DIR), every = existsSync(hostDir) ? factoriesOf(hostDir, configDir) : [], asked = a.one("in"), which = asked === undefined ? every : every.filter((x) => x.id === asked || x.name.toLowerCase() === asked.toLowerCase());
  if (every.length === 0) { console.error("This workshop has no factory yet. kiln init makes one."); return 1; }
  if (asked !== undefined && which.length !== 1) return usage(which.length === 0 ? `This workshop has no factory "${named(asked)}". It has: ${every.map((x) => named(x.name)).join(", ")}` : `More than one factory is called "${named(asked)}". Give its id: ${which.map((x) => x.id).join(", ")}`);
  const h = await hearAll(which), of = new Map(h.items.map((x) => [x.item, x.of])), me = personHere(hostDir, configDir), needs = orderNeeds(h.items.map((x) => x.item), order as NeedsOrder | undefined).map((i) => { const at = of.get(i)!; return needOf(i, at, h.called.get(at.id) ?? new Map(), me); });
  const once = needs.filter((n, i) => n.factory !== null || needs.findIndex((m) => m.factory === null && m.kind === n.kind && m.text === n.text && m.since === n.since) === i); // what is of the workshop or the team is told by each factory
  if (a.has("json")) { console.log(JSON.stringify({ items: once, silent: h.silent })); return h.silent.length === which.length ? 3 : 0; }
  const wide = Math.max(8, ...once.map((n) => n.from.length), ...h.silent.map((s) => s.name.length)) + 2, rows = (k: Need["section"]): string[] => once.filter((n) => n.section === k).map((n) => `${n.from.padEnd(wide)}${inOneLine(n)}`), waits = rows("waiting"), more = [["Suggestions", rows("suggestion")], ["Worth knowing", rows("worth-knowing")]] as const;
  const out = [...waits, ...(waits.length === 0 && h.silent.length < which.length ? ["Nothing waits for you."] : []), ...more.flatMap(([title, r]) => (r.length > 0 ? ["", title, ...r] : [])), ...h.silent.map((s) => `${s.name.padEnd(wide)}${s.why}: what waits there is not on this list${s.why === "is not running" ? `. kiln owner --in ${JSON.stringify(s.name)} starts it` : ""}`)];
  console.log(plain(out.join("\n"))); return h.silent.length === which.length ? 3 : 0;
}

/** With --store, for scripts and other programs: the items as they are. Without it, in words. */
export async function needsCommand(args: string[]): Promise<number> {
  if (!args.some((x) => x === "--store" || x.startsWith("--store="))) return needsInWords(args);
  const f = flags(args.filter((x) => x !== "--json"));
  if ("error" in f || need(f, ["store"])) return usage("error" in f ? f.error : need(f, ["store"])!);
  if (f.order !== undefined && !(NEEDS_ORDERS as readonly string[]).includes(f.order)) return usage(`--order must be one of ${NEEDS_ORDERS.join("|")}`);
  const client = await connectOrReport(f.store);
  if (typeof client === "number") return client;
  try {
    const items = await client.needs(f.order as NeedsOrder | undefined), about = await client.bench.about().catch(() => null);
    console.log(JSON.stringify(about && !("refused" in about) ? withOwnBench(items, about, f.order as NeedsOrder | undefined) : items));
    return 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}

export async function statusCommand(args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f || need(f, ["store"])) return usage("error" in f ? f.error : need(f, ["store"])!);
  const client = await connectOrReport(f.store);
  if (typeof client === "number") return client;
  try {
    console.log(JSON.stringify(await client.workshopStatus()));
    return 0;
  } catch (e) {
    console.log(JSON.stringify({ error: "outcome-unknown", detail: (e as Error).message }));
    return 4;
  } finally {
    client.close();
  }
}
