// r63 T011 (FR-001, FR-002, research R2, R4, R11): how a feature that KILN builds itself begins, and what is missing before it can. What is missing is said at the Roadmap gate, before the approval, and refuses it:
// a feature that stops at its first step because a key is not set would cost the person a decision for nothing.
import { listsOf, readAllowed, suggest, writeAllowed } from "./allowed-commands.ts";
import { ticked } from "#contracts/documents/tasks.ts";
import type { AllowedCommands } from "#durable/types.ts";
import { matches, parsePattern } from "#contracts/glob.ts";
import { isUtf8 } from "node:buffer";
import { createHash } from "node:crypto";
import { lstat, mkdir, open, readdir, readFile, realpath, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join, sep } from "node:path";
import { means, prove, runContained, type Proof } from "#bench/spike/contained.ts";
import { CLARIFIER, rolesNeeded, stepsAt } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";
import type { Factory } from "#durable/factory.ts";
import type { ClarifierLook, FeatureBinding, FeatureCopy, FeatureStart, FeatureWorkApi, OldTest } from "#durable/types.ts";
import { isTest } from "./code-view.ts";
import { modelLocalityOf, type ProviderLocality } from "#record/config/locality.ts";
import type { ModelEntry, ParsedConfig } from "#record/config/read.ts";
import { othersOn } from "#server/board-port.ts";
import { togetherIn } from "./pair-trial.ts";
import * as copiesPort from "#server/copies-port.ts";
import { KINDS, list, named, rulesOf } from "./policy-words.ts";
import { privateIn } from "./private-search.ts";
import { rulesIn } from "./review-port.ts";
import { installedIn, prepare } from "./spec-kit.ts";
import { knownFor } from "./known-pages.ts";
import type { Base } from "#knowledge/find.ts";
import { hasInterface } from "#server/setup/artifacts.ts";
import { listInstalledModels } from "#server/setup/models.ts";

export interface FeatureStartOptions {
  /** The product's code, and the folder in which the copies are. */
  repo: string; copies: string;
  factory: string;
  /** The settings as they are now, each time anew. */
  config(): ParsedConfig;
  env?: Record<string, string | undefined>;
  /** The models that Ollama has. For tests. */
  installed?(): string[];
  /** Whether commands can be shut in here. For tests. */
  proof?(): Promise<Proof>;
  /** The folder of this machine with what people allowed. */
  allowed?: string;
  /** r70: the knowledge bases that whoever gathers what is known is given pages of. Absent: none. */
  bases?: readonly Base[];
  /** r66: the board of this machine, and the store of this factory there. Absent: it knows of no other features. */
  board?: { hostDir: string; store: string };
}
export interface RoleLook { role: string; name: string; model: string | null; where: ProviderLocality | null }
export interface StartLook extends FeatureStart { who: RoleLook[]; /** Kinds of text that may go to models elsewhere, in words. */ leaves: string[]; main: { name: string; commit: string } | null; specKit: string | null }

