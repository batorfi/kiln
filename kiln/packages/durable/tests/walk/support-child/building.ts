// A feature that is built with played models, commands and commits: brought to the safe point and over it.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import { withReader } from "#durable/record/tools.ts";
import type { BuildDocData } from "#durable/tasks/build-task.ts";
import { moveHere, walkTo } from "../support.ts";
import { openPlayed, turnsIn, whole } from "./feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "./roadmap.ts";

export const ME = "human@anna", linesIn = (p: string): string[] => (existsSync(p) ? readFileSync(p, "utf8").split("\n").filter(Boolean) : []), built = (dir: string) => linesIn(join(dir, "built.txt")).map((l) => JSON.parse(l) as { steps: string[]; files: string[]; subject: string; body: string });
export const plan = (dir: string, n = 1): Promise<BuildDocData | undefined> => withReader(join(dir, "s"), (r) => r.snapshot("kiln.build", `retry:${n}`)) as Promise<BuildDocData | undefined>;
export async function approveSafePoint(f: Factory, key = "go"): Promise<void> { for (let i = 0; i < 400; i++) { const v = await f.walks.state("retry"); if (v.openGate?.gateKey !== "5-checkpoint") return; const r = await moveHere(f, "retry", v as never, { kind: "approve" }, `${key}${i}`); if (r.outcome.status === "committed") return; await new Promise((ok) => setTimeout(ok, 15)); } throw new Error("the safe point was never ready"); }
export async function begun(run: (f: Factory, dir: string) => Promise<void>, o: Parameters<typeof whole>[1] & { /** What the person said at the Roadmap gate. */ admit?: object; /** Happens beside the build: approving the safe point waits until the build stands. */ during?(f: Factory): Promise<void>; /** Told where the factory is, before anything begins. */ where?(dir: string): void } = {}, commands = ["npm test"]): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), "k63b-")), f = await openPlayed(dir, whole(dir, o)); o.where?.(dir);
  try { await f.ready; await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry", o.admit); await walkTo(f, "retry", "5-checkpoint"); await f.allowCommands("retry", "allow", ME, { commands }); await Promise.all([o.during?.(f), approveSafePoint(f)]); await run(f, dir); } finally { await f.close().catch(() => {}); rmSync(dir, { recursive: true, force: true }); }
}
export const events = async (f: Factory, type: string) => (await f.inspect()).outbox.filter((e) => e.type === type), next = (f: Factory) => f.walks.next("retry", "gate:retry:5-checkpoint:1"), workers = (dir: string): string[] => turnsIn(dir).filter((t) => t.role === "worker").map((t) => t.brief);
export const turnsOf = (dir: string, role: string): string[] => turnsIn(dir).filter((t) => t.role === role).map((t) => t.brief);
