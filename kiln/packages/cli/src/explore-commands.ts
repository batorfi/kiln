// `kiln explore` (r43 T029, contracts/explore.md): look at a repository before adopting the factory. A space is a private copy, a knowledge base and a record, outside the repository, which is only read.
// It has no gates and no roadmap. Commands that would need a factory are refused in `main.ts` (`refuseInSpace`).
import { spawn } from "node:child_process";
import { closeSync, openSync } from "node:fs";
import { userInfo } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { NO_GATES_HERE } from "#durable/types.ts";
import { ExploreError, notCopied } from "#explore/clone.ts";
import { driftedPages } from "#scan/pages.ts";
import { printable } from "#scan/secrets.ts";
import { factsOf, hotSpotView, mapView, statusView, undescribed, type Citation } from "#explore/look.ts";
import { firstPages, scan, withSpace, type Progress } from "#explore/serve.ts";
import { contentsOf, findSpace, homeOf, isSpaceStore, listSpaces, openSpace, removeSpace, type Home, type Space } from "#explore/space.ts";
import { planTests, runTests } from "#explore/tests.ts";
import { GitFailure } from "#scan/git.ts";
import { readWorkshopConfig } from "#record/config/read.ts";
import { benchArgs, type BenchArgs } from "./bench-args.ts";
import { askedAbout, askIt, correctIt, entries, forget, keepIt, questions, traceIt } from "./explore-ask.ts";
import { budgetOf, choices, choose, ensureSettings, inUse, modelFor } from "./explore-model.ts";

const MAIN = fileURLToPath(new URL("./main.ts", import.meta.url));
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln explore open <repository> [--name <name>] [--exclude <folder>]...    makes a private copy and a profile
       kiln explore list
       kiln explore scan [<space>] [--background] [--no-model]    reads the current commit and writes the knowledge base
       kiln explore status [<space>]
       kiln explore map [<space>] [<module>]
       kiln explore hotspots [<space>]
       kiln explore tests [<space>] [--setup <command>] [--env <NAME>]... [--yes]    shows the commands; with --yes, runs them
       kiln explore ask [<space>] "<question>"    answers from the code, with each place checked. Only you see it, until you keep it
       kiln explore entries [<space>] [<word>]    lists what enters the program: requests, jobs, events and commands
       kiln explore trace [<space>] <entry | file:line>    follows one of them to where it ends
       kiln explore questions [<space>]
       kiln explore keep <question> [--as <page>]    makes the answer or trace a page of the knowledge base
       kiln explore correct [<space>] <page> --replaces "<text>" --with "<text>"
       kiln explore forget <question> | --all
       kiln explore model [<space>] [<id>] [--allow-remote]
       kiln explore remove <space> [--keep-knowledge <folder>] [--yes]
       all: [--by <person>] [--home <folder>] [--host-dir <folder>] [--config-dir <folder>] [--json]`;
const VALUES = ["name", "exclude", "setup", "env", "keep-knowledge", "as", "replaces", "with", "by", "home", "host-dir", "config-dir"];
const SWITCHES = ["json", "background", "no-model", "yes", "allow-remote", "all"];
/** Which options each command knows, and how many words. */
const COMMANDS: Record<string, { words: number; options: string[] }> = {
  open: { words: 1, options: ["name", "exclude"] }, list: { words: 0, options: [] }, scan: { words: 1, options: ["background", "no-model"] }, status: { words: 1, options: [] }, map: { words: 2, options: [] },
  hotspots: { words: 1, options: [] }, tests: { words: 1, options: ["setup", "env", "yes"] }, model: { words: 2, options: ["allow-remote"] },
  ask: { words: 2, options: [] }, entries: { words: 2, options: [] }, trace: { words: 2, options: [] }, questions: { words: 1, options: [] }, keep: { words: 1, options: ["as"] }, correct: { words: 2, options: ["replaces", "with"] }, forget: { words: 1, options: ["all"] }, remove: { words: 1, options: ["keep-knowledge", "yes"] },
};
const COMMON = ["by", "home", "host-dir", "config-dir", "json"];

export class Usage extends Error { override name = "Usage"; }
export interface Desk { home: Home; hostDir: string; configDir: string; by: string; a: BenchArgs; say(text: string, data: unknown): void; tell(text: string): void }

const size = (bytes: number): string => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${Math.round(bytes / 1e6)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} kB`);
export const count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const lasting = (ms: number): string => (ms < 90_000 ? `${Math.round(ms / 1000)} seconds` : `${Math.round(ms / 60_000)} minutes`);
const place = (c: Citation): string => `${c.file}:${c.from === c.to ? c.from : `${c.from}-${c.to}`}`;
export const short = (commit: string): string => commit.slice(0, 8);

