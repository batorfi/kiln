// r27 (data-model.md §1/§4, research.md R3): the health watcher's own events. `signal-*` mirror `health_signal`
// rows in the workshop's own SQLite store (ordinary, 90-day telemetry — research.md R2); `watcher-heartbeat` is
// the SAME kind of telemetry. `broken-guarantee` is the one PERMANENT type (FR-013): committed through the
// existing append-only `appendEvent` log, which has no deletion path at all, so it needs no special-casing here
// to stay forever — it simply never gets pruned because nothing that prunes can reach it.
import { bool, entry, nonEmpty, obj, oneOfStr, strOrNull, type CatalogEntry } from "./builder.ts";

// Evidence is genuinely variable per domain/condition (data-model.md §1: "JSON (text column)") — carried as a
// JSON-encoded string, the SAME discipline `health_signal.evidence`'s own SQLite column already uses, so the
// field has no nested object shape for the catalog's own "every object schema is closed" rule (R5) to enforce.
const evidence = nonEmpty;

export const healthEntries: CatalogEntry[] = [
  entry(
    "health.signal-raised",
    obj(
      { id: nonEmpty, domain: nonEmpty, conditionKey: nonEmpty, headline: nonEmpty, subject: nonEmpty, severity: oneOfStr("critical", "warning", "info"), since: { type: "integer" }, whyItMatters: nonEmpty, evidence, likelyCause: strOrNull, suggestedAction: strOrNull, directorAction: strOrNull, clearsWhen: nonEmpty, brokenGuarantee: bool },
      ["id", "domain", "conditionKey", "headline", "subject", "severity", "since", "whyItMatters", "evidence", "clearsWhen", "brokenGuarantee"],
    ),
  ),
  entry("health.signal-updated", obj({ id: nonEmpty, conditionKey: nonEmpty, evidence, recurrenceCount: { type: "integer" } }, ["id", "conditionKey", "evidence", "recurrenceCount"])),
  entry("health.signal-resolved", obj({ id: nonEmpty, conditionKey: nonEmpty }, ["id", "conditionKey"])),
  entry("health.signal-acknowledged", obj({ id: nonEmpty, by: nonEmpty }, ["id", "by"])),
  entry("health.signal-snoozed", obj({ id: nonEmpty, by: nonEmpty, until: { type: "integer" } }, ["id", "by", "until"])),
  entry("health.watcher-heartbeat", obj({ component: nonEmpty }, ["component"])),
  entry(
    "health.broken-guarantee",
    obj(
      { condition: oneOfStr("gate-settled-without-move", "judge-off-strongest", "disallowed-egress", "non-identical-rebuild", "two-store-owners", "model-outside-residency"), evidence, directorAction: strOrNull },
      ["condition", "evidence", "directorAction"],
    ),
  ),
];
