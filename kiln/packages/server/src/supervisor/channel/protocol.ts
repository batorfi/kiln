// r25 (data-model.md §7): the supervisor's own channel protocol — a second instance of
// `durable/src/channel/protocol.ts`'s own newline-delimited-JSON shape, bound to a DIFFERENT op set. Lives in
// `server` (not `host` or `workshop`) because dispatching these 8 ops needs BOTH packages, and neither may
// import the other (checks/boundaries.json) — `server` already imports both.
export type SupervisorRequest =
  | { id: number; op: "ping" }
  | { id: number; op: "ready" }
  | { id: number; op: "workshop.register"; store: string; name: string }
  | { id: number; op: "workshop.retire"; factoryId: string }
  | { id: number; op: "workshop.registry.list" }
  /** r61 (research R4): an owner serves from now on. The answer is the address of the workshop's own front door, without its secret, or null. */
  | { id: number; op: "workshop.owner-up"; factory: string; store: string }
  | { id: number; op: "workshop.needs"; order?: string }
  | { id: number; op: "workshop.overlaps.list" }
  | { id: number; op: "host.lease.request"; factoryId: string; model: string; pin?: boolean }
  | { id: number; op: "host.lease.release"; factoryId: string; model: string }
  | { id: number; op: "host.probe"; model: string };

export type SupervisorResult = unknown;
export type SupervisorReply = { id: number | null; ok: true; result: SupervisorResult } | { id: number | null; ok: false; error: string };

export const MAX_LINE = 4 * 1024 * 1024;
export const encode = (v: unknown): string => `${JSON.stringify(v)}\n`;

const OPS = ["ping", "ready", "workshop.register", "workshop.retire", "workshop.registry.list", "workshop.owner-up", "workshop.needs", "workshop.overlaps.list", "host.lease.request", "host.lease.release", "host.probe"];

export function parseRequest(line: string): SupervisorRequest | { error: string; id: number | null } {
  let v: unknown;
  try {
    v = JSON.parse(line);
  } catch {
    return { error: "bad-request: not JSON", id: null };
  }
  const o = v as Record<string, unknown>;
  if (typeof o !== "object" || o === null || !Number.isInteger(o.id)) return { error: "bad-request: no integer id", id: null };
  if (!OPS.includes(o.op as string)) return { error: `bad-request: unknown op "${String(o.op)}"`, id: o.id as number };
  return v as SupervisorRequest;
}
