// r43 T028 (FR-005, FR-006, research.md R7): the command that needs a space opens its store and serves it for as long as it runs. A second command finds it through the channel and asks it to do the work, so there is never a second
// writer. When the first one ends, the second takes over. Nothing stays in the background unless a person asks for that.
import { randomUUID } from "node:crypto";
import { actorFor } from "#contracts/events/grammar.ts";
import { answers, connect } from "#durable/channel/client.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { appendEvent } from "#durable/record/append.ts";
import { showRecord, withReader } from "#durable/record/tools.ts";
import { ChannelError, StoreOwned, type BaselineDocData, type JSON as Json, type TaskSummary } from "#durable/types.ts";
import { buildProfile, recordCorrection, type CodebaseProfile } from "#scan/profile.ts";
import { renderProfilePage, estimateMs } from "#scan/profile-page.ts";
import { readRawScanFact, writeScanPage } from "#scan/pages.ts";
import { withSource } from "#scan/source.ts";
import type { StructureResult } from "#scan/structure.ts";
import { ALL_SCAN_PASS_NAMES, scanKind, type ScanResult } from "#scan/task.ts";
import { createBench } from "#bench/session-task.ts";
import { BenchStore } from "#bench/store.ts";
import { asIsHandler } from "./as-is/inferred.ts";
import { exploreHandler } from "./ask.ts";
import { EXPLORER } from "./ask.ts";
import { materialOf } from "./sources.ts";
import { ExploreError, bringUp, lookAt } from "./clone.ts";
import { correct, keep } from "./keep.ts";
import { forSpace, type SpaceModel } from "./model.ts";
import { findSpace, updateSpace, type Home, type Space } from "./space.ts";

export interface SpaceDoc { name?: string; commit?: string; scanTask?: number; model?: string; locality?: string }

export type SpaceCommand =
  | { do: "scan"; key: string; noModel?: boolean }
  | { do: "model"; key: string; id: string; locality: "local" | "private" | "remote" }
  | { do: "ask" | "stop"; /** The private store knows what it is about. */ session: string }
  | { do: "keep"; question: string; as?: string }
  | { do: "correct"; page: string; replaces: string; text: string }
  | { do: "baseline"; key: string; commit: string; tests: NonNullable<BaselineDocData["tests"]> };
export interface ScanStarted { task: number; commit: string; already: boolean; upToDate?: boolean }

export interface Session {
  space: Space;
  /** Does it here, or in the process that has the space open. */
  run(command: SpaceCommand): Promise<Json>;
  /** The model in use, when this process has the space open with one. */
  model?: string;
  /** The factory core, when this process has the space open. */
  factory?: Factory;
}
export interface ServeOptions {
  by: string;
  /** Asked only when this process has to do the work itself. */
  model?: (s: Space) => Promise<SpaceModel | undefined>;
  hostDir?: string;
  /** Why no more may be spent, when a budget is used up. */
  budgetReached?: () => string | null;
  /** For what is said to a person. */
  modelId?: string;
}

const corrections = async (store: string): Promise<{ field: string; value: string; by: string }[]> =>
  (await showRecord(store)).filter((e) => e.type === "codebase.profile-corrected").map((e) => e.data as { field: string; value: string; by: string });

/** The profile of the commit that was copied, as a page and as an event. */
export async function writeProfile(s: Space, factory: Factory, o: { commit: string; uncommitted: { changed: number; untracked: number }; by: string; key: string }): Promise<{ profile: CodebaseProfile; estimate: { files: number; ms: number } }> {
  const source = { commit: o.commit, exclude: s.exclude, uncommitted: o.uncommitted };
  let profile = await buildProfile(s.code, source);
  for (const c of await corrections(s.store)) profile = recordCorrection(profile, c.field, c.value, c.by);
  const files = await withSource(s.code, source, async (x) => x.files.length), ms = estimateMs(files);
  await writeScanPage(s.knowledge, { relativePath: "pages/codebase/profile.md", citedCommit: o.commit, label: "measured", body: renderProfilePage(profile) });
  const done = await factory.commands.run(`${o.key}:profile`, "codebase.profile", {}, async (tx) => {
    const by = actorFor(o.by), cause = `${o.key}:profile`;
    await appendEvent(tx, { type: "codebase.profiled", subject: "codebase", at: Date.now(), actor: by, cause, data: { categories: ["shape", "build-and-test", "conventions", "guidance", "history", "risk"] } });
    await appendEvent(tx, { type: "scan.estimated", subject: "scan", at: Date.now(), actor: "system", cause, data: { scope: "whole-repository", passes: [...ALL_SCAN_PASS_NAMES], estimateMs: ms } });
    return { ok: true };
  });
  if (done.status === "refused") throw new ExploreError(`the profile could not be recorded: ${done.reason}`);
  return { profile, estimate: { files, ms } };
}

