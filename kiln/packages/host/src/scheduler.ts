// r25 (LANE-4, FR-010-017, research.md R4/R5): the host scheduler. Wraps the ONE real `Residency` this host
// runs (`lane/src/residency.ts`, completely unmodified) and arbitrates it across factories: a lease already
// resident is shared (FR-011); a lease that would exceed the budget queues — caught via `Residency`'s own
// existing `ResidencyBudgetError`, never a second, independent budget check — rather than failing outright
// (FR-012); a release re-evaluates EVERY waiting request, not only the head of one queue, so a request that now
// fits is never left behind one that still doesn't (FR-014's own "no starvation", simplified to FIFO within
// that re-evaluation for this first cut — a `priority` field per factory, carried in `FactoryRegistryEntry`,
// would need to be threaded in from the `server`-layer composition root that already knows both `workshop`'s
// registry and this scheduler, since `host` cannot import `workshop`; flagged here as accepted, narrower scope
// rather than silently claimed complete). A model mid-generation is never asked to unload for a waiting
// request (FR-016): `releaseLease` is the only path that ever calls `Residency.unload`, and it only runs once
// the factory that held the lease says it is done.
import { ResidencyBudgetError, createResidency, type Residency } from "#lane/residency.ts";
import { appendEvent } from "#durable/record/simple-log.ts";
import { join } from "node:path";

export interface LeaseGrant {
  loaded: boolean;
  shared: boolean;
}
interface ResidentEntry {
  pin: boolean;
  heldBy: Set<string>;
}
interface Waiter {
  factoryId: string;
  pin: boolean;
  resolve: (g: LeaseGrant) => void;
}

export class Scheduler {
  private readonly residency: Residency;
  private readonly hostDir: string;
  private readonly resident = new Map<string, ResidentEntry>();
  private readonly waiting = new Map<string, Waiter[]>();

  constructor(opts: { port?: number; budgetBytes: number; hostDir: string; residency?: Residency }) {
    this.residency = opts.residency ?? createResidency({ port: opts.port, budgetBytes: opts.budgetBytes });
    this.hostDir = opts.hostDir;
  }

  private log(event: { type: string; subject: string; data: unknown }): void {
    appendEvent(join(this.hostDir, "events.jsonl"), { ...event, actor: "system" });
  }

  async requestLease(factoryId: string, model: string, pin = false): Promise<LeaseGrant> {
    const already = this.resident.get(model);
    if (already) {
      already.heldBy.add(factoryId);
      if (pin) already.pin = true;
      this.log({ type: "host.lease-granted", subject: `lease:${factoryId}:${model}`, data: { factoryId, model, shared: true } });
      return { loaded: false, shared: true };
    }
    try {
      const { loaded } = await this.residency.load(model, { pin });
      this.resident.set(model, { pin, heldBy: new Set([factoryId]) });
      if (loaded) this.log({ type: "host.model-loaded", subject: `model:${model}`, data: { model, sizeBytes: 0 } });
      this.log({ type: "host.lease-granted", subject: `lease:${factoryId}:${model}`, data: { factoryId, model, shared: false } });
      return { loaded, shared: false };
    } catch (e) {
      if (!(e instanceof ResidencyBudgetError)) throw e;
      this.log({ type: "host.lease-queued", subject: `lease:${factoryId}:${model}`, data: { factoryId, model } });
      return new Promise<LeaseGrant>((resolve) => {
        const q = this.waiting.get(model) ?? [];
        q.push({ factoryId, pin, resolve });
        this.waiting.set(model, q);
      });
    }
  }

  async releaseLease(factoryId: string, model: string): Promise<{ unloaded: boolean }> {
    const entry = this.resident.get(model);
    if (!entry || !entry.heldBy.has(factoryId)) return { unloaded: false };
    entry.heldBy.delete(factoryId);
    this.log({ type: "host.lease-released", subject: `lease:${factoryId}:${model}`, data: { factoryId, model } });
    if (entry.heldBy.size > 0 || entry.pin) return { unloaded: false };
    this.resident.delete(model);
    const { unloaded } = await this.residency.unload(model);
    if (unloaded) this.log({ type: "host.model-evicted", subject: `model:${model}`, data: { model } });
    await this.admitWaiting();
    return { unloaded };
  }

  /** Re-evaluates every waiting request, across every model, on every release — never only the head of one
   * queue (FR-014). */
  private async admitWaiting(): Promise<void> {
    for (const [model, queue] of [...this.waiting.entries()]) {
      if (queue.length === 0) {
        this.waiting.delete(model);
        continue;
      }
      const remaining: Waiter[] = [];
      for (const w of queue) {
        const already = this.resident.get(model);
        if (already) {
          already.heldBy.add(w.factoryId);
          if (w.pin) already.pin = true;
          this.log({ type: "host.lease-granted", subject: `lease:${w.factoryId}:${model}`, data: { factoryId: w.factoryId, model, shared: true } });
          w.resolve({ loaded: false, shared: true });
          continue;
        }
        try {
          const { loaded } = await this.residency.load(model, { pin: w.pin });
          this.resident.set(model, { pin: w.pin, heldBy: new Set([w.factoryId]) });
          if (loaded) this.log({ type: "host.model-loaded", subject: `model:${model}`, data: { model, sizeBytes: 0 } });
          this.log({ type: "host.lease-granted", subject: `lease:${w.factoryId}:${model}`, data: { factoryId: w.factoryId, model, shared: false } });
          w.resolve({ loaded, shared: false });
        } catch (e) {
          if (!(e instanceof ResidencyBudgetError)) throw e;
          remaining.push(w); // still does not fit; stays queued
        }
      }
      if (remaining.length > 0) this.waiting.set(model, remaining);
      else this.waiting.delete(model);
    }
  }

  probe(model: string): ReturnType<Residency["probe"]> {
    return this.residency.probe(model);
  }
}