/** The tier of a role as `tiers.yaml` and the factory's own settings say it. The three kinds of the workers' own rule stand on the strongest when nobody named one. */
function modelOf(c: ParsedConfig, factory: string, role: string): ModelEntry | null {
  const kind = String(c.roles.get(role)?.kind ?? ""), own = c.factories.get(factory)?.tierOverrides, mine = typeof own === "object" && own !== null ? (own as Record<string, unknown>)[role] : undefined;
  const tier = (kind === "judge" ? undefined : mine) ?? c.tiers[role] ?? (["planner", "keeper", "researcher"].includes(kind) ? "strongest" : undefined);
  return tier === undefined ? null : [...c.models.values()].find((m) => m.tier === tier) ?? null;
}
const KEYS: Record<string, string> = { openrouter: "OPENROUTER_API_KEY", anthropic: "ANTHROPIC_API_KEY" };
/** The name of the variable that has the key, and never the key. */
const keyOf = (credentials: unknown, type: unknown): string | null => { const m = /^(?:env:([A-Za-z_][A-Za-z0-9_]*)|\$\{([A-Za-z_][A-Za-z0-9_]*)\}|([A-Z_][A-Z0-9_]*))$/.exec(String(credentials ?? "")); return m?.[1] ?? m?.[2] ?? m?.[3] ?? KEYS[String(type)] ?? null; };
/** r32 (FR-015): the hosts elsewhere that are paid for what the agents of this factory do, by the providers that serve them first. A model in the person's own network costs nothing there. */
export function hostsOf(c: ParsedConfig, factory: string, flow: FlowDefinition): { name: string; type: string; key: string | undefined }[] {
  const out = new Map<string, { name: string; type: string; key: string | undefined }>();
  for (const role of rolesNeeded(flow)) {
    const m = modelOf(c, factory, role); if (!m || modelLocalityOf(c, m) !== "remote") continue;
    const at = String(Array.isArray(m.providers) ? (m.providers[0] as { name?: unknown } | undefined)?.name : m.provider), p = c.providers.get(at), type = String(p?.type ?? at); out.set(at, { name: type === "openrouter" ? "OpenRouter" : type === "anthropic" ? "Anthropic" : at, type, key: keyOf(p?.credentials, p?.type) ?? undefined });
  }
  return [...out.values()];
}
/** The kinds of text that this role may not send there. A step can hold any of them, so each has to be allowed. */
function shut(c: ParsedConfig, factory: string, role: string, where: "private" | "remote"): string[] {
  const f = c.factories.get(factory); if ((f?.profile ?? "local-only") === "local-only") return Object.keys(KINDS);
  const speaksOf = (r: Record<string, unknown>): boolean => r.roles === undefined || (Array.isArray(r.roles) ? r.roles.includes(role) : r.allow !== true);
  return Object.keys(KINDS).filter((k) => rulesOf(f).find((r) => speaksOf(r) && r.category === k && (r.locality === where || r.locality === "any"))?.allow !== true);
}

/** Why this role cannot work with this model now, in words. Null: it can. */
function whyNot(o: FeatureStartOptions, c: ParsedConfig, role: string, m: ModelEntry): string | null {
  const where = modelLocalityOf(c, m) ?? null, id = String(m.id), env = o.env ?? process.env; if (!where) return `it is not known where the model ${id} runs`;
  if (where === "local") { const have = (o.installed ?? listInstalledModels)(); return have.includes(id) || have.includes(`${id}:latest`) ? null : `the model ${id} is not installed on this machine`; }
  const first = Array.isArray(m.providers) ? (m.providers[0] as { name?: unknown } | undefined)?.name : m.provider, p = c.providers.get(String(first)), key = keyOf(p?.credentials, p?.type);
  if (key && !env[key]) return `the key for ${String(first)} is not set (${key})`; if (where === "remote" && p?.type === "openrouter" && (typeof m.cost !== "object" || m.cost === null)) return `the model ${id} has no price in models.yaml, so its cost cannot be kept under the limit`;
  const no = shut(c, o.factory, role, where); return no.length > 0 ? `the settings do not let ${list(no.map((x) => KINDS[x]!))} go to the model ${id}` : null;
}

let shutIn: Promise<Proof> | undefined;
/** Tried once in a process. What failed is tried again. */
function proven(): Promise<Proof> { const p = (shutIn ??= prove()); void p.then((x) => { if (!x.contained && shutIn === p) shutIn = undefined; }); return p; }

