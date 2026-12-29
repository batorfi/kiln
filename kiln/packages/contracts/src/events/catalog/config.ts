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
import { bool, contentPair, entry, int, intOrNull, nonEmpty, obj, oneOfStr, type CatalogEntry, type JsonSchema } from "./builder.ts";

/** r33: a per-token dollar figure or a token count — never negative. */
const num: JsonSchema = { type: "number" };

export const configEntries: CatalogEntry[] = [
  entry("model.checked", obj({ modelId: nonEmpty, provider: nonEmpty, version: nonEmpty, capabilities: obj({ toolCalling: bool, streaming: bool, usageAccounting: bool, contextWindow: int }) })),
  // r33 (data-model.md §8, research.md R6): one event per model request, for every role, local or not —
  // extends r45's own, narrower, non-durable `model.checked`-adjacent recording discipline to a real committed
  // event. `costUsd` is 0 for a local request; `factory`/`row` tie it to the durable spend projection (§9).
  // Committed for real as of Phase 7 (US5, T032): `pause-rules.ts`'s `recordModelRequest` calls
  // `simple-log.ts`'s `appendEvent` with this exact literal type, reached from `workers/conversation.ts`'s
  // `callModel` through the `HealthApi` port (`workers` cannot import `durable` directly).
  entry(
    "model.request-settled",
    obj({
      role: nonEmpty,
      requestedModel: nonEmpty,
      servedModel: nonEmpty,
      provider: nonEmpty,
      locality: oneOfStr("local", "private", "remote"),
      factory: nonEmpty,
      row: nonEmpty,
      tokens: obj({ input: num, output: num }),
      costUsd: num,
      mismatch: bool,
      // r36 (research R7), optional: the step that asked, and how long the model took. Entries from before have neither.
      unit: int,
      ms: num,
    }, ["role", "requestedModel", "servedModel", "provider", "locality", "factory", "row", "tokens", "costUsd", "mismatch"]),
  ),
  // r33 (data-model.md §10, research.md R7): fired once per fallback attempt by a NON-judge role only — a
  // judge role is made unreachable here by construction (schema.ts's own `judge-fallback-forbidden`), never by
  // a runtime guard at this call site. Committed for real as of Phase 7 (US5, T035) via `pause-rules.ts`'s
  // `reportModelFallback`, the same port-and-commit pattern as `model.request-settled` above.
  entry("model.fallback", obj({ role: nonEmpty, fromTier: nonEmpty, toTier: nonEmpty, fromModel: nonEmpty, toModel: nonEmpty, reason: nonEmpty })),
  // r36 (data-model): what is kept of traces, and whether they go to a program beside KILN. Who did it is the actor.
  entry("course.kept-changed", obj({ factory: nonEmpty, from: int, to: int })), // r69: for how many days the words of a step are kept on this machine
  entry("trace.settings-changed", obj({ factory: nonEmpty, export: oneOfStr("on", "off"), port: int, keepDays: int })),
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
