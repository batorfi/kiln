// r35 T018 (FR-005 to FR-007, FR-010, research.md R1 to R3): an agent's work in a spike. It reads and changes files inside the spike's folder only, and asks for every command. While it waits for
// a person the model is free for others, and a restart changes nothing: the request, the answer and what came out are in the private store.
import { constants, existsSync, lstatSync, realpathSync } from "node:fs";
import { mkdir, open as openFile, readFile, stat } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import type { SourceReader, UnitCheckpoint } from "#durable/types.ts";
import { gatekeeper, WITHHELD } from "#record/config/restricted.ts";
import { secretIn } from "../notebook.ts";
import type { ModelChoice } from "../promote.ts";
import { CHARS_PER_TOKEN, SHARE, shortenTo } from "../research.ts";
import type { SessionHandler } from "../session-task.ts";
import { pages } from "../sources.ts";
import type { BenchStore, Session } from "../store.ts";
import { isLive, isWaiting, secondsLeft, type Command, type Spike } from "./records.ts";
import { changedCount, recover, runRecorded } from "./run.ts";
import { git, save } from "./worktree.ts";
import { DEFAULT_MINUTES } from "./command.ts";

export const SPIKE_ROLE = "spike-engineer";
export const MOST_ROUNDS = 40;
const LATE = 34, FILE_MAX = 1024 * 1024, LIST_MAX = 150, HITS_MAX = 25, OUTPUT_CHARS = 12_000, COMMAND_CHARS = 8000;

export interface SpikeDeps {
  store: BenchStore;
  /** The model of the role now, and where it runs. */
  model(): ModelChoice;
  contextOf(model: string): number;
  /** `.gitignore` and `.kilnignore` of the repository. */
  isExcluded(path: string): boolean;
  /** Whether other work of the factory uses a model now. */
  busy(): boolean | null | Promise<boolean | null>;
}
/** Its name is what makes the session stop with `egress-blocked`. */
class Moved extends Error { override name = "EgressBlockedError"; }
class Refused extends Error {}
const GITS = "git's own data is not yours to read or change";

const isGit = (segment: string): boolean => segment.normalize("NFKC").replace(/[\p{Cf}\s.]+$/gu, "").replace(/\p{Cf}/gu, "").toLowerCase() === ".git";
/** FR-006: where a path really leads, links followed. Refused: git's own data, and everything outside the spike's folder. */
export function placeIn(folder: string, given: string): { path: string; real: string } {
  const text = given.replace(/^code:/, ""), root = realpathSync.native(folder);
  if (text.trim() === "" || text.includes("\0")) throw new Refused("name a file");
  const abs = isAbsolute(text) ? resolve(text) : resolve(root, text), from = abs === folder || abs.startsWith(folder + sep) ? folder : root, path = relative(from, abs).split(sep).join("/");
  if (path === "" || path === ".." || path.startsWith("../") || isAbsolute(path)) throw new Refused(`"${given}" is not a file in the spike's folder`);
  if (path.split("/").some(isGit)) throw new Refused(GITS);
  let at = join(root, path); const rest: string[] = [];
  while (!existsSync(at)) {
    let there; try { there = lstatSync(at, { throwIfNoEntry: false }); } catch { throw new Refused(`"${given}" goes through a file`); }
    if (there) throw new Refused(`"${given}" is a link that leads nowhere`);
    rest.unshift(basename(at)); at = dirname(at);
  }
  const real = join(realpathSync.native(at), ...rest), inside = relative(root, real);
  if (inside === "" || inside === ".." || inside.startsWith(".." + sep) || isAbsolute(inside)) throw new Refused(`"${given}" leads outside the spike's folder`);
  if (inside.split(sep).some(isGit)) throw new Refused(GITS);
  return { path: inside.split(sep).join("/"), real };
}

