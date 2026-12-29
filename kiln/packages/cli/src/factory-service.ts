// r61 T043 (FR-030): which factories this workshop shows. Putting one on the list and taking it off, as `kiln workshop register` and `retire` do. Neither touches a file of the factory.
import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { STORE_FILE } from "#durable/library/open.ts";
import { enterFactory, retireFactory, WorkshopStore, type FactoryRegistryEntry } from "#server/factory-registry.ts";
import { meetingsOnce, type OnBoard } from "#contracts/meetings.ts";
import { hasRecord } from "#server/records.ts";
import { withReader } from "#durable/record/tools.ts";
import type { MeetsDocData } from "#durable/types.ts";
import { meetKey } from "#durable/walk/meet.ts";
import { Board } from "#server/board-port.ts";
import type { Known } from "#server/door/factories.ts";
import { nameOf, refId, sideOf, type SideView } from "./meet-view.ts";
import type { Route } from "#server/http.ts";
import { Fault, twice } from "./confirm.ts";
import { act, look, only, text, type Fields } from "./web-acts.ts";
import { mayShow } from "./viewer.ts";
const at = (dir: string): string => { try { return realpathSync(dir); } catch { return resolve(dir); } };
/** Those of `kiln init` are registered beside the settings, the others with the workshop itself. */
export const registries = (hostDir: string, configDir: string): string[] => [hostDir, join(configDir, "workshop")].filter((d) => existsSync(join(d, "workshop.sqlite")));
/** The factories of a workshop. Those of `kiln init` are registered beside the settings, the others with the workshop itself. */
export function factoriesOf(hostDir: string, configDir: string): Known[] {
  const out: Known[] = [];
  for (const dir of registries(hostDir, configDir)) {
    const store = new WorkshopStore(dir);
    try { for (const f of store.listFactories()) if (f.status === "active" && !out.some((k) => resolve(k.store) === resolve(f.store))) out.push({ id: f.factoryId, name: f.name, store: f.store }); } finally { store.close(); }
  }
  return mayShow(out, (k) => k.store);
}
const inside = <T>(dir: string, use: (s: WorkshopStore) => T): T => { const s = new WorkshopStore(dir); try { return use(s); } finally { s.close(); } };

export interface MetSide { id: string; /** Null: restricted. */ name: string | null; feature: string | null; factory: string; /** Its page is under this address. Null: this door does not know it. */ at: string | null; runs: boolean; does: SideView }
export interface MetView { project: string; path: string; sides: [MetSide, MetSide]; since: number | null; /** Who waits for whom, among these two. */ waits: string | null }
export interface Meetings { at: number; compared: { project: string; features: number }[]; meetings: MetView[]; /** Other waits: two that have no file in common. */ waits: string[] }
/** From the board alone, so also of factories that do not run. Only since when they meet stands in their records. */
export async function meetingsOf(hostDir: string, shown: { id: string; store: string; runs: boolean }[], now = Date.now()): Promise<Meetings> {
  if (!existsSync(join(hostDir, "workshop.sqlite"))) return { at: now, compared: [], meetings: [], waits: [] };
  const board = new Board(hostDir); let all: OnBoard[], met: ReturnType<typeof meetingsOnce>; try { all = mayShow(board.all(undefined, now), (o) => o.store); met = meetingsOnce(all, (p) => board.quiet(p).map((q) => q.path)); } finally { board.close(); }
  const going = all.filter((o) => !["merged", "dropped", "failed"].includes(o.state)), waitsFor = (a: OnBoard, b: OnBoard): boolean => a.waitsFor?.store === b.store && a.waitsFor.feature === b.feature, says = (a: OnBoard, b: OnBoard): string => (a.factory === b.factory ? `${nameOf(a.title)} waits for ${nameOf(b.title)}` : `${a.factory} waits for ${b.factory}`);
  const since = async (a: OnBoard, b: OnBoard): Promise<number | null> => (hasRecord(a.store) ? await withReader(a.store, (r) => r.snapshot<MeetsDocData>("kiln.meets", a.feature)).then((d) => d?.met?.[meetKey(b)]?.at ?? null, () => null) : null);
  const side = (o: OnBoard, does: SideView): MetSide => { const f = shown.find((x) => at(x.store) === at(o.store)); return { id: refId(o), name: o.title, feature: o.title === null ? null : o.feature, factory: o.factory, at: f?.id ?? null, runs: f?.runs ?? false, does }; };
  const meetings = (await Promise.all(met.map(async ({ a, b, meeting }) => { const ats = (await Promise.all([since(a, b), since(b, a)])).filter((x) => x !== null), waits = waitsFor(a, b) ? says(a, b) : waitsFor(b, a) ? says(b, a) : null; return meeting.files.map((f): MetView => ({ project: a.projectName, path: f.path, sides: [side(a, sideOf(f.here)), side(b, sideOf(f.there))], since: ats.length > 0 ? Math.min(...ats) : null, waits })); }))).flat();
  return { at: now, compared: [...new Set(going.map((o) => o.project))].map((p) => { const of = going.filter((o) => o.project === p); return { project: of[0]!.projectName, features: of.length }; }), meetings: meetings.sort((x, y) => (y.since ?? 0) - (x.since ?? 0)), waits: going.flatMap((a) => { const b = a.waitsFor && going.find((o) => waitsFor(a, o)); return b && !met.some((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a)) ? [`${says(a, b)}.`] : []; }) };
}

