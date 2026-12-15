// Configuration events (r17, research R5). `model.checked` is built now (Phase 6, T033-T035); Phase 7's T039
// extends this SAME file with `config.changed` and `agent.version-changed` alongside it — three distinct
// catalog entries for three distinct kinds of change, never a generic one (R5's own "FR-040's 'exactly one
// event' is read as exactly one of these three").
//
// None of the three schemas below carries an `actor` field (data-model.md §7's table lists one for all
// three — stale) — `actor` is already a universal event-envelope field (`record/src/events/validate.ts`'s
// `validateEvent` checks `e.actor` directly, never inside `entry.versions[current]`'s own schema, which
// validates `e.data` alone), confirmed against `gate/open.ts`'s own `appendEvent` call, which never
// duplicates `spec.openedBy` into `data` either. R17 found and fixed this for `model.checked`; Phase 7/T039
// applies the identical fix to `config.changed`/`agent.version-changed` (research R5's own prose already
// listed `actor` for these two — the same stale pattern, corrected here, not just at `model.checked`).
import { bool, contentPair, entry, int, intOrNull, nonEmpty, obj, type CatalogEntry } from "./builder.ts";

export const configEntries: CatalogEntry[] = [
  entry("model.checked", obj({ modelId: nonEmpty, provider: nonEmpty, version: nonEmpty, capabilities: obj({ toolCalling: bool, streaming: bool, usageAccounting: bool, contextWindow: int }) })),
  // T039: `before*` optional (a brand-new file has no "before"); `file` is the kiln.config/-relative path (e.g. "tiers.yaml", "agents/worker.md").
  entry(
    "config.changed",
    obj({ file: nonEmpty, ...contentPair("before"), ...contentPair("after") }, ["file", "afterRef", "afterDigest"]),
  ),
  // T039: `fromVersion` is null only for a role file's first-ever version (R6: a role file is edited in exactly two ways — unchanged, or content+version together).
  entry(
    "agent.version-changed",
    obj({ role: nonEmpty, fromVersion: intOrNull, toVersion: int, ...contentPair("before"), ...contentPair("after") }, ["role", "toVersion", "afterRef", "afterDigest"]),
  ),
  // r26 (data-model.md §4, research R9, FLOW-8/CFG-7): an ungated replay of one gate's author/judge conversation against a past feature. Committed to the WORKSHOP's own store
  // (r25's kiln.host/), never the replayed feature's — a try-run changes nothing about the feature it runs against (FR-032). `roleVersions` is role name -> version tried, an open
  // map (unlike every other schema here, never `additionalProperties: false`) since the set of roles a gate involves is itself data, not a fixed shape. `brief`, like every other
  // brief-bearing event, is a content pair, never the brief inlined.
  entry(
    "agent.try-run",
    obj({ gate: nonEmpty, roleVersions: { type: "object", additionalProperties: { type: "integer" } }, factoryId: nonEmpty, feature: nonEmpty, ...contentPair("brief") }, ["gate", "roleVersions", "factoryId", "feature", "briefRef", "briefDigest"]),
  ),
];
