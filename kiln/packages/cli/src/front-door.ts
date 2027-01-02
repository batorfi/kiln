// r61 T009 (research R1, R4): the front door as `kiln workshop start` and `kiln owner` open it. The door itself is `server/src/door/`; here are the pages it serves and the factories it knows.
import { WAITS } from "./start-again.ts";
import { DemoService } from "./demo.ts";
import { VersionService } from "./version-service.ts";
import { readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { channelSocketPath } from "#durable/channel/path.ts";
import { openDoor, type Door } from "#server/door/door.ts";
import type { Known } from "#server/door/factories.ts";
import { connect } from "#server/supervisor/channel/client.ts";
import { FactoryListService, factoriesOf } from "./factory-service.ts";
export { factoriesOf } from "./factory-service.ts";
import { RosterService } from "./roster-service.ts";
import { TeamService } from "./team-service.ts";
import { ExploreService } from "./explore-service.ts";
import { HealthService, needsALook } from "./health-service.ts";
import { AgentService } from "./agent-service.ts";
import { EditorService } from "./editor-service.ts";
import { PolicyService } from "./policy-service.ts";
import { Machine } from "./machine-look.ts";
import { Exporter } from "#server/insight/export.ts";
import type { Runs } from "./setup-owner.ts";
import { SetupService } from "./setup-service.ts";
import { PreparedService } from "./prepared-service.ts";
import { startSupervisor, type SupervisorOptions } from "#server/supervisor/supervisor.ts";
import { personHere } from "./web-operator.ts";

const PUBLIC_DIR = fileURLToPath(new URL("../../web/public/", import.meta.url));
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
/** Read once, by the names that are there: no path of a request is ever looked up in a folder. */
export const pageFiles = (): Map<string, { type: string; body: string }> => new Map(readdirSync(PUBLIC_DIR, { withFileTypes: true }).filter((e) => e.isFile() && extname(e.name) in TYPES).map((e) => [e.name, { type: TYPES[extname(e.name)]!, body: readFileSync(join(PUBLIC_DIR, e.name), "utf8") }]));

/** r61 part 4: what the front door answers for the workshop, whether a factory runs or not: Health, the settings, and which factories there are. */
const ofWorkshop = (hostDir: string, configDir: string, owner?: Runs, ends: (() => void)[] = []): Pick<Parameters<typeof openDoor>[0], "workshop" | "health" | "asked"> => ({
  asked: () => new TeamService({ hostDir, configDir, me: () => personHere(hostDir, configDir), factories: () => [], changed: () => {} }).asked(),
  health: () => needsALook(hostDir),
  workshop: ({ look, factories }) => {
    const me = (): string => personHere(hostDir, configDir), places = () => factories.places(), machine = new Machine(look), setup = new SetupService({ hostDir, configDir, me, machine, changed: look, ...(owner ? { owner } : {}), factories: () => places().map((p) => ({ id: p.id, store: p.store, behind: factories.behind(p.id) })) }), exporter = new Exporter({ hostDir, factories: places, changed: look }).start(), version = new VersionService({ changed: look }), demo = new DemoService(); ends.push(() => version.end(), () => void demo.end(), () => setup.end(), () => exporter.stop());
    return [...setup.routes(), ...new HealthService({ hostDir, configDir, me, factories: places, changed: look, machine }).routes(), ...new PolicyService({ hostDir, configDir, me, factories: places, changed: look, exporter }).routes(), ...new AgentService({ hostDir, configDir, me, changed: look }).routes(), ...new PreparedService({ hostDir, me, factories: places, changed: look }).routes(), ...new EditorService({ hostDir, configDir, me, changed: look }).routes(), ...version.routes(), ...demo.routes(), ...new FactoryListService({ hostDir, configDir, shown: () => places().map((p) => ({ id: p.id, store: p.store, runs: factories.behind(p.id) !== null })), changed: look }).routes(), ...new TeamService({ hostDir, configDir, me, factories: places, changed: look }).routes(), ...new RosterService({ hostDir, configDir, me, changed: look }).routes(), ...new ExploreService({ hostDir, configDir, me, changed: look }).routes()];
  },
});
/** `ends`: what is to be ended with it, for whoever ends more than the door. Without it, the door ends it when it closes. */
export async function workshopDoor(hostDir: string, configDir: string, port?: number, owner?: Runs, given?: (() => void)[]): Promise<Door> {
  const ends = given ?? [], door = await openDoor({ dir: hostDir, hostDir, me: () => personHere(hostDir, configDir), alone: false, factories: () => factoriesOf(hostDir, configDir), files: pageFiles(), started: owner ? "kiln init" : "kiln workshop start", ...ofWorkshop(hostDir, configDir, owner, ends), ...(port === undefined ? {} : { port }) });
  return given ? door : { ...door, close: async () => { for (const end of ends) end(); await door.close(); } };
}

export interface Workshop { door: Door; close(): Promise<void> }
export const BUDGET_BYTES = 64 * 1024 * 1024 * 1024; // the same documented default that `real-workers.ts` uses when the settings name none
/** r61 T058: the workshop's own process and its front door, for `kiln workshop start` and `kiln init`. `owner`: whoever runs the factory with it. */
export async function openWorkshop(o: { hostDir: string; configDir: string; repoRoot: string; budgetBytes?: number; port?: number; webPort?: number; health?: SupervisorOptions["health"]; owner?: Runs }): Promise<Workshop> {
  let opened: (d: Door | null) => void = () => {}; const open = new Promise<Door | null>((yes) => { opened = yes; }), ends: (() => void)[] = [];
  // an owner that starts while the door is being opened waits for it
  const supervisor = await startSupervisor({ hostDir: o.hostDir, repoRoot: o.repoRoot, budgetBytes: o.budgetBytes ?? BUDGET_BYTES, port: o.port, health: o.health, onOwnerUp: async (id, store) => { const d = await open; if (!d) return null; await d.factories.up({ id, name: id, store }); return { address: `http://127.0.0.1:${d.port}/` }; } });
  try { const door = await workshopDoor(o.hostDir, o.configDir, o.webPort, o.owner, ends); opened(door); return { door, close: async () => { for (const end of ends) end(); await Promise.all([door.close(), supervisor.close()]); } }; } catch (e) { opened(null); await supervisor.close(); throw e; }
}

/** What an owner prints. When a workshop runs, its door serves this factory too; otherwise the owner opens one of its own, with the same pages. */
export async function doorForOwner(o: { storeDir: string; hostDir: string; configDir: string; factoryId: string }): Promise<{ url: string; door: Door | null; notes: string[] }> {
  const again = process.env[WAITS] !== undefined; delete process.env[WAITS]; if (again) for (const end = Date.now() + 60_000; Date.now() < end; await new Promise((y) => setTimeout(y, 200))) try { (await connect(channelSocketPath(o.hostDir))).close(); break; } catch { /* r32: the workshop starts again too, and is not back yet */ }
  try {
    const client = await connect(channelSocketPath(o.hostDir));
    try {
      const at = await client.ownerUp(o.factoryId, resolve(o.storeDir));
      if (at) return { url: `${at.address}`, door: null, notes: ["the workshop runs, and its address shows this factory too. `kiln workshop start` printed the whole address"] };
    } finally { client.close(); }
  } catch { /* no workshop runs, or one of before r61 */ }
  const known = (): Known[] => { const f = factoriesOf(o.hostDir, o.configDir).find((k) => resolve(k.store) === resolve(o.storeDir)); return [f ?? { id: o.factoryId, name: o.factoryId, store: resolve(o.storeDir) }]; };
  const ends: (() => void)[] = [], door = await openDoor({ dir: resolve(o.storeDir), hostDir: o.hostDir, me: () => personHere(o.hostDir, o.configDir), alone: true, factories: known, files: pageFiles(), started: "kiln owner", ...ofWorkshop(o.hostDir, o.configDir, undefined, ends) });
  return { url: door.url, door: { ...door, close: async () => { for (const end of ends) end(); await door.close(); } }, notes: door.notes };
}
