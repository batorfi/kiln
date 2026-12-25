// r61 T009 (research R1, R4): the front door as `kiln workshop start` and `kiln owner` open it. The door itself is `server/src/door/`; here are the pages it serves and the factories it knows.
import { readdirSync, readFileSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { channelSocketPath } from "#durable/channel/path.ts";
import { WorkshopStore } from "#server/feed-store.ts";
import { openDoor, type Door } from "#server/door/door.ts";
import type { Known } from "#server/door/factories.ts";
import { connect } from "#server/supervisor/channel/client.ts";
import { FactoryListService, registries } from "./factory-service.ts";
import { RosterService } from "./roster-service.ts";
import { TeamService } from "./team-service.ts";
import { ExploreService } from "./explore-service.ts";
import { HealthService, needsALook } from "./health-service.ts";
import { PolicyService } from "./policy-service.ts";
import { personHere } from "./web-operator.ts";

const PUBLIC_DIR = fileURLToPath(new URL("../../web/public/", import.meta.url));
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8" };
/** Read once, by the names that are there: no path of a request is ever looked up in a folder. */
export const pageFiles = (): Map<string, { type: string; body: string }> => new Map(readdirSync(PUBLIC_DIR, { withFileTypes: true }).filter((e) => e.isFile() && extname(e.name) in TYPES).map((e) => [e.name, { type: TYPES[extname(e.name)]!, body: readFileSync(join(PUBLIC_DIR, e.name), "utf8") }]));

/** The factories of a workshop. Those of `kiln init` are registered beside the settings, the others with the workshop itself. */
export function factoriesOf(hostDir: string, configDir: string): Known[] {
  const out: Known[] = [];
  for (const dir of registries(hostDir, configDir)) {
    const store = new WorkshopStore(dir);
    try { for (const f of store.listFactories()) if (f.status === "active" && !out.some((k) => resolve(k.store) === resolve(f.store))) out.push({ id: f.factoryId, name: f.name, store: f.store }); } finally { store.close(); }
  }
  return out;
}
/** r61 part 4: what the front door answers for the workshop, whether a factory runs or not: Health, the settings, and which factories there are. */
const ofWorkshop = (hostDir: string, configDir: string): Pick<Parameters<typeof openDoor>[0], "workshop" | "health" | "asked"> => ({
  asked: () => new TeamService({ hostDir, configDir, me: () => personHere(hostDir, configDir), factories: () => [], changed: () => {} }).asked(),
  health: () => needsALook(hostDir),
  workshop: ({ look, factories }) => {
    const me = (): string => personHere(hostDir, configDir), places = () => factories.places();
    return [...new HealthService({ hostDir, configDir, me, factories: places, changed: look }).routes(), ...new PolicyService({ hostDir, configDir, me, factories: places, changed: look }).routes(), ...new FactoryListService({ hostDir, configDir, shown: () => places().map((p) => ({ id: p.id, store: p.store, runs: factories.behind(p.id) !== null })), changed: look }).routes(), ...new TeamService({ hostDir, configDir, me, factories: places, changed: look }).routes(), ...new RosterService({ hostDir, configDir, me, changed: look }).routes(), ...new ExploreService({ hostDir, configDir, me, changed: look }).routes()];
  },
});
export const workshopDoor = (hostDir: string, configDir: string, port?: number): Promise<Door> => openDoor({ dir: hostDir, hostDir, me: () => personHere(hostDir, configDir), alone: false, factories: () => factoriesOf(hostDir, configDir), files: pageFiles(), started: "kiln workshop start", ...ofWorkshop(hostDir, configDir), ...(port === undefined ? {} : { port }) });

/** What an owner prints. When a workshop runs, its door serves this factory too; otherwise the owner opens one of its own, with the same pages. */
export async function doorForOwner(o: { storeDir: string; hostDir: string; configDir: string; factoryId: string }): Promise<{ url: string; door: Door | null; notes: string[] }> {
  try {
    const client = await connect(channelSocketPath(o.hostDir));
    try {
      const at = await client.ownerUp(o.factoryId, resolve(o.storeDir));
      if (at) return { url: `${at.address}`, door: null, notes: ["the workshop runs, and its address shows this factory too. `kiln workshop start` printed the whole address"] };
    } finally { client.close(); }
  } catch { /* no workshop runs, or one of before r61 */ }
  const known = (): Known[] => { const f = factoriesOf(o.hostDir, o.configDir).find((k) => resolve(k.store) === resolve(o.storeDir)); return [f ?? { id: o.factoryId, name: o.factoryId, store: resolve(o.storeDir) }]; };
  const door = await openDoor({ dir: resolve(o.storeDir), hostDir: o.hostDir, me: () => personHere(o.hostDir, o.configDir), alone: true, factories: known, files: pageFiles(), started: "kiln owner", ...ofWorkshop(o.hostDir, o.configDir) });
  return { url: door.url, door, notes: door.notes };
}
