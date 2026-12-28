// r24 T024 (contracts/workshop-wiki.md "Included read-only... pinned per feature"): at a feature's admission
// (the Roadmap gate, `gateKey: "gate0"`, settling) a `Consumer` copies `knowledge/workshop/`'s own working
// tree into the factory vault's `workshop/` subdirectory and commits it there — a plain recursive file copy
// (never a submodule, never a symlink), so the factory vault's own git history captures exactly what was
// pinned. Idempotency reuses `commitUnitWork`'s own `kiln-unit:` trailer check (`findCommitForUnit`) — the
// SAME git-level dedup `runIngest`'s own finalize already relies on — rather than a new event type or ledger
// key.
//
// KNOWN LIMITATION (flagged, not silently fudged): this implementation keeps exactly ONE `workshop/` working
// copy per factory vault, re-pinned on every `gate0` settling. Against TODAY's actual scheduling discipline —
// one lane, FIFO, at most one feature's steps genuinely concurrent (Principle III) — this is observably
// correct: the pin set at a feature's own admission is never overwritten mid-feature, because no OTHER
// feature's admission can settle while this one's steps are in flight. It does NOT yet implement
// contracts/workshop-wiki.md point 2's fuller claim ("concurrent features... each keep their own pin") for a
// hypothetical future where two features are genuinely concurrent — that would need a per-feature `workshop/`
// subpath (or a git-history lookup keyed by each feature's own admission commit) and is deferred rather than
// guessed at here.
import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Event } from "#contracts/events/types.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { commitUnitWork, ensureVault, findCommitForUnit, inTurn, willReplace } from "./vault.ts";

const ADMISSION_GATE_KEY = "gate0";
/** The gate's OWN key, parsed from `gateId` (`gate:<feature>:<key>:<round>`) — NEVER read from
 * `gate.settled`'s own `data.key`, which is the MOVE's key (the submit's own idempotency key, e.g. "m1"), a
 * genuinely different field (digest-consumer.ts's own `gateKeyOf` carries the same fix, with the full
 * explanation). */
const gateKeyOf = (gateId: string): string | undefined => /^gate:[^:]+:([^:]+):/.exec(gateId)?.[1];

export function makeWorkshopPinConsumer(vaultPath: string, workshopVaultPath: string): Consumer {
  return {
    name: "workshop-pin",
    version: 1,
    mode: "effect",
    async deliver(batch: Event[]) {
      for (const e of batch) {
        if (e.type !== "gate.settled") continue;
        const gateId = e.subject;
        if (gateKeyOf(gateId) !== ADMISSION_GATE_KEY) continue;
        const unitId = `workshop-pin:${gateId}`;
        if (await findCommitForUnit(vaultPath, unitId)) continue; // already pinned for this admission (effect-mode redelivery)
        await ensureVault(workshopVaultPath); // the workshop wiki may never have been used yet — pin an empty, scaffolded one rather than fail
        const dest = join(vaultPath, "workshop");
        await ensureVault(vaultPath);
        await inTurn(vaultPath, () => inTurn(workshopVaultPath, async () => { // nobody writes into the one while it is copied, nor into the other
          willReplace(vaultPath, "workshop");
          await rm(dest, { recursive: true, force: true });
          await mkdir(dest, { recursive: true });
          await cp(workshopVaultPath, dest, { recursive: true, filter: (src) => !src.split(/[\\/]/).includes(".git") });
          await commitUnitWork(vaultPath, unitId, ["workshop"], `wiki: pin the workshop wiki at ${gateId}'s admission`);
        }));
      }
    },
  };
}
