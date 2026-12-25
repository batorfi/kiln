// `kiln spike` (r35 T020, contracts/bench.md): a small experiment in real code, in a folder and on a branch of its own. A person starts it, allows each command an agent asks for, and ends it.
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { readConfig } from "#record/config/read.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { whyStopped } from "#bench/research.ts";
import { inPlain, MOST_OUTPUT } from "#bench/spike/command.ts";
import { isLive, isWaiting, secondsLeft, type Command, type Spike } from "#bench/spike/records.ts";
import { recover } from "#bench/spike/run.ts";
import { lastWords } from "#bench/spike/session.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { Usage, withFactory } from "./bench-client.ts";
import { benchVaults } from "./bench-port.ts";
import { findingId } from "#bench/spike/remote.ts";
import { benchName } from "#team/bench.ts";
import { agreed, arrival } from "./bench-team-commands.ts";
import { handOn, prepareHandOn, sayFinding, takeOver, waitingHere } from "./bench-team.ts";
import { mustCandidate } from "./candidate-service.ts";
import { measure as takeMeasure } from "#bench/spike/report.ts";
import { abandon, activeIn, allow, askAgent, behindTheGuard, changedFiles, conclude, draftReport, extend, forget, keepWork, keptBranches, mayBeGiven, NO_SANDBOX, refuse, reportFromRecord, reportOf, runOwn, spikeModel, startSpike, steer, stopWork, tidy, UNGATED, UNGATED_MEANS } from "./bench-service.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln spike start "<question>" --judged-by "<how the answer is recognised>" --store <dir> [--minutes 90] [--name <branch>] [--for <candidate>]
       kiln spike list [--all] | show <spike or command> | commands <spike>
       kiln spike ask <spike> "<task>" --store <dir> [--yes] [--wait]     an agent works on it
       kiln spike steer <spike> "<text>"
       kiln spike run <spike> [--times <n>] [--limit <minutes>] [--env <NAME>]... [--store <dir>] -- <command>
       kiln spike allow <command> [--again]                               --again: the same words, for the rest of this spike
       kiln spike refuse <command> [--because "<text>"]
       kiln spike measure <spike> "<name>" <value> [--unit <unit>] --from <command>    <value>: as it stands in the output, or time, or exit
       kiln spike clear <command>                                         its output holds no secret
       kiln spike extend <spike> --minutes <n> | pause <spike> | resume <spike> | stop <spike>
       kiln spike conclude <spike> --answer yes|no|partly --store <dir>   the keeper drafts the report; --no-model: from the record alone, without --store
       kiln spike report <spike>                                          with every figure looked up again
       kiln spike abandon <spike> --because "<text>" [--yes]
       kiln spike hand-on <spike> --to <member> [--outputs] [--yes]       pushes its branch to the team's repository; --outputs: what its runs printed goes along
                          [--not-secret <finding>]...                     a line that was taken for a secret and is none
       kiln spike take [<spike>] --store <dir> [--minutes 90]             goes on with one that was handed to you; without a name: which there are
       kiln spike branches | forget <spike> [--yes]
       all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]`;
const VALUES = ["judged-by", "minutes", "name", "for", "store", "times", "limit", "env", "unit", "from", "answer", "because", "to", "not-secret", "by", "host-dir", "config-dir"];
const SWITCHES = ["all", "yes", "wait", "again", "no-model", "outputs", "json"];

/** How a person is asked. Null: there is nobody to ask. */
export interface Asker { ask(question: string): Promise<string | null> }
export const terminal: Asker = {
  async ask(question) {
    if (!process.stdin.isTTY) return null;
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    try { return (await rl.question(question)).trim(); } finally { rl.close(); }
  },
};
interface At { a: BenchArgs; desk: Desk; asker: Asker; say(text: string, data: unknown): void }
const isYes = (answer: string | null): boolean => answer !== null && /^y(es)?$/i.test(answer);

export async function spikeCommand(args: string[], asker: Asker = terminal): Promise<number> {
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; };
  const a = benchArgs(args, { values: VALUES, switches: SWITCHES });
  if ("error" in a) return usage(a.error);
  const [sub, ...rest] = a.words, act = sub === undefined ? undefined : ACTS[sub];
  if (!act) return usage(sub === undefined ? "say what to do" : `"${sub}" is not something a spike can do`);
  let desk: Desk | undefined;
  try {
    desk = openDesk({ hostDir: a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir: a.one("config-dir") ?? DEFAULT_CONFIG_DIR, by: a.one("by"), vaults: benchVaults() });
    return await act({ a, desk, asker, say: (text, data) => console.log(a.has("json") ? JSON.stringify(data) : text) }, rest);
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    if (a.has("json")) console.log(JSON.stringify({ error: (e as Error).message }));
    else console.error((e as Error).message);
    return 1;
  } finally { desk?.store.close(); }
}
const only = (rest: string[], what: string): string => { if (rest.length !== 1) throw new Usage(`name one ${what}`); return rest[0]!; };
const withText = (rest: string[], what: string): [string, string] => { if (rest.length < 2) throw new Usage(`name a spike, and ${what}`); return [rest[0]!, rest.slice(1).join(" ")]; };

// ── words ──
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
export const time = (ms: number): string => (ms < 1000 ? `${ms} ms` : ms < 60_000 ? `${(ms / 1000).toFixed(2)} s` : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
const size = (bytes: number): string => (bytes < 1024 ? `${bytes} bytes` : bytes < 1024 ** 2 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1024 ** 2).toFixed(1)} MB`);
const age = (ms: number): string => { const days = Math.floor(ms / 86_400_000); return days === 0 ? "today" : `${plural(days, "day")} ago`; };
const indented = (text: string): string => text.split("\n").map((l) => `  ${l}`).join("\n");
/** A command or its output, with nothing hidden and nothing that a terminal would obey. */
export const plain = (text: string): string => inPlain(text.replace(/\r\n/g, "\n").replaceAll("\t", "    ")).text;
export const stateOf = (s: Spike): string => (s.paused && s.state === "open" ? "paused" : s.state === "time-up" ? "time is up" : s.answer ? `${s.state}: ${s.answer}` : s.state);
const timeOf = (s: Spike): string => `${Math.round(s.usedSeconds / 60)} of ${s.minutes} minutes used`;
const doing = (desk: Desk, s: Spike): string => {
  const waits = desk.store.spikes.commands(s.id).filter((c) => isWaiting(c) && c.sessionId !== null), at = activeIn(desk, s.id);
  if (!isLive(s)) return "";
  return waits.length > 0 ? `a command waits for you: kiln spike allow ${waits[0]!.id}` : at ? `an agent works in it (${at.model}${at.state === "waiting" ? ", waiting for the model" : at.state === "asking" ? ", waiting for you to go on" : ""})` : "";
};
export const commandState = (c: Command): string => (c.exit !== null && c.state !== "stopped" ? `exit ${c.exit}, ${time(c.ms ?? 0)}` : c.state === "asked" ? "waits for you" : c.state === "interrupted" ? (c.sessionId === null ? "was interrupted" : "was interrupted, and waits for you") : c.state === "refused" ? "not allowed" : c.state === "stopped" || c.state === "failed" ? `${c.state === "stopped" ? "stopped" : "ended"}: ${c.because}` : c.state);
const oneLine = (text: string, most: number): string => { const l = plain(text).replaceAll("\n", " ⏎ "); return l.length > most ? `${l.slice(0, most - 1)}…` : l; };
/** FR-007: a command that waits, whole. */
async function waitingText(desk: Desk, c: Command): Promise<string> {
  const s = desk.store.spikes.must(c.spikeId), { text, hidden } = inPlain(c.text), { files, since } = await changedFiles(desk, s), no = desk.store.spikes.earlierNo(c), session = desk.store.session(c.sessionId!)!, place = desk.store.spikes.placeOf(session.id);
  return [
    `The agent wants to run a command in spike ${s.id}.\n`, `${indented(text)}\n`,
    ...(hidden > 0 ? [`${plural(hidden, "character")} in it cannot be seen or changes how it reads. ${hidden === 1 ? "It is" : "They are"} shown as <U+…>.\n`] : []),
    `In       ${s.folder}, on commit ${since.slice(0, 7)}${files.length > 0 ? " with the changes below" : ""}`,
    `What for "${oneLine(c.purpose || "it did not say", 500)}" (the agent's words)`,
    `Changed  ${files.length === 0 ? "nothing" : `${plural(files.length, "file")}: ${files.slice(0, 8).map((f) => plain(f)).join(", ")}${files.length > 8 ? ", …" : ""}`} since a command last ran here`,
    `Limits   ${plural(c.minutes, "minute")}, ${MOST_OUTPUT / 1024 ** 2} MB of output`,
    ...(c.state === "interrupted" ? ["Before   it was running when KILN was closed. What it had done until then is not known"] : []),
    ...(no ? [`Earlier  you did not allow the same command${no.because ? `: "${oneLine(no.because, 300)}"` : ""}`] : []),
    ...(place !== "local" ? [`Output   goes to ${session.model}, which does not run on this machine`] : []),
    `\n${NO_SANDBOX}`,
  ].join("\n");
}
export const outcome = (c: Command): string => [
  c.exit !== null && c.state !== "stopped" ? `It ended with exit code ${c.exit} after ${time(c.ms ?? 0)}.` : `It did not end by itself: ${c.because ?? c.state}.`,
  ...(c.outputCut ? ["Its output was longer than KILN keeps: the middle is missing."] : []),
  ...(c.secretFlag ? [`Its output may contain a secret (${c.secretFlag}).`] : []),
  ...c.moved.map((m) => `It ${m.from === null ? "made" : m.to === null ? "deleted" : "moved"} ${m.ref}${m.from ? `, which was at ${m.from.slice(0, 7)}` : ""}. KILN did not change that back${m.from ? `: git update-ref ${m.ref} ${m.from}` : ""}`),
  ...(c.left.length > 0 ? [`It left running what KILN could not end: ${c.left.map((p) => `${p.name} (${p.pid})`).join(", ")}`] : []),
  ...(c.busy === true ? ["Other work of KILN used a model at the same time, so its time may be too long."] : []),
].join("\n");

