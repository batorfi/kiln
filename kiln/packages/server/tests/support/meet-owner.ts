// r66 T024: an owner with the real board of this machine, ended at a named point. The trial itself is played. `node meet-owner.ts <dir> <point> <what>`.
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Factory } from "#durable/factory.ts";
import type { TogetherApi } from "#durable/types.ts";
import { othersOn } from "#server/board-port.ts";
import { walkTo } from "../../../durable/tests/walk/support.ts";
import { approveSafePoint, ME } from "../../../durable/tests/walk/support-child/building.ts";
import { openPlayed, whole } from "../../../durable/tests/walk/support-child/feature-owner.ts";
import { approveRoadmap, openRoadmap, withRows } from "../../../durable/tests/walk/support-child/roadmap.ts";
import { newRepo } from "../../../workshop/tests/support/pairs.ts";

export const PLAN = "gate:retry:4-plan:1", MERGE = "gate:retry:9-pr:1", FOR = { store: "/other", feature: "vouchers" };
const boardOf = (dir: string, store: string) => { const repo = join(dir, "repo"); if (!existsSync(repo)) { mkdirSync(join(dir, "host"), { recursive: true }); newRepo(repo); } return othersOn({ hostDir: join(dir, "host"), store, factory: store === "/me" ? "billing" : "shop-web", repo, looksMs: 20 }); };
export const mine = (dir: string) => boardOf(dir, "/me"), theirs = (dir: string) => boardOf(dir, "/other");
export const vouchers = (x: object = {}) => ({ feature: "vouchers", title: "Vouchers", branch: "v", head: "v1", base: "b", baseName: "main", documents: "specs/002-vouchers", gate: "7-verification", gateName: "Verification", place: 10, places: 12, round: 1, state: "working" as const, task: null, of: null, built: true, planned: [], changed: ["src/v.ts"], began: 1, since: Date.now(), at: Date.now(), ...x });
export function openMeet(dir: string, at?: string): Promise<Factory> {
  const together: TogetherApi = { main: async () => "m1", try: async (_c, x) => { x.began(); appendFileSync(join(dir, "tried.txt"), "x"); return { state: "fails", ms: 1, command: "npm test", says: "no" }; } };
  return openPlayed(dir, { ...whole(dir), others: mine(dir), together, ...(at ? { at } : {}) });
}
export async function toPlan(f: Factory): Promise<void> { await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); await approveRoadmap(f, "retry"); await walkTo(f, "retry", "4-plan"); }
export async function toMerge(f: Factory): Promise<void> { await walkTo(f, "retry", "5-checkpoint"); await f.allowCommands("retry", "allow", ME, { commands: ["npm test"] }); await approveSafePoint(f); await walkTo(f, "retry", "9-pr"); }
if (process.argv[1] === import.meta.filename) {
  setInterval(() => {}, 1000); const [, , dir, at, what] = process.argv as [string, string, string, string, string]; await theirs(dir).tell([vouchers()], true); const f = await openMeet(dir, at); await f.ready; await toPlan(f);
  if (what === "pair") await toMerge(f); if (what === "quiet") await f.meetAct(null, "k", ME, { do: "quiet", path: "src", on: true });
  if (what === "wait" || what === "end") await f.meetAct(PLAN, "k", ME, { do: "wait", for: FOR }); if (what === "end") await f.meetAct(PLAN, "e", ME, { do: "end-wait" }); if (what === "merged") { await f.meetAct(PLAN, "k", ME, { do: "wait", for: FOR }); await theirs(dir).tell([vouchers({ state: "merged" })]); }
  await new Promise(() => {});
}
