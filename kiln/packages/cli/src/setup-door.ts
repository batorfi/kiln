// r61 T058 (research R12, contracts/front-door.md): `kiln init` as a person types it. It is the workshop with its front door, opened at the page *Setup*. As soon as there is a factory, KILN runs that too. All of it ends with this one process.
import { itRuns, whenAskedAgain } from "./start-again.ts";
import { channelSocketPath } from "#durable/channel/path.ts";
import { readAddress } from "#server/door/address.ts";
import { connect } from "#server/supervisor/channel/client.ts";
import type { FirstFactory } from "#server/setup/registry.ts";
import { openWorkshop, type Workshop } from "./front-door.ts";
import { OwnerProcess } from "./setup-owner.ts";
import { loadState } from "./setup-steps.ts";

const factoryIn = (configDir: string): FirstFactory | undefined => { try { const s = loadState(configDir).steps.first_factory as { status?: string; choices?: { factory?: FirstFactory } } | undefined; return s?.status === "done" ? s.choices?.factory : undefined; } catch { return undefined; } };
export async function setupInBrowser(o: { configDir: string; hostDir: string; port?: number }): Promise<number> {
  try { (await connect(channelSocketPath(o.hostDir))).close(); const port = readAddress(o.hostDir).address.port; console.log(`KILN runs already. Setup is on the page http://127.0.0.1:${port}/setup of the address that it printed.`); return 0; } catch { /* nobody is there, as it should be */ }
  let w: Workshop; const owner = new OwnerProcess(o.hostDir, () => w?.door.look());
  try { w = await openWorkshop({ hostDir: o.hostDir, configDir: o.configDir, repoRoot: process.cwd(), owner, ...(o.port === undefined ? {} : { webPort: o.port }) }); } catch (e) { console.error(`${(e as Error).name}: ${(e as Error).message}`); return 1; }
  const stopped = new Promise<void>((resolve) => {
    let once = false; const stop = (): void => { if (once) return; once = true; void owner.stop().then(() => w.close()).catch((e: unknown) => console.error(`stop failed: ${(e as Error).message}`)).finally(resolve); };
    process.once("SIGTERM", stop); process.once("SIGINT", stop); process.once("SIGHUP", stop); whenAskedAgain(stop); // r32
  });
  const had = factoryIn(o.configDir); if (had && !w.door.factories.places().some((p) => p.store === had.storePath && w.door.factories.behind(p.id))) owner.start(had.storePath);
  for (const n of w.door.notes) console.error(`note: ${n}`);
  console.log(`open ${w.door.url.replace("/?", "/setup?")} in your browser`); console.log("ready"); itRuns();
  await stopped;
  const made = factoryIn(o.configDir); console.log(made ? `KILN has ended, and the factory ${made.factoryId} with it. To go on: kiln init, or kiln workshop start and kiln owner --store ${made.storePath}` : "KILN has ended. To go on with setup: kiln init");
  return 0;
}
