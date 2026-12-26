// r43 T029 (FR-040, FR-041): how a space uses a model. Every reply is counted in the workshop's record, and no reply comes from a model other than the one a person knows about. A model that is not on this machine loads nothing here,
// so it waits for its turn without a claim on memory; it stops when the budget is used up.
import { join } from "node:path";
import { appendEvent } from "#durable/record/simple-log.ts";
import type { Services } from "#durable/services.ts";
import type { TaskKind } from "#durable/store.ts";
import type { LaneApi, PolicyApi, WorkersApi } from "#durable/types.ts";
import { ExploreError } from "./clone.ts";

/** Ready to be used by a space. Built by the command line, which knows the providers. */
export interface SpaceModel {
  id: string;
  lane: { api: LaneApi; kinds(s: Services): TaskKind<any, any, any>[] };
  workers: WorkersApi;
  policy?: PolicyApi;
  /** How many tokens it takes at once. Default: 8,192. */
  context?: number;
  /** Where it runs, when that is not this machine. */
  sentTo?: string;
  close(): void;
}

export function forSpace(m: SpaceModel, o: { hostDir: string; factoryId: string; budgetReached?: () => string | null }): SpaceModel {
  const away = m.sentTo !== undefined;
  return {
    ...m,
    lane: { ...m.lane, api: away ? { ...m.lane.api, acquire: (step, x) => m.lane.api.acquire(step, { ...x, model: undefined }) } : m.lane.api },
    workers: {
      runTurn: (input) => {
        const over = away ? (o.budgetReached?.() ?? null) : null;
        if (over !== null) throw new ExploreError(over);
        return m.workers.runTurn({
          ...input, noFallback: true, factoryId: o.factoryId,
          onUsage: (u) => {
            input.onUsage?.(u);
            appendEvent(join(o.hostDir, "events.jsonl"), { type: "model.request-settled", subject: `factory:${o.factoryId}`, actor: "system", data: { role: input.role, requestedModel: u.requestedModel, servedModel: u.servedModel, provider: u.provider, locality: u.locality, factory: o.factoryId, row: "explore", tokens: u.tokens, costUsd: u.costUsd, mismatch: false, unit: input.unit, ms: u.ms } });
          },
        });
      },
    },
  };
}
