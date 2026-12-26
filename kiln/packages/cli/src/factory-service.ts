// r61 T043 (FR-030): which factories this workshop shows. Putting one on the list and taking it off, as `kiln workshop register` and `retire` do. Neither touches a file of the factory.
import { existsSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { STORE_FILE } from "#durable/library/open.ts";
import { enterFactory, retireFactory, WorkshopStore, type FactoryRegistryEntry } from "#server/factory-registry.ts";
import type { Known } from "#server/door/factories.ts";
import type { Route } from "#server/http.ts";
import { Fault, twice } from "./confirm.ts";
import { act, look, only, text, type Fields } from "./web-acts.ts";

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
  return out;
}
const inside = <T>(dir: string, use: (s: WorkshopStore) => T): T => { const s = new WorkshopStore(dir); try { return use(s); } finally { s.close(); } };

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
  async act(a: Fields): Promise<object> { if (a.act === "add") return this.add(a); if (a.act === "take-off") return this.take(a); throw new Fault(400, "KILN does not know this here"); }
  routes(): Route[] { return [look("/factories", () => this.list()), act("/factories/act", (a) => this.act(a))]; }
}
