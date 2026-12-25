// r25 (research.md R2a/R6): the supervisor's own channel, client side — a second instance of `durable/src/
// channel/client.ts`'s own connect/request pattern. Used by: a factory's own startup (to register, research.md
// R2b), `cli/src/workshop-commands.ts` (registry/worktree/overlap reads), `host/src/residency-client.ts` (lease
// ops), and `needs-commands.ts`/`server/src/needs.ts` (cross-factory Needs You).
import net from "node:net";
import { ChannelError, refused, type Refusal } from "#durable/types.ts";
import { encode, type SupervisorReply, type SupervisorRequest } from "./protocol.ts";

export const CONNECTION_LOST = "connection-lost";
export const TIMEOUT = "timeout";
export const DEFAULT_TIMEOUT_MS = 5000;

export interface SupervisorClient {
  ping(): Promise<{ pong: true; ready: boolean; pid: number }>;
  registerFactory(store: string, name: string): Promise<unknown>;
  retireFactory(factoryId: string): Promise<unknown>;
  listFactories(): Promise<unknown[]>;
  crossFactoryNeeds(order?: string): Promise<unknown[]>;
  listOverlaps(): Promise<unknown[]>;
  ownerUp(factory: string, store: string): Promise<{ address: string } | null>;
  requestLease(factoryId: string, model: string, pin?: boolean): Promise<{ loaded: boolean; shared: boolean } | Refusal>;
  releaseLease(factoryId: string, model: string): Promise<{ unloaded: boolean } | Refusal>;
  probe(model: string): Promise<unknown>;
  close(): void;
}

/** Connect to the supervisor's socket. Rejects with `ChannelError("unreachable")` when nothing is listening there. */
export async function connect(socketPath: string, opts: { timeoutMs?: number } = {}): Promise<SupervisorClient> {
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const socket = await new Promise<net.Socket>((resolve, reject) => {
    const s = net.connect(socketPath);
    s.once("connect", () => resolve(s));
    s.once("error", (e) => reject(new ChannelError("unreachable", `nothing answers at ${socketPath}: ${(e as NodeJS.ErrnoException).code ?? e.message}`)));
  });
  socket.setEncoding("utf8");
  let nextId = 1;
  let closed = false;
  const pending = new Map<number, (r: SupervisorReply | { lost: string }) => void>();
  const failAll = (why: string): void => {
    closed = true;
    for (const done of pending.values()) done({ lost: why });
    pending.clear();
  };
  let buffer = "";
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    let at: number;
    while ((at = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (!line.trim()) continue;
      try {
        const r = JSON.parse(line) as SupervisorReply;
        const done = typeof r.id === "number" ? pending.get(r.id) : undefined;
        if (done) {
          pending.delete(r.id as number);
          done(r);
        }
      } catch {
        /* a garbled line is dropped; its request will time out */
      }
    }
  });
  socket.on("close", () => failAll(CONNECTION_LOST));
  socket.on("error", () => failAll(CONNECTION_LOST));

  const request = (body: Omit<SupervisorRequest, "id">, waitMs = timeoutMs): Promise<SupervisorReply | { lost: string }> =>
    new Promise((resolve) => {
      if (closed) return resolve({ lost: CONNECTION_LOST });
      const id = nextId++;
      const timer = waitMs > 0 ? setTimeout(() => { pending.delete(id); resolve({ lost: TIMEOUT }); }, waitMs) : undefined;
      pending.set(id, (r) => { if (timer) clearTimeout(timer); resolve(r); });
      socket.write(encode({ id, ...body }), (err) => {
        if (err) { const d = pending.get(id); pending.delete(id); d?.({ lost: CONNECTION_LOST }); }
      });
    });
  const answered = (r: SupervisorReply | { lost: string }, onLost: (why: string) => unknown): unknown => ("lost" in r ? onLost(r.lost) : r.ok ? r.result : refused("store-error", { detail: r.error }));

  return {
    ping: async () => {
      const r = await request({ op: "ping" });
      if ("lost" in r || !r.ok) throw new ChannelError("outcome-unknown", "the supervisor did not answer a ping");
      return r.result as { pong: true; ready: boolean; pid: number };
    },
    registerFactory: async (store, name) => answered(await request({ op: "workshop.register", store, name }), (why) => refused("store-error", { detail: why })),
    retireFactory: async (factoryId) => answered(await request({ op: "workshop.retire", factoryId }), (why) => refused("store-error", { detail: why })),
    listFactories: async () => {
      const r = await request({ op: "workshop.registry.list" });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the supervisor (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as unknown[];
    },
    crossFactoryNeeds: async (order) => {
      const r = await request({ op: "workshop.needs", ...(order !== undefined ? { order } : {}) });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the supervisor (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as unknown[];
    },
    ownerUp: async (factory, store) => {
      const r = await request({ op: "workshop.owner-up", factory, store });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the supervisor (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as { address: string } | null;
    },
    listOverlaps: async () => {
      const r = await request({ op: "workshop.overlaps.list" });
      if ("lost" in r) throw new ChannelError("outcome-unknown", `no answer from the supervisor (${r.lost})`);
      if (!r.ok) throw new ChannelError("bad-request", r.error);
      return r.result as unknown[];
    },
    requestLease: async (factoryId, model, pin) => answered(await request({ op: "host.lease.request", factoryId, model, ...(pin !== undefined ? { pin } : {}) }, 0), (why) => refused("store-error", { detail: why })) as { loaded: boolean; shared: boolean } | Refusal,
    releaseLease: async (factoryId, model) => answered(await request({ op: "host.lease.release", factoryId, model }), (why) => refused("store-error", { detail: why })) as { unloaded: boolean } | Refusal,
    probe: async (model) => answered(await request({ op: "host.probe", model }), (why) => refused("store-error", { detail: why })),
    close: () => socket.destroy(),
  };
}

/** Does something answer a ping at this socket? Used ONLY to decide whether to delegate — never to take a lock. */
export async function answers(socketPath: string, timeoutMs = 500): Promise<boolean> {
  try {
    const c = await connect(socketPath, { timeoutMs });
    try {
      await c.ping();
      return true;
    } finally {
      c.close();
    }
  } catch {
    return false;
  }
}