export interface FactoryListDeps { hostDir: string; configDir: string; /** As the front door shows them. */ shown: () => { id: string; store: string; runs: boolean }[]; changed: () => void }
export class FactoryListService {
  private readonly d: FactoryListDeps;
  constructor(d: FactoryListDeps) { this.d = d; }
  private all(): (FactoryRegistryEntry & { dir: string })[] { return registries(this.d.hostDir, this.d.configDir).flatMap((dir) => inside(dir, (s) => s.listFactories().map((f) => ({ ...f, dir })))); }

  /** Those that were taken off, so that one can be put back without looking for its folder. */
  async list(): Promise<object> { const all = this.all(), on = new Set(all.filter((f) => f.status === "active").map((f) => at(f.store))), seen = new Set<string>(); return { on: all.filter((f) => f.status === "active").map((f) => ({ name: f.name, folder: f.store, id: this.d.shown().find((x) => at(x.store) === at(f.store))?.id ?? f.factoryId })), off: all.filter((f) => f.status === "retired" && !on.has(at(f.store)) && !seen.has(at(f.store)) && Boolean(seen.add(at(f.store)))).map((f) => ({ name: f.name, folder: f.store, at: f.retiredAt, there: existsSync(join(f.store, STORE_FILE)) })) }; }

  private async add(a: Fields): Promise<object> {
    only(a, ["folder", "name"]); const said = text(a, "folder", 1000, true, "name the folder of the factory")!.trim(), name = text(a, "name", 60, true, "give it a name")!.trim(), path = said.startsWith("~/") ? join(homedir(), said.slice(2)) : said;
    if (!/[\p{L}\p{N}]/u.test(name) || /[\p{Cc}\p{Cf}]/u.test(name)) throw new Fault(400, "a name has letters or numbers", { field: "name" });
    if (!isAbsolute(path)) throw new Fault(400, "write the whole path of the folder, from the start of the disk", { field: "folder" });
    const store = [path, join(path, "store")].map((p) => resolve(p)).find((p) => existsSync(join(p, STORE_FILE))); if (!store) throw new Fault(422, "there is no factory in this folder. Setup makes a new one", { field: "folder" });
    const all = this.all(), known = all.find((f) => at(f.store) === at(store)); if (all.some((f) => f.status === "active" && at(f.store) === at(store))) throw new Fault(409, "this factory is on the list already", { field: "folder", stale: true });
    if (all.some((f) => f.status === "active" && f.name.toLowerCase() === name.toLowerCase())) throw new Fault(409, "another factory has this name", { field: "name" });
    const dir = known?.dir ?? this.d.hostDir, put = inside(dir, (s) => enterFactory(dir, s, known?.store ?? store, name)); this.d.changed(); return { done: "add", id: put.factoryId, name };
  }
  private async take(a: Fields): Promise<object> {
    only(a, ["factory"]); const id = text(a, "factory", 200, true, "choose a factory")!, shown = this.d.shown().find((x) => x.id === id), f = shown && this.all().find((x) => x.status === "active" && at(x.store) === at(shown.store)); if (!f) throw new Fault(404, "this factory is not on the list any more", { stale: true });
    return twice(a, { title: `Take ${f.name} off the list?`, says: [`Its files stay where they are: ${f.store}. Nothing in them is changed.`, "Its features, its record and what waits there are not shown any more, until you put it back.", ...(shown.runs ? ["It runs now, and goes on. It leaves the list when it ends."] : [])] }, [f.factoryId, f.store, f.dir, shown.runs], async () => { inside(f.dir, (s) => retireFactory(f.dir, s, f.factoryId)); this.d.changed(); return { done: "take-off", folder: f.store }; });
  }
  /** r66 (FR-021): each meeting of this machine once, and who waits for whom. */
  async meetings(): Promise<Meetings> { return meetingsOf(this.d.hostDir, this.d.shown()); }
  async act(a: Fields): Promise<object> { if (a.act === "add") return this.add(a); if (a.act === "take-off") return this.take(a); throw new Fault(400, "KILN does not know this here"); }
  routes(): Route[] { return [look("/factories", () => this.list()), look("/factories/meetings", () => this.meetings()), act("/factories/act", (a) => this.act(a))]; }
}