export async function lookAtStart(o: FeatureStartOptions): Promise<StartLook> {
  const missing: string[] = [], roles: Record<string, FeatureBinding> = {}, who: RoleLook[] = [], leaves = new Set<string>(); let main: StartLook["main"] = null, specKit: string | null = null;
  try { main = await copiesPort.mainOf(o.repo, { ask: false }); } catch (e) { missing.push(e instanceof copiesPort.CopyError ? e.message : "this project cannot be read"); }
  const kit = await installedIn(o.repo).catch(() => null); specKit = kit?.version ?? null;
  if (!kit) missing.push("Spec Kit's files in this project cannot be read"); else if (kit.missing.length > 0) missing.push(...kit.missing);
  else if (main) {
    // the copy is made from the main branch: what is only in the person's own folder is not in it
    const need = [".specify/scripts/bash/setup-plan.sh", ".specify/scripts/bash/setup-tasks.sh", ".specify/templates/spec-template.md", ...Object.entries(kit.commands).flatMap(([c, p]) => (c === "clarify" ? [] : [p]))];
    const there = new Set((await copiesPort.gitIn(o.repo, ["ls-tree", "-r", "--name-only", "-z", main.commit, "--", ...need]).catch(() => "")).split("\0"));
    if (need.some((p) => !there.has(p))) missing.push(`Spec Kit is set up in this project, and not yet committed on ${main.name}`);
  }
  let c: ParsedConfig | null = null; try { c = o.config(); } catch { missing.push("the settings of this factory cannot be read"); }
  if (c) {
    const env = o.env ?? process.env, without: string[] = [], unpriced = new Set<string>(), keys = new Map<string, string>(), closed = new Map<string, string[]>(), here = new Set<string>();
    for (const role of rolesNeeded(v2)) {
      const file = c.roles.get(role), m = file ? modelOf(c, o.factory, role) : null, where = m ? modelLocalityOf(c, m) ?? null : null;
      who.push({ role, name: named(role), model: m ? String(m.id) : null, where });
      if (!file || !m || !where) { without.push(named(role)); continue; }
      roles[role] = { model: String(m.id), ...(typeof file.version === "number" ? { roleVersion: file.version } : {}) };
      if (where === "local") { here.add(String(m.id)); continue; }
      const first = Array.isArray(m.providers) ? (m.providers[0] as { name?: unknown } | undefined)?.name : m.provider, p = c.providers.get(String(first)), key = keyOf(p?.credentials, p?.type);
      if (where === "remote" && p?.type === "openrouter" && (typeof m.cost !== "object" || m.cost === null)) unpriced.add(String(m.id));
      if (key && !env[key]) keys.set(key, String(first));
      const no = shut(c, o.factory, role, where); if (no.length > 0) { const k = `${list(no.map((x) => KINDS[x]!))}|${where}`; closed.set(k, [...(closed.get(k) ?? []), named(role)]); }
      for (const k of Object.keys(KINDS)) if (!no.includes(k)) leaves.add(KINDS[k]!);
    }
    if (without.length > 0) missing.push(`no model is set for: ${list(without)}`);
    for (const id of unpriced) missing.push(`the model ${id} has no price in models.yaml, so its cost cannot be kept under the limit`);
    for (const [k, provider] of keys) missing.push(`the key for ${provider} is not set (${k})`);
    for (const [k, names] of closed) { const [what, where] = k.split("|"); missing.push(`the settings do not let ${what} go to a model ${where === "private" ? "on your own network" : "elsewhere"}, which is where these work: ${list(names)}`); }
    if (here.size > 0) { const have = new Set((o.installed ?? listInstalledModels)()); for (const id of here) if (!have.has(id) && !have.has(`${id}:latest`)) missing.push(`the model ${id} is not installed on this machine`); }
  }
  const proof = await (o.proof ?? proven)().catch((e: Error): Proof => ({ contained: false, got: [e.message] }));
  if (!proof.contained) missing.push(`KILN cannot shut in the commands of a feature on this machine: ${proof.got.join("; ").slice(0, 200)}`);
  return { roles, missing, who, leaves: [...leaves], main: main && { name: main.name, commit: main.commit }, specKit, pages: hasInterface(o.repo) };
}

