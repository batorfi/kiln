// r63 T041 (contracts/gate-and-pull-request.md): the way into main in the terminal, by the same functions of the owner as on the pages. Both ask before they act.
import { randomUUID } from "node:crypto";
import { connect, type ChannelClient } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { featuresOf } from "#server/records.ts";
import type { MergeWay } from "#durable/types.ts";
import type { MergeView } from "#durable/walk/merge.ts";
import { foundView, sendView, standView } from "./merge-view.ts";
import { named, plain } from "./team-words.ts";
import { recordOf } from "./which-record.ts";

export const MERGE_USAGE = `usage: kiln feature publish [--in <factory>|--store <dir>] [--feature <f>] [--yes]     how a feature that is approved at Merge stands; and after a stop, push and open the pull request again
       kiln feature merge [--way merge|squash|rebase] [--yes]                        merge it, at exactly the commit that you approved
Approving at Merge pushes the branch and opens the pull request: kiln gate approve. Colleagues' remarks, failed checks and conflicts are settled on the page of the factory.`;
export type MergeClient = Pick<ChannelClient, "mergeOf" | "mergeAct" | "stopOf" | "goOn">;
export interface MergeAt { client: MergeClient; store: string; me: string; ask: ((q: string) => Promise<string | null>) | null }
class Wrong extends Error { readonly code: number; constructor(why: string, code = 1) { super(why); this.code = code; } }
const many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`, MARK: Record<string, string> = { passed: "✓", failed: "✗", running: "…", skipped: "–" };
export function mergeWords(args: string[]): { f: Record<string, string>; yes: boolean } {
  const f: Record<string, string> = {}; let yes = false;
  for (let i = 0; i < args.length; i++) { const n = args[i]!.replace(/^--/, ""); if (args[i] === "--yes") yes = true; else if (args[i]!.startsWith("--") && ["in", "store", "host-dir", "config-dir", "feature", "way"].includes(n)) { if (args[i + 1] === undefined) throw new Wrong(`--${n} needs a value`, 2); f[n] = args[++i]!; } else throw new Wrong(`${named(args[i], 40)} is not an option of this command`, 2); }
  return { f, yes };
}
function told(v: MergeView): string[] {
  const s = standView(v), g = sendView(v, null, undefined, String); if (g) return [`It waits at the Merge gate. ${g.stops ?? g.does}`, ...g.found.map((x) => `  ${x.what}: ${x.where}`), ...g.left.map((x) => `  ${x.met === null ? "– Nobody has looked at" : x.met ? "✓ A person says it is met:" : "! A person says it is not met:"} ${x.id} ${x.asks}${x.text ? ` (${x.text})` : ""}`), `  kiln gate approve`]; if (!s) return [v.says];
  return [s.says, ...(s.url ? [`  ${s.url}`] : s.host ? [`  ${s.host.name}, branch ${s.branch}`] : []), ...s.checks.map((c) => `  ${MARK[c.state] ?? "–"} ${c.name}`), ...s.reviews.map((r) => `  ${r.state === "approved" ? "✓" : r.state === "asks-for-changes" ? "✗" : "–"} ${r.by}: ${r.state.replace(/-/g, " ")}`), ...s.missing.map((m) => `  – still missing: ${m}`), ...s.theirs.map((t) => `  ! ${t.id} ${t.subject}, by ${t.by}`), ...(s.remarks.some((r) => !r.how) ? [`  ${many(s.remarks.filter((r) => !r.how).length, "remark")} of colleagues to read, on the page of the factory`] : []), ...(s.asked?.failed ? [`  ! GitHub could not be asked: ${s.asked.failed}`] : []), ...(s.last ? [`  ! ${s.last}`] : [])];
}
export async function merging(o: MergeAt, sub: "publish" | "merge", args: string[]): Promise<{ code: number; text: string }> {
  try {
    const { f, yes } = mergeWords(args); if (f.way !== undefined && (sub !== "merge" || !["merge", "squash", "rebase"].includes(f.way))) throw new Wrong("--way is merge, squash or rebase, and goes with merge", 2);
    let feature = f.feature; if (feature === undefined) { const all: string[] = []; for (const l of (await featuresOf(o.store, o.me)).filter((x) => x.ended === null)) { const v = await o.client.mergeOf(l.feature); if (v && v.stage !== "none") all.push(l.feature); } if (all.length === 0) throw new Wrong("no feature is at Merge here"); if (all.length > 1) throw new Wrong(`more than one feature fits. Say which:\n${all.map((x) => `  --feature ${x}`).join("\n")}`); feature = all[0]!; }
    const sure = async (q: string): Promise<boolean> => { if (yes) return true; const a = await o.ask?.(q); if (a === undefined || a === null) throw new Wrong("nobody can be asked here. --yes says that you have read it", 2); return /^y(es)?$/i.test(a.trim()); };
    let v = await o.client.mergeOf(feature); if (!v || v.stage === "none") throw new Wrong(`${named(feature, 60)} is not at Merge`); if (v.stage === "stands" && v.host?.github) { await o.client.mergeAct(feature, `cli:${randomUUID()}`, o.me, { kind: "ask" }); v = (await o.client.mergeOf(feature))!; }
    const stop = await o.client.stopOf(feature);
    if (sub === "publish") {
      if (!stop) return { code: 0, text: told(v).join("\n") }; const found = (v.found ?? []).map(foundView), says = [`${feature} stands still at: ${stop.what}`, `  ${stop.why}`, ...found.map((x) => `  ${x.what}: ${x.where}`)].join("\n"); if (found.length > 0) return { code: 1, text: `${says}\nSettle that first, on the page of the factory.` };
      if (!(await sure(`${says}\nPush the branch and open the pull request again? A second one is not opened. [y/N] `))) return { code: 1, text: "Nothing was sent." };
      const r = await o.client.goOn(feature, `cli:${randomUUID()}`, o.me, stop.n ?? 0, { kind: "again" }); if (r.status === "refused") throw new Wrong(r.detail ?? r.reason); return { code: 0, text: "KILN tries again. kiln feature publish says how it stands." };
    }
    const s = standView(v); if (!s || !s.canMerge) throw new Wrong(`It cannot be merged now.\n${[...told(v), ...(stop ? [stop.why ?? ""] : [])].join("\n")}`);
    const ways = s.ways.map((w) => w.value), way = s.host === null ? undefined : f.way ?? (ways.length === 1 ? ways[0] : undefined); if (s.host !== null && (!way || !ways.includes(way))) throw new Wrong(`say how it goes into main: ${ways.map((w) => `--way ${w}`).join(", ")}`, 2);
    if (!(await sure(`${s.host === null ? `Merge ${s.branch} into main on this machine` : `Merge pull request ${s.number} on GitHub, under your name`}: the commit ${s.approved} that you approved. KILN cannot take that back. [y/N] `))) return { code: 1, text: "Nothing was merged." };
    const r = await o.client.mergeAct(feature, `cli:${randomUUID()}`, o.me, { kind: "merge", commit: s.commit, ...(way ? { way: way as MergeWay } : {}) }); if (r.status === "refused") throw new Wrong(r.detail ?? r.reason);
    for (let i = 0; i < 150; i++) { const x = await o.client.mergeOf(feature); if (x?.stage === "merged") return { code: 0, text: `${x.says} ${feature} is finished.` }; if (x && !x.wish) return { code: x.last ? 1 : 0, text: told(x).join("\n") }; await new Promise((y) => setTimeout(y, 200)); } return { code: 0, text: "KILN is still at it. kiln feature publish says how it stands." };
  } catch (e) { if (e instanceof Wrong) return { code: e.code, text: e.message + (e.code === 2 ? `\n${MERGE_USAGE}` : "") }; throw e; }
}
export async function mergeCommand(sub: "publish" | "merge", args: string[]): Promise<number> {
  let f: Record<string, string>; try { f = mergeWords(args).f; } catch (e) { console.error(`${(e as Error).message}\n${MERGE_USAGE}`); return 2; }
  const of = recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
  let client; try { client = await connect(channelSocketPath(of.store)); } catch { console.error(`${named(of.name)} does not run. kiln workshop start starts it`); return 3; }
  const { createInterface } = await import("node:readline/promises"), ask = process.stdin.isTTY ? async (q: string): Promise<string | null> => { const r = createInterface({ input: process.stdin, output: process.stdout }); try { return await r.question(plain(q)); } finally { r.close(); } } : null;
  try { const r = await merging({ client, store: of.store, me: of.me, ask }, sub, args); (r.code === 0 ? console.log : console.error)(plain(r.text)); return r.code; } catch (e) { console.error(`KILN did not answer: ${(e as Error).message}`); return 4; } finally { client.close(); }
}
