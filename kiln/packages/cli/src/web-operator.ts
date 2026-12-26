// r61 T016 (FR-008, research R7): who acts in the browser. It is the person whose workshop this is, as at the Bench. No request can name somebody else.
import { existsSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { actorFor } from "#contracts/events/grammar.ts";
import { readWorkshopConfig } from "#record/config/read.ts";
import { BenchStore } from "#bench/store.ts";

/** What acts of the browser were recorded as before r61. It stands in old records and is only recognised. */
export const WEB_OPERATOR = "human@web";
/** What a request reads that says who acts: that is refused, not passed over, so nobody believes it was heard. */
export const NO_NAME = "KILN knows who you are: a request cannot name the person";
export const namesSomebody = (body: unknown): boolean => typeof body === "object" && body !== null && ["decidedBy", "armedBy", "by", "actor", "person"].some((k) => Object.hasOwn(body, k));
/** The name in the settings, or whoever used this workshop first: the same rule as `openDesk`. */
export function personHere(hostDir: string, configDir: string): string {
  let named: unknown; try { named = readWorkshopConfig(configDir)?.owner; } catch { /* the settings say it themselves when they cannot be read */ }
  if (typeof named === "string" && named !== "") return actorFor(named);
  if (!existsSync(join(hostDir, "bench", "bench.db"))) return actorFor(userInfo().username); // r36: to ask who it is does not make a bench
  const store = new BenchStore(hostDir); try { return actorFor(store.setting("owner") ?? userInfo().username); } finally { store.close(); }
}
