// r68 T009, T012 (FR-010 to FR-015, research R3, R4): a command that is for the person, run by Claude Code. It is not done but kept: its words, what it would do, and in which state of things it was meant. The person confirms it, in a terminal or in the browser, by the same function. It then runs as a process of its own, as if they had typed it.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CURRENT_FLOW, flowOf } from "#contracts/flow/index.ts";
import { connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { gateName } from "#server/in-words.ts";
import { featuresOf, hasRecord } from "#server/records.ts";
import { PreparedSteps, type NewStep, type Step, type StepAbout } from "#server/prepared-port.ts";
import { withholdSecrets } from "#scan/secrets.ts";
import { asPerson } from "./acting.ts";
import { recordClient } from "./agent-service.ts";
import { named, thingsOf } from "./agent-things.ts";
import { digestOf } from "./bench-views.ts";
import { filled, meantBy, type Meant } from "./command-list.ts";
import { DEFAULT_CONFIG_DIR } from "./editor-service.ts";
import { factoryHome } from "./factory-home.ts";
import { documentOf } from "./document-view.ts";
import { sendView } from "./merge-view.ts";
import { ONLY_YES, shows, stateOf, takesYes, textsOf, withoutHowTo } from "./prepared-words.ts";
import { personHere } from "./web-operator.ts";

const MAIN = fileURLToPath(new URL("./main.ts", import.meta.url)), FILE_MOST = 200 * 1024, LOOK_MS = 60_000;
/** For the factory: that a decision of the person was prepared, and by whom. */
export const PREPARED_WITH = "KILN_PREPARED_WITH";
/** It could not be kept, with the reason and the exit code. */
export class NotKept extends Error { readonly code: number; constructor(why: string, code = 1) { super(why); this.code = code; } }

const valueOf = (rest: readonly string[], o: string): string | undefined => { const i = rest.indexOf(`--${o}`), same = rest.find((a) => a.startsWith(`--${o}=`)); return same !== undefined ? same.slice(o.length + 3) : i === -1 ? undefined : rest[i + 1]; };
export interface Place { hostDir: string; configDir: string; store: string | null; about: StepAbout | null }
/** Which workshop these words mean, and which factory or space of it. */
export async function placeOf(rest: readonly string[], cwd: string): Promise<Place> {
  const at = (o: string): string | undefined => { const v = valueOf(rest, o); return v === undefined ? undefined : resolve(cwd, v); }, store = at("store") ?? null, home = store === null ? undefined : factoryHome(store); let hostDir = at("host-dir"), configDir = at("config-dir") ?? home?.configDir;
  if (store !== null && hostDir === undefined) { // a factory says itself, while it runs, which workshop it belongs to. Where `kiln init` wrote it down is only where it began
    const c = existsSync(store) ? await connect(channelSocketPath(store), { timeoutMs: 2000 }).catch(() => null) : null;
    if (c) try { const a = await c.bench.about(); if (!("refused" in a)) { hostDir = a.hostDir; configDir ??= a.configDir; } } catch { /* it does not say */ } finally { c.close(); }
    if (hostDir === undefined && !(await thingsOf(DEFAULT_HOST_STORE_PATH, configDir ?? DEFAULT_CONFIG_DIR)).some((t) => t.store === store)) { if (!home) throw new NotKept("KILN cannot tell to which workshop this factory belongs while it does not run. --host-dir names the workshop", 2); hostDir = join(home.configDir, "workshop"); }
  }
  hostDir ??= DEFAULT_HOST_STORE_PATH; configDir ??= DEFAULT_CONFIG_DIR;
  const all = existsSync(hostDir) ? await thingsOf(hostDir, configDir) : [], said = valueOf(rest, "in"), t = store !== null ? all.find((x) => x.store === store) : said !== undefined ? named(all, said) : all.filter((x) => x.kind === "factory").length === 1 ? all.find((x) => x.kind === "factory") : undefined;
  return { hostDir, configDir, store: store ?? t?.store ?? null, about: t ? { key: t.key, place: t.place, name: t.name } : null };
}

interface Ran { code: number; out: string; err: string }
/** One command as the person, with nobody to ask. `told`: what it says, as it says it. */
function run(argv: readonly string[], o: { cwd: string; piped?: string | null; env?: NodeJS.ProcessEnv; ms?: number; told?: (s: string, bad: boolean) => void }): Promise<Ran> {
  return new Promise((done) => {
    const p = spawn(process.execPath, [MAIN, ...argv], { cwd: o.cwd, env: { ...asPerson(), ...o.env }, stdio: [o.piped == null ? "ignore" : "pipe", "pipe", "pipe"] }), r: Ran = { code: 1, out: "", err: "" }, timer = o.ms === undefined ? undefined : setTimeout(() => p.kill("SIGKILL"), o.ms);
    p.stdout!.setEncoding("utf8").on("data", (d: string) => { r.out = (r.out + d).slice(-1_000_000); o.told?.(d, false); }); p.stderr!.setEncoding("utf8").on("data", (d: string) => { r.err = (r.err + d).slice(-100_000); o.told?.(d, true); });
    if (o.piped != null) { p.stdin!.on("error", () => {}); p.stdin!.end(o.piped); }
    p.once("error", (e) => { clearTimeout(timer); done({ ...r, err: e.message }); }); p.once("close", (code) => { clearTimeout(timer); done({ ...r, code: code ?? 1 }); });
  });
}
const withoutYes = (argv: readonly string[]): string[] => argv.filter((a) => a !== "--yes");

const AT_GATE = new Set(["gate approve", "gate revise", "gate reject", "gate look-again", "gate clarify", "gate move", "gate wait", "gate try-together", "gate evidence", "gate opinion"]), TAKES_GATE = new Set(["gate approve", "gate revise", "gate reject", "gate look-again", "gate clarify"]);
interface AtGate { id: string; feature: string; name: string; print: string; sends: string | null; /** "Specification, round 1". */ title: string; /** What stands there and goes out with a decision. */ wrote: { at: string; text: string }[] }
/** The gate as it is now. Null: it does not wait. */
async function gateNow(store: string, id: string, me: string, approves: boolean): Promise<AtGate | null> {
  let c; try { c = await connect(channelSocketPath(store)); } catch { throw new NotKept("this factory does not run, so nothing can be decided. The person starts it with: kiln workshop start", 3); }
  try {
    const b = await c.brief(id); if (!b) return null; const [, feature = "", gate] = id.split(":"), d = await c.drafts.read(id, me), way = approves && gate === "9-pr" ? await c.mergeOf(feature) : null, s = way ? sendView(way, null, undefined, String) : null, v = await documentOf({ f: c, storeDir: store, me }, id), wrote: AtGate["wrote"] = [];
    for (const f of v?.files ?? []) { const asked = f.rows.filter((r) => r.change !== "gone" && r.question && r.settled === undefined); for (const r of f.rows) { const name = r.id ?? (r.title || `part ${r.n}`); if (r.answer !== undefined && r.question) wrote.push({ at: `Q${asked.indexOf(r) + 1}. ${r.question.asks}`, text: r.answer }); if (r.mine !== undefined) wrote.push({ at: `Your own words for ${name}`, text: r.mine.text }); if (r.comment !== undefined) wrote.push({ at: `Comment on ${name}`, text: r.comment }); } }
    for (const d of v?.drawings ?? []) for (const x of d.comments) wrote.push({ at: `Comment on the drawing ${d.title}`, text: x.text });
    return { title: `${gateName(gate ?? "", flowOf(CURRENT_FLOW))}, round ${id.split(":")[3] ?? "1"}`, wrote, id, feature, name: (await featuresOf(store, me)).find((l) => l.feature === feature)?.name ?? feature, print: digestOf([id, b.briefRef, b.stateVersion, d?.digest ?? null]), sends: s ? `${s.does}${s.host ? ` It goes to ${s.host.name}.` : ""}` : null };
  } finally { c.close(); }
}
/** The state that a step was meant for, and what the command says of itself. `print` null: nothing that KILN knows of can change. */
async function stateNow(m: Meant, argv: readonly string[], cwd: string, gate: AtGate | null): Promise<{ print: string | null; shown: string | null; wrong?: Ran }> {
  if (shows(m)) {
    const r = await run(withoutYes(argv), { cwd, ms: LOOK_MS }), fine = ONLY_YES.test(r.err) || (r.out.trim() !== "" && r.code <= 1); if (!fine) return { print: null, shown: null, wrong: r };
    const shown = withoutHowTo(r.out) || null; return { print: gate?.print ?? digestOf(shown), shown };
  }
  if (gate) return { print: gate.print, shown: null };
  const ask = stateOf(m); if (ask === null) return { print: null, shown: null }; const r = await run(ask, { cwd, ms: LOOK_MS }); return r.code === 0 ? { print: digestOf(r.out), shown: r.out.trim() } : { print: null, shown: null, wrong: r };
}

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const eventOf = (s: Step): { name: string; command: string; number: number; about?: string } => ({ name: s.client, command: s.command, number: s.number, ...(s.about ? { about: s.about.key } : {}) });
export const withSteps = <T>(hostDir: string, use: (s: PreparedSteps) => T): T => { const s = new PreparedSteps(hostDir); try { return use(s); } finally { s.close(); } };
/** The steps, after those that are too old have ended. */
export async function stepsOf(hostDir: string, all = false, now = Date.now()): Promise<Step[]> {
  if (!existsSync(join(hostDir, "workshop.sqlite"))) return []; const old = withSteps(hostDir, (s) => s.tooOld(now)); for (const s of old) await recordClient(hostDir, "system", { type: "client.dropped", data: { ...eventOf(s), why: "too-old" } });
  return withSteps(hostDir, (s) => s.list(all));
}

export interface Kept { step: Step; fresh: boolean; hostDir: string }
/** Keeps it. Nothing of the command itself has happened when this returns, whatever its options say. */
export async function prepare(argv: readonly string[], m: Meant, client: string, o: { cwd?: string; piped?: () => string; now?: number } = {}): Promise<Kept> {
  const cwd = o.cwd ?? process.cwd(), now = o.now ?? Date.now(), p = await placeOf(m.rest, cwd), me = personHere(p.hostDir, p.configDir), words = [...argv]; let gate: AtGate | null = null;
  if (AT_GATE.has(m.name!)) {
    if (p.store === null || !hasRecord(p.store)) throw new NotKept("say which factory with --in or --store", 2);
    let id = valueOf(m.rest, "gate"); if (id === undefined) { const w = (await featuresOf(p.store, me)).filter((l) => l.outcome === "waits" && l.gateId !== null); if (w.length !== 1) throw new NotKept(w.length === 0 ? "no gate waits in this factory" : `more than one gate waits. Say which:\n${w.map((l) => `  --gate ${l.gateId}`).join("\n")}`); id = w[0]!.gateId!; if (TAKES_GATE.has(m.name!)) words.push("--gate", id); } // which one it is must not change until the yes
    gate = await gateNow(p.store, id, me, m.name === "gate approve"); if (!gate) throw new NotKept(`the gate ${id} does not wait for a decision`);
  }
  const files: Record<string, string> = {};
  for (const f of (m.entry!.files ?? "").split(" ").filter(Boolean)) {
    const v = valueOf(m.rest, f); if (v === undefined) continue; const path = resolve(cwd, v); if (!existsSync(path) || !statSync(path).isFile()) throw new NotKept(`the file ${v} cannot be read`, 2);
    if (statSync(path).size > FILE_MOST) throw new NotKept(`${v} is larger than 200 KB. The person runs this in a terminal`, 2); files[v] = readFileSync(path, "utf8");
  }
  const piped = m.entry!.piped && o.piped ? o.piped() || null : null; if (piped !== null && Buffer.byteLength(piped) > FILE_MOST) throw new NotKept("more than 200 KB were piped in", 2);
  if ([...words, piped ?? "", ...Object.entries(files).map(([, t]) => t)].some((t) => withholdSecrets(t).lines.length > 0)) throw new NotKept("this holds what looks like a key or a password, so nothing was kept. The person enters it themselves", 2);
  const s = await stateNow({ ...m, rest: words.slice(argv.length - m.rest.length) }, words, cwd, gate); if (s.wrong) throw new NotKept(withoutHowTo(s.wrong.err.trim() || s.wrong.out.trim()) || "the command did not say what it would do", s.wrong.code || 1);
  const does = ({ "gate approve": "Approve", "gate revise": "Send back", "gate reject": "Reject" } as Record<string, string>)[m.name!], says = gate && does ? `${does} ${gate.title}, of ${gate.name}${m.name === "gate reject" ? `. The work goes back to ${valueOf(m.rest, "target") ?? "…"}` : ""}` : filled(m.does, m.rest);
  const texts = [...(gate && does ? gate.wrote : []), ...textsOf(m), ...(piped ? [{ at: "Text", text: piped }] : []), ...Object.entries(files).map(([f, text]) => ({ at: `The file ${basename(f)}`, text })), ...(s.shown ? [{ at: "What KILN says about it", text: s.shown }] : [])];
  const step: NewStep = { client, command: m.name!, argv: words, cwd, about: p.about, feature: gate?.feature ?? valueOf(m.rest, "feature") ?? null, gate: gate?.id ?? null, says: says.charAt(0).toUpperCase() + says.slice(1), costs: m.costs ?? null, sends: gate?.sends ?? m.sends ?? null, deletes: m.deletes ?? null, texts, files, piped, print: s.print };
  const k = withSteps(p.hostDir, (x) => x.keep(step, now)); if (k.fresh) await recordClient(p.hostDir, `script:${slug(client)}`, { type: "client.prepared", data: eventOf(k.step) }); return { ...k, hostDir: p.hostDir };
}

/** What it was meant for, looked at once more. */
export async function stillSo(s: Step, hostDir: string): Promise<"same" | "older-state" | "over"> {
  if (s.print === null) return "same"; const m = meantBy(s.argv), store = s.about?.key.startsWith("factory:") ? s.about.place : valueOf(s.argv, "store") === undefined ? null : resolve(s.cwd, valueOf(s.argv, "store")!); let gate: AtGate | null = null;
  if (s.gate !== null) { gate = await gateNow(store!, s.gate, personHere(hostDir, valueOf(s.argv, "config-dir") ?? factoryHome(store!)?.configDir ?? DEFAULT_CONFIG_DIR), false); if (!gate) return "over"; return gate.print === s.print ? "same" : "older-state"; }
  return (await stateNow(m, s.argv, s.cwd, null)).print === s.print ? "same" : "older-state";
}
export type Outcome = { how: "done" | "refused"; answer: string; code: number } | { how: "older-state" | "over" | "gone" };
/** The person has said yes. `gone`: it does not wait any more, because somebody was faster. */
export async function carryOut(hostDir: string, s: Step, by: string, told?: (s: string, bad: boolean) => void): Promise<Outcome> {
  if (s.state !== "waits") return { how: "gone" }; const is = await stillSo(s, hostDir);
  if (is !== "same") { if (!withSteps(hostDir, (x) => x.drop(s.number, is, null, Date.now()))) return { how: "gone" }; await recordClient(hostDir, "system", { type: "client.dropped", data: { ...eventOf(s), why: is } }); return { how: is }; }
  if (!withSteps(hostDir, (x) => x.take(s.number, by, Date.now()))) return { how: "gone" };
  const dir = mkdtempSync(join(tmpdir(), "kiln-step-")), m = meantBy(s.argv), argv = [...s.argv];
  try {
    Object.entries(s.files).forEach(([said, text], i) => { const at = join(dir, `${i}-${basename(said)}`); writeFileSync(at, text, { mode: 0o600 }); for (let j = 1; j < argv.length; j++) if (argv[j] === said && argv[j - 1]!.startsWith("--")) argv[j] = at; else if (argv[j]!.startsWith("--") && argv[j]!.endsWith(`=${said}`)) argv[j] = argv[j]!.slice(0, -said.length) + at; });
    if (takesYes(m) && !argv.includes("--yes")) argv.push("--yes");
    const r = await run(argv, { cwd: s.cwd, piped: s.piped, env: { [PREPARED_WITH]: s.client }, told }), how = r.code === 0 ? "done" : "refused", answer = `${r.out}${r.err}`.trim();
    withSteps(hostDir, (x) => x.finish(s.number, how, answer, Date.now())); await recordClient(hostDir, by, { type: "client.confirmed", data: { ...eventOf(s), outcome: how } }); return { how, answer, code: r.code };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
export async function throwAway(hostDir: string, s: Step, by: string): Promise<boolean> { const did = withSteps(hostDir, (x) => x.drop(s.number, "thrown-away", by, Date.now())); if (did) await recordClient(hostDir, by, { type: "client.dropped", data: { ...eventOf(s), why: "thrown-away" } }); return did; }
