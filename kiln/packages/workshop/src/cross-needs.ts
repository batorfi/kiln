// r25 (HOST-1/DIR-6's cross-factory half, research.md R8): the thing `durable/src/needs/assemble.ts`'s own
// per-`Services` `assembleNeeds` has no seam for — merging several factories' own Needs You into one list.
// No new per-factory mechanism: `durable/src/channel/client.ts`'s EXISTING `person.needs` op (r20) already
// answers this for one factory's own channel; this just calls it once per REGISTERED, active factory (never a
// retired one) and tags each item with the `factoryId` the registry already knows, so `orderNeeds`'s own
// `"by-factory"` (left inert since r20/r21, made real by this same row) has something real to group on. A
// factory that does not answer (not running, or its own `kiln owner` is down) is skipped, not a hard failure —
// Needs You should degrade to "whichever factories are up", never go blank because one is not.
import { channelSocketPath } from "#durable/channel/path.ts";
import { connect } from "#durable/channel/client.ts";
import { orderNeeds } from "#durable/needs/order.ts";
import type { NeedsOrder, NeedsYouItem } from "#durable/types.ts";
import type { WorkshopStore } from "./store.ts";

export async function crossFactoryNeeds(store: WorkshopStore, order: NeedsOrder = "default", timeoutMs = 2000): Promise<NeedsYouItem[]> {
  const active = store.listFactories().filter((f) => f.status === "active");
  const perFactory = await Promise.all(
    active.map(async (factory): Promise<NeedsYouItem[]> => {
      try {
        const client = await connect(channelSocketPath(factory.store), { timeoutMs });
        try {
          const items = await client.needs();
          return items.map((item) => ({ ...item, factoryId: factory.factoryId }));
        } finally {
          client.close();
        }
      } catch {
        return []; // that factory's own owner is unreachable right now — degrade, never fail the whole list
      }
    }),
  );
  return orderNeeds(perFactory.flat(), order);
}
