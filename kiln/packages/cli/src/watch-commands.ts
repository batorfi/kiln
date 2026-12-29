// r69 T017, T018, T029 (FR-013, FR-017, FR-021, contracts/watching.md, design w9): `kiln watch`: what a step does now or did, in the terminal; a word to it; stopping it; and how long its text is kept. To look needs no owner and writes nothing.
import { answers, connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { tell } from "#server/door/pass-on.ts";
import { courseDays } from "#server/insight/course-settings.ts";
import { atWork, stepView, type StepView } from "#server/insight/step-view.ts";
import { featureOfStep, featureRecord, featuresOf } from "#server/records.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Fault } from "./confirm.ts";
import { coursesOf, keepCourses, type Courses } from "./course-service.ts";
import { terminal, type Asker } from "./spike-commands.ts";
import { named, plain } from "./team-words.ts";
import { endOf, headOf, limitsLine, linesOf, nowLine, WHICH, type TextAsked, type Which } from "./watch-text.ts";
import { recordOf, type Of } from "./which-record.ts";

const USAGE = `usage: kiln watch [--step <number>] [--lines read|changed|ran] [--all] [--once] [--json]     what a step does now, and what it did. --all: every word. --once: what is there, and no more
       kiln watch say "<words>" [--step <number>]     it reads them before its next reply
       kiln watch stop [--step <number>] [--yes]     stops it. What is finished stays, and you say how it goes on
       kiln watch keep [<days>] [--yes]     how long the text of steps is kept, 0 to 90 days
       all: [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]`;
const EVERY_MS = 1000, QUIET = 6;
interface Works { feature: string; name: string; unit: number; what: string }
/** What works now in this factory, over all its features. */
async function working(of: Of): Promise<Works[]> {
  const out: Works[] = []; for (const l of (await featuresOf(of.store, of.me)).filter((x) => x.ended === null)) { const r = await featureRecord({ store: of.store, feature: l.feature, factory: of.own, hostDir: of.hostDir, me: of.me }); if (r) for (const unit of await atWork({ store: of.store, hostDir: of.hostDir, factory: of.own, record: r })) out.push({ feature: l.feature, name: r.name, unit, what: r.steps.find((s) => s.unit === unit)?.what ?? "KILN runs commands" }); }
  return out;
}
const list = (all: Works[], how: string): string => plain(all.map((w) => `  kiln watch ${how}--step ${w.unit}     ${named(w.name, 80)}: ${named(w.what, 80)}`).join("\n"));
/** Which step is meant: the one that is named, or the only one that works. A text: why KILN cannot tell. */
async function which(of: Of, step: string | undefined, how: string, runs: () => Promise<boolean>): Promise<{ feature: string; unit: number } | string> {
  if (step !== undefined) { const unit = Number(step), feature = await featureOfStep(of.store, unit); if (feature !== null) return { feature, unit }; const own = (await working(of)).find((w) => w.unit === unit); return own ?? `${named(of.name)} has no step ${unit}`; }
  if (!(await runs())) return `${named(of.name)} is not running, so no step works. A finished one: kiln watch --step <number>. The numbers are in kiln feature trace <feature>`;
  const all = await working(of); return all.length === 1 ? all[0]! : all.length === 0 ? `No step works in ${named(of.name)} just now. kiln now says whose turn it is` : `${all.length} steps work now. Say which:\n${list(all, how)}`;
}
export interface Watching { asker?: Asker; /** For tests: where it writes, whether that is a terminal, and when it ends. */ out?: { write(t: string): unknown; isTTY?: boolean }; signal?: AbortSignal; every?: number; /** For tests: a factory that runs in the same process. */ owner?: { act(body: object): Promise<{ status: number; body: Record<string, any> }> } }
async function follow(of: Of, at: { feature: string; unit: number }, o: TextAsked & { once: boolean; json: boolean; stay: boolean }, x: Watching, runs: () => Promise<boolean>): Promise<number> {
  const out = x.out ?? process.stdout, live = out.isTTY === true && !o.once && !o.json, view = (after?: number): Promise<StepView | null> => runs().then((running) => stepView({ store: of.store, hostDir: of.hostDir, factory: of.own, feature: at.feature, unit: at.unit, me: of.me, running, ...(after === undefined ? {} : { after }) }));
  let v = await view(); if (!v) { console.error(`${named(of.name)} has no step ${at.unit}`); return 1; } if (o.json) { const lines = [...v.course.lines]; for (let y = v; y.course.more; ) { const z = await view(y.course.next); if (!z) break; y = z; lines.push(...z.course.lines); } out.write(`${JSON.stringify({ ...v, course: { ...v.course, lines, more: false } }, null, 2)}\n`); return 0; }
  let shown = 0; const clear = (): void => { if (shown > 0) out.write(`\x1b[${shown}A\x1b[J`); shown = 0; }, say = (lines: string[]): void => { if (lines.length > 0) out.write(`${plain(lines.join("\n"))}\n`); };
  const columns = (): number => Math.max(40, (out as { columns?: number }).columns ?? 100), cut = (t: string): string => (t.length >= columns() ? `${t.slice(0, columns() - 2)}…` : t);
  say([headOf(v)]); let first = true, after = 0, held = v.course.held;
  for (;;) {
    clear(); let y: StepView = v; for (;;) { say(linesOf(y, y.course.lines, o, first)); if (y.course.lines.length > 0) first = false; after = y.course.next; if (!y.course.more) break; const z = await view(after); if (!z) break; y = z; }
    if (!v.works) break; const status = [nowLine(v, Date.now()), limitsLine(v)].filter(Boolean);
    if (!live) { say(status); return 0; }
    const foot = [...status, "Ctrl-C leaves, the step goes on"].map(cut); out.write(`${plain(foot.join("\n"))}\n`); shown = foot.length;
    await new Promise<void>((r) => { const t = setTimeout(r, x.every ?? EVERY_MS); x.signal?.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true }); }); if (x.signal?.aborted) { clear(); return 0; }
    const z = await view(after); if (!z) break; v = z; if (held && !v.course.held) { held = false; const all = await view(0); if (all) say(linesOf(all, all.course.lines.filter((l) => l.k === "reply"), o)); } // a judge has decided: now its words may be read
  }
  say(endOf(v, courseDays(of.hostDir, of.own), o, v.tries.filter((t) => !t.now).map((t) => t.unit)));
  if (live && o.stay) for (let i = 0; i < QUIET && !x.signal?.aborted; i++) { const next = (await working(of)).find((w) => w.feature === at.feature && w.unit !== at.unit); if (next) { say([""]); return follow(of, next, o, x, runs); } await new Promise((r) => setTimeout(r, x.every ?? EVERY_MS)); }
  return 0;
}
const kept = (name: string, c: Courses): string => `${c.days === 0 ? `KILN keeps the text of the steps of ${named(name)} only while a step runs.` : `KILN keeps the text of the steps of ${named(name)} for ${c.days} ${c.days === 1 ? "day" : "days"} after their end.`} Now: ${c.steps} ${c.steps === 1 ? "step" : "steps"}, ${c.bytes < 1024 * 1024 ? `${Math.ceil(c.bytes / 1024)} KB` : `${(c.bytes / 1024 / 1024).toFixed(1)} MB`}. It lies on this machine only.`;

