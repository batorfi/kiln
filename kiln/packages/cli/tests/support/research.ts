// r34: a real factory — the real lane, bench port parts and command line — around a scripted model, for the research tests.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { realWikiPort } from "../../src/wiki-port.ts";
import type { Hooks } from "#durable/hooks.ts";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { FEED_SORTER_ROLE_TEMPLATE, CONCEPT_MAKER_ROLE_TEMPLATE, KEEPER_ROLE_TEMPLATE, NOTEBOOK_KEEPER_ROLE_TEMPLATE, RESEARCHER_ROLE_TEMPLATE, WIKI_LINT_ROLE_TEMPLATE } from "#server/setup/knowledge.ts";
import { createLane, type LaneModule } from "#lane/lane-task.ts";
import type { WebOptions } from "#bench/web.ts";
import type { BenchStore } from "#bench/store.ts";
import { repository } from "../../../bench/tests/support/notes.ts";
import { makeRealBench, type RealBench } from "../../src/bench-port.ts";
import { knowledgeAt } from "../../src/knowledge-service.ts";
import { makeEvidencePort } from "../../src/roadmap-evidence.ts";
import { makeRealRoadmapPort } from "../../src/roadmap-port.ts";
import { kiln, type Ran } from "./kiln.ts";

type WikiPort = typeof realWikiPort;
export interface World { root: string; host: string; config: string; repo: string; storeDir: string; run(...args: string[]): Promise<Ran> }
export const MODEL = "gemma-test";

export function makeWorld(): World & { remove(): void } {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), "k34res-")));
  const [host, config, repo] = [join(root, "host"), join(root, "repo", "kiln.config"), join(root, "repo")];
  mkdirSync(config, { recursive: true });
  const files: Record<string, string> = {
    "src/lease.ts": "export const LEASE_SECONDS = 30;\n", "docs/a.md": "docs\n", ".kilnignore": "hidden/\n", "hidden/x.ts": "hidden lease\n",
    "kiln.config/workshop.yaml": "name: w\nowner: zsolt\nroles: [operator, decider, curator]\n",
    "kiln.config/tiers.yaml": "strongest: strongest\nstandard: standard\n",
    "kiln.config/providers/local.yaml": "id: local\nlocality: local\nkind: ollama\nendpoint: http://127.0.0.1:9\n",
    "kiln.config/models.yaml": `- id: ${MODEL}\n  provider: local\n  family: gemma\n  version: "1"\n  tier: strongest\n  capabilities: { toolCalling: true, streaming: true, usageAccounting: true, contextWindow: 8192 }\n`,
    "kiln.config/agents/researcher.md": RESEARCHER_ROLE_TEMPLATE, "kiln.config/agents/notebook-keeper.md": NOTEBOOK_KEEPER_ROLE_TEMPLATE, "kiln.config/agents/concept-maker.md": CONCEPT_MAKER_ROLE_TEMPLATE, "kiln.config/agents/feed-sorter.md": FEED_SORTER_ROLE_TEMPLATE, "kiln.config/agents/keeper.md": KEEPER_ROLE_TEMPLATE, "kiln.config/agents/wiki-lint.md": WIKI_LINT_ROLE_TEMPLATE,
    "kiln.config/factories/alpha.yaml": "name: alpha\nprofile: local-only\n",
  };
  repository(repo, files);
  return { root, host, config, repo, storeDir: join(root, "store"), run: (...args) => kiln(["research", ...args, "--host-dir", host, "--config-dir", config]), remove: () => rmSync(root, { recursive: true, force: true }) };
}
export async function openResearch(w: World, script: (i: TurnInput) => Promise<TurnResult>, hooks?: Hooks, wiki?: WikiPort, net?: WebOptions): Promise<{ f: Factory; lane: LaneModule; store: BenchStore; bench: RealBench; close(): Promise<void> }> {
  const lane = createLane();
  const { readConfig } = await import("#record/config/read.ts");
  const bench = await makeRealBench({ hostDir: w.host, configDir: w.config, repoPath: w.repo, factoryId: "alpha", vaults: { factory: join(w.root, "wiki"), workshop: join(w.root, "shop") }, config: () => readConfig(w.config), ...(net ? { net } : {}) });
  const knowledge = (store: string) => knowledgeAt({ vaults: { factory: join(w.root, "wiki"), workshop: join(w.root, "shop") }, hostDir: w.host, configDir: w.config, repoPath: w.repo }, store);
  const f = await openFactory({ store: w.storeDir, configDir: w.config, lane: lane.api, tasks: (s) => [...lane.kinds(s), ...bench.kinds(s)], bench: bench.port, roadmap: makeRealRoadmapPort(w.repo, undefined, knowledge), evidence: makeEvidencePort(knowledge, w.storeDir), factoryId: "alpha", hooks, ...(wiki ? { wiki, vaultPath: join(w.root, "wiki"), workshopVaultPath: join(w.root, "shop"), policy: { resolveModelFor: () => MODEL } } : {}), workers: { runTurn: script } });
  await f.serve();
  await f.ready;
  const { BenchStore: Store } = await import("#bench/store.ts");
  const store = new Store(w.host);
  return { f, lane, store, bench, close: async () => { await f.close(); bench.close(); store.close(); } };
}
/** One model reply: with a tool call when `step` is one, else the answer. Counts what was read, so a repeated round gives the same step. */
export async function reply(input: TurnInput, steps: ({ tool: string; args: Record<string, unknown> } | string)[]): Promise<TurnResult> {
  const log = input.checkpoint.toolCalls ?? [];
  const step = steps[Math.min(log.length, steps.length - 1)];
  input.onUsage?.({ requestedModel: input.model, servedModel: input.model, provider: "local", locality: "local", tokens: { input: 10, output: 5 }, costUsd: 0, ms: 1000 });
  if (typeof step === "string") return { kind: "done", result: { label: input.role, results: [...log.map((c) => c.result), step] } };
  const r = await input.sources!.call(step.tool, step.args, input.signal);
  return { kind: "continue", checkpoint: { ...input.checkpoint, round: log.length, toolCalls: [...log, { id: `c${log.length}`, name: step.tool, arguments: step.args, replaySafe: true, executed: true, result: r.content, isError: r.isError, round: log.length }] } };
}
