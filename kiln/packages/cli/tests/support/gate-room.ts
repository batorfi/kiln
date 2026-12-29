// r44 T014: a real walk in a real repository, with a judge whose words the test writes, up to the gate that shows what it found.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { LaneApi, TurnInput, TurnResult } from "#durable/types.ts";
import type { WalkInput } from "#durable/walk/input.ts";
import { reviewPort } from "../../src/review-port.ts";
import { GateService } from "../../src/gate-service.ts";
import { FactoryPlaces, PlaceService } from "../../src/place-service.ts";
import { drive, PLAIN } from "../../../durable/tests/walk/support.ts";
import { commitAll, gitIn } from "../../../scan/tests/support/repo.ts";
import { playedZed, type PlayedZed } from "./editor.ts";

const ME = "human@anna", CONFIG = fileURLToPath(new URL("../../../../fixtures/kiln.config-valid-hybrid-factory/", import.meta.url));
const lane = (): LaneApi => { const held = new Set<number>(); return { async acquire(s) { held.add(s); return { holder: s, since: Date.now() }; }, async release(s) { held.delete(s); }, holds: (s) => held.has(s) }; };
export const FOUND = [
  { text: "Loans are 14 days, and 21 were agreed.", basis: ["specification"], places: [{ file: "loans.ts", from: 2, to: 2 }] }, { text: "There is no test for it.", basis: ["specification"] },
  { text: "The limit stands twice.", basis: ["specification"], places: [{ file: "nowhere.ts", from: 3, to: 3 }, { file: "loans.ts", from: 90, to: 90 }] },
];
export interface GateRoom { f: Factory; g: GateService; places: PlaceService; zed: PlayedZed; ws: string; own: string; gateId: string; store: string; hostDir: string; read(): Promise<any> }
export async function gateRoom(findings: object[], run: (x: GateRoom) => Promise<void>, o: { /** Where the walk stops for the test. */ stop?: string; walk?: WalkInput; team?: object } = {}): Promise<void> {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), "k44-gate-"))), store = join(dir, "s"), hostDir = join(dir, "host"), configDir = join(dir, "kiln.config"), own = join(dir, "shop"), ws = join(dir, "work"); let f: Factory | undefined;
  try {
    mkdirSync(hostDir); mkdirSync(own); cpSync(CONFIG, configDir, { recursive: true }); { const p = join(configDir, "tiers.yaml"); writeFileSync(p, readFileSync(p, "utf8").replace("worker: standard\n", "worker: standard\nplanner: standard\n")); }
    writeFileSync(join(own, "loans.ts"), "// agreed\nexport const DAYS = 21;\n"); gitIn(own, "init", "-q"); commitAll(own, "first"); gitIn(own, "worktree", "add", "-q", "-b", "work", ws);
    const walk: WalkInput = { ...(o.walk ?? { ...PLAIN, triage: { skip: true, reasoning: "a small change" } }), script: { real: { roles: { author: { role: "worker", model: "gemma4:4b" }, check: { role: "worker", model: "gemma4:4b" }, judge: { role: "code-reviewer", model: "judge-remote-strongest" } }, workspace: ws } } }; let wrote = false;
    const runTurn = async (i: TurnInput): Promise<TurnResult> => { if (i.role !== "code-reviewer" && !wrote) { wrote = true; writeFileSync(join(ws, "loans.ts"), "// agreed\nexport const DAYS = 14;\nexport const MAX = 5;\n"); writeFileSync(join(ws, "more.ts"), "one\n"); } return { kind: "done", result: { label: i.role!, results: ["fine"], ...(i.role === "code-reviewer" ? { verdict: "objection", note: "two things", findings } : {}) } as never }; };
    f = await openFactory({ store, configDir, factoryId: "shop", lane: lane(), review: reviewPort, policy: { resolveModelFor: (r: string) => (r === "code-reviewer" ? "judge-remote-strongest" : "gemma4:4b") } as never, workers: { runTurn }, ...(o.team ? { team: o.team as never } : {}) }); await f.ready;
    const zed = playedZed(dir), places = new PlaceService({ hostDir, me: () => ME, zed: () => zed.command }), g = new GateService({ f, storeDir: store, hostDir, configDir, repoPath: ws, me: () => ME, places: new FactoryPlaces(places, "shop", ws) });
    await f.walks.admit("a", "loans", walk); const d = await drive(f, "loans", (x) => (x.gateKey === (o.stop ?? "6-review") ? undefined : { decidedBy: ME, ...(x.gateKey === "gate0" ? { admit: {} } : {}) })), gateId = d.last.openGate!.gateId;
    await run({ f, g, places, zed, ws, own, gateId, store, hostDir, read: () => g.gate(gateId) });
  } finally { await f?.close().catch(() => {}); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 25 }); }
}
