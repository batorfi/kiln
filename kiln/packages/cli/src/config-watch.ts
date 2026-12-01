// `kiln owner`'s config-change poller (r17 T043, research R18). `config-commands.ts`/`model-commands.ts`
// commit through `durable/src/admin.ts`'s OWNERLESS writer — a SEPARATE SQLite connection, in a SEPARATE
// process, from the live `kiln owner`. `onAppended` (library/tasks.ts) fires only for a commit THIS store
// instance makes, so the owner has NO existing, in-process way to learn of an external commit (confirmed:
// nothing else under durable/src polls the store for this reason — the only other `setTimeout` in that
// package, the factory module's own `converge`, is a one-shot startup wait, not a persistent poll). This is therefore
// a genuinely new, small, explicit mechanism — not a reuse of something that already existed for another
// purpose, because nothing did.
//
// Lives in `cli`, not `durable` or `workers`: `durable` cannot import `workers` (R2's port-inversion) and
// `workers` cannot import `durable` (boundaries.json's declared imports for `workers` are `["contracts",
// "record", "lane"]` only) — `cli` is the one layer that already imports both, exactly as
// `config-commands.ts`/`model-commands.ts` already do for the WRITE side; this is the READ-side analogue.
import { newRelevantEventsSince } from "#durable/record/config-events.ts";
import { loadConfigRoster } from "#workers/config-roster.ts";
import { v2 } from "#contracts/flow/v2.ts";

export interface ConfigWatch {
  stop(): void;
}

/** Polls `storeDir`'s record every `intervalMs` (default 250 — fast enough that User Story 4's own
 * acceptance test, and a real operator, see "the NEXT step" pick up a change within a fraction of a
 * second, cheap enough that a local SQLite read this often costs nothing worth measuring). On a NEW
 * `config.changed`/`agent.version-changed`/`model.checked` event, re-runs `loadConfigRoster(configDir,
 * v2.roster)` — the exact same parse-and-validate pass `kiln owner` ran at startup — replacing
 * `config-roster.ts`'s cached `ParsedConfig` so the NEXT `bindConversationRole`/`toolsFor` call sees it. A
 * step already in flight is unaffected: `bindConversationRole` already returned its own plain-object
 * snapshot before this swap runs, and nothing mutates an object a caller already holds (data-model.md §5).
 *
 * A re-parse failure (the on-disk tree was edited again, past what the recorded commit itself validated,
 * into something `checkConfig` now refuses) is caught and logged, NEVER left to crash the owner process
 * over a background poll's own hiccup — the previous, still-valid cache stays in force until a later tick
 * sees a tree that parses cleanly again. */
export function startConfigWatch(storeDir: string, configDir: string, intervalMs = 250): ConfigWatch {
  let lastSeq = 0;
  let stopped = false;
  let inFlight: Promise<void> | undefined;

  const tick = async (): Promise<void> => {
    if (stopped) return;
    try {
      const { seq, relevant } = await newRelevantEventsSince(storeDir, lastSeq);
      lastSeq = seq;
      if (relevant) loadConfigRoster(configDir, v2.roster);
    } catch (e) {
      console.error(`config-watch: refresh failed, keeping the previous cached configuration: ${(e as Error).name}: ${(e as Error).message}`);
    }
  };

  const handle = setInterval(() => {
    if (inFlight) return; // never two ticks overlapping if one read ran long
    inFlight = tick().finally(() => { inFlight = undefined; });
  }, intervalMs);

  return {
    stop: () => {
      stopped = true;
      clearInterval(handle);
    },
  };
}
