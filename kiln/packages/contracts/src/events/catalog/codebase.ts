// Codebase profile + full scan events (r30, contracts/codebase-scan.md, research.md R7): no `codebase.*`/`scan.*`
// catalog entry existed anywhere before this row. Bundled into one file by feature area — the same precedent
// `experience.ts` already set for bundling `charter.*` and `design-system.*` together.
//
// Every entry below is committed with `false` as its third argument (not emitted yet) until its own real commit
// site lands during implementation — `kiln check record`'s own catalog-dead-type scanner refuses an
// `emitted: true` type with no commit site anywhere in the tree, so flipping ahead of the implementation would
// fail that check, not pass it early (the same discipline `setup.ts`'s own header comment already documents).
import { arrayOf, entry, int, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

const SCAN_PASS_NAMES = ["inventory", "structure", "repository", "build-ci", "reconciliation", "synthesis"];
// The real, full seven-pass pipeline (BROWN-11) — `SCAN_PASS_NAMES` above names only the six passes that each
// commit their own single `scan.pass-completed` event; pass 5 (understanding) commits per-module
// `scan.module-written` events instead, so it was never a member of that narrower list. `scan.estimated`'s own
// `passes` and `scan.completed`'s own `passesRun` report what will run/did run, which is always all seven.
const ALL_SCAN_PASS_NAMES = ["inventory", "structure", "repository", "build-ci", "understanding", "reconciliation", "synthesis"];
const LABEL_VALUES = ["measured", "inferred"];

export const codebaseEntries: CatalogEntry[] = [
  // US1 (FR-001-004): the codebase profile's own first write and its correction — real commit sites now exist
  // (`cli/src/scan-commands.ts`'s `profileCommand`/`correctCommand`), so these two are flipped to emitted
  // (the default — no third argument) per this file's own header comment above.
  entry("codebase.profiled", obj({ categories: arrayOf(nonEmpty) })),
  entry("codebase.profile-corrected", obj({ field: nonEmpty, value: nonEmpty, by: nonEmpty })),
  // US2 (FR-010, FR-011): the full scan's own estimate and start — two distinct moments, never collapsed into
  // one. Real commit site: `cli/src/scan-commands.ts`'s own `startCommand`.
  entry("scan.estimated", obj({ scope: nonEmpty, passes: arrayOf(oneOfStr(...ALL_SCAN_PASS_NAMES)), estimateMs: int })),
  entry("scan.started", obj({ scope: nonEmpty })),
  // US2 (FR-016): one per structural pass, as each finishes — the knowledge base is usable before the whole scan
  // completes. Real commit site: `scan/src/task.ts`'s own phases.
  entry("scan.pass-completed", obj({ pass: oneOfStr(...SCAN_PASS_NAMES), pagesWritten: arrayOf(nonEmpty) })),
  // US3 (FR-030, FR-041): one per module, as the understanding pass finishes it. Real commit site:
  // `scan/src/task.ts`'s own `understanding-collect` phase.
  entry("scan.module-written", obj({ module: nonEmpty, label: oneOfStr(...LABEL_VALUES) })),
  // US2/US3: the whole scan's own terminal fact. Real commit site: `scan/src/task.ts`'s own `synthesis` phase.
  entry("scan.completed", obj({ passesRun: arrayOf(oneOfStr(...ALL_SCAN_PASS_NAMES)), modulesWritten: int, durationMs: int })),
];
