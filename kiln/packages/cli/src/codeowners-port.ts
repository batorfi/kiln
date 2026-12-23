// `cli/src/codeowners-port.ts` (r31, BROWN-5, FR-021, research.md R4): the REAL `CodeOwnersApi`
// (`durable/src/types.ts`'s own port type), built from `packages/scan`'s `buildConventions` — the SAME
// "cli is allowed to import both durable and scan" seam `baseline-port.ts` already uses.
import type { CodeOwnersApi } from "#durable/types.ts";
import { buildConventions } from "#scan/profile.ts";
import { onDisk } from "#scan/source.ts";

export function makeRealCodeOwnersPort(repoPath: string): CodeOwnersApi {
  return {
    rawLines: async () => {
      const { codeOwners } = await buildConventions(onDisk(repoPath));
      return codeOwners;
    },
  };
}
