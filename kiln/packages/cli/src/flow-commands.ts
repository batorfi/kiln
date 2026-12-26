// r36 T037 (FR-060, FR-070): the flows in the terminal, as the page Flows shows them. It reads only.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { flags, unknown } from "./cli-flags.ts";
import { DEFAULT_CONFIG_DIR } from "./editor-service.ts";
import { factoriesOf } from "./factory-service.ts";
import { flowsOf, inFolder, type FlowSeen, type FlowsSeen } from "./flow-service.ts";
import { recordOf } from "./which-record.ts";
import { named, plain } from "./team-words.ts";

const USAGE = `usage: kiln flow list [--flow <name>] [--store <dir>] [--host-dir <dir>] [--config-dir <dir>] [--json]    which gates a feature passes, flow by flow. With --flow: each gate of one, in full. With --store: counted in that record only`;
const usedBy = (f: FlowSeen, asked: number): string => (asked === 0 ? "who used it is not known" : f.used.length ? `used by ${f.used.map((u) => named(u.name)).join(", ")}` : "no feature began with it yet"), cases = (n: { all: number; applied: number }): string => (n.all === 0 ? "no case yet" : `${n.all} ${n.all === 1 ? "case" : "cases"}: applied ${n.applied} ${n.applied === 1 ? "time" : "times"}`);
export function flowsText(d: FlowsSeen, one?: string): string {
  const out: string[] = [];
  for (const f of d.flows.filter((x) => one === undefined || x.name === one)) {
    out.push(`${named(f.name)}   ${f.file === null ? "KILN’s own" : named(f.file, 200)}, ${usedBy(f, d.asked)}`);
    if (f.trouble) out.push(`  ! ${f.trouble.unread ? "Cannot be used" : "Not right"}. ${named(f.trouble.why, 600)}.`, f.trouble.unread ? "    No feature can begin with a flow of these files until this is put right." : "    Put it right before a feature begins with it: kiln check flow refuses it."); else if (f.held) out.push("  ! Cannot be used now: another file is broken.");
    if (one === undefined) { if (f.gates.length) out.push(`  ${f.gates.map((g) => `${named(g.name, 60)}${g.small ? ` (${named(g.small, 160)})` : ""}`).join(" → ")}`); }
    else for (const g of f.gates) out.push("", `  ${named(g.name, 60)}${g.look === "added" ? " (added)" : ""}`, ...(g.question ? [`    ${named(g.question, 400)}`] : []), `    Applies: ${named(g.when, 400)}`, `    Judge: ${g.judge ? named(g.judge, 60) : "none"}`, `    A person may: ${g.may.map((m) => named(m, 40)).join(", ")}`, ...(g.cases ? [`    So far: ${cases(g.cases)}`] : []));
    if (f.noSkip) out.push("  Nothing can be skipped in this flow."); out.push("");
  }
  for (const g of d.gates) out.push(`! ${named(g.file, 200)} cannot be read: ${named(g.why, 400)}.`); for (const g of d.gone) out.push(`${g.features} ${g.features === 1 ? "feature" : "features"} began with “${named(g.name)}”, whose file is not there any more. A feature keeps the flow it began with.`); if (d.left.length) out.push(`Not counted, because the record cannot be read: ${d.left.map((x) => named(x)).join(", ")}.`);
  if (d.asked === 0) out.push("KILN knows no factory with these settings, so it counted no features. --store names a record."); out.push(`Flows are files in ${named(resolve(d.folder, "flows"), 400)}. To change one, edit its file.`); return plain(out.join("\n"));
}
export async function flowCommand(what: string | undefined, args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; }; if (what !== "list") return usage(what === undefined ? "say list" : `"${named(what)}" is not a command of kiln flow`);
  const f = flags(args.filter((a) => a !== "--json")); if ("error" in f) return usage(String(f.error)); const odd = unknown(f, ["flow", "store", "host-dir", "config-dir"]); if (odd) return usage(odd);
  const hostDir = resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), configDir = resolve(f["config-dir"] ?? DEFAULT_CONFIG_DIR), of = f.store === undefined ? null : recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
  const d = await flowsOf(configDir, of ? [of] : existsSync(hostDir) ? inFolder(configDir, configDir, factoriesOf(hostDir, configDir)) : []);
  if (f.flow !== undefined && !d.flows.some((x) => x.name === f.flow)) { console.error(`there is no flow "${named(f.flow)}". There are: ${d.flows.map((x) => named(x.name)).join(", ")}`); return 1; }
  console.log(args.includes("--json") ? JSON.stringify(d) : flowsText(d, f.flow)); return 0;
}