/** What an agent asked for, if it can be asked at all. */
function requestIn(args: Record<string, unknown>): { text: string; purpose: string } | string {
  const text = typeof args.command === "string" ? args.command.trim() : "";
  if (text === "") return "say which command to run";
  if (text.length > COMMAND_CHARS || text.includes("\0")) return "this command is too long for a person to read. Put it into a file with change-file, and ask to run that";
  return { text, purpose: typeof args.purpose === "string" ? args.purpose.trim().slice(0, 500) : "" };
}
const cut = (text: string, most: number): string => (text.length <= most ? text : `${text.slice(0, most * 0.6)}\n… ${text.length - most} characters were left out here …\n${text.slice(-most * 0.4)}`);
const took = (ms: number): string => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`);
/** What the model hears of a command. */
export function told(c: Command, elsewhere: boolean): string {
  if (c.state === "refused") return `The person did not allow this command${c.because ? `. They said: "${c.because}"` : ", and gave no reason"}. Nothing was run. Do not work around it: ask for something else, or ask again when something has changed.`;
  const lines = [c.state === "done" || (c.state === "failed" && c.exit !== null) ? `It ended with exit code ${c.exit} after ${took(c.ms ?? 0)}.` : `It did not end by itself: ${c.because ?? c.state}. It ran for ${took(c.ms ?? 0)}.`];
  if (c.moved.length > 0) lines.push(`It moved branches of the person's repository: ${c.moved.map((m) => m.ref).join(", ")}. They were told. Do not do that again.`);
  if (c.left.length > 0) lines.push(`It left ${c.left.length} process${c.left.length === 1 ? "" : "es"} running that KILN could not end: ${c.left.map((p) => p.name).join(", ")}.`);
  if (elsewhere && c.secretFlag && c.clearedAt === null) return `${lines.join("\n")}\nIts output is not shown to you: something in it looks like a secret, and you do not run on this machine.`;
  return `${lines.join("\n")}\n<output>\n${cut(c.output, OUTPUT_CHARS).replaceAll("</output", "<\\/output")}\n</output>${c.output.trim() === "" ? "\n(it wrote nothing)" : ""}`;
}

