// r63 T036 (FR-032 to FR-034, FR-043): the safe point, what was built, and a feature that stands still, in the terminal. The same as on the pages, by the same functions of the owner.
import { randomUUID } from "node:crypto";
import { withReader } from "#durable/record/tools.ts";
import { connect, type ChannelClient } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { commandsFault, SAFE_POINT } from "#durable/walk/commands.ts";
import type { CommandSet, FeatureWorkDocData } from "#durable/types.ts";
import type { WalkState } from "#durable/walk/state.ts";
import type { WalkDoc } from "#durable/walk/doc.ts";
import type { Way } from "#durable/walk/stop.ts";
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import { featureRecord, featuresOf } from "#server/records.ts";
import { whoIs } from "#server/in-words.ts";
import { codeView, runView, safeView, type Reads, type RunView, type WorkerSays } from "./code-view.ts";
import { named, plain } from "./team-words.ts";
import { recordOf } from "./which-record.ts";

export const BUILD_USAGE = `usage: kiln gate commands [--in <factory>|--store <dir>] [--feature <f>]     what KILN runs after each task, and what came of it at the safe point
       kiln gate commands --allow "<command>" [--allow "<command>"] [--packages "<command>"] [--local] [--minutes <n>] [--yes]
       kiln gate built [--gate <id>]                                             what was built: requirements, commits, files, and what KILN ran
       kiln feature go-on [again|self|end] [--hint "<text>"] [--yes]             a feature that stands still
       kiln feature go-on model <model> [--hint "<text>"]
Commands run without network and without keys, and can write only in the copy of the feature. The one for packages may use the network.`;
export type BuildClient = Pick<ChannelClient, "commandsOf" | "allowCommands" | "stopOf" | "goOn">;
export interface BuildOf { client: BuildClient; store: string; factory: string; hostDir: string; me: string; ask: ((q: string) => Promise<string | null>) | null }
class Wrong extends Error { readonly code: number; constructor(why: string, code = 1) { super(why); this.code = code; } }
const SWITCH = ["yes", "local"], VALUE = ["in", "store", "host-dir", "config-dir", "feature", "gate", "packages", "minutes", "hint"], many = (n: number, one: string): string => `${n} ${one}${n === 1 ? "" : "s"}`;
export function buildWords(args: string[]): { words: string[]; f: Record<string, string>; on: Set<string>; allow: string[] } {
  const words: string[] = [], f: Record<string, string> = {}, on = new Set<string>(), allow: string[] = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]!, n = a.slice(2); if (!a.startsWith("--")) words.push(a); else if (SWITCH.includes(n)) on.add(n); else if ((n === "allow" || VALUE.includes(n)) && args[i + 1] !== undefined) { if (n === "allow") allow.push(args[++i]!); else f[n] = args[++i]!; } else throw new Wrong(n === "allow" || VALUE.includes(n) ? `--${n} needs a value` : `${a} is not an option of this command`, 2); }
  return { words, f, on, allow };
}
const quoted = (c: string): string => `'${c.replaceAll("'", `'\\''`)}'`;
const ranText = (r: RunView, all = false): string[] => [`${r.ok ? "✓" : "✗"} ${r.text}   ${r.how}${r.before ? ". It failed before anything was built, too" : ""}`, ...(!r.ok || all ? r.output.trimEnd().split("\n").slice(-20).map((l) => `      ${l}`) : [])];
async function featureOf(o: BuildOf, asked: string | undefined, fits: (feature: string) => Promise<boolean>, none: string): Promise<string> {
  if (asked !== undefined) return asked; const open = (await featuresOf(o.store, o.me)).filter((l) => l.ended === null), all: string[] = []; for (const l of open) if (await fits(l.feature)) all.push(l.feature);
  if (all.length === 0) throw new Wrong(none); if (all.length > 1) throw new Wrong(`more than one feature fits. Say which:\n${all.map((x) => `  --feature ${x}`).join("\n")}`); return all[0]!;
}
const yes = async (o: BuildOf, on: Set<string>, q: string): Promise<boolean> => { if (on.has("yes")) return true; const a = await o.ask?.(q); if (a === undefined || a === null) throw new Wrong("nobody can be asked here. --yes says that you have read it", 2); return /^y(es)?$/i.test(a.trim()); };

/** What the worker said, below what the judge said. */
const workerText = (all: readonly WorkerSays[]): string[] => { const told = all.filter((x) => x.says.length > 0), quiet = all.length - told.length; return ["", "What the worker says (its own words, nobody has checked them):", ...told.flatMap((x) => [`  ${x.commit}  ${x.title}`, ...x.says.flatMap((s) => `${x.says.length > 1 ? `${s.by}: ` : ""}${s.text}`.split("\n").filter((l) => l.trim() !== "").map((l) => `      ${l}`))]), ...(quiet > 0 ? [`  ${many(quiet, "commit")} without a remark`] : [])]; };
export async function building(o: BuildOf, sub: "commands" | "built" | "go-on", args: string[]): Promise<{ code: number; text: string }> {
  const read: Reads = (name, key) => withReader(o.store, (r) => r.snapshot(name as never, key));
  try {
    const { words, f, on, allow } = buildWords(args); if (sub !== "go-on" && words.length > 0) throw new Wrong(`"${named(words[0], 40)}" is one word too many. Put a command in quotation marks`, 2);
    if (sub === "commands") {
      const feature = await featureOf(o, f.feature, async (x) => (await o.client.commandsOf(x)) !== null, "no feature that KILN builds is under way"), v = await o.client.commandsOf(feature); if (!v) throw new Wrong(`KILN builds no feature ${named(feature, 60)}`);
      if (allow.length === 0) {
        if (f.packages !== undefined || on.has("local") || f.minutes !== undefined) throw new Wrong("--allow names the commands that run after each task", 2);
        const s = await safeView(v, { by: (w) => whoIs(w, o.me), tasks: [], place: (await read<FeatureWorkDocData>("kiln.feature-work", feature))?.place ?? "." }), a = s.allowed;
        return { code: 0, text: [...(s.commit ? [`Safe point: ${s.commit.id} ${s.commit.subject}`, ""] : []), ...(a ? [`KILN runs after each task, allowed by ${a.by}:`, ...a.commands.map((c) => `  ${c}`), ...(a.packages ? [`Before that, and it may use the network:`, `  ${a.packages}`] : [])] : ["Nobody has allowed a command yet. This project seems to need:", ...s.suggested.commands.map((c) => `  --allow "${c}"`), ...(s.suggested.packages ? [`  --packages "${s.suggested.packages}"   (this one may use the network)`] : []), ...(s.suggested.commands.length === 0 ? ["  KILN found none by itself."] : [])]),
          ...(s.packagesChanged ? ["! The list of packages has changed since. Allow the commands again."] : []), ...(s.state === "running" ? ["KILN tries them now."] : []), ...(s.why && s.state !== "done" ? [`! ${s.why}`] : []), ...(s.runs.length ? ["", "At the safe point:", ...s.runs.flatMap((r) => ranText(r))] : []), ...(a && a.local === null && s.runs.some((r) => r.server) ? ["", "! KILN shuts it in, and that is why it fails, not the code: the tests start a server of their own. As it is, the command proves nothing.", `  To let them use servers on this machine: kiln gate commands ${a.commands.map((c) => `--allow ${quoted(c)}`).join(" ")}${a.packages ? ` --packages ${quoted(a.packages)}` : ""} --minutes ${a.minutes} --local${a.variables.length > 0 ? "\n  That leaves out the variables they get now. On the page of the gate they stay." : ""}`, "  They can then also talk to every other program that listens on this machine, such as a database. They still reach no other machine and get no keys."] : []), ...(v.gateId ? ["", s.ready ? "The Implementation gate can be approved." : "The Implementation gate waits for these commands."] : [])].join("\n") };
      }
      const set: CommandSet = { commands: allow, packages: f.packages ?? null, ...(on.has("local") ? { local: "all" as const } : {}), ...(f.minutes !== undefined ? { minutes: Number(f.minutes) } : {}) }, wrong = commandsFault(set); if (wrong) throw new Wrong(wrong, 2);
      if (!(await yes(o, on, `After each task KILN runs, without network and without keys:\n${allow.map((c) => `  ${c}`).join("\n")}\n${f.packages ? `Before that, WITH the network, also what it fetches runs:\n  ${f.packages}\n` : ""}Allow this for the factory? [y/N] `))) return { code: 1, text: "Nothing was allowed." };
      const r = await o.client.allowCommands(feature, `cli:${randomUUID()}`, o.me, set); if (r.status === "refused") throw new Wrong(r.detail ?? r.reason); return { code: 0, text: r.result.tried ? "Allowed. KILN tries them at the safe point now: kiln gate commands shows what comes of it." : "Allowed." };
    }
    if (sub === "go-on") {
      const feature = await featureOf(o, f.feature, async (x) => (await o.client.stopOf(x)) !== null, "no feature stands still here"), s = await o.client.stopOf(feature); if (!s) throw new Wrong(`${named(feature, 60)} does not stand still`); const how = words[0];
      if (how === undefined) return { code: 0, text: [`${feature} stands still at: ${s.what}`, `  ${s.why}`, ...(s.run ? ["", ...ranText(runView(s.run))] : []), "", "It goes on with:", ...(s.ways ?? []).map((w) => ({ again: '  kiln feature go-on again [--hint "…"]', model: `  kiln feature go-on model <model>${s.models.length ? `      one of: ${s.models.map((m) => m.id).join(", ")}` : "      (no other can be used here)"}`, self: "  kiln feature go-on self                 after you have repaired it in the copy", end: "  kiln feature go-on end                  it is not built further" })[w])].join("\n") };
      if (!["again", "model", "self", "end"].includes(how) || words.length > (how === "model" ? 2 : 1) || (how === "model" && !words[1])) throw new Wrong("say again, self, end, or model and its name", 2); if (f.hint !== undefined && how !== "again" && how !== "model") throw new Wrong("--hint goes with again and model", 2);
      if (how === "end" && !(await yes(o, on, `End ${feature}? It is not built further, and nothing is merged. What is finished stays on its branch. [y/N] `))) return { code: 1, text: "It still stands." };
      const hint = f.hint?.trim() ? { hint: f.hint } : {}, way: Way = how === "model" ? { kind: "model", model: words[1]!, ...hint } : how === "again" ? { kind: "again", ...hint } : { kind: how as "self" | "end" }, r = await o.client.goOn(feature, `cli:${randomUUID()}`, o.me, s.n ?? 0, way); if (r.status === "refused") throw new Wrong(r.detail ?? r.reason);
      return { code: 0, text: how === "end" ? `${feature} is ended.` : `${feature} goes on.` };
    }
    const open = (await featuresOf(o.store, o.me)).filter((l) => l.gateId !== null && l.gateId.split(":")[2] !== SAFE_POINT && (f.gate === undefined || l.gateId === f.gate)), found: { gateId: string; text: string }[] = [];
    for (const l of open) {
      const w = await withReader(o.store, async (r) => ((await r.tasks({ kind: "kiln.row" })).filter((t) => (t.input as { feature?: string } | null)?.feature === l.feature).at(-1)?.checkpoint as { w?: WalkState } | null)?.w), flow = (await read<WalkDoc>("kiln.walk", l.feature))?.pinnedFlow ?? flowOf(CURRENT_FLOW), c = await codeView(read, l.feature, l.gateId!, w, await featureRecord({ store: o.store, feature: l.feature, factory: o.factory, hostDir: o.hostDir, me: o.me, flow })); if (!c) continue;
      const lines = (p: string): string => { const x = c.files.find((y) => y.path === p); return !x || x.added === null ? "" : `  +${x.added}${x.removed ? ` -${x.removed}` : ""}`; };
      found.push({ gateId: l.gateId!, text: [`${l.name}: ${many(c.commits.length, "commit")}, ${many(c.files.length + c.more, "file")}${c.more ? ` (${c.more} are not listed)` : ""}, at ${c.head.slice(0, 8)}`, ...(c.says ? ["", `The ${c.says.by}: ${c.says.text}`] : []), ...(c.worker ? workerText(c.worker) : []), "", ...(c.states ? c.states.map((s) => `${s.state === "proven" ? "✓" : s.state === "failed" ? "✗" : s.state === "for-person" ? "●" : "–"} ${s.id}  ${s.asks}\n      ${s.state === "proven" ? "proven" : s.state === "failed" ? "failed" : s.state === "for-person" ? "for a person" : "not proven"}: ${s.shows}${s.before ? `\n      in round ${s.before.round} you said: ${s.before.met ? "met" : "not met"}${s.before.text ? `, ${s.before.text}` : ""}` : ""}${s.state === "for-person" ? `\n      say it with your decision: --looked "${s.id}: met" or --looked "${s.id}: not met, <what is missing>"` : ""}`) : c.requirements.map((r) => `${r.id}  ${r.asks}${[...r.files, ...r.tests].map((p) => `\n      ${p}${lines(p)}`).join("") || "\n      – no file"}`)), ...(!c.states && c.others.length ? ["No requirement", ...c.others.map((p) => `      ${p}${lines(p)}`)] : []), "", ...c.commits.map((x) => `${x.commit}  ${x.title}${x.putBack.length ? `   (put back: ${x.putBack.join(", ")})` : ""}`), "", ...(c.runs === null || c.runs.length === 0 ? ["– KILN has run nothing at this commit."] : [...(c.unproven ? [`! No command proves this feature. ${c.unproven}`] : []), "KILN ran at this commit:", ...c.runs.flatMap((r) => ranText(r))])].join("\n") });
    }
    if (found.length === 0) throw new Wrong("no gate that judges what was built waits here"); if (found.length > 1) throw new Wrong(`more than one gate waits. Say which:\n${found.map((x) => `  --gate ${x.gateId}`).join("\n")}`); return { code: 0, text: found[0]!.text };
  } catch (e) { if (e instanceof Wrong) return { code: e.code, text: e.message + (e.code === 2 ? `\n${BUILD_USAGE}` : "") }; throw e; }
}
export async function buildCommand(sub: "commands" | "built" | "go-on", args: string[]): Promise<number> {
  let f: Record<string, string>; try { f = buildWords(args).f; } catch (e) { console.error(`${(e as Error).message}\n${BUILD_USAGE}`); return 2; }
  const of = recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
  let client; try { client = await connect(channelSocketPath(of.store)); } catch { console.error(`${named(of.name)} does not run. kiln workshop start starts it`); return 3; }
  const { createInterface } = await import("node:readline/promises"), ask = process.stdin.isTTY ? async (q: string): Promise<string | null> => { const r = createInterface({ input: process.stdin, output: process.stdout }); try { return await r.question(plain(q)); } finally { r.close(); } } : null;
  try { const r = await building({ client, store: of.store, factory: of.own, hostDir: of.hostDir, me: of.me, ask }, sub, args); (r.code === 0 ? console.log : console.error)(plain(r.text)); return r.code; } catch (e) { console.error(`KILN did not answer: ${(e as Error).message}`); return 4; } finally { client.close(); }
}
