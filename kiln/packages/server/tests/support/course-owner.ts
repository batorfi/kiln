// r69 T032: a process that owns a factory whose worker writes its course without end, until it is killed. Begun again on the same store, the step goes on and ends.
import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { makeCourses } from "#server/insight/course.ts";
import { moveHere, walkTo } from "../../../durable/tests/walk/support.ts";
import { openPlayed, whole } from "../../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../../durable/tests/walk/support-child/roadmap.ts";

setInterval(() => {}, 1000);
const [, , dir, hostDir] = process.argv as [string, string, string, string], again = existsSync(join(dir, "begun"));
const f = await openPlayed(dir, { ...whole(dir), courses: makeCourses(hostDir), acts: async ({ role, note }) => { if (role !== "worker") return; note({ k: "ask", n: 1, most: 60, ms: 120_000, tokens: 1000, model: "played" }); for (let i = 0; again ? i < 3 : true; i++) { note({ k: "text", n: 1, add: `${again ? "b" : "a"}${i} ` }); appendFileSync(join(dir, "noted.txt"), `${again ? "b" : "a"}${i}\n`); await new Promise((r) => setTimeout(r, 4)); } } });
await f.ready;
if (!again) {
  await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "5-checkpoint"); await f.allowCommands("retry", "allow", "human@anna", { commands: ["npm test"] }); writeFileSync(join(dir, "begun"), "");
  for (;;) { const v = await f.walks.state("retry"), r = v.openGate?.gateKey === "5-checkpoint" ? (await moveHere(f, "retry", v as never, { kind: "approve" }, `go${Math.random()}`)).outcome : null; if (!r || r.status === "committed") break; await new Promise((ok) => setTimeout(ok, 20)); } await new Promise(() => {});
}
await walkTo(f, "retry", "6-review"); await f.close(); process.exit(0);
