// `packages/server/src/sse.ts` (r19 T016/T022, contracts/web-live-push.md, research R2/R4): the one live-push
// endpoint. Server-Sent Events over plain `node:http` — no new dependency; the browser's own `EventSource`
// sends `Last-Event-ID` automatically on reconnect, which is WEB-4's "resume from last seq" for free.
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Event } from "#contracts/events/types.ts";
import { fromReader, headOf, readRecord } from "#durable/record/read.ts";
import { openReader } from "#durable/library/open.ts";
import type { ReadModel } from "./read-model.ts";

export interface SseHub {
  handle(req: IncomingMessage, res: ServerResponse): Promise<void>;
  /** Forwarded directly from `read-model.ts`'s own consumer (`makeReadModelConsumer`'s `onBatch`) — the SAME
   * batch the backbone already delivered, never a second read of the record. */
  broadcast(batch: readonly Event[]): void;
}

interface ConnectionState {
  lastSeq: number;
  /** True from registration until the snapshot-or-replay below has fully finished writing. A `broadcast()`
   * arriving mid-replay (`readRecord` awaits once per 256-event chunk — a real window) must NEVER write
   * directly: writing a live, higher-seq event before the replay's own, still-pending, LOWER-seq backlog
   * events would make `writeOnce`'s de-dup guard silently drop those backlog events as "already delivered" —
   * a real loss, not just disorder. Queued here instead, drained in order once replay finishes. */
  replaying: boolean;
  pending: Event[];
}

function writeEvent(res: ServerResponse, e: Event): void {
  res.write(`id: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
}

function serializeModel(model: ReadModel): unknown {
  return {
    workshop: model.workshop,
    factory: model.factory,
    features: [...model.features.values()],
    metrics: Object.fromEntries(model.metrics),
  };
}

export function makeSseHub(model: ReadModel, storeDir: string): SseHub {
  const connections = new Map<ServerResponse, ConnectionState>();

  function writeOnce(res: ServerResponse, state: ConnectionState, e: Event): void {
    if (e.seq <= state.lastSeq) return; // already delivered via replay or an earlier broadcast — never twice
    state.lastSeq = e.seq;
    writeEvent(res, e);
  }

  return {
    broadcast(batch) {
      for (const [res, state] of connections) {
        for (const e of batch) {
          if (state.replaying) state.pending.push(e); // never written directly until replay finishes, in order
          else writeOnce(res, state, e);
        }
      }
    },
    async handle(req, res) {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      const state: ConnectionState = { lastSeq: 0, replaying: true, pending: [] };
      // registered BEFORE any await: a live broadcast arriving while the replay below is still in flight is
      // never lost — queued (above), then drained below, in order, once replay finishes.
      connections.set(res, state);
      req.on("close", () => connections.delete(res));

      const lastEventIdHeader = req.headers["last-event-id"];
      const requestedSeq = typeof lastEventIdHeader === "string" ? Number(lastEventIdHeader) : NaN;

      const reader = await openReader(storeDir);
      try {
        const { next } = await headOf(fromReader(reader));
        if (Number.isInteger(requestedSeq) && requestedSeq >= 1 && requestedSeq < next) {
          // a valid, already-reached seq: replay everything since it, in order
          for await (const e of readRecord(fromReader(reader), { from: requestedSeq + 1 })) writeOnce(res, state, e);
        } else {
          // no Last-Event-ID, or one the record never reached (stale/corrupted client state) — the SAME
          // full-snapshot fallback either way, never an error, never a guess (contracts/web-live-push.md)
          res.write(`event: snapshot\ndata: ${JSON.stringify(serializeModel(model))}\n\n`);
          state.lastSeq = next - 1;
        }
      } finally {
        await reader.close();
      }
      // replay (or the snapshot) is now fully written — anything broadcast() queued in the meantime is
      // already in commit (seq-ascending) order; drain it the same de-duplicated way as a direct write.
      state.replaying = false;
      const queued = state.pending;
      state.pending = [];
      for (const e of queued) writeOnce(res, state, e);
    },
  };
}
