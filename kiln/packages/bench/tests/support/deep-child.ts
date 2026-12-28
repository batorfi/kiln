// r67 T016: a process that carries a deep research on, and is ended outright at the nth time of one point. What it asks of the model and the sites is counted by the parent's played sites and a file.
import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { briefOf } from "#bench/deep/brief.ts";
import { openFactory } from "#durable/factory.ts";
import { createBench } from "#bench/session-task.ts";
import { BenchStore } from "#bench/store.ts";
import * as review from "#bench/deep/review.ts";
import { approved, BRIEF, rig } from "./deep.ts";
import { smallLane, type Bed } from "./factory.ts";
import { PUBLIC } from "./site.ts";
import { STEPS } from "#bench/deep/steps/index.ts";

const [root, port, point, nth, replies] = process.argv.slice(2) as [string, string, string, string, string];
const bench = new BenchStore(join(root, "home")), bed = { home: join(root, "home"), bench } as Bed;
const net = { resolve: async () => [PUBLIC], dial: () => ({ host: "127.0.0.1", port: Number(port), plain: true }) };
const r = rig(bed, { steps: STEPS, sites: { net } as never, pages: [{ id: "vision", title: "Vision", version: 2, text: "fitters work in cellars", restricted: false }] });
let seen = 0;
const module = createBench({ store: bench, handlers: {}, ...r.deps });
const f = await openFactory({
  store: join(root, "factory"), lane: smallLane(), factoryId: "alpha", tasks: module.kinds, bench: module.port,
  workers: { runTurn: async (i) => { const out = await r.script(i); appendFileSync(replies, `${/^Step: (\S+)/.exec(i.brief)![1]}\n`); return out; } },
  hooks: { at: async (p: string) => { if (p === point && ++seen === Number(nth)) process.kill(process.pid, "SIGKILL"); } } as never,
});
await f.ready;
const { deep } = bench, id = deep.all()[0]?.id ?? approved(bed, r, { usd: 5, brief: briefOf({ ...BRIEF, factory: "billing", pages: [{ id: "vision", title: "Vision", version: 2, read: true }] }) });
if (deep.must(id).state !== "review" || deep.versions(id).length === 0) await r.run(f, id);
if (deep.comments(id).length === 0) review.comment(deep, id, { part: "chapter-1/1", text: "Still true?" });
if (deep.must(id).state === "review" && deep.comments(id, "open").length > 0) review.revise(deep, id);
await r.run(f, id);
await f.close(); bench.close();