/** Whether the last finished scan already says everything that a new one would. */
async function nothingNew(s: Space, commit: string, withModel: boolean): Promise<TaskSummary | undefined> {
  const scans = await withReader(s.store, (r) => r.tasks({ kind: "kiln.scan" }));
  const last = scans.filter((t) => t.outcome?.status === "completed").at(-1);
  if (!last || (last.input as { commit?: string }).commit !== commit) return undefined;
  const structure = await readRawScanFact(s.knowledge, commit, "structure");
  const modules = structure === undefined ? Infinity : (JSON.parse(structure) as StructureResult).modules.length;
  const written = ((last.outcome as { result: unknown }).result as ScanResult).modulesWritten;
  return !withModel || written >= modules ? (last as unknown as TaskSummary) : undefined;
}

function commandsOf(space: () => Space, setSpace: (s: Space) => void, factory: () => Factory, model: SpaceModel | undefined, hostDir: string | undefined): (c: SpaceCommand, by: string) => Promise<Json> {
  const must = <T extends { status: string }>(r: T): Exclude<T, { status: "refused" }> => {
    if (r.status === "refused") throw new ExploreError(`it was refused: ${(r as unknown as { detail?: string; reason: string }).detail ?? (r as unknown as { reason: string }).reason}`);
    return r as Exclude<T, { status: "refused" }>;
  };
  return async (c, by) => {
    const s = space(), f = factory(), actor = actorFor(by);
    if (c.do === "scan") {
      const live = (await f.tasks.list()).find((t) => t.kind === "kiln.scan" && t.status !== "terminal");
      if (live) {
        const input = (await withReader(s.store, (r) => r.tasks({ kind: "kiln.scan" }))).find((t) => t.id === live.id)?.input as { commit?: string } | undefined;
        return { task: live.id, commit: input?.commit ?? s.commit, already: true };
      }
      const original = await lookAt(s.repository);
      if (original.firstCommit !== s.firstCommit) throw new ExploreError(`${s.repository} is another repository now: its history begins at another commit. Open a space of its own for it`);
      const commit = await bringUp(s.repository, s.code);
      setSpace(await updateSpace(s, { commit }));
      const useModel = !c.noModel && model !== undefined;
      const same = await nothingNew(space(), commit, useModel);
      if (same) return { task: same.id, commit, already: false, upToDate: true };
      const { uncommitted } = original;
      await writeProfile(space(), f, { commit, uncommitted, by, key: c.key });
      must(await f.commands.run(`${c.key}:start`, "scan.start", {}, async (tx) => { await appendEvent(tx, { type: "scan.started", subject: "scan", at: Date.now(), actor, cause: `${c.key}:start`, data: { scope: "whole-repository" } }); return { ok: true }; }));
      const input = { repoPath: s.code, vaultPath: s.knowledge, model: useModel ? model.id : "none", commit, uncommitted, exclude: s.exclude, ...(useModel ? {} : { noModel: true }), ...(useModel && model.sentTo ? { sentTo: model.sentTo } : {}) };
      const made = must(await f.tasks.create(c.key, "kiln.scan", input, { kind: "factory" }));
      must(await f.commands.run(`${c.key}:space`, "space.scan", {}, async (tx) => { Object.assign(await tx.doc<SpaceDoc>("kiln.space", "space", {}), { name: s.name, commit, scanTask: made.id }); return { ok: true }; }));
      return { task: made.id, commit, already: false };
    }
    if (c.do === "model") {
      must(await f.commands.run(c.key, "space.model", { id: c.id, locality: c.locality }, async (tx) => {
        Object.assign(await tx.doc<SpaceDoc>("kiln.space", "space", {}), { name: s.name, model: c.id, locality: c.locality });
        await appendEvent(tx, { type: "explore.model-allowed", subject: `space:${s.name}`, at: Date.now(), actor, cause: c.key, data: { model: c.id, locality: c.locality, by: actor } });
        return { ok: true };
      }));
      return { model: c.id };
    }
    if (c.do === "ask") {
      if (!model) throw new ExploreError("the command that has this space open works without a model, so it cannot answer. Ask again when it has finished");
      const r = await f.bench.start(c.session);
      if ("refused" in r) throw new ExploreError(`the question could not be asked: ${r.detail}`);
      return { started: true };
    }
    if (c.do === "stop") { await f.bench.cancel(c.session); return { stopped: true }; }
    if (c.do === "keep" || c.do === "correct") {
      if (hostDir === undefined) throw new ExploreError("the private store is not open here");
      return (c.do === "keep" ? await keep(s, f, { ...c, hostDir, by }) : await correct(s, f, { ...c, by })) as unknown as Json;
    }
    if (c.do === "baseline") {
      const count = (status: string): number => c.tests.filter((t) => t.status === status).length;
      must(await f.commands.run(c.key, "space.baseline", { commit: c.commit }, async (tx) => {
        Object.assign(await tx.doc<BaselineDocData>("kiln.baseline", "baseline", {}), { commit: c.commit, refreshedAt: Date.now(), tests: c.tests, buildWarnings: [], lintFindings: [], untestedAreas: [] });
        await appendEvent(tx, { type: "baseline.refreshed", subject: `space:${s.name}`, at: Date.now(), actor, cause: c.key, data: { commit: c.commit, testsPassing: count("passing"), testsFailing: count("failing"), testsFlaky: count("flaky"), ...(count("timed-out") > 0 ? { testsTimedOut: count("timed-out") } : {}) } });
        return { ok: true };
      }));
      return { ok: true };
    }
    throw new ExploreError(`this version of KILN has no command "${String((c as { do?: unknown }).do)}" for a space`);
  };
}

