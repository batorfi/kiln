// r39 (TEAM-7, research.md R9): the SAME pattern `workshop-pin.ts` already implements, one tier up — at a
// feature's admission (`gate0` settling) a `Consumer` copies the team space's own reserved `knowledge/`
// working tree into the factory vault's `team/` subdirectory and commits it there, a plain recursive file
// copy, idempotent via the SAME `commitUnitWork`/`findCommitForUnit` git-trailer check `workshop-pin.ts` uses.
// The SAME known limitation `workshop-pin.ts`'s own header documents (one working copy per vault, correct
// only because today's scheduling never runs two features' steps concurrently) applies here unchanged.
// r60 stage 3 (R21, R23): no git repository is made in the team's folder any more (it kept every page from reaching the team), and only ordinary files are copied: a link would have read a file of this
// machine into the vault. `knowledge/concept/` holds signed versions, which come in by their own way once they are checked, never with this copy: they stand in the vault under `team/concepts/`, which this copy neither takes away nor fills.
import { cp, lstat, mkdir, readdir, rm } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type { Event } from "#contracts/events/types.ts";
import type { Consumer } from "#durable/record/consumer.ts";
import { commitUnitWork, findCommitForUnit, inTurn, willReplace, ensureVault } from "./vault.ts";

const ADMISSION_GATE_KEY = "gate0";
const CONCEPTS = "concepts";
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
        await ensureVault(vaultPath);
        await inTurn(vaultPath, async () => {
          const dest = join(vaultPath, "team");
          willReplace(vaultPath, "team", `team/${CONCEPTS}`);
          await mkdir(dest, { recursive: true });
          for (const name of await readdir(dest)) if (name !== CONCEPTS) await rm(join(dest, name), { recursive: true, force: true });
          const kindOf = (p: string) => lstat(p).catch(() => null);
          if ((await kindOf(teamKnowledgePath))?.isDirectory()) {
            await cp(teamKnowledgePath, dest, { recursive: true, filter: async (src) => {
              const parts = relative(teamKnowledgePath, src).split(sep);
              const s = await kindOf(src);
              return !parts.includes(".git") && parts[0] !== "concept" && parts[0].toLowerCase() !== CONCEPTS && (s?.isDirectory() === true || s?.isFile() === true);
            } });
          }
          // also when nothing changed since the last admission, or the team has no page yet: the commit says that this admission has its copy
          await commitUnitWork(vaultPath, unitId, ["team"], `wiki: pin the team's own knowledge at ${gateId}'s admission`, { evenIfSame: true });
        });
      }
    },
  };
}
