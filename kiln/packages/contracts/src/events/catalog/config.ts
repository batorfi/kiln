// Configuration events (r17, research R5). `model.checked` is built now (Phase 6, T033-T035); Phase 7's T039
// extends this SAME file with `config.changed` and `agent.version_changed` alongside it — three distinct
// catalog entries for three distinct kinds of change, never a generic one (R5's own "FR-040's 'exactly one
// event' is read as exactly one of these three").
//
// `model.checked`'s schema carries no `actor` field (unlike data-model.md §7's table, which lists one) —
// `actor` is already a universal event-envelope field (`record/src/events/validate.ts`'s `validateEvent`
// checks `e.actor` directly, never inside `entry.versions[current]`'s own schema, which validates `e.data`
// alone), confirmed against `gate/open.ts`'s own `appendEvent` call, which never duplicates `spec.openedBy`
// into `data` either. research.md's own R5 prose already omits `actor` from `model.checked`'s schema for
// this reason; data-model.md §7's table is corrected to match (see the row's own research.md, a new entry).
import { bool, entry, int, nonEmpty, obj, type CatalogEntry } from "./builder.ts";

export const configEntries: CatalogEntry[] = [
  entry("model.checked", obj({ modelId: nonEmpty, provider: nonEmpty, version: nonEmpty, capabilities: obj({ toolCalling: bool, streaming: bool, usageAccounting: bool, contextWindow: int }) })),
];
