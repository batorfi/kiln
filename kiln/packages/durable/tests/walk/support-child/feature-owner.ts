// A process that owns a factory whose features KILN builds itself, with played models and a played copy. It ends itself at a chosen point, as a crash would.
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { openFactory, type Factory } from "#durable/factory.ts";
import type { FeatureStart, FeatureWorkApi, Purse } from "#durable/types.ts";
import { createLane } from "#lane/lane-task.ts";
import { rolesNeeded } from "#contracts/flow/work.ts";
import { v2 } from "#contracts/flow/v2.ts";

export const ROLES = Object.fromEntries(rolesNeeded(v2).map((r) => [r, { model: "played", roleVersion: 1 }]));
/** Writes down each copy that it really makes. */
export function playedWork(dir: string, o: { missing?: string[]; fails?: string; look?: Partial<FeatureStart> } = {}): FeatureWorkApi {
  return {
    start: async () => ({ roles: ROLES, missing: o.missing ?? [], ...o.look }),
    begin: async (feature, title) => { if (o.fails) throw new Error(o.fails); const place = join(dir, "copy", feature); if (!existsSync(place)) { mkdirSync(place, { recursive: true }); appendFileSync(join(dir, "copies.txt"), `${feature}\n`); } return { place, branch: title.toLowerCase().replaceAll(" ", "-"), base: "c0ffee", baseName: "main", documents: `specs/001-${feature}` }; },
    prepare: async (_c, p) => ({ documents: p.documents.filter((d) => d.endsWith("/concept.md")).map((path) => ({ path, digest: "d".repeat(64) })), ...(p.command ? { command: { text: `HOW TO ${p.command}: ${p.words}`, source: `speckit.${p.command}.md`, digest: "e".repeat(64), writes: [`specs/001/${p.command}/**`], hooks: ["after_specify: speckit.git.commit"] } } : {}) }),
  };
}
export const turnsIn = (dir: string): { role: string; brief: string }[] => (existsSync(join(dir, "turns.txt")) ? readFileSync(join(dir, "turns.txt"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { role: string; brief: string }) : []);
/** How many requests were really sent. */
export const sentIn = (dir: string): number => (existsSync(join(dir, "sent.txt")) ? readFileSync(join(dir, "sent.txt"), "utf8").length : 0);
export async function openPlayed(dir: string, o: { at?: string; missing?: string[]; fails?: string; work?: false; turn?: (role: string) => object; pays?: { most: number; real: number }; look?: Partial<FeatureStart> } = {}): Promise<Factory> {
  const lane = createLane(), judges = v2.roster.judges;
  const workers = { runTurn: async (i: { role: string; brief?: string; workspace: string; purse?: Purse }) => { if (o.pays) { const id = await i.purse!.reserve(o.pays.most); if (id === null) throw new Error("no room"); appendFileSync(join(dir, "sent.txt"), "x"); await i.purse!.settle(id, o.pays.real); } appendFileSync(join(dir, "turns.txt"), `${JSON.stringify({ role: i.role, brief: i.brief ?? "", workspace: i.workspace })}\n`); return { kind: "done", result: { label: i.role, results: ["done"], ...(judges.includes(i.role) ? { verdict: "approve" } : {}), ...(o.turn?.(i.role) ?? {}) } }; } };
  return openFactory({ store: join(dir, "s"), lane: lane.api, tasks: lane.kinds, workers: workers as never, factoryId: "shop", ...(o.work === false ? {} : { work: playedWork(dir, o) }), ...(o.at ? { hooks: { at: (p: string) => { if (p === o.at) { writeFileSync(join(dir, "killed"), p); process.kill(process.pid, "SIGKILL"); } }, fault() {} } } : {}) });
}
if (process.argv[1] === import.meta.filename) {
  setInterval(() => {}, 1000); // nothing else keeps this process alive while it waits
  const [, , dir, at] = process.argv, f = await openPlayed(dir!, { at, ...(process.argv[5] === "pays" ? { pays: { most: 1, real: 0.25 } } : {}) }); await f.ready; const { approveRoadmap, openRoadmap, withRows } = await import("./roadmap.ts");
  if (process.argv[4] === "open") { await withRows(f, [{ id: "retry", short: "Retry a payment" }]); await openRoadmap(f); }
  await approveRoadmap(f, "retry"); await f.walks.next("retry"); await f.close(); process.exit(0);
}
