// r27 (research.md R5 condition 4, OBS-5): "a non-identical projection rebuild" — reuses
// `durable/src/record/tools.ts`'s own `rebuildLog` (UNCHANGED, the SAME reducer `kiln record rebuild-log`
// already runs) and byte-compares it against `durable/src/record/consumers/factory-log.ts`'s own live
// materialization on disk (UNCHANGED), modeled on `record/src/replay.ts`'s own byte-comparison idiom.
import { readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { rebuildLog } from "#durable/record/tools.ts";
import { logDir, logFile } from "#durable/record/consumers/factory-log.ts";
import type { WorkshopStore } from "#workshop/store.ts";
import { raiseBrokenGuarantee } from "./broken-guarantee.ts";
import type { GuaranteeCheck } from "./watcher.ts";

/** Checks only RETIRED factories — an active factory's own live projection can briefly LAG a fresh rebuild
 * (the effect consumer follows the record, it does not block on it), which would otherwise read as a false
 * "non-identical" report for a run still catching up, never a genuine divergence. A retired factory's own
 * record is frozen: any difference there is real (Principle IX). Keeps an in-memory set of runs already
 * reported — a byte-level divergence is a permanent fact about one run's own history, not a condition to
 * re-detect every tick. */
export function createRebuildCheck(): GuaranteeCheck {
  const reported = new Set<string>();
  return async (hostDir, store, now) => {
    for (const factory of store.listFactories().filter((f) => f.status === "retired")) {
      let files: string[];
      try {
        files = readdirSync(logDir(factory.store)).filter((f) => f.endsWith(".jsonl"));
      } catch {
        continue; // no projections directory — nothing ever ran
      }
      for (const file of files) {
        const run = file.slice(0, -".jsonl".length);
        const key = `${factory.factoryId}:${run}`;
        if (reported.has(key)) continue;
        let live: string;
        let rebuilt: Awaited<ReturnType<typeof rebuildLog>>;
        try {
          [live, rebuilt] = await Promise.all([readFile(logFile(factory.store, run), "utf8"), rebuildLog(factory.store, run)]);
        } catch {
          continue; // the store may be mid-archive, or gone — never a health crash
        }
        if (rebuilt.text === live) continue;
        reported.add(key);
        raiseBrokenGuarantee(
          hostDir,
          store,
          {
            condition: "non-identical-rebuild",
            subject: `factory:${factory.factoryId}:${run}`,
            headline: `factory "${factory.factoryId}"'s own factory-log for "${run}" is not byte-identical to a fresh rebuild`,
            whyItMatters: "a projection that cannot be rebuilt identically from the record breaks Principle IX (one committed state, projections rebuild identically)",
            evidence: { factoryId: factory.factoryId, run },
            directorAction: null,
          },
          now,
        );
      }
    }
  };
}
