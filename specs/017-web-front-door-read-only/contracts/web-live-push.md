# Contract: live push and resume-from-seq

Covers FR-010–014 (WEB-1, WEB-4, Must). See research.md R1/R2/R4.

## The connection

One Server-Sent Events (SSE) stream per browser tab, opened as an ordinary (session-checked, `web-session.md`) GET request. The server never initiates it, closes it, or expects anything back on it beyond the browser's own standard disconnect/reconnect behavior.

## What a new connection receives

- **No `Last-Event-ID` header** (a first-ever visit, or cleared browser state): a full, current snapshot of the read model (data-model.md §2), then a live tail from the current head.
- **`Last-Event-ID: <seq>` present, and `<seq>` is a real, already-reached sequence number**: every event after `<seq>`, in order, exactly once (via the backbone's own `readRecord(fromReader(store), { from: seq + 1 })`, research R4), then the same live tail.
- **`Last-Event-ID` present but naming a `seq` the record never reached** (corrupted/stale browser state): the same full-snapshot path as "no header at all" — never an error, never a guess.

## What the live tail delivers

Every event the backbone's own new consumer (data-model.md §2) is handed via `deliver(batch, signal)`, forwarded to every open connection, each written as one SSE frame whose `id:` is that event's own `seq`. Nothing is ever delivered out of order, dropped, or delivered twice to the same connection within one continuous session (FR-011/FR-012).

## Guarantees

- **No polling, ever** (FR-011) — the only traffic on an idle connection is nothing; a new frame is written only because a real event committed.
- **Never a second source of truth** (FR-013) — every frame's content is a direct rendering of one committed event; nothing is synthesized or held independently of the record.
- **Stopping the server loses nothing** (FR-014) — a dropped connection reconnects per the rules above; no committed state and no gate's own outcome depends on any connection ever existing.
