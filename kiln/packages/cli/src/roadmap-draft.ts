// `kiln init`'s own real first-roadmap work (r28, SETUP-7, US4, FR-070-073): everything that schedules a
// real planner unit or opens gate0 for real lives in `cli` — the SAME asymmetry `knowledge-ingest.ts` already
// documents (`createRealWorkers`/`openFactory`'s full real lane/workers wiring is a `cli`-level construct;
// `server`'s own setup files stay pure repository/file work because of it, same precedent as `server/setup/
// knowledge.ts` next to `cli/src/knowledge-ingest.ts`).
//
// Unlike knowledge's own ingest, this step is NOT detached: first-run.md's own Scenario 1 expects "a draft
// ... comes back" as the step's own result — the SAME synchronous budget the models step already spends on a
// real model call, not knowledge's own explicit "runs while the person continues" (research.md R13).
//
// T044's own "revise" (edit/reorder/pin a row) needs no new code here at all: once `acceptFirstRoadmap` has
// written real `kiln.roadmap-row` rows, `director/src/roadmap/rows.ts`'s own `editRoadmapRow` (r22, already
// shipped, reachable today via `kiln roadmap row-edit`/`row-pin`) already edits ANY row regardless of its own
// origin — the-director.md §4.3's own "direct edits" are not this row's own new mechanism (research.md R13).
import { openFactory, type Factory } from "#durable/factory.ts";
import { acceptFirstRoadmap, proposeFirstRoadmap, type FirstRoadmapDraft, type FirstRoadmapInput } from "#director/roadmap/first-draft.ts";
import { setForRoadmap } from "./framing-common.ts";
import { createRealWorkers } from "./real-workers.ts";
import { repositoryFacts } from "./repository-facts.ts";
import { whenFree } from "./when-free.ts";

async function withRealFactory<T>(opts: { store: string; configDir: string; factoryId: string }, run: (f: Factory) => Promise<T>): Promise<T> {
  const real = createRealWorkers(opts.configDir);
  const f = await whenFree(() => openFactory({ store: opts.store, lane: real.lane.api, tasks: real.lane.kinds, workers: real.workers, policy: real.policy, configDir: opts.configDir, factoryId: opts.factoryId }), {
    waitMs: 10 * 60_000, waiting: (e) => console.log(`note: this factory is in use by process ${e.pid}, probably reading its first sources; the roadmap waits for it`),
  });
  try {
    await f.ready;
    return await run(f);
  } finally {
    await f.close();
  }
}

export type FirstRoadmapResult = { refused: true; detail: string } | { refused: false; draft: FirstRoadmapDraft; versionId: string; rowIds: string[] };

/** FR-070-072: proposes the first roadmap (a goal, or "propose from open issues/TODOs") and — only once the
 * planner's own reply parses into 2-4 well-shaped features — accepts it as real rows, checked and versioned.
 * data-model.md §11's own "Constitution.approvedBy must be set" validation (FR-047) is the CALLER's own
 * responsibility (`init-commands.ts`, which already runs the constitution step first, in order — the SAME
 * implicit step-ordering guarantee `runKnowledgeStep`/`runFirstFactoryStep` already rely on for their own
 * prerequisites, never re-checked a second way here, research.md R13). */
export async function proposeAndAcceptFirstRoadmap(opts: { store: string; configDir: string; factoryId: string; workspace: string; model: string; by: string; input: FirstRoadmapInput; vault?: string }): Promise<FirstRoadmapResult> {
  return withRealFactory(opts, (f) => firstRoadmapIn(f, opts));
}
/** r61 T059: the same in a factory that is open already, as the page *Foundations* asks for it. */
export async function firstRoadmapIn(f: Factory, opts: Parameters<typeof proposeAndAcceptFirstRoadmap>[0]): Promise<FirstRoadmapResult> {
  const set = opts.vault ? await setForRoadmap(opts.store, opts.vault, opts.model, opts.configDir) : undefined;
  const facts = opts.input.fromOpenIssues ? await repositoryFacts(opts.workspace) : undefined;
  const proposed = await proposeFirstRoadmap(f, f.commands, `first-roadmap:${opts.factoryId}:${Date.now()}`, opts.model, opts.workspace, opts.input, set, facts);
  if (proposed.status === "refused") return { refused: true, detail: proposed.detail ?? proposed.reason };
  const draft = proposed.result;
  const accepted = await acceptFirstRoadmap(f.commands, opts.store, draft, opts.by);
  if (accepted.status === "refused") return { refused: true, detail: accepted.detail ?? accepted.reason };
  const { versionId, rowIds } = accepted.result;
  return { refused: false, draft, versionId, rowIds };
}

/** FR-073: opens the first Roadmap gate — the first real decision this workshop ever makes — by scheduling
 * the SAME already-shipped `kiln.roadmap` task kind (`durable/src/tasks/roadmap.ts`) every later Roadmap gate
 * already opens through; no new gate-opening code exists here, or needs to (research.md R13). */
export async function openFirstRoadmapGate(opts: { store: string; configDir: string; factoryId: string }): Promise<{ opened: boolean; detail?: string }> {
  return withRealFactory(opts, (f) => openFirstGateIn(f, opts.factoryId));
}
export async function openFirstGateIn(f: Factory, factoryId: string): Promise<{ opened: boolean; detail?: string }> {
  const created = await f.tasks.create(`first-roadmap-gate:${factoryId}`, "kiln.roadmap", { factory: factoryId }, { kind: "factory" });
  if (created.status === "refused") return { opened: false, detail: created.detail ?? created.reason };
  return { opened: true };
}
