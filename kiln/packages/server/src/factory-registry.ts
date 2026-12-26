// r61 T043 (FR-030): the list of factories, for the front door and the pages. `cli` may not import `workshop`, so it stands here once more.
export { enterFactory, retireFactory } from "#workshop/registry.ts";
export { WorkshopStore, type AllowedClient, type FactoryRegistryEntry } from "#workshop/store.ts";
