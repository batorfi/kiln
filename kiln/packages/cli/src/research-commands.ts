// `kiln research` (r34 T036, contracts/bench.md): ask, look at the plan, confirm it, and read the draft. Nothing runs and nothing leaves the machine before a person confirms the plan
// they were shown. The question, plan and draft are in the private store; the factory hears a session's identifier.
import { join } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import type { BenchAbout } from "#durable/types.ts";
import { readConfig } from "#record/config/read.ts";
import { researchPolicy, webPolicyFor } from "#record/config/research-policy.ts";
import { openDesk, type Desk } from "#bench/desk.ts";
import { researchRequested } from "#bench/events.ts";
import { askQuestion, describePlan, editPlan, followUp, showPlan, webRole, type PlanDeps, type PlanView, type PlanWishes } from "#bench/plan.ts";
import { draftIdOf, whyStopped } from "#bench/research.ts";
import type { BenchArgs } from "./bench-args.ts";
import { benchArgs } from "./bench-args.ts";
import { Usage, withFactory } from "./bench-client.ts";
import { benchModelFor, benchVaults, excluder } from "./bench-port.ts";
import { DEEP_USAGE, deepCommand, isDeep } from "./deep-commands.ts";

const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;
const USAGE = `usage: kiln research "question" --store <dir> [--note <id>]... [--path <file, folder or pattern>]... [--web <address>]... [--no-web]
       kiln research plan <id> --store <dir> [--note <id>]... [--path <pattern>]... [--web <address>]... [--no-web]    shows it; with options, changes it
       kiln research confirm <id> --store <dir> [--digest <digest>] [--wait]
       kiln research cancel <id> --store <dir>
       kiln research status [<id>] [--store <dir>]
       kiln research show <id>
       kiln research follow-up <id> "question" --store <dir> [--note <id>]... [--path <pattern>]... [--web <address>]... [--wait]
       all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]`;
const VALUES = ["store", "note", "path", "web", "digest", "by", "host-dir", "config-dir"];
const SUBS = ["plan", "confirm", "cancel", "status", "show", "follow-up"];
const ENDED = ["complete", "stopped", "cancelled"];
type Say = (text: string, data: unknown) => void;

export async function researchCommand(args: string[]): Promise<number> {
  if (isDeep(args)) return deepCommand(args); // r67
  if (args.length === 0) { console.error(`ask a question, or begin a deep research: kiln research new\n${USAGE}\n\n${DEEP_USAGE}`); return 2; }
  const usage = (why: string): number => { console.error(`${why}\n${USAGE}`); return 2; };
  const a = benchArgs(args, { values: VALUES, switches: ["json", "no-web", "wait"] });
  if ("error" in a) return usage(a.error);
  const [sub, ...rest] = a.words;
  if (sub === undefined) return usage("ask a question");
  const say: Say = (text, data) => console.log(a.has("json") ? JSON.stringify(data) : text);
  let desk: Desk | undefined;
  try {
    desk = openDesk({ hostDir: a.one("host-dir") ?? DEFAULT_HOST_STORE_PATH, configDir: a.one("config-dir") ?? DEFAULT_CONFIG_DIR, by: a.one("by"), vaults: benchVaults() });
    if (!SUBS.includes(sub)) return await ask(desk, a, a.words.join(" "), say);
    if (sub === "status") return await status(desk, a, rest[0], say);
    const id = rest[0];
    if (id === undefined || (sub !== "follow-up" && rest.length > 1)) throw new Usage(`name one research (to ask something that begins with "${sub}", write: kiln research -- "question")`);
    if (sub === "show") return show(desk, id, say);
    if (sub === "plan") return await plan(desk, a, id, say);
    if (sub === "confirm") return await confirm(desk, a, id, say);
    if (sub === "cancel") return await cancel(desk, a, id, say);
    return await further(desk, a, id, rest.slice(1).join(" "), say);
  } catch (e) {
    if (e instanceof Usage) return usage(e.message);
    if (a.has("json")) console.log(JSON.stringify({ error: (e as Error).message }));
    else console.error((e as Error).message);
    return 1;
  } finally {
    desk?.store.close();
  }
}