export async function exploreCommand(args: string[]): Promise<number> {
  const usage = (why: string): number => { console.error(`${printable(why)}\n${USAGE}`); return 2; };
  const a = benchArgs(args, { values: VALUES, switches: SWITCHES });
  if ("error" in a) return usage(a.error);
  const [sub, ...words] = a.words, known = sub === undefined ? undefined : COMMANDS[sub];
  if (!known) return usage(sub === undefined ? "say what to do" : `there is no command "kiln explore ${sub}"`);
  const strange = [...VALUES, ...SWITCHES].find((o) => a.has(o) && !known.options.includes(o) && !COMMON.includes(o));
  if (strange) return usage(`"kiln explore ${sub}" has no option --${strange}`);
  if (words.length > known.words) return usage(`"${words[known.words]}" is one word too many`);
  const json = a.has("json"), hostDir = resolve(a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH), configDir = resolve(a.one("config-dir") ?? DEFAULT_CONFIG_DIR);
  try {
    const d: Desk = { a, hostDir, configDir, home: homeOf(hostDir, a.one("home")), by: a.one("by") ?? ownerOf(configDir) ?? userInfo().username, say: (text, data) => console.log(json ? JSON.stringify(data) : printable(text)), tell: (text) => { if (!json) console.log(printable(text)); } };
    if (sub === "open") return await open(d, words[0]);
    if (sub === "list") return await list(d);
    if (sub === "scan") return await scanIt(d, words[0]);
    if (sub === "status") return await status(d, words[0]);
    if (sub === "map") return await map(d, words);
    if (sub === "hotspots") return await hot(d, words[0]);
    if (sub === "tests") return await tests(d, words[0]);
    if (sub === "ask") return await askIt(d, words);
    if (sub === "entries") return await entries(d, words);
    if (sub === "trace") return await traceIt(d, words);
    if (sub === "questions") return await questions(d, words[0]);
    if (sub === "keep") return await keepIt(d, words[0]);
    if (sub === "correct") return await correctIt(d, words);
    if (sub === "forget") return await forget(d, words[0]);
    if (sub === "model") return await model(d, words);
    return await remove(d, words[0]);
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    if (!(e instanceof ExploreError) && !(e instanceof GitFailure) && process.env.KILN_DEBUG) throw e;
    const message = e instanceof GitFailure ? `git could not read the repository: ${e.reason}` : (e as Error).message;
    if (json) console.log(JSON.stringify({ error: message })); else console.error(printable(message));
    return 1;
  }
}
function ownerOf(configDir: string): string | undefined {
  try { const o = readWorkshopConfig(configDir)?.owner; return typeof o === "string" && o !== "" ? o : undefined; } catch { return undefined; }
}
/** The first word may be left out when there is one space: then it belongs to what follows it. */
export async function spaceAnd(d: Desk, words: string[]): Promise<{ s: Space; rest: string | undefined }> {
  if (words.length === 2) return { s: await findSpace(d.home, words[0]), rest: words[1] };
  if (words.length === 1 && !(await listSpaces(d.home)).some((s) => s.name === words[0])) return { s: await findSpace(d.home), rest: words[0] };
  return { s: await findSpace(d.home, words[0]), rest: undefined };
}