export async function watchCommand(args: string[], x: Watching = {}): Promise<number> {
  const asker = x.asker ?? terminal, wrong = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; }, a: BenchArgs | { error: string } = benchArgs(args, { values: ["step", "lines", "in", "store", "host-dir", "config-dir"], switches: ["all", "once", "json", "yes"] }); if ("error" in a) return wrong(a.error);
  const [sub, ...rest] = a.words, does = sub ?? "look"; if (!["look", "say", "stop", "keep"].includes(does)) return wrong(`"${named(does)}" is not something kiln watch can do`); if (does !== "look" && ["lines", "all", "once"].some((n) => a.has(n) || a.one(n) !== undefined)) return wrong(`--lines, --all and --once belong to kiln watch alone`); if ((does === "look" || does === "say") && a.has("yes")) return wrong("--yes belongs to stop and keep");
  const step = a.one("step"), lines = a.one("lines"); if (step !== undefined && (!/^\d{1,12}$/.test(step) || does === "keep")) return wrong("--step is the number of a step"); if (lines !== undefined && !(WHICH as string[]).includes(lines)) return wrong(`--lines is one of ${WHICH.join(", ")}`);
  if (does === "say" ? rest.length !== 1 || rest[0]!.trim() === "" : does === "keep" ? rest.length > 1 : rest.length > 0) return wrong(does === "say" ? "say your words, in quotation marks" : `"${named(rest[0]!)}" is too much here`);
  const f = Object.fromEntries(["in", "store", "host-dir", "config-dir"].flatMap((n) => { const v = a.one(n); return v === undefined ? [] : [[n, v]]; })), of = recordOf(f); if (typeof of === "string") { console.error(of); return 2; }
  const agree = async (seen: { title: string; says: string[] }, question: string): Promise<boolean> => { const shown = plain([seen.title, ...seen.says].join("\n")); if (a.has("yes")) { if (!a.has("json")) console.log(`${shown}\n`); return true; } const answer = a.has("json") ? null : await asker.ask(`${shown}\n\n${question} [y/N] `); if (answer !== null && /^y(es)?$/i.test(answer)) return true; console.log(a.has("json") ? JSON.stringify({ needs: "yes", ...seen }) : answer === null ? `${shown}\n\nNothing was done. To agree: --yes` : "Nothing was done."); return false; };
  try {
    if (does === "keep") {
      const say = (c: Courses): number => { console.log(a.has("json") ? JSON.stringify(c) : kept(of.name, c)); return 0; }; if (rest.length === 0) return say(coursesOf(of.hostDir, of.own)); if (!/^\d{1,3}$/.test(rest[0]!)) return wrong("say a number of days");
      let r = await keepCourses(of, { days: Number(rest[0]) }); if (!("done" in r)) { if (!(await agree(r.seen as never, "Delete it, and keep no more?"))) return 1; r = await keepCourses(of, { days: Number(rest[0]), confirmed: r.digest }); if (!("done" in r)) return 1; } return say(r.courses);
    }
    const runs = async (): Promise<boolean> => x.owner !== undefined || answers(channelSocketPath(of.store)), at = await which(of, step, does === "look" ? "" : does === "say" ? `say "…" ` : "stop ", runs); if (typeof at === "string") { console.error(at); return 1; }
    if (does === "look") return await follow(of, at, { ...(lines ? { which: lines as Which } : {}), all: a.has("all"), once: a.has("once"), json: a.has("json"), stay: step === undefined }, x, runs);
    const client = x.owner ? null : await connect(channelSocketPath(of.store)).catch(() => null); if (!client && !x.owner) { console.error(`${named(of.name)} is not running, so no step works`); return 3; }
    try {
      const door = client && (await client.webDoor()); if (!door && !x.owner) { console.error(`${named(of.name)} cannot be asked just now. Try it again`); return 3; }
      const act = async (body: object): Promise<Record<string, any>> => { const r = x.owner ? await x.owner.act(body) : await tell(door!, "/gate/act", body); if (r.status !== 200) throw new Fault(r.status, String(r.body.error ?? "it was refused")); return r.body; }, who = async (): Promise<string> => (await stepView({ store: of.store, hostDir: of.hostDir, factory: of.own, feature: at.feature, unit: at.unit, me: of.me, brief: true }))?.role ?? "step";
      if (does === "say") { await act({ act: "steer", unit: at.unit, text: rest[0]! }); console.log(a.has("json") ? JSON.stringify({ done: "say", unit: at.unit }) : `It waits for the next reply of the ${named(await who(), 60)}.`); return 0; }
      const body = { act: "stop-step", unit: at.unit, feature: at.feature }, first = await act(body); if (!(await agree(first.seen, "Stop it?"))) return 1; const name = await who(); await act({ ...body, confirmed: first.digest }); console.log(a.has("json") ? JSON.stringify({ done: "stop", unit: at.unit }) : `The ${named(name, 60)} is stopped. Say how it goes on: kiln now`); return 0;
    } finally { client?.close(); }
  } catch (e) { if (e instanceof Fault) { console.error(plain(e.message)); return 1; } console.error(`it cannot be read now: ${plain(e instanceof Error ? e.message : String(e))}`); return 4; }
}
