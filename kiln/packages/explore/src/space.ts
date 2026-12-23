// r43 T022 (FR-001, FR-002, FR-005, FR-007, FR-043, data-model.md §1): an explore space is a folder with everything it needs, outside the repository it is about. `space.json` says what it is and how far it is: a space left half opened
// or half removed by a kill is undone or finished by the next command.
import { existsSync, realpathSync } from "node:fs";
import { chmod, cp, lstat, mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { answers } from "#durable/channel/client.ts";
import { appendEvent, readEvents } from "#durable/record/simple-log.ts";
import { defaultPidAlive, readLock } from "#durable/owner-lock.ts";
import { ExploreError, bringUp, gitFolder, lookAt, type Original } from "./clone.ts";

export interface SpaceFile {
  id: string;
  name: string;
  repository: string;
  firstCommit: string;
  /** The last one that was copied. */
  commit: string;
  openedBy: string;
  openedAt: string;
  exclude: string[];
  state: "opening" | "ready" | "removing";
  /** The process that is opening or removing it. */
  pid?: number;
  removedBy?: string;
  keepKnowledge?: string;
}
export interface Space extends SpaceFile { dir: string; config: string; store: string; code: string; knowledge: string }
/** Where spaces live, and the workshop's own folder, whose log says that a space was opened or removed. */
export interface Home { home: string; hostDir: string }
export const homeOf = (hostDir: string, home?: string): Home => ({ hostDir: resolve(hostDir), home: resolve(home ?? join(hostDir, "explore")) });

const NAME = /^[a-z0-9][a-z0-9._-]{0,60}$/;
const at = (h: Home, name: string, f: SpaceFile): Space => { const dir = join(h.home, name); return { ...f, dir, config: join(dir, "config"), store: join(dir, "store"), code: join(dir, "code"), knowledge: join(dir, "knowledge") }; };
/** Again when a folder is not empty after all: a `git` that a killed command had started may still be writing for a moment. */
const clear = (path: string): Promise<void> => rm(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
/** Written whole or not at all. */
async function save(dir: string, f: SpaceFile): Promise<void> {
  const { id, name, repository, firstCommit, commit, openedBy, openedAt, exclude, state, pid, removedBy, keepKnowledge } = f, partial = join(dir, ".space.json");
  await writeFile(partial, `${JSON.stringify({ id, name, repository, firstCommit, commit, openedBy, openedAt, exclude, state, pid, removedBy, keepKnowledge }, null, 2)}\n`, { mode: 0o600 });
  await rename(partial, join(dir, "space.json"));
}
async function load(dir: string): Promise<SpaceFile | null> {
  const text = await readFile(join(dir, "space.json"), "utf8").catch(() => null);
  if (text === null) return null;
  try {
    const f = JSON.parse(text) as SpaceFile;
    return typeof f.name === "string" && typeof f.repository === "string" && ["opening", "ready", "removing"].includes(f.state) ? f : null;
  } catch { return null; }
}
export const updateSpace = async (s: Space, change: Partial<SpaceFile>): Promise<Space> => { const next = { ...s, ...change }; await save(s.dir, next); return next; };

/** `path` with the links of its existing part resolved. */
function real(path: string): string {
  const rest: string[] = [];
  let p = resolve(path);
  while (!existsSync(p)) { rest.unshift(basename(p)); p = dirname(p); }
  return join(realpathSync(p), ...rest);
}
const inside = (path: string, folder: string): boolean => { const r = relative(folder, path); return r === "" || (r !== ".." && !r.startsWith(`..${sep}`) && !isAbsolute(r)); };

/** One event for one act, however often the act is tried again. */
function recordOnce(h: Home, s: SpaceFile, type: "explore.opened" | "explore.removed", by: string): void {
  const log = join(h.hostDir, "events.jsonl"), cause = `${type}:${s.id}`;
  if (readEvents(log).some((e) => e.cause === cause)) return;
  const data = { space: s.name, commit: s.commit, by: actorFor(by) };
  if (type === "explore.opened") appendEvent(log, { type: "explore.opened", subject: `space:${s.name}`, actor: actorFor(by), cause, data });
  else appendEvent(log, { type: "explore.removed", subject: `space:${s.name}`, actor: actorFor(by), cause, data });
}
const wasOpened = (h: Home, s: SpaceFile): boolean => readEvents(join(h.hostDir, "events.jsonl")).some((e) => e.cause === `explore.opened:${s.id}`);

/** Undoes or finishes what a killed command left. Work of a process that is alive is left alone. */
export async function recover(h: Home): Promise<{ undone: string[]; finished: string[] }> {
  const undone: string[] = [], finished: string[] = [];
  for (const entry of await readdir(h.home).catch(() => [] as string[])) {
    const dir = join(h.home, entry), f = await load(dir);
    if (entry.startsWith(".opening-")) {
      const pid = Number(entry.split("-")[1]);
      if (!defaultPidAlive(pid)) await clear(dir);
      continue;
    }
    if (!f || f.state === "ready" || (f.pid !== undefined && f.pid !== process.pid && defaultPidAlive(f.pid))) continue;
    if (f.pid === process.pid) continue; // this very process is doing it
    const s = at(h, entry, f);
    if (f.state === "removing") { await finishRemoving(h, s, f.removedBy ?? f.openedBy); finished.push(entry); }
    else if (wasOpened(h, f)) { await updateSpace(s, { state: "ready", pid: undefined }); finished.push(entry); }
    else { await clear(dir); undone.push(entry); }
  }
  return { undone, finished };
}

export async function listSpaces(h: Home): Promise<Space[]> {
  await recover(h);
  const out: Space[] = [];
  for (const entry of (await readdir(h.home).catch(() => [] as string[])).sort()) {
    if (entry.startsWith(".")) continue;
    const f = await load(join(h.home, entry));
    if (f) out.push(at(h, entry, f));
  }
  return out;
}
/** The named space, or the only one. */
export async function findSpace(h: Home, name?: string): Promise<Space> {
  const all = await listSpaces(h);
  if (all.length === 0) throw new ExploreError("there is no explore space yet. Open one: kiln explore open <repository>");
  const s = name === undefined ? (all.length === 1 ? all[0] : undefined) : all.find((x) => x.name === name);
  if (!s) throw new ExploreError(name === undefined ? `there are ${all.length} spaces, so name one: ${all.map((x) => x.name).join(", ")}` : `there is no space "${name}". There ${all.length === 1 ? "is" : "are"}: ${all.map((x) => x.name).join(", ")}`);
  if (s.state !== "ready") throw new ExploreError(`the space "${s.name}" is being ${s.state === "opening" ? "opened" : "removed"} by another command (process ${s.pid})`);
  return s;
}
export const isSpaceStore = (store: string): string | null => { const f = join(dirname(resolve(store)), "space.json"); return basename(resolve(store)) === "store" && existsSync(f) ? basename(dirname(resolve(store))) : null; };

const nameFrom = (path: string): string => basename(path).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[^a-z0-9]+/, "").slice(0, 50) || "code";

export interface OpenOptions {
  repository: string;
  name?: string;
  exclude?: string[];
  by: string;
  now?: () => number;
  /** Told before the copy is made, with what it will need. */
  before?: (o: Original, name: string) => void;
  /** Puts what a space needs into its folder: its configuration, its store and its first pages. */
  fill: (s: Space, o: Original) => Promise<void>;
}
export async function openSpace(h: Home, o: OpenOptions): Promise<Space> {
  const original = await lookAt(resolve(o.repository));
  original.path = real(original.path);
  const home = real(h.home);
  for (const folder of [original.path, real(await gitFolder(original.path))]) {
    if (inside(home, folder)) throw new ExploreError(`the space would be inside the repository (${home}), and KILN writes nothing there. Choose another place with --home <folder>`);
  }
  if (o.name !== undefined && !NAME.test(o.name)) throw new ExploreError(`"${o.name}" cannot be the name of a space: use small letters, digits, dots and dashes`);
  const exclude = [...new Set((o.exclude ?? []).map((x) => x.replace(/^\.\/|\/+$/g, "")).filter((x) => x !== ""))];
  const bad = exclude.find((x) => isAbsolute(x) || x.split("/").includes(".."));
  if (bad !== undefined) throw new ExploreError(`"${bad}" is not a folder in the repository. Name it from the repository's top folder, such as "docs/old"`);
  const all = await listSpaces(h);
  const same = all.find((s) => s.repository === original.path && s.firstCommit === original.firstCommit);
  if (same) throw new ExploreError(`this repository already has a space: "${same.name}". Read its current commit with: kiln explore scan ${same.name}`);
  if (o.name !== undefined && all.some((s) => s.name === o.name)) throw new ExploreError(`there is already a space named "${o.name}", for ${all.find((s) => s.name === o.name)!.repository}`);
  let name = o.name ?? nameFrom(original.path);
  for (let n = 2; all.some((s) => s.name === name); n++) name = `${nameFrom(original.path)}-${n}`;
  o.before?.(original, name);
  await mkdir(h.home, { recursive: true, mode: 0o700 });
  const first = join(h.home, `.opening-${process.pid}-${randomUUID().slice(0, 8)}`);
  const file: SpaceFile = { id: randomUUID(), name, repository: original.path, firstCommit: original.firstCommit, commit: original.commit, openedBy: o.by, openedAt: new Date((o.now ?? Date.now)()).toISOString(), exclude, state: "opening", pid: process.pid };
  await mkdir(first, { mode: 0o700 });
  await save(first, file);
  let s = at(h, name, file);
  try {
    if (existsSync(s.dir)) throw new ExploreError(`${s.dir} already exists and is not a space. Choose another name with --name`);
    await rename(first, s.dir); // fails when another command has just taken the name
  } catch (e) {
    await clear(first);
    throw e;
  }
  try {
    await chmod(s.dir, 0o700); // only its owner can read what is in it
    s = await updateSpace(s, { commit: await bringUp(original.path, s.code) });
    await o.fill(s, original);
    recordOnce(h, s, "explore.opened", o.by);
    return await updateSpace(s, { state: "ready", pid: undefined });
  } catch (e) {
    if (!wasOpened(h, s)) await clear(s.dir);
    throw e;
  }
}

/** What removing it deletes, for a person to read first. */
export async function contentsOf(s: Space): Promise<{ what: string; path: string; bytes: number }[]> {
  const size = async (path: string): Promise<number> => {
    const st = await lstat(path).catch(() => null);
    if (!st) return 0;
    if (!st.isDirectory()) return st.size;
    let sum = 0;
    for (const n of await readdir(path)) sum += await size(join(path, n));
    return sum;
  };
  return Promise.all(([["its copy of the code", s.code], ["its knowledge base", s.knowledge], ["its record", s.store], ["its settings", s.config]] as const).map(async ([what, path]) => ({ what, path, bytes: await size(path) })));
}
/** Throws when another command is working in it. */
export async function assertFree(s: Space): Promise<void> {
  const lock = readLock(s.store);
  if (lock && defaultPidAlive(lock.pid) && (await answers(lock.socket))) throw new ExploreError(`another command is working in "${s.name}" (process ${lock.pid}). Wait until it has finished, or stop it`);
}
export async function removeSpace(h: Home, s: Space, o: { by: string; keepKnowledge?: string }): Promise<void> {
  await assertFree(s);
  const keep = o.keepKnowledge === undefined ? undefined : real(o.keepKnowledge);
  if (keep !== undefined && inside(keep, real(s.dir))) throw new ExploreError(`${keep} is in the space that is being removed. Choose another folder`);
  if (keep !== undefined && existsSync(keep)) throw new ExploreError(`${keep} already exists. Name a folder that does not, so that nothing is overwritten`);
  const now = await updateSpace(s, { state: "removing", pid: process.pid, removedBy: o.by, ...(keep === undefined ? {} : { keepKnowledge: keep }) });
  await finishRemoving(h, now, o.by);
}
async function finishRemoving(h: Home, s: Space, by: string): Promise<void> {
  if (s.keepKnowledge !== undefined && existsSync(s.knowledge) && !existsSync(s.keepKnowledge)) {
    const partial = `${s.keepKnowledge}.partial`;
    await clear(partial);
    await mkdir(dirname(partial), { recursive: true });
    await cp(s.knowledge, partial, { recursive: true, verbatimSymlinks: true });
    await rename(partial, s.keepKnowledge);
  }
  for (const n of await readdir(s.dir)) if (n !== "space.json") await clear(join(s.dir, n));
  recordOnce(h, s, "explore.removed", by);
  await clear(s.dir); // last: until now `space.json` said what was going on
}
