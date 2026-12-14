// r25 (research.md R2b/R4): the SAME `Residency` shape `lane/src/residency.ts` already exposes in-process,
// now backed by the supervisor's channel instead of talking to Ollama directly — so `cli/src/real-workers.ts`
// can hand `createLane` ONE OF these two objects interchangeably, depending on whether a supervisor answers at
// startup (research.md R2b's own probe-once decision). Lives in `server` (not `host`, which cannot import this
// file's own `channel/client.ts` sibling without a boundary violation this package alone is allowed to cross)
// so `cli` — which already imports `server` — is the one wiring factory and supervisor together.
import type { BrokenGuaranteeReport, Readiness, Residency } from "#lane/residency.ts";
import { connect, type SupervisorClient } from "./channel/client.ts";

export function createResidencyClient(factoryId: string, client: SupervisorClient): Residency {
  return {
    async load(model, opts) {
      const result = await client.requestLease(factoryId, model, opts?.pin);
      if ("status" in result) throw new Error(`the supervisor refused a lease on "${model}": ${result.reason}`);
      return { loaded: result.loaded };
    },
    async unload(model) {
      const result = await client.releaseLease(factoryId, model);
      if ("status" in result) throw new Error(`the supervisor refused releasing "${model}": ${result.reason}`);
      return { unloaded: result.unloaded };
    },
    probe(model): Promise<Readiness> {
      return client.probe(model) as Promise<Readiness>;
    },
    // The supervisor, not this factory process, is the sole owner of Ollama's actual resident set once a
    // supervisor is in play — there is nothing left for a per-factory reconcile to compare against.
    async reconcile(): Promise<BrokenGuaranteeReport | null> {
      return null;
    },
  };
}

/** Connects to the supervisor at `socketPath` and wraps it as a `Residency` for `factoryId` — `null` when
 * nothing answers (research.md R2b: probed once, at startup, never retried mid-session). */
export async function tryResidencyClient(socketPath: string, factoryId: string): Promise<Residency | null> {
  try {
    const client = await connect(socketPath, { timeoutMs: 500 });
    await client.ping();
    return createResidencyClient(factoryId, client);
  } catch {
    return null;
  }
}
