// A factory in its own process that runs one research and is killed (SIGKILL) the n-th time it reaches a named point. Arguments: world as JSON, session id, point or "-", n, log of replies.
import { appendFileSync } from "node:fs";
import { openResearch, reply } from "./research.ts";

const [world, id, point, n, log] = process.argv.slice(2);
let left = Number(n);
const READ = { tool: "read-source", args: { ref: "code:src/lease.ts" } };
const DONE = JSON.stringify({ findings: [{ text: "thirty", sources: ["S1"] }], confidence: { level: "high", why: "read" }, notFound: [] });
const o = await openResearch(JSON.parse(world), (i) => { appendFileSync(log, `${i.checkpoint.toolCalls?.length ?? 0}\n`); return reply(i, [READ, READ, DONE]); }, {
  at: (p: string) => { if (p === point && --left === 0) process.kill(process.pid, "SIGKILL"); }, fault() {},
} as never);
await o.f.bench.start(id);
while (o.store.session(id)!.state !== "complete") await new Promise((r) => setTimeout(r, 20));
while (!(await o.f.tasks.list()).every((t) => t.kind !== "kiln.bench" || t.status === "terminal")) await new Promise((r) => setTimeout(r, 20));
await o.close();
