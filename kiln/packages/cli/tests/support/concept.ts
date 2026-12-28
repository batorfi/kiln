// r60: a factory with a concept set, its lane, bench, knowledge base and command line, around a played explorer; and a merge in it.
import { rmSync, writeFileSync } from "node:fs";
import type { Hooks } from "#durable/hooks.ts";
import { join } from "node:path";
import { readDifferences, type Difference } from "#durable/concept/differences.ts";
import type { ConceptPinDocData } from "#durable/concept/pin.ts";
import { runConceptCommand } from "#durable/concept/commands.ts";
import { openFactory, type Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { TurnInput, TurnResult, WorktreeHead } from "#durable/types.ts";
import { BenchStore } from "#bench/store.ts";
import { createLane, type LaneModule } from "#lane/lane-task.ts";
import { shippedRole } from "#server/setup/roles.ts";
import { approveConcept, reviewDraft, type Draft } from "#knowledge/concepts/approve.ts";
import { conceptPage } from "#record/config/concept-paths.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import { readConfig } from "#record/config/read.ts";
import { makeConceptLinkConsumer } from "#knowledge/concepts/suggest.ts";
import { makeRelatedConsumer } from "#knowledge/related/after-adding.ts";
import type { WebOptions } from "#bench/web.ts";
import type { makeWikiPort } from "../../src/wiki-port.ts";
import { makeRealBench, type RealBench } from "../../src/bench-port.ts";
import { ANA, doc, draft, VISION } from "../../../knowledge/tests/support/concepts.ts";
import { approveAll, drive, PLAIN, walkTo } from "../../../durable/tests/walk/support.ts";
import { commitAll, gitIn, put } from "../../../scan/tests/support/repo.ts";
import { kiln, type Ran } from "./kiln.ts";
import { makeWorld, MODEL, reply, type World } from "./research.ts";

const PRD = `# PRD\n\n## Goals\n\n- Notes are kept. [[vision]]\n\n## Success measures\n\n- None is lost. [[vision]]\n\n## Requirements\n\n- **CAP-1** (Must) A note is kept. → [[capture]]\n\n**In one sentence:** Capture.\n`;
export const PURGE = "export const KEEP_DAYS = 10;\nexport const old = (n, today) => today - n.day >= KEEP_DAYS;\n";
export const FOUND = JSON.stringify({ differences: [{ idea: "capture#i1", source: 1, code: "export const KEEP_DAYS = 10;", why: "The concept says 30 days, but the code keeps 10." }] });
export interface Live { f: Factory; lane: LaneModule; bench: RealBench; store: BenchStore; close(): Promise<void> }
export interface C { w: World; asked: TurnInput[]; reply: { now: string | Error }; live: Live; concept(...args: string[]): Promise<Ran>; put(d: Draft): Promise<void>; merge(feature?: string): Promise<void>; settled(): Promise<Difference[]>; pin(feature?: string): Promise<ConceptPinDocData>; restart(): Promise<void> }
export async function until<T>(what: () => Promise<T | undefined | false>, ms = 20_000): Promise<T> { for (const end = Date.now() + ms; Date.now() < end;) { const x = await what(); if (x) return x; await new Promise((r) => setTimeout(r, 40)); } throw new Error("it did not happen"); }
/** Opens the factory of a world, as `kiln owner` does. A child process does it too, to be killed. */
export async function openLive(w: World, turn: (i: TurnInput) => Promise<TurnResult>, hooks?: Hooks, more: { net?: WebOptions; wiki?: ReturnType<typeof makeWikiPort> } = {}): Promise<Live> {
  const head = async (): Promise<WorktreeHead> => ({ head: gitIn(w.repo, "rev-parse", "HEAD").trim(), base: null });
  const lane = createLane(), bench = await makeRealBench({ hostDir: w.host, configDir: w.config, repoPath: w.repo, factoryId: "alpha", vaults: { factory: join(w.root, "wiki"), workshop: join(w.root, "shop") }, config: () => readConfig(w.config), ...(more.net ? { net: more.net } : {}) });
  const f = await openFactory({ ...(more.wiki ? { wiki: more.wiki, vaultPath: join(w.root, "wiki"), workshopVaultPath: join(w.root, "shop") } : {}), hooks, store: w.storeDir, configDir: w.config, lane: lane.api, tasks: (s) => [...lane.kinds(s), ...bench.kinds(s)], concepts: makeConceptsPort(join(w.root, "wiki")), bench: bench.port, factoryId: "alpha", workers: { runTurn: turn } as never, rebase: { rebase: async () => ({ status: "clean" }), head } as never });
  await f.serve(); await f.ready;
  f.backbone.register(bench.merged);
  if (more.wiki) { const d = { f, vaults: { factory: join(w.root, "wiki"), workshop: join(w.root, "shop") }, storeDir: w.storeDir, model: () => MODEL }; f.backbone.register(makeRelatedConsumer(d)); f.backbone.register(makeConceptLinkConsumer(d)); }
  const store = new BenchStore(w.host);
  return { f, lane, bench, store, close: async () => { await f.close(); bench.close(); store.close(); } };
}
export async function withFactory(run: (c: C) => Promise<void>, o: { explorer?: false; /** r67: another model, its web and its knowledge base. */ turn?: (i: TurnInput) => Promise<TurnResult>; more?: Parameters<typeof openLive>[3]; before?: (w: World) => void } = {}): Promise<void> {
  const w = makeWorld(), vault = join(w.root, "wiki"), asked: TurnInput[] = [], now: C["reply"] = { now: FOUND };
  if (o.explorer !== false) writeFileSync(join(w.config, "agents", "explorer.md"), shippedRole("explorer"));
  writeFileSync(join(w.config, "workshop.yaml"), "name: w\nowner: zsolt\nroles: [operator, decider, curator]\nroster:\n  - person: zsolt\n    roles: [Decider]\n  - person: script:r14\n    roles: [Decider]\n");
  o.before?.(w);
  const open = (): Promise<Live> => openLive(w, async (i) => { if (o.turn) return o.turn(i); asked.push(i); if (now.now instanceof Error) throw now.now; return reply(i, [now.now]); }, undefined, o.more);
  const snapshot = (n: never, k: string) => withReader(w.storeDir, (r) => r.snapshot(n, k)) as never;
  const c = {
    w, asked, reply: now, live: await open(),
    concept: (...args: string[]) => kiln(["concept", ...args, "--store", w.storeDir, "--host-dir", w.host, "--config-dir", w.config, "--by", "zsolt"]),
    put: async (d: Draft) => { const set = { vault, writer: { snapshot, record: (key: string, x: never, by: string) => runConceptCommand(c.live.f.commands, key, x, by) } }; await approveConcept(set as never, d, ANA, (await reviewDraft(set as never, d, ANA.by)).digest); },
    merge: async (feature = "one") => {
      await c.live.f.walks.admit(`a-${feature}`, feature, PLAIN);
      await walkTo(c.live.f, feature, "9-pr" as never);
      put(w.repo, { [`src/${feature}.js`]: PURGE }); commitAll(w.repo, feature);
      await drive(c.live.f, feature, approveAll);
    },
    pin: async (feature = "one") => (await snapshot("kiln.concept-pin" as never, feature)) as ConceptPinDocData,
    settled: async () => { await until(async () => (await c.pin()).compared !== undefined); return readDifferences(snapshot); },
    restart: async () => { await c.live.close(); c.live = await open(); },
  } as C;
  try {
    for (const d of [draft("vision", VISION), draft("capture", doc("Capture", "A deleted note can be brought back for 30 days.")), draft("prd", PRD)]) await c.put(d);
    commitAll(w.repo, "configuration"); // so that a feature here is its one file
    await run(c);
  } finally { await c.live.close().catch(() => {}); rmSync(w.root, { recursive: true, force: true }); }
}
// PLAIN walks have no roadmap row, so the concepts behind them are named in the pin by hand
export const serving = (c: C, feature = "one") => c.live.f.commands.run(`serve-${feature}`, "test", {}, async (tx) => { const pin = await tx.doc<ConceptPinDocData>("kiln.concept-pin", feature, {}); if (!pin.behind!.includes("capture")) Object.assign(pin, { serves: ["CAP-1"], behind: ["capture"], versions: [...pin.versions!, { id: "capture", version: 1 }] }); return {}; });
export async function merged(c: C, feature = "one"): Promise<void> {
  await c.live.f.walks.admit(`a-${feature}`, feature, PLAIN);
  await walkTo(c.live.f, feature, "9-pr" as never);
  await serving(c, feature);
  await c.merge(feature);
}

