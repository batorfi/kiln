// r25 (research.md R2a/R2c): the supervisor's own composition root — one real `kiln workshop start` process.
// Owns the registry/worktree/overlap store (`workshop`) and the host scheduler (`host`), binds them to ONE
// channel (`channel/server.ts`), and is itself durable the SAME way a factory already is: `durable`'s own
// `owner-lock.ts`, unmodified, refuses a second supervisor on the SAME `hostDir` rather than two processes
// racing the same Ollama. Lives in `server` because dispatching needs BOTH `workshop` and `host`, and neither
// may import the other (checks/boundaries.json).
import { channelSocketPath } from "#durable/channel/path.ts";
import { acquireLock, type OwnerLock } from "#durable/owner-lock.ts";
import { StoreOwned, type Channel, type NeedsOrder } from "#durable/types.ts";
import { Scheduler } from "#host/scheduler.ts";
import { crossFactoryNeeds } from "#workshop/cross-needs.ts";
import { detectOverlaps } from "#workshop/overlap.ts";
import { registerFactory, retireFactory } from "#workshop/registry.ts";
import { WorkshopStore } from "#workshop/store.ts";
import { startSupervisorChannel } from "./channel/server.ts";
import { DEFAULT_TICK_INTERVAL_MS, startWatcher, type HealthCheck } from "../health/watcher.ts";
import { raiseBrokenGuarantee } from "../health/broken-guarantee.ts";
import { worktreeDomainCheck } from "../health/worktree-domain.ts";
import { createModelsDomainCheck } from "../health/models-domain.ts";
import { createGateSettlementCheck } from "../health/gate-settlement.ts";
import { createRebuildCheck } from "../health/rebuild-check.ts";
import { reportCrashRecovery } from "../health/recovery.ts";

export interface SupervisorOptions {
  hostDir: string;
  repoRoot: string;
  budgetBytes: number;
  port?: number;
  /** r61: what the front door does when an owner says that it serves. */
  onOwnerUp?: (factory: string, store: string) => Promise<{ address: string } | null>;
  /** research.md R6's four implementation defaults, resolved by the caller from `kiln.config/health.yaml`
   * (FR-003) — `server` takes plain numbers so it need not import `record`'s own config-file shape; an absent
   * field keeps the shipped default. */
  health?: { tickIntervalMs?: number; stillLearningBelow?: number; farOutsideDeviations?: number; unknownSinceMissedTicks?: number };
}

export interface Supervisor {
  readonly channel: Channel;
  close(): Promise<void>;
}

export async function startSupervisor(opts: SupervisorOptions): Promise<Supervisor> {
  const socketPath = channelSocketPath(opts.hostDir);
  let lock: OwnerLock;
  try {
    lock = await acquireLock(opts.hostDir, socketPath);
  } catch (e) {
    // r27 (OBS-5 condition 5, research.md R5): `acquireLock` already PREVENTS two owners of one host outright
    // (unchanged) — this surfaces the resulting refusal as telemetry, never detects an already-live two-owner
    // state after the fact. The store it raises into is independent of the channel-socket lock that just
    // refused, so it opens fine even though the lock itself was never acquired here.
    if (e instanceof StoreOwned) {
      const store = new WorkshopStore(opts.hostDir);
      try {
        raiseBrokenGuarantee(opts.hostDir, store, {
          condition: "two-store-owners",
          subject: e.store,
          headline: `a second supervisor was refused on ${e.store} — one is already owned`,
          whyItMatters: "two owners of one host's store would race the same registry, worktrees, and scheduler",
          evidence: { store: e.store, pid: e.pid, host: e.host, socket: e.socket },
          directorAction: "owner-lock.ts refused the second starter outright (constitution: a store has exactly one owner)",
        }, Date.now());
      } finally {
        store.close();
      }
    }
    throw e;
  }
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
    ownerUp: async (factory, store_) => (await opts.onOwnerUp?.(factory, store_)) ?? null,
    requestLease: (factoryId, model, pin) => scheduler.requestLease(factoryId, model, pin),
    releaseLease: (factoryId, model) => scheduler.releaseLease(factoryId, model),
    probe: (model) => scheduler.probe(model),
  });
  ready = true;
  void detectOverlaps(opts.repoRoot, opts.hostDir, store); // a best-effort first pass; never blocks startup

  // r27 (FR-022): before the watcher's own fresh heartbeat overwrites it, compare the PRIOR one (left over
  // from before this start, if any) against this owner's own startedAt — a gap longer than one tick means a
  // crash, not a clean stop/restart.
  reportCrashRecovery(opts.hostDir, store, lock.info.startedAt, opts.health?.tickIntervalMs ?? DEFAULT_TICK_INTERVAL_MS, Date.now());

  // r27 (research.md R1/R6): the health watcher's own periodic tick — more domain checks are added as this
  // row's remaining user stories land (the four broken-guarantee conditions beyond two-store-owners).
  const checks: HealthCheck[] = [worktreeDomainCheck, createModelsDomainCheck(opts.hostDir)];
  const watcher = startWatcher(opts.hostDir, store, checks, {
    intervalMs: opts.health?.tickIntervalMs,
    onCheckError: (domain, e) => console.error(`health check "${domain}" failed: ${(e as Error).message}`),
    guaranteeChecks: [createGateSettlementCheck(), createRebuildCheck()],
  });

  return {
    channel,
    close: async () => {
      watcher.stop();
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