const spikeData = (desk: Desk, s: Spike) => ({ ...s, ungated: true, secondsLeft: secondsLeft(s), waiting: desk.store.spikes.commands(s.id).filter((c) => isWaiting(c) && c.sessionId !== null).map((c) => c.id), agent: activeIn(desk, s.id)?.state ?? null });

// ── acts ──
async function start({ a, desk, say }: At, rest: string[]): Promise<number> {
  const question = rest.join(" ");
  if (question === "" || !a.has("judged-by")) throw new Usage('ask a question, and say how the answer will be recognised: --judged-by "…"');
  return withFactory(a, desk, async (_c, about) => {
    const candidate = a.has("for") ? await mustCandidate(a.one("store")!, a.one("for")!) : undefined;
    if (candidate && ["merged", "closed"].includes(candidate.state)) throw new Error(`${candidate.id} is ${candidate.state}${candidate.into ? ` into ${candidate.into}` : ""}`);
    const { spike: s, uncommitted } = await startSpike(desk, about, { question, judgedBy: a.one("judged-by"), minutes: a.one("minutes"), name: a.one("name"), candidate: candidate?.id }), guard = await behindTheGuard(desk, s);
    say([
      `${s.id} is open, for ${s.minutes} minutes in use.\n`, `Folder  ${s.folder}`, `Branch  ${s.branch} (${UNGATED}), from ${s.baseName} at ${s.base.slice(0, 7)}`,
      ...(candidate ? [`For     ${candidate.id}, ${plain(candidate.name)}: its time and cost count there once it has ended, without your name`] : []),
      ...(uncommitted > 0 ? [`\n${plural(uncommitted, "uncommitted change")} in your own folder ${uncommitted === 1 ? "is" : "are"} not part of it.`] : []),
      `\n${UNGATED_MEANS}`, ...(guard ? [guard] : []),
      `\nWork in it yourself, or let an agent: kiln spike ask ${s.id} "…" --store ${a.one("store")}\nRun something and keep the result:    kiln spike run ${s.id} -- <command>`,
    ].join("\n"), { ...spikeData(desk, s), uncommitted, guard });
    return 0;
  });
}
async function list({ a, desk, say }: At): Promise<number> {
  const all = desk.store.spikes.spikes({ live: !a.has("all") });
  for (const s of all) { if (isLive(s)) await recover(desk.store, s); else await tidy(desk, s).catch(() => { /* another look will do */ }); }
  say(all.length === 0 ? (a.has("all") ? "no spike yet" : "no spike is open (ended ones: --all)") : all.map((s) => { const now = doing(desk, s); return `${s.id}  ${stateOf(s).padEnd(16)}  ${timeOf(s)}  ${oneLine(s.question, 70)}\n              ${s.branch} (${UNGATED})${now ? `\n              ${now}` : ""}`; }).join("\n"), all.map((s) => spikeData(desk, s)));
  return 0;
}
/** What came with a spike of a colleague. Their runs are theirs: a report here takes no figure from them. */
function cameText(desk: Desk, id: string): string[] {
  const f = desk.store.spikes.cameFrom(id);
  return f ? [`From         ${plain(f.by)}, on ${f.at.slice(0, 10)}. Read its code before you run it: it is somebody else's`, ...f.measured.map((m) => `             they measured ${oneLine(m.name, 60)}: ${oneLine(`${m.value}${m.unit ? ` ${m.unit}` : ""}`, 60)}`), ...f.runs.map((r) => `             they ran ${oneLine(r.text, 90)}  (${r.exit === null ? r.state : `exit ${r.exit}`}${r.ms === null ? "" : `, ${time(r.ms)}`})${r.output ? `\n${indented(indented(plain(r.output)))}` : ""}`), ...(f.leftOut > 0 ? [`             ${plural(f.leftOut, "run")} left out: it may hold a secret`] : [])] : [];
}
async function show(x: At, rest: string[]): Promise<number> {
  const { desk, say } = x, id = only(rest, "spike or command"), { spikes } = desk.store;
  if (id.startsWith("c-")) {
    const c = spikes.mustCommand(id);
    say(isWaiting(c) && c.sessionId !== null ? await waitingText(desk, c) : [`${c.id}, ${c.sessionId === null ? "run by you" : "asked for by the agent"}${c.byStanding ? ", covered by an earlier yes to the same words" : ""}\n`, indented(plain(c.text)), `\n${c.startedAt === null ? commandState(c) : `On commit ${c.commit!.slice(0, 7)}. ${outcome(c)}\n\n${plain(c.output)}`}`].join("\n"), c);
    return 0;
  }
  const s = spikes.must(id);
  if (isLive(s)) await recover(desk.store, s); else await tidy(desk, s);
  const now = spikes.must(id), sessions = spikes.sessions(id), last = sessions.at(-1), said = last ? lastWords(desk.store, last.id) : null, commands = spikes.commands(id), doingNow = doing(desk, now);
  say([
    `${s.id}, ${stateOf(now)}\n`, `Question     ${plain(s.question)}`, `Judged by    ${plain(s.judgedBy)}`, `Time         ${timeOf(now)}`, `Branch       ${s.branch} (${UNGATED}), from ${s.baseName} at ${s.base.slice(0, 7)}`,
    `Folder       ${now.folder ?? "removed: what was in it is on the branch"}`, ...(now.because ? [`${now.state === "handed-on" ? "Handed on   " : "Why         "} ${plain(now.because)}`] : []), ...cameText(desk, id), ...(now.state === "concluded" ? [`Report       ${now.reportNote ? `${now.reportNote}: kiln spike report ${s.id}` : `none yet: kiln spike conclude ${s.id} --answer ${now.answer}`}`] : []), ...(doingNow ? [`Now          ${doingNow}`] : []),
    ...(commands.length > 0 ? [`\nCommands\n${commands.slice(-10).map((c) => `  ${c.id}  ${commandState(c).padEnd(22)}  ${oneLine(c.text, 90)}`).join("\n")}`] : []),
    ...(last ? [`\nAsked of the agent: ${plain(last.question!)}\n${last.stopCode ? `It stopped: ${whyStopped(last.stopCode)}.` : said !== null ? `It answered (its words, not checked):\n${indented(plain(said))}` : last.state === "cancelled" ? "It was stopped." : "It has not answered yet."}`] : []),
    `\n${UNGATED_MEANS}`,
  ].join("\n"), { ...spikeData(desk, now), commands, sessions: sessions.map((x) => ({ id: x.id, task: x.question, model: x.model, state: x.state, stopCode: x.stopCode, answer: lastWords(desk.store, x.id) })) });
  return 0;
}
async function commands({ desk, say }: At, rest: string[]): Promise<number> {
  const s = desk.store.spikes.must(only(rest, "spike"));
  if (isLive(s)) await recover(desk.store, s);
  const all = desk.store.spikes.commands(s.id);
  say(all.length === 0 ? "nothing was run yet" : all.map((c) => `${c.id}  ${commandState(c)}${c.sessionId === null ? ", by you" : ""}${c.byStanding ? `, covered by your earlier yes; ${plural(c.changed, "file")} had changed` : ""}\n${indented(plain(c.text))}`).join("\n"), all);
  return 0;
}
async function ask({ a, desk, asker, say }: At, rest: string[]): Promise<number> {
  const [id, task] = withText(rest, "say what the agent should do");
  return withFactory(a, desk, async (c, about) => {
    desk.store.spikes.must(id);
    const model = spikeModel(readConfig(about.configDir), about.factoryId), where = model.locality === "local" ? "on this machine" : model.locality === "private" ? "on a server of your organisation" : "at a provider, not on this machine";
    if (!a.has("json")) console.log(`${model.model} works on it, ${where}.`);
    if (model.locality !== "local") {
      const leaves = `Sent to it: the question, your task, the files it reads in the spike's folder, and its commands with their output.`;
      if (!a.has("yes") && !isYes(a.has("json") ? null : await asker.ask(`${leaves}\nAgree? [y/N] `))) { say(`${leaves}\nNothing was sent. To agree: --yes`, { needs: "yes", model, leaves }); return 1; }
    }
    const session = await askAgent(desk, c.bench, about, id, task, model);
    if (!a.has("wait")) { say(`It begins when no feature work is waiting. It asks you before every command.\nSee how it is going: kiln spike show ${id}`, { spike: id, session: session.id, model }); return 0; }
    for (;;) {
      const now = desk.store.session(session.id)!, waits = desk.store.spikes.commands(id).find((x) => isWaiting(x) && x.sessionId === session.id);
      if (["complete", "stopped", "cancelled"].includes(now.state)) { say(now.state === "complete" ? plain(lastWords(desk.store, session.id) ?? "") : now.stopCode ? `It stopped: ${whyStopped(now.stopCode)}.` : "It was stopped.", { spike: id, session: session.id, state: now.state, stopCode: now.stopCode, answer: lastWords(desk.store, session.id) }); return now.state === "complete" ? 0 : 1; }
      if (waits) { say(`${await waitingText(desk, waits)}\n\nAllow it: kiln spike allow ${waits.id}\nRefuse:   kiln spike refuse ${waits.id} --because "…"`, { spike: id, session: session.id, state: "asking", command: waits }); return 0; }
      await sleep(250);
    }
  });
}
async function steering({ desk, say }: At, rest: string[]): Promise<number> {
  const [id, text] = withText(rest, "what you want to say");
  steer(desk, id, text);
  say("It hears that before its next step.", { spike: id, said: true });
  return 0;
}
/** One word is a line for the shell as it stands; several are kept as the words they were. */
const lineOf = (words: string[]): string => (words.length === 1 ? words[0]! : words.map((w) => (/^[\w@%+=:,./-]+$/.test(w) ? w : `'${w.replaceAll("'", `'\\''`)}'`)).join(" "));
async function run({ a, desk, say }: At, rest: string[]): Promise<number> {
  if (rest.length < 2) throw new Usage("name a spike, and after -- the command");
  const id = rest[0]!, line = lineOf(rest.slice(1)), times = a.has("times") ? Number(a.one("times")) : 1;
  if (!Number.isInteger(times) || times < 1 || times > 100) throw new Usage("--times is a whole number from 1 to 100");
  if (a.has("env")) try { mayBeGiven(readConfig(a.one("config-dir") ?? DEFAULT_CONFIG_DIR), a.all("env")); } catch (e) { throw new Usage((e as Error).message); }
  const go = async (busy: () => Promise<boolean | null>): Promise<number> => {
    const ran: Command[] = [], series = times > 1 ? `r-${randomBytes(5).toString("hex")}` : undefined;
    let current: string | undefined, stopped = false;
    const stop = (): void => { stopped = true; if (current) desk.store.spikes.askToStop(current); };
    for (const s of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(s, stop);
    try {
      for (let i = 0; i < times && !stopped; i++) {
        const { command: c, leftOut } = await runOwn(desk, id, line, { minutes: a.one("limit"), series, variables: a.all("env"), busy, onBegin: (b) => { current = b.id; } });
        ran.push(c);
        if (!a.has("json")) { if (leftOut.length > 0 && i === 0) console.log(`Too large to be kept on the branch: ${leftOut.map(plain).join(", ")}`); console.log(`${plain(c.output).replace(/\n?$/, "\n")}${times > 1 ? `Run ${i + 1} of ${times}. ` : ""}${outcome(c)}`); }
        if (c.state !== "done") break;
      }
    } finally { for (const s of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.off(s, stop); }
    const last = ran.at(-1)!, good = ran.filter((c) => c.state === "done").map((c) => c.ms!).sort((x, y) => x - y);
    say(`\nKept as ${ran.map((c) => c.id).join(", ")}, on commit ${last.commit!.slice(0, 7)}.${good.length > 1 ? ` ${plural(good.length, "run")}: ${time(median(good))} in the middle, from ${time(good[0]!)} to ${time(good.at(-1)!)}.` : ""}${last.busy === null ? "\nKILN could not tell whether its other work ran at the same time: name the running factory with --store." : ""}`, times > 1 ? ran : last);
    return last.state === "done" ? 0 : 1;
  };
  const here = (): boolean | null => (desk.store.sessions().some((s) => s.state === "running") ? true : null);
  return a.has("store") ? withFactory(a, desk, (c) => go(async () => { const r = await c.bench.about(); return "refused" in r ? here() : (r.modelInUse ?? here()); })) : go(async () => here());
}
export const median = (sorted: number[]): number => { const m = sorted.length >> 1; return sorted.length % 2 === 1 ? sorted[m]! : Math.round((sorted[m - 1]! + sorted[m]!) / 2); };

/** Always a person at a terminal: there is no --yes, so no script and no agent can say it for them. */
async function allowing({ a, desk, asker, say }: At, rest: string[]): Promise<number> {
  const { spikes } = desk.store, c = spikes.mustCommand(only(rest, "command")), s = spikes.must(c.spikeId);
  if (!isWaiting(c) || c.sessionId === null) throw new Error(`${c.id} does not wait for you: ${commandState(c)}`);
  const text = await waitingText(desk, c), again = a.has("again");
  if (a.has("json")) throw new Error("a command is allowed by a person who reads it, at a terminal: there is no way to do it with --json");
  console.log(text);
  if (s.warnedAt === null) {
    const answer = await asker.ask("\nThis is the first command of this spike. KILN has no sandbox: what you allow really happens.\nType yes if you will read each command before you allow it: ");
    if (answer === null) throw new Error("\nA command is allowed by a person at a terminal. Nothing was run.");
    if (answer.toLowerCase() !== "yes") { say("Nothing was run. It still waits.", null); return 1; }
    spikes.setWarned(s.id);
  }
  const answer = await asker.ask(again ? "\nAllow it, and the same words again for the rest of this spike, whatever its files hold by then? [y/N] " : "\nAllow it once? [y/N] ");
  if (answer === null) throw new Error("\nA command is allowed by a person at a terminal. Nothing was run.");
  if (!isYes(answer)) { say(`Nothing was run. It still waits. To say no: kiln spike refuse ${c.id} --because "…"`, null); return 1; }
  const at = allow(desk, c.id, c.text, again);
  say(`Allowed. See what came out: kiln spike show ${at.id}`, at);
  return 0;
}
async function refusing({ a, desk, say }: At, rest: string[]): Promise<number> {
  const c = refuse(desk, only(rest, "command"), a.one("because"));
  say("Not allowed. The agent hears that, and goes on without it.", c);
  return 0;
}
async function extending({ a, desk, say }: At, rest: string[]): Promise<number> {
  const id = only(rest, "spike");
  if (!a.has("minutes")) throw new Usage("say how much more time: --minutes <n>");
  const s = extend(desk, id, a.one("minutes"));
  say(`${id} is open, with ${Math.round(secondsLeft(s) / 60)} minutes left.`, spikeData(desk, s));
  return 0;
}
const pausing = (paused: boolean) => async ({ desk, say }: At, rest: string[]): Promise<number> => {
  const s = desk.store.spikes.pause(only(rest, "spike"), paused);
  say(paused ? `${s.id} is paused. Its clock stands still, and nothing new starts.` : `${s.id} goes on.`, spikeData(desk, s));
  return 0;
};
async function stopping({ desk, say }: At, rest: string[]): Promise<number> {
  const id = only(rest, "spike"), r = await stopWork(desk, id);
  say(r.sessions + r.commands === 0 ? "Nothing was going on in it." : `Stopped. ${id} stays open, and its files are as they were left.`, { spike: id, ...r });
  return 0;
}
/** What would be lost with the folder is named, and somebody says yes to it. */
export async function agreeToLeave(x: At, s: Spike): Promise<boolean> {
  const { tooLarge } = await keepWork(s);
  if (tooLarge.length === 0 || x.a.has("yes")) return true;
  const what = `These files are too large to be kept on the branch, and go with the folder:\n${tooLarge.map((f) => `  ${plain(f)}`).join("\n")}`;
  if (isYes(x.a.has("json") ? null : await x.asker.ask(`${what}\nGo on? [y/N] `))) return true;
  x.say(`${what}\nNothing was ended. Move them somewhere first, or say --yes.`, { needs: "yes", tooLarge });
  return false;
}
async function measuring({ a, desk, say }: At, rest: string[]): Promise<number> {
  if (rest.length !== 3 || !a.has("from")) throw new Usage('name a spike, what was measured, its value, and the run: --from <command>');
  const m = takeMeasure(desk.store, rest[0]!, { name: rest[1]!, value: rest[2]!, unit: a.one("unit"), command: a.one("from")! }), unit = m.unit?.replace(/\*$/, ""), of = (n: number): string => `${n}${unit ? ` ${unit}` : ""}`;
  say([`${plain(m.name)}: ${m.value}${unit ? ` ${unit}` : ""}, spike-measured, ${m.found === "ran" ? "timed or seen by KILN" : "found in the output"} of ${m.commandIds.join(", ")}.`,
    ...(m.median !== null ? [`${plural(m.commandIds.length, "run")}: ${of(m.median)} in the middle, from ${of(m.lowest!)} to ${of(m.highest!)}.`] : []), ...(m.unit?.endsWith("*") ? [`"${plain(unit!)}" does not stand in the output: the report says so.`] : []),
    "KILN can tell that this value stands there, not that it means this."].join("\n"), m);
  return 0;
}
async function clearing({ desk, say }: At, rest: string[]): Promise<number> {
  const c = desk.store.spikes.mustCommand(only(rest, "command"));
  if (!c.secretFlag) throw new Error(`nothing in the output of ${c.id} looks like a secret`);
  desk.store.spikes.clear(c.id);
  say(`The output of ${c.id} may be used now.`, desk.store.spikes.command(c.id));
  return 0;
}
async function concluding(x: At, rest: string[]): Promise<number> {
  const { a, desk, say } = x, id = only(rest, "spike"), s = desk.store.spikes.must(id), answer = a.one("answer");
  if (!answer || !["yes", "no", "partly"].includes(answer)) throw new Usage("say what the answer is: --answer yes, no or partly");
  const end = async (): Promise<Spike | null> => { if (isLive(s)) { await stopWork(desk, id); if (!(await agreeToLeave(x, s))) return null; } return conclude(desk, id, answer); };
  const done = (now: Spike): number => {
    const r = reportOf(desk, id);
    say(`${r.text.trim()}\n\n${id} is concluded. Its folder is gone, and its code is on ${now.branch} (${UNGATED}).\nThe report is note ${r.note}, seen by you only. Its figures are looked up again whenever it is used: kiln spike report ${id}\nMake it knowledge: kiln note promote ${r.note} --to factory --store <dir>`, { ...spikeData(desk, desk.store.spikes.must(id)), note: r.note, measured: r.measured, notMeasured: r.notMeasured, text: r.text });
    return 0;
  };
  if (s.reportNote) return done(await conclude(desk, id, answer));
  if (a.has("no-model")) { const now = await end(); if (!now) return 1; await reportFromRecord(desk, now, ""); return done(now); }
  return withFactory(a, desk, async (c, about) => {
    if (s.factoryId !== about.factoryId) throw new Error(`${id} is about the code of factory "${s.factoryId}", and this one is "${about.factoryId}"`);
    const now = await end();
    if (!now) return 1;
    const session = await draftReport(desk, c.bench, now);
    if ("why" in session) await reportFromRecord(desk, now, session.why);
    else {
      if (!a.has("json")) console.log("The keeper drafts the report from what was recorded. It begins when no feature work is waiting…");
      while (!["complete", "stopped", "cancelled"].includes(desk.store.session(session.id)!.state)) await sleep(250);
      if (!desk.store.spikes.must(id).reportNote) await reportFromRecord(desk, now, "its session ended early");
    }
    return done(now);
  });
}
async function reporting({ desk, say }: At, rest: string[]): Promise<number> {
  const id = only(rest, "spike"), r = reportOf(desk, id);
  say(r.text.trim(), { spike: id, ...r });
  return 0;
}
async function abandoning(x: At, rest: string[]): Promise<number> {
  const { a, desk, say } = x, id = only(rest, "spike");
  if (!a.has("because")) throw new Usage('say why: --because "…"');
  const s = desk.store.spikes.must(id);
  if (isLive(s)) { await stopWork(desk, id); if (!(await agreeToLeave(x, s))) return 1; }
  const now = await abandon(desk, id, a.one("because"));
  say(`${id} is abandoned. Its folder is gone, and what was in it is on ${now.branch} (${UNGATED}).\nDelete the branch too: kiln spike forget ${id}`, spikeData(desk, now));
  return 0;
}
async function branches({ desk, say }: At): Promise<number> {
  const all = await keptBranches(desk);
  say(all.length === 0 ? "no spike branch is kept" : `${all.map((b) => `${b.branch} (${UNGATED})  ${plural(b.commits, "commit")}, ${size(b.bytes)}, last changed ${age(Date.now() - b.at)}  ${b.spike ? `${b.spike.id}, ${stateOf(b.spike)}` : "not from this bench"}`).join("\n")}\n\n${UNGATED_MEANS}`, all.map((b) => ({ ...b, spike: b.spike?.id ?? null, state: b.spike?.state ?? null, ungated: true })));
  return 0;
}
async function forgetting({ a, desk, asker, say }: At, rest: string[]): Promise<number> {
  const id = only(rest, "spike"), s = desk.store.spikes.must(id), what = `This deletes the branch ${s.branch} and the code on it. KILN then no longer knows this code when it comes back in another branch, unless its commits still carry their mark.`;
  if (isLive(s)) throw new Error(`${id} is still ${s.state}: conclude or abandon it first`);
  if (!a.has("yes") && !isYes(a.has("json") ? null : await asker.ask(`${what}\nDelete it? [y/N] `))) { say(`${what}\nNothing was deleted. To delete it: --yes`, { needs: "yes", branch: s.branch }); return 1; }
  await forget(desk, id);
  say(`${s.branch} is deleted. What was asked, run and answered stays: kiln spike show ${id}`, { spike: id, deleted: s.branch });
  return 0;
}

/** FR-072: everything that leaves, then one yes for the push and the word to the team. */
async function handingOn({ a, desk, asker, say }: At, rest: string[]): Promise<number> {
  const id = only(rest, "spike"), configDir = a.one("config-dir") ?? DEFAULT_CONFIG_DIR, to = a.one("to");
  if (!to) throw new Usage("say to whom: --to <member>");
  const x = await prepareHandOn(desk, configDir, id, { to, outputs: a.has("outputs"), notSecret: a.all("not-secret") }), h = x.handed;
  if (x.findings.length > 0) { say(`The branch was not pushed.\n${x.findings.map((f) => `${plain(sayFinding(f))}\n  If it is none: --not-secret ${plain(findingId(f))}`).join("\n")}`, { findings: x.findings.map((f) => ({ ...f, id: findingId(f) })) }); return 1; }
  const shown = [
    `Handing ${id} on to ${to}\n`, `This pushes the branch ${h.branch} ${x.commits > 0 ? `with its ${plural(x.commits, "commit")}` : "which holds no change yet,"} to`, ...x.goesTo.map((g) => `  ${plain(g)}`), "Everybody who can read that repository sees the code. It stays a spike there too, and KILN opens no pull request with it.",
    `\nThe team space gets, signed by you:\n`, `  Question   ${plain(h.question)}`, `  Judged by  ${plain(h.judgedBy)}`, `  Commit     ${h.commit}, from ${h.baseName} at ${h.base.slice(0, 7)}`, `  Time       ${h.usedMinutes} minutes used`,
    ...h.measured.map((m) => `  Measured   ${oneLine(m.name, 60)}: ${oneLine(`${m.value}${m.unit ? ` ${m.unit}` : ""}`, 60)}`), ...h.runs.map((r) => `  Run        ${plain(r.text)}  (${r.exit === null ? r.state : `exit ${r.exit}`}${r.ms === null ? "" : `, ${time(r.ms)}`})${r.output ? `\n${indented(indented(plain(r.output)))}` : ""}`),
    ...(x.outputs > 0 && !a.has("outputs") ? [`\nWhat ${plural(x.outputs, "run")} printed stays here. To send it along: --outputs`] : []), ...(h.leftOut > 0 ? [`\n${plural(h.leftOut, "run")} left out: it may hold a secret.`] : []), ...(x.tooLarge.length > 0 ? [`\nToo large for the branch, and gone with the folder: ${x.tooLarge.map(plain).join(", ")}`] : []), "\nHere the spike ends. No secret was found in its commits.",
  ].join("\n");
  if (!(await agreed({ a, asker, say }, shown, "Push it and hand it on?", { handOn: x }))) return 1;
  const sent = await handOn(desk, configDir, x);
  say(`Pushed, and handed on to ${to} as ${sent.id}.${arrival(sent)}`, sent);
  return 0;
}
async function taking({ a, desk, say }: At, rest: string[]): Promise<number> {
  const configDir = a.one("config-dir") ?? DEFAULT_CONFIG_DIR;
  if (rest.length === 0) {
    const all = waitingHere(desk, configDir);
    say(all.length === 0 ? "No spike waits for you here. A newer one comes with: kiln team shared --look" : all.map((h) => `${benchName(h)}  ${oneLine(h.question, 90)}\n    from ${h.member}, ${h.at.slice(0, 10)}, ${plural(h.runs.length, "run")}`).join("\n"), all);
    return 0;
  }
  return withFactory(a, desk, async (_c, about) => {
    const s = await takeOver(desk, configDir, about, only(rest, "spike"), a.one("minutes")), from = desk.store.spikes.cameFrom(s.id)!;
    say(`${s.id} is yours now, on the commit where ${from.by} left it.\nFolder  ${s.folder}\nIt is somebody else's code: read it before you run it. You allow each command anew.\nSee what they found: kiln spike show ${s.id}`, spikeData(desk, s));
    return 0;
  });
}
const ACTS: Record<string, (x: At, rest: string[]) => Promise<number>> = {
  "hand-on": handingOn, take: taking, start, list, show, commands, ask, steer: steering, run, allow: allowing, refuse: refusing, extend: extending, pause: pausing(true), resume: pausing(false), stop: stopping, measure: measuring, clear: clearing, conclude: concluding, report: reporting, abandon: abandoning, branches, forget: forgetting,
};
