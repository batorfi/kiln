// r63 T032 (FR-030 to FR-032, research R7, SC-005): the build. One step for each task of the approved plan, in its order; after it the commands that a person allowed; then one commit. A repair that a gate asked for goes the same way.
// Two things are never lost: what is committed, because the commit names its step and is looked for first, and where the build stands, because each step of it is one commit of the store.
// After two failed repairs, or where KILN cannot go on by itself, it stands still until a person says how (walk/stop.ts). A test that is meant to fail waits for the task that makes it pass.
import { buildTasks, mayWait, type BuildTask } from "#contracts/documents/tasks.ts";
import { numbersIn } from "#contracts/documents/check.ts";
import { partsOf } from "#contracts/documents/parts.ts";
import { BUILDER } from "#contracts/flow/work.ts";
import type { FlowDefinition } from "#contracts/flow/types.ts";
import { plain } from "../canonical.ts";
import { appendEvent } from "../record/append.ts";
import { appendUnitEvent } from "../record/unit-events.ts";
import type { Services } from "../services.ts";
import { defineKilnTask, type Runtime, type TaskKind, type Tx } from "../store.ts";
import type { CommandRun, FeatureCopy, GateId, JSON, RiskyDecisionDocData, TaskId, UnitResult } from "../types.ts";
import { ranEvent, SAFE_POINT, type SafePointDocData } from "../walk/commands.ts";
import type { WalkDoc } from "../walk/doc.ts";
import type { WalkInput } from "../walk/input.ts";
import type { WalkState } from "../walk/state.ts";
import { toldOfPair } from "../walk/pairs.ts";
import { proofKey, type ProofDocData } from "../walk/proof.ts";
import { answersIn, type ObjectionsDocData } from "../walk/objections.ts";
import { stopEnded, stopHere, wayOn, type StopDocData, type StopKind } from "../walk/stop.ts";
import { materialOf, ownStepFor, type FeatureWorkDocData } from "../walk/walk.ts";
import { courseFor, KILN_ITSELF, runTold } from "./course.ts";
import { stoppable, stoppedBy } from "./stop-unit.ts";
import { decisionForCall } from "./risky-slots.ts";
import { awaitHold } from "./row.ts";

/** So often the worker may repair what failed, before a person is asked. */
export const REPAIRS = 2;
export type ItemState = "waiting" | "running" | "held" | "committed" | "stopped";
export interface BuildItem extends BuildTask {
  kind: "task" | "repair"; state: ItemState;
  /** Repairs since the last word of a person. */
  tries: number;
  commit?: string; /** The files of its commit. */ changed?: string[]; /** Changed by it or by a command, and not its business. */ putBack?: string[];
  /** Files outside its task that a person let it write. */ more?: string[];
  model?: string; hint?: string; /** A person repaired it in the copy: all that is changed there belongs to it. */ byHand?: true;
  /** Each time that the worker worked on it. */
  went?: { unit: TaskId; said: string; at: number; failed?: { command: string; output: string; exit: number | null } }[];
  /** The last run of each command after it. */ runs?: CommandRun[];
  at?: number; endedAt?: number;
}
/** `kiln.build`, by feature and attempt. */
export interface BuildDocData { feature?: string; n?: number; /** The commit it began at: the safe point. */ from?: string; state?: "building" | "done"; items?: BuildItem[]; /** Commands that failed before anything was built and have not passed since. They prove nothing against a task. */ red?: string[]; /** For which list of commands the packages were fetched. */ fetched?: string; at?: number; endedAt?: number }
export const buildKey = (feature: string, n: number): string => `${feature}:${n}`;
export const taskStep = (feature: string, n: number, id: string): string => `task:${feature}:${n}:${id}`;

export interface BuildInput { feature: string; n: number; walk: WalkInput; w: WalkState; flow: FlowDefinition; /** A repair that a gate asked for. Absent: the tasks of the plan. */ repair?: { id: string; gate: string }; /** Begin again at the safe point: the attempt before is set aside. */ aside?: { to: string; name: string; published?: true } }
type Run = Runtime<any, BuildResult>;
type BuildCheckpoint = { phase: "begin" } | { phase: "next" } | { phase: "take"; i: number; unitId: TaskId } | { phase: "check"; i: number; c: number } | { phase: "keep"; i: number } | { phase: "stopped"; i: number };
export type BuildResult = { state: "done" | "moved" | "ended" };

