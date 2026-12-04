# Data Model: Web front door, read-only (row r19)

Entities named in `spec.md`'s Key Entities section, given concrete shape against the real codebase (research.md R1–R7).

## 1. Session (the secret, persisted per store)

A new document family, `kiln.web-session` (joins `kiln.draft`/`kiln.draft-target` from r18 and `kiln.config-blob` from r17 as a `DocName` addition — the same one-line mechanism each time).

| Field | Type | Notes |
|---|---|---|
| `secret` | string | generated once, the first time a given store is ever served over HTTP; unguessable (cryptographically random) |
| `createdAt` | number (ms) | when it was generated — a fact, not used for expiry (no rotation this row) |

Created (or read back unchanged) inside one commit, via `tx.doc("kiln.web-session", "secret", <freshly generated seed>)` — "create from seed if absent" means a restart against the same store always gets the existing value back; a different store has no such document and seeds its own (research R3, Clarifications).

## 2. Read model (in-memory, rebuilt from the record)

Not a stored document — a cache held in the new consumer's own memory (research R4), rebuilt from `seq` 1 on every process start, exactly the way the backbone's own existing guarantee already promises for any consumer. Shape (illustrative, a plan-level structure, not a spec-level contract):

```
ReadModel {
  workshop: { factoryCount: 1, needsAttention: boolean }   // single-factory this row (Assumptions)
  factory: { liveGate: {...} | null, runningStep: {...} | null, upNext: [...] }
  features: Map<feature, { gates: [...], steps: [...] }>    // one entry per feature with history
  metrics: Map<eventType, { count: number; lastAt: string | null }>  // FR-030/031
}
```

Folded, batch by batch, inside the new consumer's `deliver(batch, signal)` — the exact same batches the backbone already hands the factory-log consumer, read via the exact same `readRecord`/`Event` shape (`contracts/src/events/types.ts`'s `Event`, unchanged: `id, seq, type, schema, time, subject, actor, correlation, causation, trace, privacy, data`).

## 3. Live-push connection (one per open SSE request)

| Field | Type | Notes |
|---|---|---|
| connection | an open HTTP response, held until the client disconnects | one per browser tab (Edge Cases: "two tabs... both work independently") |
| last-sent `seq` | number | the SSE `id:` of the most recent event line written to this connection |

No document, no durable state — losing this (a server restart, a dropped connection) loses nothing, because the browser's own `Last-Event-ID` (R2) and the read model's own full-snapshot fallback (R4) are what make "resume" possible, never anything held in the connection object itself.

## 4. Reconnect cursor (held by the browser, not trusted as an authority)

The last `seq` a browser's `EventSource` has seen — native browser behavior (the `Last-Event-ID` header, sent automatically on reconnect, research R2). The server never trusts it as proof of anything beyond "where to resume reading" — a `Last-Event-ID` naming a `seq` the record itself never reached (a cleared/corrupted value) degrades to the same full-snapshot path a first-ever connection gets (FR-012's own "a browser with no remembered seq").

## 5. Basic metric (FR-030/031)

| Field | Type | Notes |
|---|---|---|
| `eventType` | string | one of the real, current catalog's own type names — never invented |
| `count` | integer | every committed event of that type, ever, in this store |
| `lastAt` | ISO timestamp or null | the most recent one's own `time` field; `null` if `count` is 0 |

Computed the same way the read model itself is (§2) — folded from the same event batches, never a second read path.
