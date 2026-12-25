// r35 T020: what a person can do with their spikes, once. The terminal calls it, and so does the Bench screen. The private store is shared by both and by the running factory, so most of it needs
// no factory: only a start (whose code is it?) and an agent's work do.
import { existsSync, lstatSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { readEvents } from "#durable/record/simple-log.ts";
import type { BenchAbout, BenchPort } from "#durable/types.ts";
import type { ParsedConfig } from "#record/config/read.ts";
import { researchPolicy } from "#record/config/research-policy.ts";
import { CaptureError, captureItem } from "#bench/capture.ts";
import type { Desk } from "#bench/desk.ts";
import { spikeEvent } from "#bench/events.ts";
import { bodyOf } from "#bench/notebook.ts";
import type { ModelChoice } from "#bench/promote.ts";
import type { Note, Session } from "#bench/store.ts";
import { DEFAULT_MINUTES } from "#bench/spike/command.ts";
import { isLive, SpikeError, type Answer, type Command, type Spike } from "#bench/spike/records.ts";
import { checkReport, writeReport, type Checked } from "#bench/spike/report.ts";
import { recover, runRecorded, type Around, type Ran } from "#bench/spike/run.ts";
import { SPIKE_ROLE } from "#bench/spike/session.ts";
import { addWorktree, beginAt, branchName, changedSince, deleteBranch, git, removeWorktree, save, spikeBranches, type Branch } from "#bench/spike/worktree.ts";
import { mainIsProtected } from "#server/pull-request-port.ts";
import { benchModelFor } from "./bench-port.ts";
import { FeedRefused, FeedService } from "./feed-service.ts";

export const DEFAULT_BOX = 90;
/** FR-021: beside every branch and folder of a spike. */
export const UNGATED = "ungated";
export const UNGATED_MEANS = "It passes no gate and no judge looks at it. KILN never opens a pull request with it and never lets it through a Merge gate.";
/** FR-008: said before the first command of a spike, and beside each one that waits. */
export const NO_SANDBOX = "It runs as you. It can read and change your files and use the network. KILN cannot prevent that.";
const ACTIVE = ["planned", "waiting", "running", "asking"];

export const activeIn = (desk: Desk, spikeId: string): Session | undefined => desk.store.spikes.sessions(spikeId).find((s) => ACTIVE.includes(s.state));
const words = (what: string, text: string | undefined, most: number): string => {
  const t = text?.trim() ?? "";
  if (t === "") throw new SpikeError(`${what} is missing`);
  if (t.length > most) throw new SpikeError(`${what} is longer than ${most} characters`);
  return t;
};
export const minutesIn = (given: string | number | undefined, otherwise: number, most = 7 * 24 * 60): number => {
  const n = given === undefined ? otherwise : Number(given);
  if (!Number.isInteger(n) || n < 1 || n > most) throw new SpikeError(`minutes are a whole number from 1 to ${most}`);
  return n;
};

export interface Started { spike: Spike & { folder: string }; /** Changes in the person's own clone, which the spike does not have. */ uncommitted: number }
export async function startSpike(desk: Desk, about: BenchAbout, o: { question?: string; judgedBy?: string; minutes?: string | number; name?: string; candidate?: string }): Promise<Started> {
  const question = words("the question", o.question, 500), judgedBy = words("how the answer will be recognised", o.judgedBy, 500), minutes = minutesIn(o.minutes, DEFAULT_BOX), { spikes } = desk.store;
  const begin = await beginAt(about.repoPath), repo = (await git(about.repoPath, "rev-parse", "--show-toplevel")).trim(), named = o.name === undefined ? undefined : await branchName(repo, words("the name", o.name, 80));
  spikes.tick(); // the clock begins with it, not with the last look
  const spike = spikes.add({ factoryId: about.factoryId, repo, question, judgedBy, minutes, candidate: o.candidate ?? null, base: begin.base, baseName: begin.baseName, branch: (id) => named ?? `spike/${id}`, folder: (id) => join(desk.store.dir, "spikes", id) }) as Started["spike"];
  try { await addWorktree(repo, spike.folder, spike.branch, spike.base); } catch (e) {
    await removeWorktree(repo, spike.folder).catch(() => {});
    spikes.drop(spike.id);
    throw e;
  }
  if (spike.candidate) desk.store.links.add({ what: "spike", id: spike.id, to: spike.candidate, factoryId: about.factoryId });
  spikeEvent(desk.workshopLog, spike.id, desk.owner, { type: "bench.spike-started", factory: about.factoryId, minutes });
  return { spike, uncommitted: begin.uncommitted };
}

/** FR-005: which model would work, and where. Fails with the reason when there is none. */
export const spikeModel = (parsed: ParsedConfig, factoryId: string): ModelChoice => benchModelFor(parsed, factoryId, SPIKE_ROLE);
export async function askAgent(desk: Desk, port: Pick<BenchPort, "start">, about: BenchAbout, id: string, task: string, agreed: ModelChoice): Promise<Session> {
  const { spikes } = desk.store, s = spikes.must(id), text = words("what the agent should do", task, 4000);
  if (s.factoryId !== about.factoryId) throw new SpikeError(`${id} is about the code of factory "${s.factoryId}", and this one is "${about.factoryId}"`);
  mustBeOpen(s);
  const at = activeIn(desk, id);
  if (at) throw new SpikeError(`an agent already works in ${id}: tell it something with "kiln spike steer", or stop it first`);
  const session = spikes.addSession(id, text, agreed.model, agreed.locality), r = await port.start(session.id);
  if ("refused" in r) { desk.store.setState(session.id, "cancelled"); throw new SpikeError(r.detail); }
  return session;
}
function mustBeOpen(s: Spike): void {
  if (!isLive(s)) throw new SpikeError(`${s.id} is ${s.state}`);
  if (s.state === "time-up") throw new SpikeError(`the time of ${s.id} is up. Nothing new starts until you decide: give it more time with "kiln spike extend ${s.id} --minutes 30", or end it`);
}
export function steer(desk: Desk, id: string, text: string): void {
  desk.store.spikes.must(id);
  const session = activeIn(desk, id);
  if (!session) throw new SpikeError(`no agent works in ${id} now: give it a task with "kiln spike ask"`);
  desk.store.spikes.say(id, session.id, words("what you want to say", text, 4000));
}

/** Files that are different from what they were when a command last ran here. */
export async function changedFiles(desk: Desk, s: Spike): Promise<{ files: string[]; since: string }> {
  const since = desk.store.spikes.commands(s.id).filter((c) => c.startedAt !== null && c.commit !== null).at(-1)?.commit ?? s.base;
  return { files: s.folder && existsSync(s.folder) ? await changedSince(s.folder, since) : [], since };
}
export function allow(desk: Desk, id: string, seen: string, standing: boolean): Command {
  const c = desk.store.spikes.allow(id, seen, standing);
  spikeEvent(desk.workshopLog, c.spikeId, desk.owner, { type: "bench.command-decided", commandId: c.id, decision: "allowed" });
  return c;
}
export function refuse(desk: Desk, id: string, because: string | undefined): Command {
  const c = desk.store.spikes.refuse(id, because === undefined ? null : words("the reason", because, 1000));
  spikeEvent(desk.workshopLog, c.spikeId, desk.owner, { type: "bench.command-decided", commandId: c.id, decision: "refused" });
  return c;
}

/** FR-008: variables that a person may name for a command. KILN's own keys for providers are never among them. */
export function mayBeGiven(parsed: ParsedConfig, names: readonly string[], from: NodeJS.ProcessEnv = process.env): void {
  const own = new Set([...[...parsed.providers.values()].map((p) => (typeof p.credentials === "string" ? /^(?:env:)?(?:\$\{)?(\w+)\}?$/.exec(p.credentials.trim())?.[1] : undefined)), researchPolicy(parsed).search?.credentialEnv]);
  for (const n of names) {
    if (!/^[A-Za-z_]\w*$/.test(n)) throw new SpikeError("name a variable, not its value");
    if (own.has(n)) throw new SpikeError(`${n} is KILN's own key for a provider: a command is never given it`);
    if (from[n] === undefined) throw new SpikeError(`there is no variable ${n} here`);
  }
}
/** The person's own command: no yes is needed, and it is recorded like an agent's. */
export async function runOwn(desk: Desk, id: string, text: string, o: Around & { minutes?: string | number; series?: string; onBegin?(c: Command): void } = {}): Promise<Ran> {
  const { spikes } = desk.store, s = spikes.must(id);
  mustBeOpen(s);
  await recover(desk.store, s);
  if (spikes.commands(id).some((c) => c.state === "running")) throw new SpikeError(`another command of ${id} runs now: wait for it, or end it with "kiln spike stop ${id}"`);
  const c = spikes.addOwn({ spikeId: id, text: words("the command", text, 20_000), commit: null, minutes: minutesIn(o.minutes, DEFAULT_MINUTES, 24 * 60), series: o.series });
  o.onBegin?.(c);
  try { return await runRecorded(desk.store, c.id, o); } catch (e) {
    if (spikes.command(c.id)!.state === "allowed") spikes.refuse(c.id, "it could not begin");
    throw e;
  }
}

export function extend(desk: Desk, id: string, minutes: string | number | undefined): Spike {
  const more = minutesIn(minutes, NaN), s = desk.store.spikes.extend(id, more);
  spikeEvent(desk.workshopLog, id, desk.owner, { type: "bench.spike-extended", minutes: more });
  return s;
}
/** Ends what goes on in it. The spike stays open, and its files stay as they are. */
export async function stopWork(desk: Desk, id: string): Promise<{ sessions: number; commands: number }> {
  const { spikes } = desk.store, s = spikes.must(id), sessions = spikes.sessions(id).filter((x) => ACTIVE.includes(x.state)), running = (): Command[] => spikes.commands(id).filter((c) => c.state === "running"), commands = running();
  for (const x of sessions) { desk.store.setState(x.id, "cancelled"); spikes.withdraw(x.id); }
  for (const c of commands) spikes.askToStop(c.id);
  for (const until = Date.now() + 15_000; running().length > 0; await sleep(100)) {
    await recover(desk.store, s);
    if (Date.now() > until) throw new SpikeError(`a command of ${id} did not end: ${running().map((c) => c.id).join(", ")}`);
  }
  return { sessions: sessions.length, commands: commands.length };
}

/** What goes with the folder when a spike ends. */
export interface Leaving { /** Too large to be kept in the branch. */ tooLarge: string[] }
/** Commits what is there, so that nothing but the named files is lost when the folder goes. */
export async function keepWork(s: Spike): Promise<Leaving> {
  if (!s.folder || !existsSync(s.folder)) return { tooLarge: [] };
  return { tooLarge: (await save(s.folder, s.branch, s.id, "spike: as it was left")).leftOut };
}
/** The folder of an ended spike goes and its branch stays. Done again if it was interrupted. */
export async function tidy(desk: Desk, s: Spike): Promise<void> {
  if (isLive(s) || !s.folder) return;
  if (existsSync(s.repo)) await removeWorktree(s.repo, s.folder);
  desk.store.spikes.setFolderGone(s.id);
}
export async function abandon(desk: Desk, id: string, because: string | undefined): Promise<Spike> {
  const why = words("the reason", because, 1000), { spikes } = desk.store;
  if (!isLive(spikes.must(id))) throw new SpikeError(`${id} is ${spikes.must(id).state}`);
  await stopWork(desk, id);
  await keepWork(spikes.must(id));
  const s = spikes.end(id, "abandoned", { because: why });
  spikeEvent(desk.workshopLog, id, desk.owner, { type: "bench.spike-abandoned", minutes: Math.round(s.usedSeconds / 60) });
  await tidy(desk, s);
  return spikes.must(id);
}

/** Whether the workshop's record has this already: KILN may have been closed between an act and its event. */
const told = (desk: Desk, id: string, type: string): boolean => readEvents(desk.workshopLog).some((e) => e.type === type && e.subject === `bench:${id}`);
/** FR-030, FR-031: ends it with an answer. What is there is committed, the folder goes and the branch stays. The report comes after it; asked again, a conclusion that was interrupted goes on. */
export async function conclude(desk: Desk, id: string, answer: string | undefined): Promise<Spike> {
  const { spikes } = desk.store, was = spikes.must(id);
  if (!["yes", "no", "partly"].includes(answer ?? "")) throw new SpikeError("the answer is yes, no or partly");
  if (was.state === "concluded") { if (was.answer !== answer) throw new SpikeError(`${id} is concluded already, with "${was.answer}"`); }
  else {
    if (!isLive(was)) throw new SpikeError(`${id} is ${was.state}`);
    await stopWork(desk, id);
    await keepWork(was);
    spikes.end(id, "concluded", { answer: answer as Answer });
  }
  const s = spikes.must(id);
  if (!s.reportNote && !told(desk, id, "bench.spike-concluded")) spikeEvent(desk.workshopLog, id, desk.owner, { type: "bench.spike-concluded", found: s.answer!, minutes: Math.round(s.usedSeconds / 60) });
  await tidy(desk, spikes.must(id));
  return spikes.must(id);
}
/** The keeper drafts the report in the running factory. Null when it cannot begin: the report is then made from the record alone. */
export async function draftReport(desk: Desk, port: Pick<BenchPort, "start">, s: Spike): Promise<Session | { why: string }> {
  const there = desk.store.sessions({ kind: "report" }).find((x) => x.question === s.id && ACTIVE.includes(x.state)), session = there ?? desk.store.createSession({ kind: "report", factoryId: s.factoryId, question: s.id });
  if (there && there.state !== "planned") return there;
  const r = await port.start(session.id);
  if (!("refused" in r)) return session;
  desk.store.setState(session.id, "cancelled");
  return { why: r.detail };
}
export const reportFromRecord = async (desk: Desk, s: Spike, why: string): Promise<void> => void (await writeReport(desk, s, null, `Made by KILN from the record of the spike. No model drafted it${why ? `: ${why.replace(/\s+/g, " ").trim().slice(0, 300)}` : ""}.`));
/** The report as it stands in the notebook now, with every figure judged again: a changed one has lost its label. */
export function reportOf(desk: Desk, id: string): Checked & { note: string } {
  const s = desk.store.spikes.must(id);
  if (!s.reportNote) throw new SpikeError(s.state === "concluded" ? `${id} has no report yet: kiln spike conclude ${id} --answer ${s.answer}` : `${id} has no report: it is ${s.state}`);
  return { note: s.reportNote, ...checkReport(desk.store, s, bodyOf(desk.notebook.read(s.reportNote).text)) };
}

/** r35 (FR-062): something KILN shows, kept as a note: what `captureItem` knows, and `feed:<id>`, a Feed item. r54: for that one, *Note this* is the same act as *keep as a note* in the Feed, and asked twice it is one note. */
export async function keepItem(desk: Desk, item: string, places: Parameters<typeof captureItem>[2]): Promise<Note> {
  if (!item.startsWith("feed:")) return captureItem(desk.notebook, item, places);
  const id = item.slice(5), feed = new FeedService({ hostDir: desk.hostDir, configDir: "", owner: desk.owner, desk });
  try {
    const before = feed.store.listRoutings(id).find((r) => r.destination === "note" && r.state === "active"), there = desk.notebook.list().find((n) => n.id === before?.made);
    if (there) return there;
    if (before) await feed.unroute(before.id); // its owner deleted that note
    return desk.store.note((await feed.route(id, "note")).routing!.made!)!;
  } catch (e) { throw e instanceof FeedRefused ? new CaptureError(e.message) : e; } finally { feed.close(); }
}
/** What a person chooses about their own bench. */
export function changeSettings({ store, notebook }: Desk, o: { remoteKeeper?: "on" | "off"; suggestions?: "on" | "off"; folder?: string; transcriber?: string }): void {
  if (o.remoteKeeper) store.setSetting("remoteKeeper", o.remoteKeeper);
  if (o.suggestions) store.setSetting("suggestions", o.suggestions);
  if (o.suggestions === "off") for (const s of store.sessions({ kind: "tend" })) if (["planned", "waiting", "running"].includes(s.state)) store.setState(s.id, "cancelled"); // a look that has begun ends too
  if (o.folder !== undefined) notebook.useFolder(o.folder);
  if (o.transcriber !== undefined) store.setSetting("transcriber", o.transcriber);
}

export interface Kept extends Branch { repo: string; spike?: Spike }
/** FR-023: the spike branches of every repository this bench knows. */
export async function keptBranches(desk: Desk): Promise<Kept[]> {
  const spikes = desk.store.spikes.spikes(), out: Kept[] = [];
  for (const repo of new Set(spikes.map((s) => s.repo))) if (existsSync(repo) && lstatSync(repo).isDirectory()) for (const b of await spikeBranches(repo)) { const spike = spikes.find((s) => s.repo === repo && s.branch === b.branch); out.push({ ...b, repo, ...(spike ? { spike } : {}) }); }
  return out;
}
export async function forget(desk: Desk, id: string): Promise<Spike> {
  const s = desk.store.spikes.must(id);
  if (isLive(s)) throw new SpikeError(`${id} is still ${s.state}: conclude or abandon it first`);
  await tidy(desk, s);
  await deleteBranch(s.repo, s.branch);
  return s;
}

/** FR-022: what KILN can say about the other side of the guard. Null: this workshop is in no team. */
export async function behindTheGuard(desk: Desk, s: Pick<Spike, "repo" | "baseName">): Promise<string | null> {
  if (!existsSync(desk.teamSpace)) return null;
  const is = await mainIsProtected(s.repo, s.baseName);
  if (is === null) return `KILN refuses this code itself. It cannot tell whether ${s.baseName} is also protected on the server, where a member could merge without KILN.`;
  return is ? `KILN refuses this code itself. ${s.baseName} is protected on the server too, but KILN cannot see whether its rules would stop a spike's code.` : `KILN refuses this code itself. ${s.baseName} is not protected on the server: a member could merge it there without KILN.`;
}
