// `packages/server/src/sse.ts` (r19 T016/T022, contracts/web-live-push.md, research R2/R4): the one live-push
// endpoint. Server-Sent Events over plain `node:http` — no new dependency; the browser's own `EventSource`
// sends `Last-Event-ID` automatically on reconnect, which is WEB-4's "resume from last seq" for free.
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Event } from "#contracts/events/types.ts";
import { fromReader, headOf, readRecord } from "#durable/record/read.ts";
import { openReader } from "#durable/library/open.ts";
import { workshopStatusOf, type ReadModel } from "./read-model.ts";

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

function writeEvent(res: ServerResponse, e: Event, notifyWorthy: boolean): void {
  // r21 (WEB-5, contracts/notifications.md): a transient delivery mark, never a second copy of the record —
  // the committed event itself is untouched; only this ONE push over the wire carries the extra field.
  const payload = notifyWorthy ? { ...e, notifyWorthy: true } : e;
  res.write(`id: ${e.seq}\ndata: ${JSON.stringify(payload)}\n\n`);
}

function serializeModel(model: ReadModel): unknown {
  return workshopStatusOf(model);
}

export function makeSseHub(model: ReadModel, storeDir: string, notifyWorthy?: (gateKey: string, flow?: string) => boolean): SseHub {
  const connections = new Map<ServerResponse, ConnectionState>();

  // Plain and synchronous ON PURPOSE (research.md R6 note, refined during implementation): an async lookup
  // here would race `broadcast`'s own strict seq-ascending write order across the events of one batch — the
  // SAME ordering guarantee replay/de-dup depends on. The caller (`gate-commands.ts`) keeps this in-memory
  // and current, updated synchronously the moment a preference actually changes — never a durable read on
  // this hot path, never stale beyond that same tick.
  function isNotifyWorthy(e: Event): boolean {
    if (!notifyWorthy || e.type !== "gate.opened") return false;
    const { gateKey, flow } = (e.data ?? {}) as { gateKey?: unknown; flow?: unknown };
    return typeof gateKey === "string" && notifyWorthy(gateKey, typeof flow === "string" ? flow : undefined);
  }

  function writeOnce(res: ServerResponse, state: ConnectionState, e: Event): void {
    if (e.seq <= state.lastSeq) return; // already delivered via replay or an earlier broadcast — never twice
    state.lastSeq = e.seq;
    writeEvent(res, e, isNotifyWorthy(e));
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
          state.lastSeq = model.lastSeq; // r61: what the snapshot knows, not where the record ends: what lies between still comes, and must not be taken for sent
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