const wishes = (a: BenchArgs): PlanWishes => ({ noteIds: a.all("note"), codePaths: a.all("path"), addresses: a.all("web"), noWeb: a.has("no-web") });
/** Who a research was begun for: a concept session's keeps the concept-maker's permission, whatever is done with it later. */
export const askedBy = (desk: Desk, id: string): string | undefined => { const plan = desk.store.session(id)?.planId; return plan ? desk.store.plan(plan)?.askedBy : undefined; };
export async function depsFor(desk: Desk, about: BenchAbout, asked?: string): Promise<PlanDeps> {
  const parsed = readConfig(about.configDir);
  return { ...desk, repoPath: about.repoPath, vaults: about.vaults, isExcluded: await excluder(about.repoPath), model: benchModelFor(parsed, about.factoryId, "researcher"), web: webPolicyFor(parsed, about.factoryId, webRole(asked)), ...(asked ? { askedBy: asked } : {}), research: researchPolicy(parsed) };
}
function sayPlan(say: Say, a: BenchArgs, id: string, v: PlanView, next: string): void {
  say(`${id}\n\n${describePlan(v)}\n\n${next}`, { id, digest: v.plan.digest, files: v.files, web: v.webNote, plan: v.plan });
}
const toConfirm = (a: BenchArgs, id: string, v: PlanView): string => `Start it:  kiln research confirm ${id} --digest ${v.plan.digest.slice(0, 8)} --store ${a.one("store")}\nChange it: kiln research plan ${id} --path <pattern> --store ${a.one("store")}`;

const ask = (desk: Desk, a: BenchArgs, question: string, say: Say): Promise<number> =>
  withFactory(a, desk, async (_c, about) => {
    const v = askQuestion(await depsFor(desk, about), question, about.factoryId, wishes(a));
    researchRequested(desk.workshopLog, v.session, desk.owner);
    sayPlan(say, a, v.session.id, v, toConfirm(a, v.session.id, v));
    return 0;
  });

const plan = (desk: Desk, a: BenchArgs, id: string, say: Say): Promise<number> =>
  withFactory(a, desk, async (_c, about) => {
    const d = await depsFor(desk, about, askedBy(desk, id));
    const change = a.has("note") || a.has("path") || a.has("web") || a.has("no-web");
    const before = desk.store.session(id)?.planId ? desk.store.plan(desk.store.session(id)!.planId!) : undefined;
    // what is not named again stays as it is
    const v = change ? editPlan(d, id, { noteIds: a.has("note") ? a.all("note") : (before?.noteIds ?? []), codePaths: a.has("path") ? a.all("path") : (before?.codePaths ?? []), addresses: a.has("web") ? a.all("web") : (before?.web.addresses ?? []), noWeb: a.has("no-web") }) : showPlan(d, id);
    sayPlan(say, a, id, v, v.plan.confirmedAt ? "It is confirmed." : toConfirm(a, id, v));
    return 0;
  });

export const confirm = (desk: Desk, a: BenchArgs, id: string, say: Say): Promise<number> =>
  withFactory(a, desk, async (c, about) => {
    const d = await depsFor(desk, about, askedBy(desk, id));
    const v = showPlan(d, id);
    const shown = a.one("digest");
    if (shown === undefined || shown.length < 8 || !v.plan.digest.startsWith(shown)) {
      sayPlan(say, a, id, v, `${shown === undefined ? "This is what you would confirm." : "The plan is not the one you confirmed. This is it now."}\n${toConfirm(a, id, v)}`);
      return 1;
    }
    if (d.model.model !== v.plan.model || d.model.locality !== v.plan.locality) {
      const now = editPlan(d, id, { noteIds: v.plan.noteIds, codePaths: v.plan.codePaths, addresses: v.plan.web.addresses, noWeb: !v.plan.web.allowed });
      sayPlan(say, a, id, now, `The model changed since you were shown this plan. This is it now.\n${toConfirm(a, id, now)}`);
      return 1;
    }
    desk.store.confirmPlan(id, v.plan.digest);
    return start(desk, a, c, id, say);
  });

async function start(desk: Desk, a: BenchArgs, c: Parameters<Parameters<typeof withFactory>[2]>[0], id: string, say: Say): Promise<number> {
  const r = await c.bench.start(id);
  if ("refused" in r) throw new Error(r.detail);
  if (!a.has("wait")) {
    say(`${id} is confirmed. It runs when no feature work is waiting.\nSee how it is going: kiln research status ${id} --store ${a.one("store")}`, { id, status: "waiting" });
    return 0;
  }
  if (!a.has("json")) console.log(`${id} is confirmed and running…`);
  while (!ENDED.includes(desk.store.session(id)!.state)) await new Promise((r) => setTimeout(r, 250));
  return show(desk, id, say);
}