async function open(d: Desk, repository: string | undefined): Promise<number> {
  if (repository === undefined) throw new Usage("name the repository to explore");
  let first: Awaited<ReturnType<typeof firstPages>> | undefined;
  const s = await openSpace(d.home, {
    repository, by: d.by, exclude: d.a.all("exclude"), ...(d.a.one("name") === undefined ? {} : { name: d.a.one("name")! }),
    before: (o, name) => d.tell(`Copying ${o.path} (about ${size(o.bytes)}) into the space "${name}". The repository itself is only read.`),
    fill: async (space, o) => { ensureSettings(space, d.configDir); first = await firstPages(space, { by: d.by, uncommitted: o.uncommitted }); },
  });
  const { profile: p, estimate } = first!, elsewhere = await notCopied(s.code, s.commit), page = join(s.knowledge, "pages/codebase/profile.md");
  const open = p.uncommitted && p.uncommitted.changed + p.uncommitted.untracked > 0 ? `\nNot committed, so not read: ${count(p.uncommitted.changed, "changed file")} and ${count(p.uncommitted.untracked, "new file")}.` : "";
  d.say(`
Space "${s.name}", from commit ${short(s.commit)}
  languages  ${p.shape.languages.join(", ") || "none that KILN knows"}
  size       ${count(estimate.files, "file")}, ${p.shape.sizeLines} lines
  build      ${p.buildAndTest.buildCommands.join("; ") || "none in the top folder; the scan looks further"}
  test       ${p.buildAndTest.testCommands.join("; ") || "none in the top folder; the scan looks further"}
  profile    ${page}
${open}${elsewhere.length ? `\nKept elsewhere, so not read: ${elsewhere.map((x) => `${x.path} (${x.why})`).join("; ")}.` : ""}
Next, the map and the pages: kiln explore scan ${s.name}
It takes about ${lasting(estimate.ms)}. If a model on this machine is to describe each module, that takes longer; --no-model leaves it out.`.trimStart(),
  { space: s.name, repository: s.repository, commit: s.commit, dir: s.dir, profile: page, estimate, notRead: { uncommitted: p.uncommitted ?? null, elsewhere } });
  return 0;
}

async function list(d: Desk): Promise<number> {
  const all = await listSpaces(d.home);
  d.say(all.length === 0 ? "There is no explore space. Open one: kiln explore open <repository>" : all.map((s) => `${s.name}${s.state === "ready" ? "" : ` (${s.state})`}\n  ${s.repository}\n  opened by ${s.openedBy} on ${s.openedAt.slice(0, 10)}, commit ${short(s.commit)}`).join("\n"),
    all.map((s) => ({ space: s.name, state: s.state, repository: s.repository, commit: s.commit, openedBy: s.openedBy, openedAt: s.openedAt, dir: s.dir })));
  return 0;
}

const PHASES: Record<string, string> = { inventory: "listing the files", structure: "reading modules and dependencies", repository: "reading the history", "build-ci": "finding the commands and tests", reconciliation: "comparing with the documents", synthesis: "writing the pages" };
const phaseOf = (p: { phase?: string; module?: number }): string => (p.phase?.startsWith("understanding") ? `describing module ${p.module ?? 1}` : (PHASES[p.phase ?? ""] ?? "starting"));

