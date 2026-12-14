// r25 (data-model.md §1.4-§2, LANE-4): the host scheduler's own events — a lease's grant/queue/release, and a
// model's own load/evict. Lease STATE itself is memory-only inside the supervisor process (data-model.md
// §1.4), never a Durable document; these events are its audit trail, committed to the supervisor's own store.
import { bool, entry, int, nonEmpty, obj, type CatalogEntry } from "./builder.ts";

export const hostEntries: CatalogEntry[] = [
  entry("host.lease-granted", obj({ factoryId: nonEmpty, model: nonEmpty, shared: bool }, ["factoryId", "model", "shared"])),
  entry("host.lease-queued", obj({ factoryId: nonEmpty, model: nonEmpty }, ["factoryId", "model"])),
  entry("host.lease-released", obj({ factoryId: nonEmpty, model: nonEmpty }, ["factoryId", "model"])),
  entry("host.model-loaded", obj({ model: nonEmpty, sizeBytes: int }, ["model", "sizeBytes"])),
  entry("host.model-evicted", obj({ model: nonEmpty }, ["model"])),
];