export const factoryIdOf = (s: { name: string }): string => `explore-${s.name}`;

export interface Holding { session: Session; close(): Promise<void> }
/** Opens the store and serves it. Throws `StoreOwned` when another process has it. */
export async function hold(s: Space, o: ServeOptions): Promise<Holding> {
  const factoryId = factoryIdOf(s), made = await o.model?.(s);
  const model = made && o.hostDir !== undefined ? forSpace(made, { hostDir: o.hostDir, factoryId, ...(o.budgetReached ? { budgetReached: o.budgetReached } : {}) }) : made;
  let space = s, factory: Factory | undefined;
  const busy = new Set<Promise<unknown>>();
  const one = commandsOf(() => space, (next) => { space = next; session.space = next; }, () => factory!, model, o.hostDir);
  // Questions need a model. Without one, an interrupted question stays as it is until a command with a model comes.
  const store = model && o.hostDir !== undefined ? new BenchStore(o.hostDir) : undefined;
  const bench = store && createBench({ store, handlers: { explore: exploreHandler({ store, space: () => space, model: model!.id, context: model!.context ?? 8192 }), "as-is": asIsHandler({ store, role: EXPLORER, material: (commit) => materialOf(space, commit), model: () => model!.id, contextOf: () => model!.context ?? 8192 }) } });
  let last: Promise<unknown> = Promise.resolve(); // one command after another: two scans asked for at once are one
  const run = (c: SpaceCommand, by: string): Promise<Json> => { const p = last.then(() => one(c, by)); last = p.catch(() => {}); return p; };
  const session: Session = { space, ...(model ? { model: model.id } : {}), run: (c) => run(c, o.by) };
  try {
    factory = await openFactory({
      store: s.store, configDir: s.config, vaultPath: s.knowledge, factoryId,
      tasks: (sv) => [...(model ? model.lane.kinds(sv) : []), ...(bench ? bench.kinds(sv) : []), scanKind(sv)],
      ...(bench ? { bench: bench.port } : {}),
      ...(model ? { lane: model.lane.api, workers: model.workers, ...(model.policy ? { policy: model.policy } : {}) } : {}),
      space: { run: (c, by) => { const p = run(c as unknown as SpaceCommand, by); busy.add(p); const over = (): void => { busy.delete(p); }; p.then(over, over); return p; } },
    });
    await factory.serve();
    await factory.ready;
    session.factory = factory;
  } catch (e) {
    await factory?.close().catch(() => {});
    store?.close();
    model?.close();
    throw e;
  }
  return {
    session,
    close: async () => {
      while (busy.size > 0) await Promise.allSettled([...busy]); // a command that another process sent is finished first
      await new Promise((r) => setTimeout(r, 0)); // and its answer sent
      await factory!.close();
      store?.close();
      model?.close();
    },
  };
}

