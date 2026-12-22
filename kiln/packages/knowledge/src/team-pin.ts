// r39 (TEAM-7, research.md R9): the SAME pattern `workshop-pin.ts` already implements, one tier up — at a
// feature's admission (`gate0` settling) a `Consumer` copies the team space's own reserved `knowledge/`
// working tree into the factory vault's `team/` subdirectory and commits it there, a plain recursive file
// copy, idempotent via the SAME `commitUnitWork`/`findCommitForUnit` git-trailer check `workshop-pin.ts` uses.
// The SAME known limitation `workshop-pin.ts`'s own header documents (one working copy per vault, correct
// only because today's scheduling never runs two features' steps concurrently) applies here unchanged.
import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Event } from "#contracts/events/types.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { commitUnitWork, ensureVault, findCommitForUnit } from "./vault.ts";

const ADMISSION_GATE_KEY = "gate0";
const gateKeyOf = (gateId: string): string | undefined => /^gate:[^:]+:([^:]+):/.exec(gateId)?.[1];

export function makeTeamPinConsumer(vaultPath: string, teamKnowledgePath: string): Consumer {
  return {
    name: "team-pin",
    version: 1,
    mode: "effect",
    async deliver(batch: Event[]) {
      for (const e of batch) {
        if (e.type !== "gate.settled") continue;
        const gateId = e.subject;
        if (gateKeyOf(gateId) !== ADMISSION_GATE_KEY) continue;
        const unitId = `team-pin:${gateId}`;
        if (await findCommitForUnit(vaultPath, unitId)) continue; // already pinned for this admission (effect-mode redelivery)
        await ensureVault(teamKnowledgePath); // the team space's own knowledge/ may never have been used yet — pin an empty, scaffolded one rather than fail
        const dest = join(vaultPath, "team");
        await rm(dest, { recursive: true, force: true });
        await mkdir(dest, { recursive: true });
        await cp(teamKnowledgePath, dest, { recursive: true, filter: (src) => !src.split(/[\\/]/).includes(".git") });
        await commitUnitWork(vaultPath, unitId, ["team"], `wiki: pin the team's own knowledge at ${gateId}'s admission`);
      }
    },
  };
}
