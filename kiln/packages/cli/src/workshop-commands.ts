// r25 (HOST-1/LANE-4/WORK-6): `kiln workshop start|register|retire|list`. `start` runs the long-lived
// supervisor process (the SAME "listen, print, wait for SIGTERM/SIGINT" shape `ownerCommand` already uses);
// the others are thin channel-client calls against an already-running supervisor — the SAME connect-or-report
// convention `gateCommand` already uses for a factory's own owner channel.
import { DEFAULT_HOST_STORE_PATH } from "#durable/paths.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { ConfigParseError, readConfig } from "#record/config/read.ts";
import { checkHealth, type Fault } from "#record/config/schema.ts";
import { connect } from "#server/supervisor/channel/client.ts";
import { startSupervisor } from "#server/supervisor/supervisor.ts";
import type { Door } from "#server/door/door.ts";
import { flags, need } from "./cli-flags.ts";
import { workshopDoor } from "./front-door.ts";

const USAGE = `usage: kiln workshop start [--host-dir <path>] [--repo-root <path>] [--budget-bytes <n>] [--port <n>] [--config-dir <path>] [--web-port <n>]
                 serves all factories of this workshop at one address, which stays the same. --port is the one of the model server
       kiln workshop register --store <path> --name <name> [--host-dir <path>]
       kiln workshop retire --factory-id <id> [--host-dir <path>]
       kiln workshop list [--host-dir <path>]`;

const DEFAULT_BUDGET_BYTES = 64 * 1024 * 1024 * 1024; // the same documented default `real-workers.ts` uses when a tree names none of its own
/** The repository's own `kiln.config/`, sibling of `kiln/` — identical resolution to `real-workers.ts`'s own `DEFAULT_CONFIG_DIR` (same nesting depth, `packages/cli/src/`). */
const DEFAULT_CONFIG_DIR = new URL("../../../../kiln.config/", import.meta.url).pathname;

function usage(why: string): number {
  console.error(`${why}\n${USAGE}`);
  return 2;
}

export async function workshopCommand(sub: string | undefined, args: string[]): Promise<number> {
  const f = flags(args);
  if ("error" in f) return usage(f.error);
  const hostDir = f["host-dir"] ?? DEFAULT_HOST_STORE_PATH;

  if (sub === "start") {
    const repoRoot = f["repo-root"] ?? process.cwd();
    const budgetBytes = f["budget-bytes"] ? Number(f["budget-bytes"]) : DEFAULT_BUDGET_BYTES;
    const port = f.port ? Number(f.port) : undefined;
    const configDir = f["config-dir"] ?? DEFAULT_CONFIG_DIR;
    // r27 (FR-003, research.md R6): health.yaml's own four overridable numbers — checked here, before the
    // watcher ever starts, "like any other configuration change" (FR-003); a malformed health.yaml refuses
    // the whole start, the SAME discipline a bad role/tier/model file already gets under `kiln check config`.
    let healthConfig: { tickIntervalMs?: number; stillLearningBelow?: number; farOutsideDeviations?: number; unknownSinceMissedTicks?: number } | undefined;
    try {
      const health = readConfig(configDir).health;
      if (health) {
        const faults: Fault[] = [];
        checkHealth(health, faults);
        if (faults.length > 0) {
          console.error(faults.map((f_) => f_.detail).join("\n"));
          return 1;
        }
        healthConfig = {
          tickIntervalMs: health.tickIntervalMs as number | undefined,
          stillLearningBelow: health.stillLearningBelow as number | undefined,
          farOutsideDeviations: health.farOutsideDeviations as number | undefined,
          unknownSinceMissedTicks: health.unknownSinceMissedTicks as number | undefined,
        };
      }
    } catch (e) {
      if (e instanceof ConfigParseError) {
        console.error(e.message);
        return 1;
      }
      throw e;
    }
    const webPort = f["web-port"] === undefined ? undefined : Number(f["web-port"]);
    if (webPort !== undefined && !(Number.isInteger(webPort) && webPort >= 1024 && webPort <= 65535)) return usage("--web-port is a number from 1024 to 65535");
    let supervisor, door: Door | undefined;
    let opened: (d: Door) => void = () => {}, failed: () => void = () => {};
    const open = new Promise<Door | null>((yes) => { opened = yes; failed = () => yes(null); });
    try {
      // r61: an owner that starts while the door is being opened waits for it
      supervisor = await startSupervisor({ hostDir, repoRoot, budgetBytes, port, health: healthConfig, onOwnerUp: async (id, store) => { const d = await open; if (!d) return null; await d.factories.up({ id, name: id, store }); return { address: `http://127.0.0.1:${d.port}/` }; } });
      door = await workshopDoor(hostDir, configDir, webPort);
      opened(door);
    } catch (e) {
      console.error(`${(e as Error).name}: ${(e as Error).message}`);
      failed();
      await supervisor?.close();
      return 1;
    }
    const stopped = new Promise<void>((resolve) => {
      const stop = (): void => void Promise.all([door!.close(), supervisor!.close()]).finally(() => resolve());
      process.once("SIGTERM", stop);
      process.once("SIGINT", stop);
    });
    for (const n of door.notes) console.error(`note: ${n}`);
    console.log("listening");
    console.log(`web: ${door.url}`);
    for (const x of door.factories.now()) console.log(`factory ${x.name}: ${x.state}`);
    console.log("ready");
    await stopped;
    return 0;
  }

  if (sub === "register" || sub === "retire" || sub === "list") {
    const wants = sub === "register" ? ["store", "name"] : sub === "retire" ? ["factory-id"] : [];
    const bad = need(f, wants);
    if (bad) return usage(bad);
    let client;
    try {
      client = await connect(channelSocketPath(hostDir));
    } catch (e) {
      console.log(JSON.stringify({ error: "unreachable", detail: (e as Error).message }));
      return 3;
    }
    try {
      const result = sub === "register" ? await client.registerFactory(f.store, f.name) : sub === "retire" ? await client.retireFactory(f["factory-id"]) : await client.listFactories();
      console.log(JSON.stringify(result));
      return 0;
    } finally {
      client.close();
    }
  }

  return usage(`unknown workshop command "${String(sub)}"`);
}
