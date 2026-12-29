// r68 T010, T012 (FR-007 to FR-013, contracts/plugin.md): what KILN does with a command that Claude Code runs, and `kiln confirm`, with which the person carries out what was prepared.
import { existsSync, fstatSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { answers } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { readAddress } from "#server/door/address.ts";
import type { Step } from "#server/prepared-port.ts";
import { askedBy } from "./acting.ts";
import { recordClient } from "./agent-service.ts";
import { thingsOf } from "./agent-things.ts";
import { COMMANDS, filled, meantBy, namesNothing, type Kind } from "./command-list.ts";
import { DEFAULT_CONFIG_DIR } from "./editor-service.ts";
import { carryOut, NotKept, placeOf, prepare, stepsOf, throwAway, withSteps } from "./prepared.ts";
import { allowedFor, behind, isFree, NotAllowed } from "./shown.ts";
import { terminal, type Asker } from "./spike-commands.ts";
import { plain } from "./team-words.ts";
import { NotShown } from "./viewer.ts";
import { personHere } from "./web-operator.ts";

export const CONFIRM_USAGE = `usage: kiln confirm [--list] [--all]              what Claude Code prepared and what waits for you. --all: also what ended
       kiln confirm <number> [--drop]              shows it, asks you, and carries it out. --drop throws it away
Every one takes --host-dir and --json.`;
const word = (a: string): string => (/^[\w@%+=:,./-]+$/.test(a) ? a : `'${a.replaceAll("'", `'\\''`)}'`);
export const lineOf = (argv: readonly string[]): string => ["kiln", ...argv.map(word)].join(" ");

/** The page of the prepared steps, or null: KILN's pages do not run. */
export async function preparedPage(hostDir: string, store: string | null): Promise<string | null> {
  for (const dir of [hostDir, ...(store ? [store] : [])]) { if (!existsSync(join(dir, "front-door.json"))) continue; const { port } = readAddress(dir).address; if (port !== null && (await answers(channelSocketPath(dir)))) return `http://127.0.0.1:${port}/prepared`; }
  return null;
}
/** What was piped in. Nothing, where nobody pipes: a file that is open but says nothing would be waited for without end. */
const piped = (): string => { try { const s = fstatSync(0); return s.isFIFO() || s.isFile() ? readFileSync(0, "utf8") : ""; } catch { return ""; } };

const KIND: Record<Kind, string> = { reads: "", own: "", person: ". Prepared, and the person confirms it", terminal: ". In a terminal of the person" };
/** What a command and those below it do, from the list, without running any. */
const howTo = (word: string): string => Object.entries(COMMANDS).filter(([n]) => n === word || n.startsWith(`${word} `)).flatMap(([n, c]) => [[n, c] as const, ...(c.bare ? [[`${n}, without a name`, c.bare] as const] : []), ...Object.entries(c.when ?? {}).map(([k, w]) => [`${n} ${k}`, w] as const)]).map(([n, w]) => `kiln ${n}  ${filled(w.does, [])}${KIND[w.kind]}`).join("\n");

/** A command that an agent runs: it runs, or it is kept for the person, or it is not for here. */
export async function asAgent(client: string, argv: readonly string[], go: (argv: readonly string[]) => number | Promise<number>): Promise<number> {
  const m = meantBy(argv), json = argv.includes("--json"), no = (why: string, code: number): number => { console.error(plain(why)); return code; };
  if (m.name === null) return argv[0]?.startsWith("_") ? no("this is a part of KILN and no command", 2) : argv.length <= 1 || argv.slice(1).every((a) => a === "--help") ? go(argv.slice(0, 1)) : no(`KILN has no command "kiln ${argv.slice(0, 2).join(" ")}". Nothing was done`, 2);
  if (m.name === "confirm" && m.kind === "person") return no("Only the person can do this, in KILN or in a terminal of their own. kiln confirm --list shows what waits", 3);
  if (argv.includes("--help")) { if (!Object.hasOwn(COMMANDS, argv[0]!)) return go([argv[0]!]); console.log(howTo(argv[0]!)); return 0; } // the first word alone is a command here, and would run
  const reading = m.kind === "reads" || m.kind === "own"; if (reading && isFree(m)) return go(argv);
  if (m.kind === "terminal") return no(`This needs a terminal of the person: ${filled(m.does, m.rest)}. The line to type there:\n  ${lineOf(argv)}`, 2);
  if (m.kind === "person" && namesNothing(m)) return no(`Nothing was done and nothing waits: "kiln ${m.name}" does not say which one is meant.\n${howTo(m.name)}`, 2);
  const keep = async (): Promise<number> => { try {
    const k = await prepare(argv, m, client, { piped }), s = k.step, page = await preparedPage(k.hostDir, s.about?.key.startsWith("factory:") ? s.about.place : null);
    if (json) { console.log(JSON.stringify({ prepared: s.number, says: s.says, confirmAt: page ?? `kiln confirm ${s.number}` })); return 0; }
    console.log(plain(["Nothing is done yet. The person decides this, so it waits for them:", "", `  ${s.says}${s.about ? ` (${s.about.name})` : ""}`, ...factsOf(s).map((l) => `  ${l}`), "", `They confirm it ${page ? `at ${page}, or ` : ""}in a terminal of their own: kiln confirm ${s.number}`, ...(k.fresh ? [] : ["It was prepared before, and waits since then."])].join("\n"))); return 0;
  } catch (e) { if (e instanceof NotKept || e instanceof NotShown) return no(`Nothing was done and nothing waits: ${e.message}`, e instanceof NotKept ? e.code : 3); throw e; } };
  if (isFree(m)) return keep();
  try {
    const p = await placeOf(m.rest, process.cwd()), d = { hostDir: p.hostDir, configDir: p.configDir }, all = existsSync(p.hostDir) ? await thingsOf(p.hostDir, p.configDir) : [], t = p.about ? all.find((x) => x.key === p.about!.key) ?? null : null;
    if (t === null && m.rest.some((a) => /^--(?:store|vault-path)(?:=|$)/.test(a))) throw new NotAllowed("KILN does not know this folder as a factory of this workshop, so nobody can have allowed it");
    const a = await allowedFor(client, m, t, all, d), usual = t === null && (m.skill === "knowledge" || m.skill === "roadmap"), r = await behind(client, a, all, { ...d, usual }, reading ? async () => go(argv) : keep);
    if (reading) await recordClient(p.hostDir, `script:${slug(client)}`, { type: "client.answered", data: { name: client, tool: "kiln", command: m.name, ...(t ? { about: t.key } : {}), held: r.held, ...(r.left > 0 ? { left: r.left } : {}), served: r.pages.length > 0 ? { pages: r.pages } : {} } });
    return r.code;
  } catch (e) { if (e instanceof NotKept || e instanceof NotAllowed) return no(`${reading ? "" : "Nothing was done and nothing waits: "}${e.message}`, e instanceof NotKept ? e.code : 3); throw e; }
}
const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
export const factsOf = (s: Step): string[] => [...(s.costs ? [`Costs: ${s.costs}`] : []), ...(s.sends ? [`Leaves this machine: ${s.sends}`] : []), ...(s.deletes ? [`Deletes: ${s.deletes}`] : [])];
const when = (at: number): string => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const STATE_WORDS: Record<Step["state"], string> = { waits: "waits for you", taken: "it is not known whether this was carried out", done: "done", refused: "KILN refused it", "thrown-away": "thrown away", "older-state": "not done: it was for an older state", "too-old": "not done: nobody confirmed it in seven days", over: "not done: its gate is over" };
const text = (s: Step): string => [`${s.says}${s.about ? ` (${s.about.name})` : ""}`, `Prepared with ${s.client}, ${when(s.at)}. It ends on ${when(s.endsAt)}.`, ...factsOf(s), ...s.texts.flatMap((t) => ["", `${t.at}:`, ...t.text.split("\n").map((l) => `  ${l}`)]), "", `  ${lineOf(s.argv)}`].join("\n");

export async function confirmCommand(args: string[], asker: Asker = terminal): Promise<number> {
  const f: Record<string, string> = {}, on = new Set<string>(), words: string[] = [], wrong = (why: string): number => { console.error(`${plain(why)}\n${CONFIRM_USAGE}`); return 2; };
  for (let i = 0; i < args.length; i++) { const a = args[i]!, n = a.slice(2); if (!a.startsWith("--")) words.push(a); else if (["list", "all", "drop", "json"].includes(n)) on.add(n); else if (["host-dir", "config-dir"].includes(n) && args[i + 1] !== undefined) f[n] = args[++i]!; else return wrong(`${a} is not an option of this command`); }
  const hostDir = resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), by = (): string => personHere(hostDir, resolve(f["config-dir"] ?? DEFAULT_CONFIG_DIR)), json = on.has("json"), say = (t: string, data: unknown): void => console.log(json ? JSON.stringify(data) : plain(t));
  if (words.length > 1 || (words[0] !== undefined && !/^\d{1,9}$/.test(words[0]))) return wrong("give the number of one step");
  const all = await stepsOf(hostDir, on.has("all"));
  if (words[0] === undefined || on.has("list")) {
    const agent = askedBy() !== null, shown = all.map((s) => ({ number: s.number, says: s.says, about: s.about?.name ?? null, state: s.state, at: s.at, ...(agent ? {} : { command: lineOf(s.argv) }) }));
    say(all.length === 0 ? "Nothing that was prepared waits for you." : all.map((s) => `${String(s.number).padStart(4)}  ${s.says}${s.about ? ` (${s.about.name})` : ""}\n      ${s.state === "waits" ? `prepared ${when(s.at)}` : `${STATE_WORDS[s.state]}${s.endedAt ? `, ${when(s.endedAt)}` : ""}`}`).join("\n"), shown); return 0;
  }
  if (askedBy() !== null) { console.error("Only the person can do this."); return 3; }
  const n = Number(words[0]), s = existsSync(join(hostDir, "workshop.sqlite")) ? withSteps(hostDir, (x) => x.one(n)) : null; if (!s) { console.error(`there is no prepared step ${n}. kiln confirm --list shows them`); return 1; }
  if (s.state !== "waits") { console.error(`Step ${n}: ${STATE_WORDS[s.state]}.${s.state === "taken" ? " Look whether it was, and prepare it again if not." : ""}`); return 1; }
  if (on.has("drop")) { const did = await throwAway(hostDir, s, by()); say(did ? "It is thrown away. Nothing was done." : "It does not wait any more.", { dropped: did }); return did ? 0 : 1; }
  if (json) { console.error("a step is confirmed by a person who reads it, at a terminal or in the browser: there is no way to do it with --json"); return 2; }
  console.log(plain(text(s))); const a = await asker.ask("\nCarry it out? [y/N] "); if (a === null) { console.error("Nobody can be asked here. Nothing was done, and it still waits."); return 2; } if (!/^y(es)?$/i.test(a.trim())) { console.log("Nothing was done. It still waits."); return 1; }
  try {
    const r = await carryOut(hostDir, s, by(), (t, bad) => void (bad ? process.stderr : process.stdout).write(t)); if ("code" in r) return r.code;
    console.error(r.how === "gone" ? "It does not wait any more. Nothing was done here." : r.how === "over" ? "Its gate is decided already. Nothing was done." : "Things have changed since it was prepared, so nothing was done. What you wrote at a gate is kept. Look at it again, and have it prepared again."); return 1;
  } catch (e) { if (e instanceof NotKept) { console.error(`${e.message}. Nothing was done, and it still waits`); return e.code; } throw e; }
}