const gone = (e: unknown): boolean => e instanceof ChannelError && (e.code === "unreachable" || e.code === "outcome-unknown");
/** Runs `use` with the space, whoever has it open. When the other process goes away meanwhile, `use` begins again in this one: every command has a key, so nothing is done twice. */
export async function withSpace<T>(home: Home, name: string, o: ServeOptions, use: (s: Session) => Promise<T>): Promise<T> {
  for (let tries = 0; ; ) {
    const space = await findSpace(home, name);
    let held: Holding | undefined;
    try {
      if (!(await answers(channelSocketPath(space.store)))) held = await hold(space, { hostDir: home.hostDir, ...o });
    } catch (e) {
      if (!(e instanceof StoreOwned)) throw e;
    }
    if (held) {
      try { return await use(held.session); } finally { await held.close(); }
    }
    try {
      const client = await connect(channelSocketPath(space.store));
      try {
        return await use({ space, run: (c) => client.space(c as unknown as Json, o.by).catch((e: unknown) => { throw e instanceof ChannelError && e.code === "bad-request" ? new ExploreError(e.message) : e; }) });
      } finally {
        client.close();
      }
    } catch (e) {
      if (!gone(e)) throw e;
      if (++tries > 100) throw new ExploreError(`another command has "${name}" open and does not answer. See which: kiln explore status ${name}`);
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

/** What `kiln explore open` puts into a new space, beside its configuration: its store and the profile. */
export const firstPages = (s: Space, o: { by: string; uncommitted: { changed: number; untracked: number } }): Promise<Awaited<ReturnType<typeof writeProfile>>> => holdFor(s, o.by, (x) => writeProfile(x.space, x.factory!, { commit: s.commit, uncommitted: o.uncommitted, by: o.by, key: `open:${s.id}` }));
async function holdFor<T>(s: Space, by: string, use: (x: Session) => Promise<T>): Promise<T> {
  const held = await hold(s, { by });
  try { return await use(held.session); } finally { await held.close(); }
}

export type Progress = { phase: string; module?: number; modules?: number };
/** Starts a scan, or finds the one that is running or was interrupted, and stays until it has ended. */
export async function scan(home: Home, name: string, o: ServeOptions & { noModel?: boolean; onProgress?: (p: Progress) => void; onStart?: (s: ScanStarted) => void; everyMs?: number; signal?: AbortSignal }): Promise<ScanStarted & { result: ScanResult }> {
  const key = `scan:${randomUUID()}`;
  return withSpace(home, name, o, async (x) => {
    const started = (await x.run({ do: "scan", key, ...(o.noModel ? { noModel: true } : {}) })) as unknown as ScanStarted;
    o.onStart?.(started);
    for (;;) {
      if (o.signal?.aborted) throw new ExploreError(`stopped. What was finished is kept; go on with: kiln explore scan ${name}`);
      const t = (await withReader(x.space.store, (r) => r.tasks({ kind: "kiln.scan" }))).find((v) => v.id === started.task);
      if (t === undefined) throw new ExploreError(`the space "${name}" is no longer there: its folder was removed during the scan`); // else it waits for ever
      if (t.status === "terminal") {
        if (t.outcome?.status !== "completed") throw new ExploreError(`the scan stopped: ${t.outcome && "message" in t.outcome ? t.outcome.message : (t.outcome as { reason?: string } | undefined)?.reason ?? "no reason was given"}`);
        return { ...started, result: t.outcome.result as unknown as ScanResult };
      }
      const c = t.checkpoint as { phase?: string; moduleIndex?: number } | undefined;
      if (c?.phase) o.onProgress?.({ phase: c.phase, ...(c.moduleIndex === undefined ? {} : { module: c.moduleIndex + 1 }) });
      if (!x.factory) { // another process does it: is it still there?
        const client = await connect(channelSocketPath(x.space.store));
        client.close();
      }
      await new Promise((r) => setTimeout(r, o.everyMs ?? 250));
    }
  });
}
