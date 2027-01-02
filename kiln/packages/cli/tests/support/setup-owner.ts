// r61 T066: whoever runs the factory that setup has made, with a played planner instead of a model: the factory of that very store, its Concepts and its Foundations, behind the same front door.
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import { makeConceptsPort } from "#knowledge/concepts/port.ts";
import type { TurnInput, TurnResult } from "#durable/types.ts";
import { createLane } from "#lane/lane-task.ts";
import { readConfig } from "#record/config/read.ts";
import { startWebServer, type WebServer } from "#server/http.ts";
import type { FirstFactory } from "#server/setup/registry.ts";
import { makeRealBench, type RealBench } from "../../src/bench-port.ts";
import { conceptRoutes } from "../../src/concept-routes.ts";
import { FoundationService } from "../../src/foundation-service.ts";
import { knowledgeRoutes } from "../../src/knowledge-routes.ts";
import { makeRealRoadmapPort } from "../../src/roadmap-port.ts";
import type { OwnerState, Runs } from "../../src/setup-owner.ts";
import { personHere } from "../../src/web-operator.ts";
import { quietEvents } from "./door.ts";
import { played } from "./foundation-room.ts";
import type { SetupRoom } from "./setup-room.ts";

export class PlayedOwner implements Runs {
  private state: OwnerState = { state: "none" }; private f: Factory | null = null; private bench: RealBench | null = null; private web: WebServer | null = null; asked = 0; private readonly x: SetupRoom;
  constructor(x: SetupRoom) { this.x = x; }
  now(): OwnerState { return this.state; }
  start(store: string): void { if (this.state.state !== "none") return; this.state = { state: "starting" }; void this.open(store).then(() => { this.state = { state: "runs" }; this.x.door.look(); }, (e) => { this.state = { state: "ended", why: (e as Error).message }; }); }
  private async open(store: string): Promise<void> {
    const { configDir, hostDir } = this.x, made = this.x.setup().steps.first_factory.choices.factory as FirstFactory, lane = createLane(), vaults = { factory: made.wikiPath, workshop: join(configDir, "workshop", "wiki") }, serving = (s: string): string => (made.repoSource.kind === "new-empty" ? s.replaceAll('"readinessNote"', '"serves":["SWAP-1"],"readinessNote"') : s) /* with an approved PRD every feature says what it serves */, bench = this.bench = await makeRealBench({ hostDir, configDir, repoPath: made.worktreePath, factoryId: made.factoryId, vaults, config: () => readConfig(configDir) });
    const f = this.f = await openFactory({ store, configDir, factoryId: made.factoryId, vaultPath: made.wikiPath, lane: lane.api, tasks: (s) => [...lane.kinds(s), ...bench.kinds(s)], bench: bench.port, concepts: makeConceptsPort(made.wikiPath), roadmap: makeRealRoadmapPort(), policy: { resolveModelFor: () => "gemma4:12b" } as never, workers: { runTurn: async (i: TurnInput): Promise<TurnResult> => { this.asked++; return { kind: "done", result: { label: "planner", results: [serving(played(i.inputs.map((r) => r.ref).join("\n")))] } }; } } });
    await f.serve(); await f.ready; const own = new FoundationService({ f, storeDir: store, configDir, repoPath: made.worktreePath, vaultPath: made.wikiPath, me: () => personHere(hostDir, configDir) /* as KILN itself: who owns the workshop approves its constitution */ }), reading = knowledgeRoutes({ f, storeDir: store, hostDir, configDir, repoPath: made.worktreePath, vaults });
    this.web = await startWebServer({ secret: "behind", routes: [...own.routes(), ...reading.routes, ...conceptRoutes({ storeDir: store, hostDir, configDir }), { path: "/needs", handle: (_q, r) => { r.writeHead(200, { "content-type": "application/json" }).end("[]"); } }, quietEvents] });
    f.serveAt({ port: this.web.port, secret: "behind" }); const known = { id: made.factoryId, name: made.factoryId, store }; this.x.factories.push(known); await this.x.door.factories.up(known);
  }
  async stop(): Promise<void> { await this.web?.stop(); await this.f?.close(); this.bench?.close(); this.f = this.web = null; this.state = { state: "none" }; }
}