/** The files as they are in the spike's folder now, and the two acts. */
export function makeSpikeTools(d: SpikeDeps, session: Session, round: number, elsewhere: boolean): SourceReader {
  const { spikes } = d.store, spike = spikes.ofSession(session.id)!, folder = spike.folder!, gate = gatekeeper();
  const names = async (): Promise<string[]> => [...new Set((await git(folder, "ls-files", "-z", "--cached", "--others", "--exclude-standard")).split("\0"))].filter((p) => p !== "" && !d.isExcluded(p) && lstatSync(join(folder, p), { throwIfNoEntry: false })?.isFile()).sort();
  /** Null: this model must not see it. */
  const seen = async (real: string, text: string): Promise<string | null> => (!elsewhere ? text : secretIn(text) ? null : gate.seen(real, text));
  async function read(given: string): Promise<{ path: string; text: string }> {
    const { path, real } = placeIn(folder, given);
    if (d.isExcluded(path)) throw new Refused(`${path} is left out by .gitignore or .kilnignore`);
    const s = await stat(real).catch(() => null);
    if (!s) throw new Refused(`there is no file ${path}`);
    if (!s.isFile()) throw new Refused(`${path} is not a file: use list-sources with a prefix`);
    if (s.size > FILE_MAX) throw new Refused(`${path} is too large to read here (${s.size} bytes)`);
    const text = await readFile(real, "utf8");
    if (text.includes("\0")) throw new Refused(`${path} is not text`);
    const shown = await seen(real, text);
    if (shown === null) throw new Refused(secretIn(text) ? `${path} holds what looks like a secret, and you do not run on this machine` : WITHHELD);
    return { path, text: shown };
  }
  const run = async (tool: string, a: Record<string, unknown>, signal: AbortSignal): Promise<string> => {
    if (tool === "list-sources" || tool === "search-sources") { if (a.scope !== undefined && a.scope !== "code") throw new Refused('only the spike\'s own files can be read here: use the scope "code"'); }
    if (tool === "list-sources") {
      const prefix = typeof a.prefix === "string" ? a.prefix.replace(/^code:/, "").replace(/^\.\//, "") : "", found = (await names()).filter((p) => p.startsWith(prefix));
      return found.length === 0 ? "no file begins with that" : found.slice(0, LIST_MAX).map((p) => `code:${p}`).join("\n") + (found.length > LIST_MAX ? `\n… and ${found.length - LIST_MAX} more: use a prefix or search-sources` : "");
    }
    if (tool === "search-sources") {
      const words = String(a.query ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 12), hits: { n: number; line: string }[] = [], open = new Map<string, boolean>();
      if (words.length === 0) throw new Refused("say what to search for");
      const out = await git(folder, "grep", "--untracked", "-I", "-n", "-i", "-F", "-z", ...words.flatMap((w) => ["-e", w])).catch(() => "");
      for (const m of out.matchAll(/^([^\0\n]+)\0(\d+)[\0:](.*)$/gm)) {
        const path = m[1]!;
        if (!open.has(path)) open.set(path, !d.isExcluded(path) && (!elsewhere || (await read(path).then(() => true, () => false))));
        if (open.get(path)) hits.push({ n: words.filter((w) => m[3]!.toLowerCase().includes(w)).length, line: `code:${path} line ${m[2]}: ${m[3]!.trim().slice(0, 160)}` });
      }
      hits.sort((x, y) => y.n - x.n);
      return hits.length === 0 ? "no line contains any of these words" : `${hits.slice(0, HITS_MAX).map((h) => h.line).join("\n")}${hits.length > HITS_MAX ? `\n… and ${hits.length - HITS_MAX} more lines` : ""}`;
    }
    if (tool === "read-source") {
      const { path, text } = await read(String(a.ref ?? "")), parts = pages(text), page = a.page === undefined ? 1 : Number(a.page);
      if (!Number.isInteger(page) || page < 1 || page > parts.length) throw new Refused(`${path} has ${parts.length} page${parts.length === 1 ? "" : "s"}`);
      const p = parts[page - 1]!;
      return `code:${path}, lines ${p.first}-${p.last}${parts.length > 1 ? `, page ${page} of ${parts.length}` : ""}\n<material>\n${p.text.replaceAll("</material", "<\\/material")}\n</material>`;
    }
    if (tool === "change-file") {
      if (typeof a.content !== "string") throw new Refused("give the whole file as content");
      if (Buffer.byteLength(a.content) > FILE_MAX) throw new Refused("that is too large for one file");
      const { path, real } = placeIn(folder, String(a.path ?? ""));
      // T051: a model made a folder "code" out of the "code:" before every name, and then could not find its own file
      if (path.startsWith("code/") && !existsSync(join(folder, "code"))) throw new Refused(`there is no folder "code" here: "code:" stands before a name and is no part of it. Did you mean ${path.slice(5)}?`);
      if (d.isExcluded(path)) throw new Refused(`${path} is left out by .gitignore or .kilnignore, so it would not be kept: use another name`);
      if (lstatSync(real, { throwIfNoEntry: false })?.isDirectory()) throw new Refused(`${path} is a folder`);
      const text = elsewhere ? await gate.written(real, a.content) : a.content;
      if (text === null) throw new Refused(WITHHELD);
      await mkdir(dirname(real), { recursive: true });
      const f = await openFile(real, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | constants.O_NOFOLLOW, 0o644);
      try { await f.writeFile(text, "utf8"); } finally { await f.close(); }
      return `${path} is written, ${text.split("\n").length} lines`;
    }
    if (tool !== "run-command") throw new Refused("there is no such tool");
    const request = requestIn(a);
    if (typeof request === "string") throw new Refused(request);
    const c = spikes.askedIn(session.id, round);
    if (!c || isWaiting(c)) throw new Error("a command reached its run before anybody decided"); // cannot happen: the session waits first
    return told(c.state === "allowed" ? (await runRecorded(d.store, c.id, { signal, busy: () => d.busy() })).command : c, elsewhere);
  };
  return {
    async call(tool, args, signal) {
      try { return { content: await run(tool, args, signal), isError: false }; } catch (e) {
        if (signal.aborted || !(e instanceof Refused || (tool !== "run-command" && (e as NodeJS.ErrnoException).code))) throw e;
        return { content: `${tool}: ${e instanceof Refused ? e.message : "that did not work with this file"}`, isError: true };
      }
    },
  };
}

/** The words a session ended with. */
export function lastWords(store: BenchStore, sessionId: string): string | null {
  let words: string | null = null;
  for (let n = 0, r = store.round(sessionId, 0); r; r = store.round(sessionId, ++n)) if (r.turn.kind === "done") words = r.turn.result.results.at(-1) ?? null;
  return words;
}

function brief(d: SpikeDeps, s: Spike, session: Session, round: number, progress: { answers: number; reads: number }): string {
  const { spikes } = d.store, minutes = Math.max(1, Math.round(secondsLeft(s) / 60));
  const parts = [
    `The question of this spike: ${s.question}\nHow the answer will be recognised: ${s.judgedBy}\n\nWhat the person asks you to do now: ${session.question}`,
    `You work in a copy of the repository made for this spike. Every path is from its folder, and commands start there. About ${minutes} minute${minutes === 1 ? "" : "s"} of its time are left. You have ${MOST_ROUNDS} steps for this task, and each of your replies is one: ${Math.max(1, MOST_ROUNDS - round)} are left.`,
  ];
  const earlier = spikes.sessions(s.id).filter((x) => x.id !== session.id && x.createdAt <= session.createdAt).flatMap((x) => { const w = lastWords(d.store, x.id); return w ? [`Asked: ${x.question}\nAnswered: ${cut(w, 1500)}`] : []; });
  if (earlier.length > 0) parts.push(`Earlier in this spike:\n${earlier.slice(-3).join("\n\n")}`);
  const elsewhere = spikes.placeOf(session.id) !== "local";
  const ran = spikes.commands(s.id).filter((c) => c.sessionId !== session.id && c.exit !== null).slice(-8);
  if (ran.length > 0) parts.push(`Commands that were run before you began, by the person or in earlier work:\n${ran.map((c) => `$ ${elsewhere && secretIn(c.text) ? "(a command that is withheld: something in it looks like a secret)" : cut(c.text, 300)}\n${elsewhere && c.secretFlag && c.clearedAt === null ? "(its output is withheld)" : `exit ${c.exit}, ${took(c.ms ?? 0)}\n${cut(c.output.trim(), 600)}`}`).join("\n\n")}`);
  const said = spikes.said(s.id).filter((x) => x.sessionId === session.id && x.round !== null && x.round < round);
  if (said.length > 0) parts.push(`While you worked, the person said:\n${said.map((x) => `- ${x.text}`).join("\n")}`);
  if (round >= LATE) parts.push("You have used most of your steps. Finish now: answer with what you have, and name what stays open.");
  if (progress.answers > 0) parts.push("Your last reply was empty. Go on, or answer in plain words.");
  return parts.join("\n\n");
}

export function spikeHandler(d: SpikeDeps): SessionHandler {
  const { spikes } = d.store;
  const own = (session: Session): Spike => spikes.must(spikes.ofSession(session.id)!.id);
  return {
    async ready(session, round, checkpoint) {
      const s = own(session);
      if (!isLive(s) || !s.folder) return "ended";
      await recover(d.store, s);
      const call = checkpoint.awaitingDecision;
      if (call) {
        const request = requestIn(call.arguments);
        if (typeof request !== "string" && !spikes.askedIn(session.id, round)) spikes.ask({ spikeId: s.id, sessionId: session.id, round, ...request, commit: (await git(s.folder, "rev-parse", "HEAD")).trim(), changed: await changedCount(d.store, s), minutes: DEFAULT_MINUTES });
      }
      if (s.paused || s.state !== "open") return "wait";
      const c = call && spikes.askedIn(session.id, round);
      return c && (isWaiting(c) || (c.state === "allowed" && spikes.commands(s.id).some((x) => x.state === "running"))) ? "wait" : "go";
    },
    prepare(session, progress, round = 0) {
      const s = own(session), place = spikes.placeOf(session.id)!, now = d.model();
      if (now.model !== session.model || now.locality !== place) throw new Moved(`the work was begun with ${session.model} (${place}), and the role now uses ${now.model} (${now.locality})`);
      const elsewhere = place !== "local";
      return {
        role: SPIKE_ROLE, model: now.model, brief: brief(d, s, session, round, progress), sources: makeSpikeTools(d, session, round, elsewhere),
        acts: { mostRounds: MOST_ROUNDS, steerNext: async () => { const words = spikes.hear(session.id, round); return words.length === 0 ? undefined : `The person says:\n${words.map((w) => w.text).join("\n")}`; } },
        shorten: (c: UnitCheckpoint) => shortenTo(d.contextOf(now.model) * CHARS_PER_TOKEN * SHARE, c),
      };
    },
    async finish(session, answer, progress) {
      if (answer.trim() === "" && progress.answers === 0) return "again";
      const s = own(session);
      if (isLive(s) && s.folder) await save(s.folder, s.branch, s.id, "spike: an agent's work").catch(() => { /* it is still in the folder, and the next run says what is wrong with it */ });
    },
    stopped(session) { spikes.withdraw(session.id); },
  };
}
