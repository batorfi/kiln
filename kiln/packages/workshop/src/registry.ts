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
