// r36: which record a reading command means: the factory named with --in, a record named with --store, or the only factory there is.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { hasRecord } from "#server/records.ts";
import { DEFAULT_CONFIG_DIR } from "./editor-service.ts";
import { factoryHome } from "./factory-home.ts";
import { factoriesOf } from "./factory-service.ts";
import { named } from "./team-words.ts";
import { personHere } from "./web-operator.ts";

export interface Of { store: string; /** The name under which its requests to models stand. */ own: string; name: string; hostDir: string; me: string }
/** Which record is meant. A text: why KILN cannot tell. */
export function recordOf(f: Record<string, string>): Of | string {
  const hostDir = resolve(f["host-dir"] ?? DEFAULT_HOST_STORE_PATH), configDir = resolve(f["config-dir"] ?? DEFAULT_CONFIG_DIR), me = personHere(hostDir, configDir), all = existsSync(hostDir) ? factoriesOf(hostDir, configDir) : [];
  if (f.store !== undefined && f.in !== undefined) return "give --in or --store, not both";
  if (f.store !== undefined) { const store = resolve(f.store), k = all.find((x) => resolve(x.store) === store); return hasRecord(store) ? { store, own: k?.id ?? factoryHome(store)?.factoryId ?? "default", name: k?.name ?? store, hostDir, me } : `there is no record at ${store}`; }
  const some = f.in === undefined ? all : all.filter((x) => x.id === f.in || x.name.toLowerCase() === f.in!.toLowerCase()), list = all.map((x) => named(x.name)).join(", ") || "none";
  if (some.length !== 1) return f.in === undefined ? (all.length === 0 ? "this workshop has no factory. --store names a record" : `say which factory with --in: ${list}`) : some.length === 0 ? `this workshop has no factory "${named(f.in)}". It has: ${list}` : `more than one factory is called "${named(f.in)}". Give its id: ${some.map((x) => x.id).join(", ")}`;
  const k = some[0]!; return hasRecord(k.store) ? { store: k.store, own: k.id, name: k.name, hostDir, me } : `${named(k.name)} has no record yet`;
}