const LOCKS: Record<string, string[]> = { "package.json": ["package-lock.json", "npm-shrinkwrap.json", "yarn.lock", "pnpm-lock.yaml", "bun.lock"], "Cargo.toml": ["Cargo.lock"], "go.mod": ["go.sum"], "pyproject.toml": ["uv.lock", "poetry.lock"], "Gemfile": ["Gemfile.lock"] };
/** The files that the commit of a task may hold: those that it names, and the lock file that belongs to a list of packages. */
const mayHold = (files: readonly string[]): string[] => [...new Set(files.flatMap((f) => { const at = f.lastIndexOf("/") + 1; return [f, ...(LOCKS[f.slice(at)] ?? []).map((l) => f.slice(0, at) + l)]; }))];
/** The feature's own documents were approved. No task writes them. */
const notDocuments = (files: readonly string[], folder: string): string[] => files.filter((f) => f !== folder && !f.startsWith(`${folder}/`));
/** The end of an output as a worker reads it: what failed stands there. */
const MOST_TOLD = 12_000, endOf = (s: string): string => (s.length > MOST_TOLD ? `[…]\n${s.slice(-MOST_TOLD)}` : s);

export function buildKind(s: Services): TaskKind<BuildInput, BuildCheckpoint, BuildResult> {
  const read = async (t: BuildInput): Promise<BuildDocData & { items: BuildItem[] }> => { const d = await s.store.snapshot<BuildDocData>("kiln.build", buildKey(t.feature, t.n)); if (!d?.items) throw new Error("the record has no build of this feature"); return d as BuildDocData & { items: BuildItem[] }; };
  const copyOf = async (t: BuildInput): Promise<FeatureCopy> => (await s.store.snapshot<FeatureWorkDocData>("kiln.feature-work", t.feature)) as FeatureCopy;
  const moved = async (t: BuildInput): Promise<boolean> => !!(await s.store.snapshot<WalkDoc>("kiln.walk", t.feature))?.pending;
  const change = async (tx: Tx, t: BuildInput, f: (all: BuildItem[], d: BuildDocData) => void): Promise<void> => { const d = await tx.doc<BuildDocData>("kiln.build", buildKey(t.feature, t.n), {}), all = plain(d.items ?? []); f(all, d); d.items = all; };
  const ended = (state: BuildResult["state"]) => ({ status: "terminal", outcome: { status: "completed", result: { state } } }) as const;
  const what = (t: BuildItem): string => (t.kind === "task" ? `${t.id} ${t.title}` : t.title);
  const stop = async (task: { id: TaskId; input: BuildInput }, run: Run, i: number, kind: StopKind, why: string, x: { run?: CommandRun; also?(tx: Tx): Promise<void> } = {}): Promise<void> => {
    const t = task.input; await run.commit(async (tx) => {
      await x.also?.(tx); let it!: BuildItem; await change(tx, t, (all) => { it = all[i]!; it.state = "stopped"; });
      await stopHere(tx, s, t.feature, `task:${task.id}`, { gate: t.w.cursor, kind, what: what(it), why, ways: ["again", "model", "self", "end"], role: BUILDER, tries: it.tries, ...(x.run ? { run: { ...x.run, output: endOf(x.run.output) } } : {}) });
      return { status: "running", checkpoint: { phase: "stopped", i } };
    }); s.watch.notify(t.feature);
  };
  return defineKilnTask<BuildInput, BuildCheckpoint, BuildResult>({
    name: "kiln.build", version: 1, initial: () => ({ phase: "begin" }),
    phases: {
      begin: async (task, run) => {
        const t = task.input, copy = await copyOf(t), work = s.work;
        if (!work?.commitTask || !work.taskCommits || !work.since || !work.read || !work.commands || !work.run) { if (!run.signal.aborted) await new Promise<void>((r) => run.signal.addEventListener("abort", () => r(), { once: true })); return; } // an owner that has no hand for it leaves it to the next one
        if (t.aside && work.setAside) { await work.setAside(copy, t.aside); await s.hooks.at("feature.set-aside"); }
        const there = await s.store.snapshot<BuildDocData>("kiln.build", buildKey(t.feature, t.n)), before = plain(there?.items ?? []);
        let items = before, from = there?.from, red = plain(there?.red ?? []), fetched = there?.fetched;
        if (!from) {
          from = (await work.since(copy, null)).head; const round = t.w.rounds[SAFE_POINT], safe = round ? await s.store.snapshot<SafePointDocData>("kiln.safe-point", `gate:${t.feature}:${SAFE_POINT}:${round}` as GateId) : undefined;
          red = (safe?.runs ?? []).filter((r) => r.kind === "check" && r.exit !== 0).map((r) => r.text); fetched = safe?.digest;
        }
        if (t.repair) {
          if (!items.some((x) => x.id === t.repair!.id)) { const named = items.flatMap((x) => x.files), changed = (await work.since(copy, from)).files, gate = t.flow.gates.find((g) => g.key === t.repair!.gate)?.name ?? t.repair.gate; items = [...items, { id: t.repair.id, title: `Repair what ${gate} found`, says: `Put right what was found at ${gate}, as it stands below. Leave everything else as it is.`, files: notDocuments([...new Set([...named, ...changed])], copy.documents), requirements: [], test: false, kind: "repair", state: "waiting", tries: 0 }]; }
        } else if (items.length === 0) {
          const [doc] = await work.read(copy, [`${copy.documents}/tasks.md`]); items = buildTasks(doc?.text ?? "").map((x) => ({ ...x, files: notDocuments(x.files, copy.documents), kind: "task", state: "waiting", tries: 0 }));
        }
        // what an attempt before a crash, or before the feature was sent somewhere, had committed
        const has = await work.taskCommits(copy, items.map((x) => taskStep(t.feature, t.n, x.id))); items = items.map((x) => { const c = has[taskStep(t.feature, t.n, x.id)]; return c ? { ...x, state: "committed", commit: c } : x.state === "running" || x.state === "stopped" ? { ...x, state: "waiting", tries: 0 } : x; });
        if (run.signal.aborted) return;
        await run.commit(async (tx) => { const d = await tx.doc<BuildDocData>("kiln.build", buildKey(t.feature, t.n), {}); Object.assign(d, { feature: t.feature, n: t.n, from, state: "building", items: plain(items), red, at: d.at ?? s.now() }); if (fetched) d.fetched = fetched; delete d.endedAt; return { status: "running", checkpoint: { phase: "next" } }; }); s.watch.notify(t.feature);
      },
      next: async (task, run) => {
        const t = task.input; await awaitHold(s, t.feature, run.signal); if (run.signal.aborted) return;
        const d = await read(t), copy = await copyOf(t), i = d.items.findIndex((x) => x.state !== "committed" && x.state !== "held");
        if (i < 0) { await run.commit(async (tx) => { await change(tx, t, (_all, x) => { x.state = "done"; x.endedAt = s.now(); }); return ended("done"); }); s.watch.notify(t.feature); return; }
        if (await moved(t)) { await run.commit(() => ended("moved")); return; }
        const it = d.items[i]!, tasks = d.items.filter((x) => x.kind === "task"), held = d.items.filter((x) => x.state === "held"), last = it.went?.at(-1);
        let own: Awaited<ReturnType<typeof ownStepFor>>, more: Awaited<ReturnType<typeof materialOf>>;
        try {
          const now = await s.work!.commands!(copy), [spec] = await s.work!.read!(copy, [`${copy.documents}/spec.md`]), wants = numbersIn(it.says, "FR"), said = spec ? partsOf(spec.text).filter((p) => p.kind === "item" && wants.has(p.id!.replace(/-0+(?=\d)/, "-"))).map((p) => `${p.id}: ${p.text}`).join("\n\n") : "";
          // r66 (FR-015): what fails since another feature is in main, KILN may have seen before
          const failing = last?.failed ? [last.failed.command] : t.repair ? ((await s.store.snapshot<ProofDocData>("kiln.proof", proofKey(t.feature, (await s.work!.since!(copy, null)).head)))?.runs ?? []).filter((r) => r.exit !== 0).map((r) => r.text) : [], pair = await toldOfPair(s, t.feature, failing).catch(() => null);
          own = await ownStepFor(s, t.feature, t.walk, t.w, t.flow, "workers", undefined, { id: it.id, says: it.says, of: it.kind === "task" ? `${tasks.indexOf(it) + 1} of ${tasks.length}` : null, files: [...it.files, ...held.flatMap((h) => h.files), ...(it.more ?? [])], requirements: said, commands: now.allowed?.commands ?? [], test: it.kind === "task" && mayWait(d.items, i, held.length), held: held.map((h) => ({ id: h.id, says: h.says })), ...(it.model ? { model: it.model } : {}), ...(it.hint ? { hint: it.hint } : {}), ...(pair ? { pair } : {}), ...(last?.failed ? { failed: { command: last.failed.command, output: endOf(last.failed.output), try: it.went!.length, before: (d.red ?? []).includes(last.failed.command) } } : {}) });
          more = await materialOf(s, t.feature, own, t.flow, t.w.cursor);
        } catch (e) { if (run.signal.aborted) return; return stop(task, run, i, "step", `the step could not be made: ${(e as Error).message}`); }
        await run.commit(async (tx) => {
          const label = `workers:${t.w.cursor}:${it.id}`, id = await tx.createTask("kiln.unit", plain({ label, steps: 1, role: own.role, model: own.model, workspace: own.workspace, needsLane: true, feature: t.feature, ...(own.roleVersion !== undefined ? { roleVersion: own.roleVersion } : {}), territory: own.writes, told: own.told.text, ...more }) as unknown as JSON, { kind: "task", taskId: task.id });
          await appendUnitEvent(tx, s, "unit.queued", { unit: id, label, owner: task.id, actor: `task:${task.id}`, cause: `task:${task.id}`, correlation: `run:${t.feature}` });
          await appendEvent(tx, { type: "step.told", subject: t.feature, at: s.now(), actor: "factory", cause: `task:${id}`, data: { unit: Number(id), feature: t.feature, gate: t.w.cursor, role: own.role, given: own.told.given } as unknown as JSON });
          await change(tx, t, (all) => { const x = all[i]!; x.state = "running"; x.at ??= s.now(); delete x.runs; });
          return { status: "waiting", checkpoint: { phase: "take", i, unitId: id }, on: [id] };
        }); s.watch.notify(t.feature);
      },
      take: async (task, run) => {
        const t = task.input, { i, unitId } = task.checkpoint as { i: number; unitId: TaskId }, [o] = await run.outcomes([unitId]);
        if (o!.status !== "completed") {
          const why = o!.status === "failed" ? o!.message : ((o as { reason?: string }).reason || "it was stopped"), label = `workers:${t.w.cursor}:${(await read(t)).items[i]!.id}`;
          return stop(task, run, i, "step", why, { also: async (tx) => { if (o!.status === "failed") await appendUnitEvent(tx, s, "unit.failed", { unit: unitId, label, owner: task.id, actor: `task:${task.id}`, cause: `task:${unitId}`, correlation: `run:${t.feature}`, reason: why }); } });
        }
        const asked = (await s.store.snapshot<RiskyDecisionDocData>("kiln.risky-decision", String(unitId)))?.outside ?? [], yes: string[] = []; for (const a of asked) if ((await decisionForCall(s, unitId, a.callId)) === "allow") yes.push(a.path);
        await run.commit(async (tx) => { await change(tx, t, (all) => { const x = all[i]!; x.went = [...(x.went ?? []), { unit: unitId, said: String((o!.result as unknown as UnitResult).results?.at(-1) ?? "").slice(-4000), at: s.now() }]; if (yes.length > 0) x.more = [...new Set([...(x.more ?? []), ...yes])]; });
          if (t.repair) { const od = await tx.doc<ObjectionsDocData>("kiln.objections", t.feature, { feature: t.feature, list: [] }); od.list = plain(answersIn(String((o!.result as unknown as UnitResult).results?.at(-1) ?? ""), plain(od.list ?? []), { gate: t.repair.gate, round: t.w.rounds[t.repair.gate as never] ?? 0, changed: true }).list); }
          return { status: "running", checkpoint: { phase: "check", i, c: 0 } }; }); s.watch.notify(t.feature);
      },
      check: async (task, run) => {
        const t = task.input, { i, c, clean } = task.checkpoint as { i: number; c: number; clean?: true }, d = await read(t), it = d.items[i]!, copy = await copyOf(t);
        let r: CommandRun, commands: string[], digest: string, fetching = false;
        try {
          const now = await s.work!.commands!(copy); if (!now.allowed) return stop(task, run, i, "packages", "nobody has allowed commands for this factory any more");
          if (now.allowed.packages !== null && now.packagesChanged) return stop(task, run, i, "packages", "the list of packages has changed. The command that fetches them may use the network, so it needs a new yes");
          commands = now.allowed.commands; digest = now.allowed.digest; fetching = now.allowed.packages !== null && d.fetched !== digest;
          if (!fetching && c >= commands.length) { await run.commit(() => ({ status: "running", checkpoint: { phase: "keep", i } })); return; }
          if (!fetching && c === 0 && !clean && !it.byHand && s.work!.keepOnly) { // what is not this task's business is put back first: a command that passes only because of it would prove nothing
            const back = await s.work!.keepOnly(copy, mayHold([...it.files, ...d.items.filter((x) => x.state === "held").flatMap((h) => h.files), ...(it.more ?? [])])); if (run.signal.aborted) return;
            if (back.length > 0) { await run.commit(async (tx) => { await change(tx, t, (all) => { const x = all[i]!; x.putBack = [...new Set([...(x.putBack ?? []), ...back])].slice(0, 100); }); return { status: "running", checkpoint: { phase: "check", i, c: 0, clean: true } }; }); return; }
          }
          // r69: it stands in the course of the step that made what is tried here. What a person wrote by hand has none: then it is the build's own
          const made = it.byHand ? undefined : it.went?.at(-1)?.unit, note = courseFor(s, { feature: t.feature, unit: made ?? task.id, label: made ? `workers:${t.w.cursor}:${it.id}` : `kiln:build:${it.id}`, role: made ? BUILDER : KILN_ITSELF });
          const end = stoppable(s, made ?? task.id, run.signal, true); try { r = await runTold(s, note, copy, { kind: fetching ? "packages" : "check", text: fetching ? now.allowed.packages! : commands[c]!, signal: end.signal }); } finally { end.done(); }
          const by = end.by(); if (by && r.ended === "stopped") return stop(task, run, i, "step", stoppedBy(by), { run: r, also: async (tx) => { await appendEvent(tx, ranEvent(t.feature, r, `task:${task.id}`, s.now())); } });
        } catch (e) { if (run.signal.aborted) return; return stop(task, run, i, "step", `the commands could not be run: ${(e as Error).message}`); }
        if (run.signal.aborted) return; await s.hooks.at("feature.command-ran");
        const ran = (tx: Tx): Promise<unknown> => appendEvent(tx, ranEvent(t.feature, r, `task:${task.id}`, s.now()));
        if (fetching) {
          if (r.exit !== 0) return stop(task, run, i, "packages", "the packages could not be fetched", { run: r, also: async (tx) => { await ran(tx); } });
          await run.commit(async (tx) => { await ran(tx); await change(tx, t, (_all, x) => { x.fetched = digest; }); return { status: "running", checkpoint: { phase: "check", i, c: 0 } }; }); return;
        }
        const passed = r.exit === 0, before = !passed && (d.red ?? []).includes(r.text), held = d.items.filter((x) => x.state === "held").length, waits = !passed && !before && it.kind === "task" && mayWait(d.items, i, held), again = it.tries < REPAIRS && !it.byHand;
        const note = async (tx: Tx): Promise<void> => { await ran(tx); await change(tx, t, (all, x) => { const y = all[i]!; y.runs = [...(y.runs ?? []).filter((z) => z.text !== r.text), r]; if (passed) x.red = plain(x.red ?? []).filter((z) => z !== r.text); else { const w = y.went?.at(-1); if (w) w.failed = { command: r.text, output: endOf(r.output), exit: r.exit }; } if (waits) { y.state = "held"; y.endedAt = s.now(); } else if (!passed && !before && again) { y.tries++; y.state = "waiting"; } }); };
        if (!passed && !before && !waits && !again) return stop(task, run, i, "tests", it.byHand ? `\`${r.text}\` still fails` : `\`${r.text}\` failed ${REPAIRS + 1} times`, { run: r, also: note });
        await run.commit(async (tx) => { await note(tx); return { status: "running", checkpoint: passed || before ? { phase: "check", i, c: c + 1 } : { phase: "next" } }; }); s.watch.notify(t.feature);
      },
      keep: async (task, run) => {
        const t = task.input, { i } = task.checkpoint as { i: number }, d = await read(t), it = d.items[i]!, copy = await copyOf(t), held = d.items.filter((x) => x.state === "held"), tasks = d.items.filter((x) => x.kind === "task"), step = (x: BuildItem): string => taskStep(t.feature, t.n, x.id);
        let r: Awaited<ReturnType<NonNullable<NonNullable<Services["work"]>["commitTask"]>>>;
        try { r = await s.work!.commitTask!(copy, { feature: t.feature, subject: it.title, body: it.kind === "task" ? `Task ${tasks.indexOf(it) + 1} of ${tasks.length} of "${t.walk.work!.title}"${held.length > 0 ? `, with its test${held.length === 1 ? "" : "s"}: ${held.map((h) => h.id).join(", ")}` : ""}` : `A repair of "${t.walk.work!.title}"`, step: step(it), also: held.map(step), files: it.byHand ? null : mayHold([...it.files, ...held.flatMap((h) => h.files), ...(it.more ?? [])]), ticks: tasks.filter((x) => x === it || x.state === "held" || x.state === "committed").map((x) => x.id) }); }
        catch (e) { if (run.signal.aborted) return; return stop(task, run, i, "step", `the work could not be committed: ${(e as Error).message}`); }
        await s.hooks.at("feature.task-commit-made"); if (run.signal.aborted) return;
        // a worker that finds the plan wrong says so and changes nothing. That is no finished task
        if (!r.commit || (r.files.length === 0 && !r.made)) { if (it.kind === "task" && !it.byHand) return stop(task, run, i, "nothing", `the worker changed nothing${it.went?.at(-1)?.said ? `. It said: ${it.went.at(-1)!.said.slice(-700)}` : ""}`); }
        const real = r.made || r.files.length > 0;
        await run.commit(async (tx) => {
          await change(tx, t, (all) => { for (const x of all) if (x === all[i] || x.state === "held") { x.state = "committed"; x.endedAt ??= s.now(); if (real) x.commit = r.commit; } const x = all[i]!; x.endedAt = s.now(); x.changed = r.files.slice(0, 500); const back = [...new Set([...(x.putBack ?? []), ...r.putBack])].filter((f) => !r.files.includes(f)); if (back.length > 0) x.putBack = back.slice(0, 100); else delete x.putBack; });
          await appendEvent(tx, { type: "task.committed", subject: t.feature, at: s.now(), actor: it.byHand ? ((await tx.doc<StopDocData>("kiln.stop", t.feature, {})).way?.by ?? "factory") : "factory", cause: `task:${task.id}`, data: { feature: t.feature, gate: t.w.cursor, task: it.id, ...(it.kind === "task" ? { of: tasks.length } : {}), files: r.files.length, repairs: Math.max(0, (it.went?.length ?? 1) - 1), ...(real ? { commit: r.commit } : {}), ...(held.length > 0 ? { with: held.map((h) => h.id) } : {}), ...(new Set([...(it.putBack ?? []), ...r.putBack]).size > 0 ? { putBack: new Set([...(it.putBack ?? []), ...r.putBack]).size } : {}) } });
          return { status: "running", checkpoint: { phase: "next" } };
        }); await s.hooks.at("feature.task-recorded"); s.watch.notify(t.feature);
      },
      stopped: async (task, run) => {
        const t = task.input, { i } = task.checkpoint as { i: number }, stop_ = await s.store.snapshot<StopDocData>("kiln.stop", t.feature), copy = await copyOf(t);
        const way = await wayOn(s, t.feature, run.signal, stop_?.kind === "packages" && stop_.run === undefined ? async () => { const n = await s.work!.commands!(copy); return n.allowed !== null && !(n.allowed.packages !== null && n.packagesChanged); } : undefined); if (way === null || run.signal.aborted) return;
        await run.commit(async (tx) => {
          await stopEnded(tx, t.feature); if (way === "moved") { await change(tx, t, (all) => { all[i]!.state = "waiting"; }); return ended("moved"); }
          if (way !== "ready" && way.kind === "end") return ended("ended");
          const look = way === "ready" || way.kind === "self" || (stop_?.kind === "packages" && way.kind === "again" && !way.hint);
          await change(tx, t, (all) => { const x = all[i]!; x.state = look ? "running" : "waiting"; x.tries = 0; delete x.hint; if (way !== "ready") { if (way.kind === "self") x.byHand = true; else delete x.byHand; if (way.kind === "model") x.model = way.model; if ("hint" in way && way.hint) x.hint = way.hint; } });
          return { status: "running", checkpoint: look ? { phase: "check", i, c: 0 } : { phase: "next" } };
        }); s.watch.notify(t.feature);
      },
    },
    abort: async (_task, run) => { await run.commit(() => ({ status: "terminal", outcome: { status: "aborted" } })); },
  });
}
