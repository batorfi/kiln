// r25 (HOST-1, FR-001-005, data-model.md §1.1, research.md R1): the factory registry. A thin layer over
// `store.ts`'s plain SQLite table, committing `workshop.factory-registered`/`workshop.factory-retired` to the
// supervisor's own event log (`durable/src/record/simple-log.ts`) alongside every write.
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import type { FactoryRegistryEntry, WorkshopStore } from "./store.ts";

export const EVENTS_LOG_NAME = "events.jsonl";

export function registerFactory(hostDir: string, store: WorkshopStore, factoryId: string, factoryStore: string, name: string, now: () => number = Date.now): FactoryRegistryEntry {
  const entry = store.registerFactory(factoryId, factoryStore, name, now());
  appendEvent(join(hostDir, EVENTS_LOG_NAME), { type: "workshop.factory-registered", subject: `factory:${factoryId}`, actor: "system", data: { factoryId, store: factoryStore, name } }, now);
  return entry;
}

/** r61 T043: readable by construction (`name`, slugified); a number only on an actual collision. Moved here from the supervisor, so that the page and the terminal name a factory alike. */
function factoryIdFor(store: WorkshopStore, name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "factory", existing = new Set(store.listFactories().map((f) => f.factoryId));
  if (!existing.has(slug)) return slug;
  for (let n = 2; ; n++) if (!existing.has(`${slug}-${n}`)) return `${slug}-${n}`;
}
/** Puts a factory on the list. One that was taken off comes back under the id it had, so what was noted about it is still about it. */
export function enterFactory(hostDir: string, store: WorkshopStore, factoryStore: string, name: string, now: () => number = Date.now): FactoryRegistryEntry {
  const before = store.listFactories().find((f) => f.status === "retired" && f.store === factoryStore);
  return registerFactory(hostDir, store, before?.factoryId ?? factoryIdFor(store, name), factoryStore, name, now);
}

export function retireFactory(hostDir: string, store: WorkshopStore, factoryId: string, now: () => number = Date.now): void {
  store.retireFactory(factoryId, now());
  appendEvent(join(hostDir, EVENTS_LOG_NAME), { type: "workshop.factory-retired", subject: `factory:${factoryId}`, actor: "system", data: { factoryId } }, now);
}

export function listFactories(store: WorkshopStore): FactoryRegistryEntry[] {
  return store.listFactories();
}

export function activeFactories(store: WorkshopStore): FactoryRegistryEntry[] {
  return store.listFactories().filter((f) => f.status === "active");
}
