// r53 (data-model.md §4): the Feed's own events — `captured`/`sorted`/`sort-failed`/`routed`/`unrouted`
// commit to the workshop's own `events.jsonl` (`workshop/src/feed-events.ts`); `evidence-attached` commits
// to a factory's own durable log (`durable/src/gate/feed-evidence.ts`) — listed together here since both are
// this row's own events, the same cross-store grouping `health.ts`'s own catalog entry already allows.
import { arrayOf, bool, entry, nonEmpty, obj, strOrNull, type CatalogEntry } from "./builder.ts";

const proposedDestination = obj({ destination: nonEmpty, target: strOrNull, wording: nonEmpty }, ["destination", "target", "wording"]);

export const feedEntries: CatalogEntry[] = [
  entry("feed.captured", obj({ itemId: nonEmpty, kind: nonEmpty, contentHash: nonEmpty, source: nonEmpty, secretFlagged: bool, duplicate: bool }, ["itemId", "kind", "contentHash", "source", "secretFlagged", "duplicate"])),
  entry("feed.sorted", obj({ itemId: nonEmpty, gist: nonEmpty, destinations: arrayOf(proposedDestination) }, ["itemId", "gist", "destinations"])),
  entry("feed.sort-failed", obj({ itemId: nonEmpty, reason: nonEmpty }, ["itemId", "reason"])),
  entry("feed.routed", obj({ itemId: nonEmpty, destination: nonEmpty, target: strOrNull, actor: nonEmpty }, ["itemId", "destination", "target", "actor"])),
  entry("feed.unrouted", obj({ itemId: nonEmpty, destination: nonEmpty, actor: nonEmpty }, ["itemId", "destination", "actor"])),
  entry("feed.evidence-attached", obj({ itemId: nonEmpty }, ["itemId"])),
];
