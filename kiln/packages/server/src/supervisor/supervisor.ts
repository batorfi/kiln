// r25 (research.md R2a/R2c): the supervisor's own composition root — one real `kiln workshop start` process.
// Owns the registry/worktree/overlap store (`workshop`) and the host scheduler (`host`), binds them to ONE
// channel (`channel/server.ts`), and is itself durable the SAME way a factory already is: `durable`'s own
// `owner-lock.ts`, unmodified, refuses a second supervisor on the SAME `hostDir` rather than two processes
// racing the same Ollama. Lives in `server` because dispatching needs BOTH `workshop` and `host`, and neither
// may import the other (checks/boundaries.json).
import { channelSocketPath } from "#durable/channel/path.ts";
import { acquireLock, type OwnerLock } from "#durable/owner-lock.ts";
import type { Channel, NeedsOrder } from "#durable/types.ts";
import { Scheduler } from "#host/scheduler.ts";
import { crossFactoryNeeds } from "#workshop/cross-needs.ts";
import { detectOverlaps } from "#workshop/overlap.ts";
import { registerFactory, retireFactory } from "#workshop/registry.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { startSupervisorChannel } from "./channel/server.ts";

export interface SupervisorOptions {
  hostDir: string;
  repoRoot: string;
  budgetBytes: number;
  port?: number;
}

export interface Supervisor {
  readonly channel: Channel;
  close(): Promise<void>;
}

export async function startSupervisor(opts: SupervisorOptions): Promise<Supervisor> {
  const socketPath = channelSocketPath(opts.hostDir);
  const lock: OwnerLock = await acquireLock(opts.hostDir, socketPath);
  const store = new WorkshopStore(opts.hostDir);
  const scheduler = new Scheduler({ port: opts.port, budgetBytes: opts.budgetBytes, hostDir: opts.hostDir });

  let ready = false;
  const channel = await startSupervisorChannel(socketPath, {
    ready: () => ready,
    registerFactory: (store_, name) => registerFactory(opts.hostDir, store, factoryIdFor(store, name), store_, name),
    retireFactory: (factoryId) => retireFactory(opts.hostDir, store, factoryId),
    listFactories: () => store.listFactories(),
    crossFactoryNeeds: (order) => crossFactoryNeeds(store, order as NeedsOrder | undefined),
    listOverlaps: () => store.listOverlaps(),
    requestLease: (factoryId, model, pin) => scheduler.requestLease(factoryId, model, pin),
    releaseLease: (factoryId, model) => scheduler.releaseLease(factoryId, model),
    probe: (model) => scheduler.probe(model),
  });
  ready = true;
  void detectOverlaps(opts.repoRoot, opts.hostDir, store); // a best-effort first pass; never blocks startup

  return {
    channel,
    close: async () => {
      await channel.close();
      store.close();
      lock.release();
    },
  };
}

/** Readable by construction (`name`, slugified) rather than a random id — this host's own factories are few
 * and human-named; a numeric suffix only appears on an actual collision. */
function factoryIdFor(store: WorkshopStore, name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "factory";
  const existing = new Set(store.listFactories().map((f) => f.factoryId));
  if (!existing.has(slug)) return slug;
  for (let n = 2; ; n++) if (!existing.has(`${slug}-${n}`)) return `${slug}-${n}`;
}