const cancel = (desk: Desk, a: BenchArgs, id: string, say: Say): Promise<number> =>
  withFactory(a, desk, async (c) => {
    const r = await c.bench.cancel(id);
    if ("refused" in r) throw new Error(r.detail);
    const kept = desk.store.note(draftIdOf({ id }));
    say(`${id} is cancelled.${kept ? ` What was read is kept: kiln research show ${id}` : ""}`, { id, status: "cancelled", ...(kept ? { note: kept.id } : {}) });
    return 0;
  });

async function status(desk: Desk, a: BenchArgs, id: string | undefined, say: Say): Promise<number> {
  const sessions = desk.store.sessions({ kind: "research" }).filter((s) => id === undefined || s.id === id);
  if (id !== undefined && sessions.length === 0) throw new Error(`no research ${id}`);
  const waiting = new Map<string, string>();
  if (a.has("store") && sessions.some((s) => s.state === "waiting")) {
    await withFactory(a, desk, async (c) => { for (const s of sessions) if (s.state === "waiting") { const r = await c.bench.status(s.id); if ("waitingFor" in r && r.waitingFor) waiting.set(s.id, r.waitingFor); } });
  }
  const rows = sessions.map((s) => ({
    id: s.id, state: s.state, question: s.question, minutes: Math.round(desk.store.spentBy(s.id).ms / 6000) / 10, read: desk.store.sources(s.id).length,
    ...(s.stopCode ? { why: whyStopped(s.stopCode) } : s.state === "waiting" ? { why: waiting.get(s.id) ?? "it runs when no feature work is waiting" } : s.state === "planned" ? { why: "its plan is not confirmed" } : {}),
  }));
  say(rows.length === 0 ? "no research yet" : rows.map((r) => `${r.id}  ${r.state.padEnd(9)}  ${r.minutes} min, ${r.read} read  ${(r.question ?? "").slice(0, 60)}${r.why ? `\n              ${r.why}` : ""}`).join("\n"), id === undefined ? rows : rows[0]);
  return 0;
}

function show(desk: Desk, id: string, say: Say): number {
  const s = desk.store.session(id);
  if (!s || s.kind !== "research") throw new Error(`no research ${id}`);
  const note = desk.store.note(draftIdOf(s));
  if (!note) {
    const why = s.stopCode ? `: ${whyStopped(s.stopCode)}` : "";
    say(`${id} is ${s.state}${why}. There is no draft${ENDED.includes(s.state) ? "" : " yet"}.`, { id, state: s.state });
    return 1;
  }
  const { text } = desk.notebook.read(note.id);
  const words = desk.store.searched(id); // to their author only: they are in the private store and nowhere else (FR-057)
  const sent = words.length === 0 ? "" : `\nSearch words sent to ${desk.store.plan(s.planId!)?.web.searchHost ?? "the search source"}:\n${words.map((w) => `- ${w}`).join("\n")}\n`;
  say(`${text}\n${sent}${join(desk.notebook.folder(), desk.store.note(note.id)!.path)}\nAsk further: kiln research follow-up ${id} "…" --store <dir>\nShare it:    kiln note promote ${note.id} --to workshop --store <dir>`, { id, state: s.state, ...(s.stopCode ? { stopCode: s.stopCode } : {}), note: note.id, ...(words.length > 0 ? { searched: words } : {}), path: join(desk.notebook.folder(), note.path), text });
  return s.state === "complete" ? 0 : 1;
}

const further = (desk: Desk, a: BenchArgs, id: string, question: string, say: Say): Promise<number> =>
  withFactory(a, desk, async (c, about) => {
    const v = followUp(await depsFor(desk, about, askedBy(desk, id)), id, question, wishes(a));
    researchRequested(desk.workshopLog, v.session, desk.owner);
    if (v.confirmed) return start(desk, a, c, v.session.id, say);
    sayPlan(say, a, v.session.id, v, `This goes further than what you confirmed before.\n${toConfirm(a, v.session.id, v)}`);
    return 0;
  });
