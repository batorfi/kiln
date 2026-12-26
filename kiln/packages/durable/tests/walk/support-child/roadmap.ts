// A roadmap with rows, and the factory's own Roadmap gate, as a person decides it.
import type { Factory } from "#durable/factory.ts";
import type { Move, Outcome } from "#durable/types.ts";

export async function withRows(f: Factory, rows: { id: string; short: string; deps?: string[]; territory?: string[]; serves?: string[] }[]): Promise<void> {
  const r = await f.commands.run("rows", "roadmap.row.edit", {} as never, async (tx: any) => {
    for (const x of rows) Object.assign(await tx.doc("kiln.roadmap-row", x.id, {}), { deps: [], origin: "person", pinned: false, lastChangedBy: "person", ...x });
    Object.assign(await tx.doc("kiln.roadmap-version", "v1", {}), { versionId: "v1", rowIds: rows.map((x) => x.id), ordering: rows.map((x) => x.id), checked: { result: "pass", faults: [] }, coverage: [], at: 1 });
    return {} as never;
  });
  if (r.status === "refused") throw new Error(JSON.stringify(r));
}
export async function openRoadmap(f: Factory): Promise<void> { const r = await f.tasks.create("first", "kiln.roadmap", { factory: "shop" }, { kind: "factory" }); if (r.status === "refused") throw new Error(JSON.stringify(r)); }
/** The Roadmap gate that waits now. */
export async function roadmapGate(f: Factory): Promise<string> {
  for (let n = 0; n < 400; n++) {
    const all = await f.tasks.list(), gate = (await f.inspect()).outbox.filter((e) => e.type === "gate.opened" && e.subject.startsWith("gate:shop:gate0:")).map((e) => e.subject);
    for (const id of gate.reverse()) if ((await f.gates.state(id)).state === "waiting") return id;
    if (all.length === 0) break; await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error("no Roadmap gate waits");
}
export async function decideRoadmap(f: Factory, m: Partial<Move>, key?: string): Promise<Outcome> {
  const id = await roadmapGate(f), b = (await f.brief(id))!;
  return f.gates.submit(id, key ?? `m:${id}`, { kind: "approve", decidedBy: "human@anna", briefRef: b.briefRef, stateVersion: b.stateVersion, ...m } as Move);
}
export const approveRoadmap = (f: Factory, row: string, admit: object = {}): Promise<Outcome> => decideRoadmap(f, { admit: { row, ...admit } as never });
