// Baseline/pull-request/rebase events (r31, contracts/territory-baseline-process.md, research.md R6): no
// `baseline.*`/`pull-request.*`/`rebase.*` catalog entry existed anywhere before this row. Bundled into one
// file by feature area — the same precedent `codebase.ts` already set for bundling `codebase.*`/`scan.*`
// together. Territory's own set/edit and a refusal/allowance of an out-of-territory write reuse the EXISTING
// `roadmap.row-edited` and `tool-approval.decided` events respectively (research.md R6) — no entry for either
// appears here.
//
// Every entry below starts `false` (not emitted yet) until its own real commit site lands during
// implementation — `kiln check record`'s own catalog-dead-type scanner refuses an `emitted: true` type with no
// commit site anywhere in the tree, so flipping ahead of the implementation would fail that check, not pass it
// early (the same discipline `codebase.ts`'s own header comment documents).
import { arrayOf, bool, entry, int, nonEmpty, obj, oneOfStr, type CatalogEntry } from "./builder.ts";

const REBASE_POINTS = ["pre-implementation", "pre-pull-request"];
const REBASE_OUTCOMES = ["clean", "drifted", "conflict"];

export const processFitEntries: CatalogEntry[] = [
  // US1 (FR-003): gate0's own approve move settling triggers a baseline refresh. Real commit site:
  // `durable/src/tasks/baseline-task.ts`, created alongside admission in `durable/src/walk/walk.ts`.
  entry(
    "baseline.refreshed",
    obj({ commit: nonEmpty, testsPassing: int, testsFailing: int, testsFlaky: int, testsTimedOut: int }, ["commit", "testsPassing", "testsFailing", "testsFlaky"]), // r43: testsTimedOut, only when there are any
    true,
  ),
  // US3 (FR-023): the Merge gate's own approve opens a real pull request only when a real remote is configured.
  // Real commit site: `durable/src/tasks/pull-request-task.ts`, created alongside the Merge gate's own
  // approve-move settling in `durable/src/walk/walk.ts`. The real URL is NOT a field here (R5: the record
  // never holds a forbidden remote/endpoint key) — it lives in the `kiln.pull-request` doc instead, the SAME
  // "a doc for the real data, an event for the fact" split `kiln.baseline`/`baseline.refreshed` already use.
  entry("pull-request.opened", obj({ rowId: nonEmpty, recordRef: nonEmpty }), true),
  // US4 (FR-030-032): a rebase at either of the two defined points, any outcome. Real commit site:
  // `durable/src/tasks/rebase-task.ts`, created alongside gate-opening in `durable/src/walk/walk.ts`.
  entry(
    "rebase.completed",
    obj({ point: oneOfStr(...REBASE_POINTS), outcome: oneOfStr(...REBASE_OUTCOMES), drifted: arrayOf(nonEmpty) }),
    true,
  ),
  // r39 (TEAM-6, research.md R7/R8): mirroring a KILN-signed required-review approval onto the real pull
  // request, success or failure named. Real commit site: `server/src/pull-request-port.ts`'s `postReview`,
  // called from the Merge gate's own approve-move settling once a `required-review` request is signed.
  // r39 (TEAM-6): real once the Merge gate's own 9-pr approve creates `kiln.pull-request-review`.
  entry("pull-request.review-posted", obj({ rowId: nonEmpty, posted: bool, failureReason: nonEmpty }, ["rowId", "posted"])),
];
