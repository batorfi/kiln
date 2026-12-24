// r60 T050: a factory in a process of its own, that is killed at one point. usage: concept-child.ts <world> <compare|serve> <point|-> <nth> <log>
import { appendFileSync } from "node:fs";
import type { ConceptPinDocData } from "#durable/concept/pin.ts";
import { withReader } from "#durable/record/tools.ts";
import { FOUND, openLive, until } from "./concept.ts";
import { reply, type World } from "./research.ts";

const [world, what, point, nth, log] = process.argv.slice(2);
const w = JSON.parse(world) as World;
// a round is followed by another only when its answer could not be used
let armed = false, n = 0;
const live = await openLive(w, async (i) => { appendFileSync(log, "asked\n"); return reply(i, [point === "bench.round-committed" ? "no list" : FOUND]); }, { at: (p) => { if (armed && p === point && ++n === Number(nth)) process.kill(process.pid, "SIGKILL"); } });
armed = true;
if (what === "serve") { console.log("ready"); process.stdin.resume().once("end", () => void live.close().then(() => process.exit(0))); }
else {
  await live.bench.compareMerged();
  await until(async () => (await withReader(w.storeDir, (r) => r.snapshot<ConceptPinDocData>("kiln.concept-pin", "one")))?.compared !== undefined);
  await live.close();
  process.exit(0);
}
