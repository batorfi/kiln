// r60 T031–T033 (FR-020, FR-021): one reading of the code at one commit: the whole product (a map and a vocabulary) or one area. What will be read is known before anything is.
import { ExploreError } from "../clone.ts";
import type { Material } from "../sources.ts";
import { inferParts, partForGroups, partsForArea, partsForAreas, together, willSend, type Part, type Runner } from "./inferred.ts";
import { measurer, modulesAt, modulesNamed, type AsIsPage } from "./measured.ts";
import { areaOnMap, areaPage, mapPage, vocabularyPage } from "./page.ts";
import { moduleId } from "#scan/structure.ts";
import type { BenchStore } from "#bench/store.ts";

export interface Wanted { product: string; /** One area; else the whole product. */ area?: string; /** The text of the as-is map, approved or a draft, which names the areas. */ map?: string; /** The area's page as it stands, which names its modules. */ page?: string }
export interface Plan { wanted: Wanted; area?: { title: string; modules: Set<string> }; parts: { map: Part[]; vocabulary: Part[]; area: Part[] }; send: { files: string[]; chars: number } }

/** Names the area and cuts the work into parts. `context` null: no model is asked. */
export async function planReading(m: Material, w: Wanted, context: number | null): Promise<Plan> {
  if (m.structure === null) throw new ExploreError("this commit has not been scanned");
  const all = m.structure.modules, none = { map: [], vocabulary: [], area: [] };
  if (all.length === 0) throw new ExploreError("the scan found no modules here, so there is nothing to describe");
  if (w.area === undefined) {
    const parts = context === null ? none : { ...none, map: await partsForAreas(m, context), vocabulary: await partsForArea(m, { title: w.product, modules: all.map(moduleId) }, context, 3, "terms") };
    return { wanted: w, parts, send: context === null ? { files: [], chars: 0 } : await willSend(m, [...parts.map, ...parts.vocabulary], context) };
  }
  const known = areaOnMap(w.map ?? "", w.area, all), own = modulesNamed(w.page ?? "", all), modules = known?.modules ?? (own.size > 0 ? own : modulesAt(w.area, all));
  if (modules.size === 0) {
    const areas = [...(w.map ?? "").matchAll(/^\s*[-*]\s+\*\*(.+?)\*\*/gm)].map((x) => x[1]);
    throw new ExploreError(`there is no area, module or folder "${w.area}". ${areas.length > 0 ? `The map has: ${areas.join(", ")}. ` : ""}Modules: ${all.map(moduleId).sort().slice(0, 30).join(", ")}`);
  }
  const area = { title: known?.title ?? w.area.charAt(0).toUpperCase() + w.area.slice(1), modules }, parts = { ...none, area: context === null ? [] : await partsForArea(m, { title: area.title, modules: [...modules].sort() }, context) };
  return { wanted: w, area, parts, send: context === null ? { files: [], chars: 0 } : await willSend(m, parts.area, context) };
}

export async function readCode(m: Material, p: Plan, how?: { store: BenchStore; runner: Runner; onPart?(what: string, n: number, of: number, again: boolean): void }): Promise<AsIsPage[]> {
  const facts = measurer(m), ask = (what: string, parts: Part[]) => (how ? inferParts({ store: how.store, m, parts, runner: how.runner, onPart: (n, of, again) => how.onPart?.(what, n, of, again) }) : Promise.resolve([]));
  if (p.area) {
    const found = await ask(p.area.title, p.parts.area), measured = facts.area(p.area.modules);
    return [areaPage(p.area.title, [...unique(found.flatMap((f) => f.statements)), ...measured], found.reduce((n, f) => n + f.dropped, 0), how !== undefined)];
  }
  const modules = await ask("the modules", p.parts.map), groups = partForGroups(modules), areas = together(modules, groups ? await ask("the areas", [groups]) : []), measured = await facts.map(), map = mapPage(p.wanted.product, measured.statements, areas.areas, areas.dropped + measured.dropped);
  if (!how) return [map];
  const words = await ask("the vocabulary", p.parts.vocabulary), terms = [...new Map(words.flatMap((f) => f.terms).reverse().map((t) => [t.term.toLowerCase(), t])).values()].reverse();
  return [map, ...(terms.length > 0 ? [vocabularyPage(p.wanted.product, terms, words.reduce((n, f) => n + f.dropped, 0))] : [])];
}
/** Several parts may each say what the area is for: the first does, and the others say how it works. */
function unique<T extends { section: string; text: string }>(all: T[]): T[] {
  let purpose = false;
  return [...new Map(all.map((s) => { const next = s.section === "" && purpose ? { ...s, section: "How it works" } : s; purpose ||= s.section === ""; return [s.text.toLowerCase(), next] as const; })).values()];
}
