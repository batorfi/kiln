// `cli/src/baseline-port.ts` (r31, BROWN-2, research.md R2): the REAL `BaselineApi` (`durable/src/types.ts`'s
// own port type), built from `packages/scan`'s `buildBuildAndTest` — `cli` is allowed to import both `durable`
// and `scan` (checks/boundaries.json), unlike `durable` itself, which cannot reach `scan` directly. Injected
// into `openFactory({ baseline: makeRealBaselinePort(repoPath) })` wherever `kiln owner` actually starts,
// exactly like `wiki-port.ts`'s own `realWikiPort`.
//
// A known, deliberate narrowing (same discipline `build-ci.ts`'s own header comment already documents for pass
// 4): `buildWarnings`/`lintFindings`/`untestedAreas` start empty here — nothing in `scan` yet exposes those
// three as a standalone call independent of a full scan's own file walk (`buildRisks` needs the walk's own
// `WalkEntry[]`, not just a repo path). Only `testCommands` (what BROWN-2's own repeated-run measurement
// actually needs) is wired for real; the other three stay honestly empty rather than faked, left for whoever
// next gives `scan` a standalone risk-finding entry point.
import type { BaselineApi } from "#durable/types.ts";
import { buildBuildAndTest, runnable } from "#scan/profile.ts";
import { onDisk } from "#scan/source.ts";

export function makeRealBaselinePort(repoPath: string): BaselineApi {
  return {
    inventory: async () => {
      const { testCommands } = await buildBuildAndTest(onDisk(repoPath)); // they run in this folder, so its own files decide
      return { repoPath, testCommands: testCommands.map(runnable), buildWarnings: [], lintFindings: [], untestedAreas: [] };
    },
  };
}