/** A file of the copy, never through a link and never from outside. Null: it is not there. */
async function insideOf(place: string, path: string): Promise<string | null> {
  const at = join(place, path), there = await lstat(at).catch(() => null); if (!there?.isFile()) return null;
  const real = await realpath(at); if (!real.startsWith((await realpath(place)) + sep)) return null;
  return real;
}
const digestIn = async (place: string, path: string): Promise<string | null> => { const real = await insideOf(place, path); return real === null ? null : createHash("sha256").update(await readFile(real)).digest("hex"); };
/** All files of the copy as Git names them, also new ones, and how to read one. */
async function project(place: string): Promise<{ paths: string[]; read(path: string): Promise<Buffer | null> }> {
  const paths = (await copiesPort.gitIn(place, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"])).split("\0").filter(Boolean); return { paths, read: async (path) => { const at = await insideOf(place, path); return at === null ? null : readFile(at); } };
}
/** The names of the variables that have KILN's own keys. */
function ownKeys(o: FeatureStartOptions): Set<string> { const out = new Set<string>([...Object.values(KEYS), "PARALLEL_API_KEY"]); try { for (const p of o.config().providers.values()) { const k = keyOf(p.credentials, p.type); if (k) out.add(k); } } catch { /* the known ones */ } return out; }
/** r63, after the paid walk: the documents that a writer may bring up to date. Not the feature's own (`specs/`), no knowledge base, nothing of KILN's, and nothing that tells an agent what to do: a model must not write its own instructions. */
const NOT_A_PAPER = /(?:^|\/)(?:\.[^/]*|node_modules|kiln\.(?:config|host)|agents|skills|prompts)\/|(?:^|\/)(?:\.[^/]*|claude(?:\.local)?\.md|agents(?:\.override)?\.md|gemini\.md|skill\.md)$|^(?:specs|knowledge)\/|[*?\\\0]/i, LARGEST_PAPER = 400_000;
export async function papersOf(place: string): Promise<{ path: string; was?: string }[]> {
  const all = (await copiesPort.gitIn(place, ["ls-files", "-s", "-z"])).split("\0").filter(Boolean).flatMap((l) => { const [head, path] = [l.slice(0, l.indexOf("\t")), l.slice(l.indexOf("\t") + 1)]; return [{ path, plain: /^100/.test(head) && / 0$/.test(head) }]; }), names = new Set(all.map((x) => x.path));
  const vaults = [...names].filter((p) => /(?:^|\/)index\.md$/.test(p)).map((p) => p.slice(0, -"index.md".length)).filter((d) => d !== "" && all.some((x) => x.path.startsWith(`${d}raw/`)));
  const changed = new Set((await copiesPort.changedIn(place)).filter((x) => !x.isNew).map((x) => x.path)), out: { path: string; was?: string }[] = [];
  for (const { path } of all.filter((x) => x.plain && /\.(?:md|markdown)$/i.test(x.path) && !NOT_A_PAPER.test(x.path) && !vaults.some((d) => x.path.startsWith(d)))) {
    const at = await insideOf(place, path); if (at === null) continue; const b = await readFile(at); if (b.length > LARGEST_PAPER || !isUtf8(b)) continue; // it is written again from what the gate shows, so that has to be all of it
    out.push({ path, ...(changed.has(path) ? { was: await copiesPort.gitIn(place, ["show", `HEAD:${path}`]) } : {}) });
  }
  return out;
}
/** After the paid walk: a judge has to see what became of the tests that were there before, and it can only read them as they are now. Whole lines only, and never more than a judge can read beside its other work. */
const MOST_OLD_TEST = 12_000, MOST_OLD_TESTS = 40_000;
export async function oldTestsOf(copy: Pick<FeatureCopy, "place" | "base" | "documents">): Promise<OldTest[]> {
  const from = (await copiesPort.mainIn(copy)) ?? copy.base, diff = (...a: string[]): Promise<string> => copiesPort.gitIn(copy.place, ["diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--no-color", "--ignore-submodules=all", ...a]);
  const named = (await diff("--name-status", "--diff-filter=MDT", "-z", from, "HEAD")).split("\0").filter(Boolean), out: OldTest[] = []; let room = MOST_OLD_TESTS;
  for (let i = 0; i + 1 < named.length; i += 2) {
    const path = named[i + 1]!; if (!isTest(path) || /\.(?:md|markdown)$/i.test(path) || path.startsWith(`${copy.documents}/`)) continue; const gone = named[i] === "D" ? { gone: true as const } : {};
    const all = await diff("--unified=3", from, "HEAD", "--", `:(literal)${path}`), at = all.search(/^@@ /m); if (at < 0) { out.push({ path, ...gone, lines: null }); continue; }
    const most = Math.min(MOST_OLD_TEST, room), whole = all.slice(at).trimEnd(), lines = whole.length <= most ? whole : whole.slice(0, Math.max(0, whole.lastIndexOf("\n", most))); room -= lines.length;
    out.push({ path, ...gone, lines: lines === "" ? null : lines, ...(lines.length < whole.length ? { cut: true as const } : {}) });
  }
  return out;
}
/** The end of what a command said, as a page and a worker read it. */
const MOST_SAID = 40_000;
/** More than a person can read at a gate, and than the check lets through. */
const MOST_READ = 2_000_000;
/** Where Spec Kit notes which feature it works on. KILN writes it for each command itself: it belongs to no task, and nobody is told of it. */
const KIT_NOTE = ".specify/feature.json";
/** Is this file one of these, and none of the documents that were approved? Null: every file but those. */
function isOf(copy: FeatureCopy, files: readonly string[] | null): (path: string) => boolean { const may = files?.map((f) => parsePattern(f.includes("/") ? f : `/${f}`)), docs = `${copy.documents}/`; return (p) => p !== KIT_NOTE && !p.startsWith(docs) && (may === undefined || may.some((x) => matches(x, p))); }
export function makeFeatureWork(o: FeatureStartOptions): FeatureWorkApi & { look(): Promise<StartLook> } {
  const work: ReturnType<typeof makeFeatureWork> = {
    look: () => lookAtStart(o),
    start: () => lookAtStart(o),
    read: async (copy, paths) => (await Promise.all([...new Set(paths)].map(async (path) => { const at = await insideOf(copy.place, path); if (at === null) return null; const f = await open(at, "r"); try { const b = Buffer.alloc(MOST_READ), { bytesRead } = await f.read(b, 0, MOST_READ, 0), text = b.subarray(0, bytesRead).toString("utf8"); return { path, digest: createHash("sha256").update(b.subarray(0, bytesRead)).digest("hex"), text }; } finally { await f.close(); } }))).filter((x) => x !== null),
    papers: (copy) => papersOf(copy.place),
    rules: (copy) => rulesIn(copy.place),
    known: async (feature, words, model) => { const c = o.config(), m = c.models.get(model); return knownFor(o.bases ?? [], { feature, words, elsewhere: !m || modelLocalityOf(c, m) !== "local" }).catch(() => []); },
    list: async (copy, folder) => { const at = join(copy.place, folder), there = await lstat(at).catch(() => null); if (!there?.isDirectory() || !(await realpath(at)).startsWith((await realpath(copy.place)) + sep)) return []; return (await readdir(at)).sort().slice(0, 1000); },
    begin: async (feature, title): Promise<FeatureCopy> => copiesPort.makeCopy(o.repo, join(o.copies, feature), { feature, title }),
    commit: async (copy, c) => { const r = await copiesPort.commitStep(copy, { paths: [copy.documents, ...(c.besides ?? [])], without: (c.without ?? []).map((x) => `${copy.documents}/${x}`), subject: `${c.gate} approved: ${c.title}`, feature: c.feature, step: c.step }); return { commit: r.commit, made: r.made, files: r.files.slice(0, 200) }; },
    write: async (copy, files) => {
      for (const f of files) {
        const at = join(copy.place, f.path), up = dirname(at); if (!(await lstat(up).catch(() => null)) && (await realpath(dirname(up)).catch(() => "")).startsWith((await realpath(copy.place)) + sep)) await mkdir(up); // somebody took the folder away
        const folder = await realpath(up); if (!(folder + sep).startsWith((await realpath(copy.place)) + sep)) throw new Error("a document of this feature leads out of its copy");
        const to = join(folder, basename(at)), there = await lstat(to).catch(() => null); if (there?.isFile() && (await readFile(to, "utf8")) === f.text) continue;
        const part = `${to}.kiln-new`; await rm(part, { force: true }); await writeFile(part, f.text, { flag: "wx" }); await rename(part, to); // never half a document, and in place of a link, not through it
      }
    },
    commands: async (copy) => { const allowed = await readAllowed(o.allowed!, o.factory), f = await project(copy.place), { lists, ...a } = allowed ?? { lists: null }; return { allowed: allowed && (a as AllowedCommands), suggested: await suggest(f.paths, f.read), packagesChanged: allowed !== null && allowed.packages !== null && lists !== (await listsOf(f.paths, f.read)) }; },
    allow: async (copy, set, by) => {
      const own = ownKeys(o), bad = (set.variables ?? []).find((v) => own.has(v)); if (bad) throw new Error(`${bad} is a key of KILN's. No command gets it`);
      if (set.local !== undefined && means() === "bwrap") throw new Error("on this system KILN cannot open programs of this machine to a contained command");
      const f = await project(copy.place); await writeAllowed(o.allowed!, o.factory, set, { by, at: Date.now(), lists: set.packages ? await listsOf(f.paths, f.read) : null });
    },
    run: async (copy, { kind, text, signal, said: hear }) => {
      const a = await readAllowed(o.allowed!, o.factory); if (!a || (kind === "packages" ? a.packages !== text : !a.commands.includes(text))) throw new Error("this command is not allowed");
      if (kind === "packages") { const f = await project(copy.place); if (a.lists !== (await listsOf(f.paths, f.read))) throw new Error("the list of packages has changed, so the command that fetches them needs a new yes"); }
      const proof = await (o.proof ?? proven)(); if (!proof.contained) throw new Error(`KILN cannot shut in commands on this machine: ${proof.got.join("; ").slice(0, 200)}`);
      const own = ownKeys(o), commit = (await copiesPort.gitIn(copy.place, ["rev-parse", "HEAD"])).trim(), r = await runContained(text, { copy: copy.place, own: copiesPort.ownFolderOf(copy.place), ms: a.minutes * 60_000, variables: a.variables.filter((v) => !own.has(v)), ...(a.local !== undefined && kind !== "packages" ? { local: a.local } : {}), ...(kind === "packages" ? { network: true } : {}), ...(signal ? { signal } : {}), ...(hear ? { onSaid: hear } : {}) });
      const said = r.output.length > MOST_SAID ? r.output.slice(-MOST_SAID) : r.output; return { kind, text, commit, exit: r.exit, ms: r.ms, ...(r.ended ? { ended: r.ended } : {}), output: said, cut: r.cut || said !== r.output, ...(r.refused ? { refused: true as const } : {}) };
    },
    commitTask: async (copy, c) => { const { files, ticks, ...rest } = c, list = `${copy.documents}/tasks.md`; const r = await copiesPort.commitTask(copy, rest, isOf(copy, files), async () => { const [f] = await work.read(copy, [list]), now = f && Buffer.byteLength(f.text) < MOST_READ ? ticked(f.text, ticks ?? []) : undefined; if (now === undefined || now === f!.text) return []; await work.write!(copy, [{ path: list, text: now }]); return (await copiesPort.changedIn(copy.place)).some((x) => x.path === list) ? [list] : []; }); return { ...r, files: r.files.filter((p) => p !== list), putBack: r.putBack.filter((p) => p !== KIT_NOTE) }; },
    taskCommits: (copy, steps) => copiesPort.commitsOf(copy, steps),
    since: async (copy, was, exactly) => { const from = was === null || exactly ? was : ((await copiesPort.mainIn(copy)) ?? was); return { head: (await copiesPort.gitIn(copy.place, ["rev-parse", "HEAD"])).trim(), files: from === null ? [] : (await copiesPort.gitIn(copy.place, ["diff", "--name-only", "--no-renames", "--ignore-submodules=all", "-z", from, "HEAD"])).split("\0").filter(Boolean) }; },
    oldTests: (copy) => oldTestsOf(copy),
    loose: async (copy) => (await copiesPort.changedIn(copy.place)).map((x) => x.path),
    keepOnly: async (copy, files) => { const mine = isOf(copy, files), other = (await copiesPort.changedIn(copy.place)).map((x) => x.path).filter((p) => !mine(p)); if (other.length === 0) return []; await copiesPort.putBack(copy.place, other); const left = new Set((await copiesPort.changedIn(copy.place)).map((x) => x.path)); return other.filter((p) => p !== KIT_NOTE && !left.has(p)); },
    putBack: (copy, paths) => copiesPort.putBack(copy.place, paths),
    setAside: (copy, x) => copiesPort.setAside(copy, { ...x, feature: basename(copy.place) }),
    ...(o.board ? { others: othersOn({ ...o.board, factory: o.factory, repo: o.repo }), together: togetherIn({ hostDir: o.board.hostDir, factory: o.factory, allowed: o.allowed!, project, proof: o.proof ?? proven, keys: () => ownKeys(o) }) } : {}),
    host: {
      place: (copy) => copiesPort.hostOf(copy.place), sends: (copy) => copiesPort.toSend(copy), search: (copy, x) => privateIn(copy.place, x), push: (copy, commit) => copiesPort.pushBranch(copy, commit), open: (copy, x) => copiesPort.openRequest(copy, x), state: (copy, n) => copiesPort.stateOf(copy, n), theirs: (copy) => copiesPort.theirsOf(copy),
      take: (copy, feature) => copiesPort.takeTheirs(copy, feature), merge: (copy, x) => copiesPort.mergeThere(copy, x), mergeHere: (copy, x) => copiesPort.mergeHere(copy, x), close: (copy, n) => copiesPort.closeThere(copy, n), again: (copy, url) => copiesPort.checkAgain(copy, url), output: (copy, url) => copiesPort.outputOf(copy, url),
      main: (copy, x) => copiesPort.mainNow(copy, x), inMain: (copy, commit) => copiesPort.inMain(copy, commit), conflicts: (copy) => copiesPort.openConflicts(copy.place),
      // Spec Kit's own note may lie changed in the copy, and main may bring another one
      bring: async (copy, x) => { await copiesPort.putBack(copy.place, [KIT_NOTE]); return copiesPort.bringMain(copy, x); },
    },
    modelsFor: async (role) => { const c = o.config(), now = modelOf(c, o.factory, role)?.id; return [...c.models.values()].flatMap((m) => (m.id === now || typeof m.tier !== "string" || whyNot(o, c, role, m) !== null ? [] : [{ id: String(m.id), tier: m.tier, where: modelLocalityOf(c, m)! }])); },
    clarifier: async (copy, wrote) => {
      const c = o.config(), file = c.roles.get(CLARIFIER), mine = file ? modelOf(c, o.factory, CLARIFIER) : null; if (!file || !mine) return { missing: `this project has no agent file for the questions, or no model for it (kiln.config/agents/${CLARIFIER}.md and tiers.yaml)` };
      if (!(await installedIn(copy.place).catch(() => null))?.commands.clarify) return { missing: "Spec Kit's command clarify is not in this project" };
      const of = (m: ModelEntry, same: boolean): ClarifierLook => ({ model: String(m.id), ...(typeof file.version === "number" ? { roleVersion: file.version } : {}), where: modelLocalityOf(c, m)!, same });
      const not = whyNot(o, c, CLARIFIER, mine); if (mine.id !== wrote) return not === null ? of(mine, false) : { missing: not };
      // whoever wrote it overlooks the same things again: another one asks, if the settings allow one
      const other = ["strongest", "standard", "cheap"].flatMap((tier) => [...c.models.values()].filter((m) => m.tier === tier)).find((m) => m.id !== wrote && whyNot(o, c, CLARIFIER, m) === null);
      return other ? of(other, false) : not === null ? of(mine, true) : { missing: not };
    },
    prepare: async (copy, { documents, command, words }) => {
      const made = command ? await prepare(copy.place, command, { documents: copy.documents, branch: copy.branch, words }, { own: copiesPort.ownFolderOf(copy.place) }) : undefined;
      const found = await Promise.all(documents.map(async (path) => ({ path, digest: await digestIn(copy.place, path) })));
      return {
        documents: found.filter((d): d is { path: string; digest: string } => d.digest !== null),
        ...(made ? { command: { text: made.text, source: made.source, digest: made.digest, writes: made.writes.map((w) => (w.endsWith("/") ? `${w}**` : w)), hooks: made.hooks && made.hooks.map((h) => `${h.when}: ${h.command}`) } } : {}),
      };
    },
  };
  return work;
}
/** How many gates a feature passes, for the page. */
export const gatesAhead = (): { key: string; name: string; steps: string[] }[] => v2.gates.map((g) => ({ key: g.key, name: g.name, steps: (stepsAt(v2, g.key) ?? []).map((s) => s.does) }));

/** While no feature of KILN's own is under way, a Roadmap gate waits. This is for a factory whose last one was decided before KILN built features, and ended with nothing after it. True: it was opened. */
export async function ensureRoadmapGate(f: Pick<Factory, "tasks" | "walks">, factory: string): Promise<boolean> {
  const all = await f.tasks.list(), gates = all.filter((t) => t.kind === "kiln.roadmap");
  if (gates.length === 0 || gates.some((t) => t.status !== "terminal")) return false; // without a first roadmap there is nothing to decide: `kiln roadmap draft` opens the first gate
  if (all.some((t) => t.kind === "kiln.row" && t.status !== "terminal")) return false; // the feature that runs opens it when it ends
  const r = await f.tasks.create(`roadmap-gate-again:${factory}:${Math.max(...gates.map((t) => Number(t.id)))}`, "kiln.roadmap", { factory }, { kind: "factory" });
  return r.status === "created";
}
