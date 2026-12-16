// r27 (research.md R5 condition 1, OBS-5): "a gate settled without a committed move" reuses
// `record/src/streams.ts`'s own `stream-silent-approval` fault (UNCHANGED), surfaced through
// `durable/src/record/tools.ts`'s `verifyRecord` (UNCHANGED) — the SAME fresh-reader function `kiln record
// verify` already uses against a live factory's own durable store. Never a second, independent gate check.
import { verifyRecord } from "#durable/record/tools.ts";
import type { WorkshopStore } from "#workshop/store.ts";
import { raiseBrokenGuarantee } from "./broken-guarantee.ts";
import type { GuaranteeCheck } from "./watcher.ts";

/** Keeps an in-memory set of faults already reported: a `stream-silent-approval` fault names ONE already-
 * committed gate — a permanent fact, not a condition to re-detect every tick. Reporting it once is what
 * FR-013's "kept permanently" already means; re-raising the SAME fault forever would inflate
 * `recurrenceCount` for a staleness that never recurs. Checks only ACTIVE factories — a retired factory's
 * own record was already scanned for as long as it ran. */
export function createGateSettlementCheck(): GuaranteeCheck {
  const reported = new Set<string>();
  return async (hostDir, store, now) => {
    for (const factory of store.listFactories().filter((f) => f.status === "active")) {
      let verification;
      try {
        verification = await verifyRecord(factory.store);
      } catch {
        continue; // the factory's own store may be mid-write, or briefly unreachable — never a health crash
      }
      for (const fault of verification.faults) {
        if (!fault.startsWith("stream-silent-approval")) continue;
        const key = `${factory.factoryId}:${fault}`;
        if (reported.has(key)) continue;
        reported.add(key);
        raiseBrokenGuarantee(
          hostDir,
          store,
          {
            condition: "gate-settled-without-move",
            subject: `factory:${factory.factoryId}`,
            headline: `factory "${factory.factoryId}" has a gate that settled without a committed move`,
            whyItMatters: "a gate decided by no human@… and no delegation has no one accountable for the decision (Principle V)",
            evidence: { factoryId: factory.factoryId, fault },
            directorAction: null,
          },
          now,
        );
      }
    }
  };
}
