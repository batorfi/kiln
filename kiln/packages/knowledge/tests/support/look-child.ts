// r64 T019: a process of its own with a look through a base, killed outright at the n-th time it comes to a point; or the one after it, in which the look goes on by itself.
import { appendFileSync } from "node:fs";
import { openFactory, type OpenOptions } from "#durable/factory.ts";
import { decideLook, drive, lookNow, resumeLooks } from "#knowledge/related/look.ts";
import { askedPage, plays } from "./look-play.ts";
import { lane } from "./related-room.ts";

const [store, factory, workshop, point, nth] = process.argv.slice(2); let n = 0;
const runTurn = async (i: { brief?: string }): Promise<unknown> => { appendFileSync(`${store}.asked`, `${i.brief!.slice(0, 6)} ${askedPage(i.brief!)}\n`); return { kind: "done", result: { label: "x", results: [plays(i.brief!)] } }; };
const f = await openFactory({ store, lane: lane(), workers: { runTurn }, vaultPath: factory, workshopVaultPath: workshop } as unknown as OpenOptions);
await f.ready;
const d = { f, vaults: { factory, workshop }, storeDir: store, model: () => "ollama:played", at: (p: string): void => { if (p === point && ++n === Number(nth)) process.kill(process.pid, "SIGKILL"); } };
if (point === "-") await resumeLooks(d); else await decideLook(d, "factory", "s1", "human@anna", { do: "look", model: "ollama:played", mostUsd: 1 });
const now = await lookNow(store, "factory"); if (now?.state === "running") await drive(d, "factory", now.id);
await f.close();