async function scanIt(d: Desk, name: string | undefined): Promise<number> {
  const s = await findSpace(d.home, name);
  if (d.a.has("background")) {
    const log = join(s.dir, "scan.log"), out = openSync(log, "a", 0o600);
    const child = spawn(process.execPath, [MAIN, "explore", "scan", s.name, "--by", d.by, "--home", d.home.home, "--host-dir", d.hostDir, "--config-dir", d.configDir, ...(d.a.has("no-model") ? ["--no-model"] : [])], { stdio: ["ignore", out, out], detached: true });
    child.on("error", () => {});
    child.unref();
    closeSync(out);
    d.say(`The scan of "${s.name}" runs in the background. How far it is: kiln explore status ${s.name}\nWhat it says: ${log}`, { space: s.name, background: true, pid: child.pid ?? null, log });
    return 0;
  }
  const stopped = new AbortController(), stop = (): void => stopped.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  let last = "";
  try {
    const r = await scan(d.home, s.name, {
      by: d.by, signal: stopped.signal, budgetReached: budgetOf(d.configDir, d.hostDir, s),
      ...(d.a.has("no-model") ? { noModel: true } : { model: modelFor({ configDir: d.configDir, hostDir: d.hostDir, say: d.tell }) }),
      onStart: (x) => { if (!x.upToDate) d.tell(x.already ? `Going on with the scan of commit ${short(x.commit)}.` : `Scanning commit ${short(x.commit)}.`); },
      onProgress: (p: Progress) => { const now = phaseOf(p); if (now !== last) d.tell(`  ${now}`); last = now; },
    });
    const start = join(s.knowledge, "pages/codebase/Start here.md");
    const without = d.a.has("no-model") || r.upToDate ? [] : (await undescribed(s)).filter((u) => !u.reason.startsWith("this scan ran without a model"));
    const why = without.length === 0 ? "" : `\nNot described: ${without.slice(0, 5).map((u) => `${u.module} (${u.reason})`).join("; ")}${without.length > 5 ? `; and ${without.length - 5} more` : ""}.\nTo try only these again: kiln explore scan ${s.name}`;
    d.say(r.upToDate ? `Commit ${short(r.commit)} has been scanned already, so there was nothing to do.\nStart here: ${start}` : `Done. ${count(r.result.pagesWritten.length, "page")} for commit ${short(r.commit)}; a model described ${count(r.result.modulesWritten, "module")}.${why}\nStart here: ${start}`,
      { space: s.name, commit: r.commit, task: r.task, already: r.already, upToDate: r.upToDate === true, pagesWritten: r.result.pagesWritten.length, modulesDescribed: r.result.modulesWritten, notDescribed: without, start });
    return 0;
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}

async function status(d: Desk, name: string | undefined): Promise<number> {
  const s = await findSpace(d.home, name), v = await statusView(s), use = inUse(s), drifted = v.scanned ? await driftedPages(s.knowledge, v.scanned.commit, s.code) : [];
  const scanning = { never: `not yet. Start it: kiln explore scan ${s.name}`, running: `running: ${phaseOf(v.scan)}`, interrupted: `interrupted while ${phaseOf(v.scan)}. Go on with it: kiln explore scan ${s.name}`, done: "finished" }[v.scan.state];
  const behind = v.behind === null ? "" : v.behind === 0 ? ", which is the repository's current one" : `. The repository has ${count(v.behind, "newer commit")}: kiln explore scan ${s.name}`;
  d.say(`${s.name}
  repository  ${v.repository}${v.repositoryFound ? "" : " (no longer there)"}
  scan        ${scanning}
  read        ${v.scanned ? `commit ${short(v.scanned.commit)}${behind}` : "only the profile"}
  modules     ${v.scanned ? `${v.scanned.modules}, of which a model described ${v.scanned.modulesDescribed}` : "not known yet"}
  model       ${use ? `${use.id}${use.to ? `, not on this machine: ${use.to}` : ", on this machine"}` : "none chosen yet"}
  left out    ${v.excluded.join(", ") || "nothing"}
  knowledge   ${s.knowledge}${drifted.length ? `\n  drifted     the code has changed since these were written, so they may no longer hold:\n${drifted.map((d) => `    ${d.page}: ${d.why}`).join("\n")}` : ""}`, { ...v, drifted, model: use?.id ?? null, modelLocality: use?.locality ?? null, knowledge: s.knowledge });
  return 0;
}

async function map(d: Desk, words: string[]): Promise<number> {
  const { s, rest } = await spaceAnd(d, words), v = mapView(await factsOf(s));
  if (rest !== undefined) {
    const m = v.modules.find((x) => x.id === rest) ?? v.modules.find((x) => x.folder === rest.replace(/\/$/, ""));
    if (!m) throw new ExploreError(`there is no module "${rest}" on the map of "${s.name}". All of them: kiln explore map ${s.name}`);
    d.say([`${m.id}  ${m.folder}`, `  ${[m.language, count(m.files, "file"), m.declaredBy ? `declared by ${m.declaredBy}` : "taken from the folders"].filter(Boolean).join(", ")}`, ...(m.entryPoints.length ? [`  starts at ${m.entryPoints.join(", ")}`] : []),
      "", m.uses.length ? "Uses" : "Uses no other module.", ...m.uses.map((u) => `  ${u.module}${u.onlyInTests ? " (only in tests)" : ""}${u.at ? `\n    ${place(u.at)}` : ""}`), "", m.usedBy.length ? `Used by ${m.usedBy.join(", ")}` : "No other module uses it."].join("\n"), { commit: v.commit, ...m });
    return 0;
  }
  const line = (id: string): string => { const m = v.modules.find((x) => x.id === id)!, uses = m.uses.filter((u) => !u.onlyInTests).map((u) => u.module); return `${id}  (${[m.language, count(m.files, "file")].filter(Boolean).join(", ")})${uses.length ? `\n    uses ${uses.join(", ")}` : ""}`; };
  const parsed = Object.entries(v.notParsed).sort((x, y) => y[1] - x[1]);
  d.say([...(v.groups ? v.groups.flatMap((g) => [g.name, ...g.modules.map((m) => `  ${line(m)}`)]) : v.modules.map((m) => line(m.id))), "",
    ...(v.notResolved ? [`${count(v.notResolved, "import")} could not be resolved.`] : []), ...(parsed.length ? [`Not parsed: ${parsed.map(([l, n]) => `${count(n, "file")} in ${l}`).join(", ")}.`] : []),
    `Commit ${short(v.commit)}. As a drawing: ${join(s.knowledge, "pages/codebase/Architecture map.md")}`].join("\n"), v);
  return 0;
}

async function hot(d: Desk, name: string | undefined): Promise<number> {
  const s = await findSpace(d.home, name), v = hotSpotView(await factsOf(s)), p = v.period;
  const when = p ? `${count(p.commits, "commit")}${p.from ? `, ${p.from} to ${p.to}` : ""}${p.shallow ? ". The history is shallow, so older changes are missing" : ""}` : "";
  d.say(v.failed ? `The history could not be read: ${v.failed}` : [v.files.length ? "Files that change often and are complex: where a change most often goes wrong." : "No file changed more than once and is complex.", ...v.files.map((f) => `  ${f.file}\n    changed ${count(f.changes, "time")}, complexity ${f.complexity}`), "", `Counted from ${when}. This is about files, not about people.`].join("\n"), v);
  return v.failed ? 1 : 0;
}

async function tests(d: Desk, name: string | undefined): Promise<number> {
  const s = await findSpace(d.home, name), o = { env: d.a.all("env"), ...(d.a.one("setup") === undefined ? {} : { setup: d.a.one("setup")! }) };
  const plan = await planTests(s, o);
  if (plan.commands.length === 0) throw new ExploreError(`no command that runs tests was found in "${s.name}"`);
  const about = `${plan.setup === null ? "" : `First, once:\n  ${plan.setup}\n`}${plan.commands.length === 1 ? "This command" : "These commands"}, each up to three times, to tell a failing test from a flaky one:\n${plan.commands.map((c) => `  ${c}`).join("\n")}

This is the repository's own code. It runs as you: it can read your files and use the network. KILN runs it in a copy that is deleted afterwards,
and passes on only these variables: ${plan.variables.join(", ")}.`;
  if (!d.a.has("yes")) {
    d.say(`${about}\n\nNothing has run. To run it, add --yes.${plan.setup === null ? " A fresh copy has no installed packages: name the command that installs them with --setup \"<command>\"." : ""}`, { ran: false, ...plan });
    return 1;
  }
  d.tell(`${about}\n`);
  const stopped = new AbortController(), stop = (): void => stopped.abort(new ExploreError("stopped. Nothing was recorded, and the copy is deleted"));
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    const r = await withSpace(d.home, s.name, { by: d.by }, (x) => runTests(x, plan, { env: o.env, signal: stopped.signal }));
    d.say(`${r.tests.map((t) => `  ${t.status.padEnd(9)}  ${t.name}${t.status === "passing" ? "" : `  (${t.runsFailed} of ${t.runsTotal} runs failed)`}`).join("\n")}\n\nIn the test overview: ${join(s.knowledge, "pages/codebase/Test landscape.md")}`, { ran: true, commit: plan.commit, tests: r.tests });
    return 0;
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}

async function model(d: Desk, words: string[]): Promise<number> {
  const { s, rest: id } = await spaceAnd(d, words);
  ensureSettings(s, d.configDir);
  if (id === undefined) {
    const now = inUse(s), c = choices(d.configDir);
    d.say([now ? `"${s.name}" uses ${now.id}${now.to ? `, not on this machine: ${now.to}` : ", on this machine"}.` : `"${s.name}" has no model yet. The first scan that wants one takes one from this machine.`,
      ...(c.installed.length ? [`Installed on this machine: ${c.installed.join(", ")}`] : ["No model is installed on this machine."]), ...(c.elsewhere.length ? [`Set up elsewhere, and used only if you allow it: ${c.elsewhere.map((m) => m.id).join(", ")}`] : [])].join("\n"), { space: s.name, model: now, ...c });
    return 0;
  }
  const pick = choose(s, d, id);
  if (pick.to !== undefined) {
    const leaves = `"${id}" does not run on this machine. If it is allowed for "${s.name}", this leaves the machine:
  what     when a scan describes a module, the text of that module's files, and the first files of the modules it uses, from ${s.repository};
           when you ask a question, the question, and the parts of the code, its history and its pages that are read for it; the same when you follow a trace
           lines in which KILN recognises a secret are taken out; it does not recognise every secret
  to whom  ${pick.to}`;
    if (!d.a.has("allow-remote")) { d.say(`${leaves}\n\nNothing has changed. To allow it, add --allow-remote.`, { space: s.name, allowed: false, model: id, locality: pick.locality, to: pick.to }); return 1; }
    d.tell(leaves);
  }
  // Recorded first: what may leave is never allowed without a record of who allowed it.
  if (pick.to === undefined) await pick.take();
  await withSpace(d.home, s.name, { by: d.by }, (x) => x.run({ do: "model", key: `model:${s.id}:${Date.now()}`, id, locality: pick.locality }));
  if (pick.to !== undefined) await pick.take();
  d.say(`"${s.name}" uses ${id} from the next scan on.`, { space: s.name, allowed: true, model: id, locality: pick.locality, ...(pick.to === undefined ? {} : { to: pick.to }) });
  return 0;
}

async function remove(d: Desk, name: string | undefined): Promise<number> {
  if (name === undefined) throw new Usage("name the space to remove");
  const s = await findSpace(d.home, name), parts = await contentsOf(s), keep = d.a.one("keep-knowledge");
  const asked = askedAbout(d, s), stay = asked === 0 ? "" : `\nYour ${count(asked, "private question")} about it ${asked === 1 ? "stays" : "stay"} in your own store. To delete them too: kiln explore forget --all, before or after.`;
  if (!d.a.has("yes")) {
    d.say(`This deletes the space "${s.name}":\n${parts.map((p) => `  ${p.what}: ${p.path} (${size(p.bytes)})${keep !== undefined && p.path === s.knowledge ? `\n    first copied to ${resolve(keep)}` : ""}`).join("\n")}\n${s.repository} is not touched.${stay}\n\nNothing has been deleted. To delete it, add --yes.${keep === undefined ? " To keep the pages, add --keep-knowledge <folder>." : ""}`, { removed: false, space: s.name, parts });
    return 1;
  }
  await removeSpace(d.home, s, { by: d.by, ...(keep === undefined ? {} : { keepKnowledge: keep }) });
  d.say(`The space "${s.name}" is removed.${keep === undefined ? "" : ` Its knowledge base is in ${resolve(keep)}.`} ${s.repository} was not touched.`, { removed: true, space: s.name, ...(keep === undefined ? {} : { knowledge: resolve(keep) }) });
  return 0;
}

/** Commands that act on a factory's store. Reading a space's record is fine; a gate, a feature or a roadmap is not there. */
const NEED_A_FACTORY = new Set(["owner", "gate", "feature", "roadmap", "needs", "status", "director", "unit", "notify", "skeleton", "decision", "brief", "constitution", "charter", "design-system", "scan", "wiki", "research", "concept", "factory"]);
export function refuseInSpace(command: string, args: readonly string[]): number | null {
  const i = args.indexOf("--store"), store = i === -1 ? undefined : args[i + 1];
  if (store === undefined || !NEED_A_FACTORY.has(command)) return null;
  const name = isSpaceStore(store);
  if (name === null) return null;
  console.error(`${NO_GATES_HERE} ${name}`);
  return 1;
}
