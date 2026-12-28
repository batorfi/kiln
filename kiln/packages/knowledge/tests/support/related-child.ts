// r64 T011: a process of its own that decides on a relation and is killed outright at one point, or comes after such a kill and does it again.
import { appendFileSync } from "node:fs";
import { openFactory } from "#durable/factory.ts";
import { decideRelated, follow, type Doing } from "#knowledge/related/decide.ts";

const [store, factory, workshop, point, key, doing] = process.argv.slice(2), f = await openFactory({ store, vaultPath: factory, workshopVaultPath: workshop });
await f.ready;
const p = { f, vaults: { factory, workshop }, scope: "factory" as const, storeDir: store, at: (now: string): void => { if (now === point) process.kill(process.pid, "SIGKILL"); } };
if (doing === "follow") await follow(p); else appendFileSync(`${store}.answers`, `${JSON.stringify(await decideRelated(p, key, "human@anna", JSON.parse(doing) as Doing))}\n`);
await f.close();
