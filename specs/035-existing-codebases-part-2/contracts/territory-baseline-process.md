# Contract: Existing codebases, part 2 — territory, baseline, process-fit, and drift

This row adds no new CLI command (confirmed: `kiln roadmap brief edit`/the web front door's own `/roadmap/row`
endpoint already edits a roadmap row's fields; territory is simply a new field on the same patch). Its own
"interface" is: one widened existing web endpoint, the new data every existing gate brief computation surfaces,
and three new events.

## `POST /roadmap/row` (existing, r22 — widened)

Sets or edits a factory's territory, through the SAME endpoint that already edits `short`/`deps`/`pinned`.

- **Input** (existing fields unchanged, one addition): `{ rowId: string; short?: string; deps?: string[]; pinned?: boolean; territory?: string[] }`.
- **Output**: unchanged — `CommandOutcome<{ rowId, versionId, result }>` or a `Refusal`, exactly as today.
- **Side effects**: commits `roadmap.row-edited` — the SAME existing event, no new one (data-model.md §1,
  research.md R6). `territory` patterns are validated against `contracts/src/glob.ts`'s own `parsePattern`
  (data-model.md §8) before the commit; an unparseable pattern is a `Refusal`, never silently dropped.
- **Who may call it**: the same actors who may already edit `short`/`deps`/`pinned` — the Roadmap gate's own
  existing, human-only authority (Constitution VI); this row adds no new caller.

## Tool-level territory refusal (internal — `workers/src/conversation.ts`'s `executeOrPause`)

Not a CLI/HTTP surface — the contract a `write-file` tool call is now held to.

- **Trigger**: `call.name === "write-file"` AND the call's own `arguments.path` does not match any pattern in the
  factory's current `territory` (data-model.md §1); absent entirely when `territory` is `undefined` (FR-015).
- **Behavior**: pauses exactly like any other `risky: true` tool call (research.md R1) — registers a slot
  (`risky-slots.ts`), waits for `decideRisky`, executes only on `"allow"`, is told it was refused on `"refuse"`.
- **Side effects**: commits `tool-approval.decided` — the SAME existing event `decideRisky` already commits for
  every risky-call decision, no new one (research.md R6). The decision applies to that one call only — a later
  call is a fresh pause, never auto-allowed (FR-013).

## Code review's territory flag (internal — `director/src/territory-flag.ts`, fed into the existing `code-reviewer` judge context)

- **Input**: the feature's own `DiffFacts` (already computed for Code review) and the factory's current
  `territory`.
- **Output**: `{ outOfTerritoryFiles: string[] }` — empty when every touched file matches the territory (or no
  territory is set). Fed to `code-reviewer`'s own existing judge-context assembly as an added finding, never a
  verdict of its own (FR-014; Constitution I — a finding informs the judge, it never decides).

## Work plan / Merge gate brief additions (internal — existing brief computations, new fields)

- **Work plan brief** gains: `codeOwners: { path: string; owners: string[] }[]` (FR-021, via `workshop/src/codeowners.ts`'s
  `ownersFor`, one entry per path the feature's own work plan names) and `sharedPaths: string[]` (FR-011, paths
  outside every territory the work plan explicitly names as needed).
- **Merge gate brief** gains: `ciResult: { status: "passed" | "failed" | "pending"; checks: string[] }` (FR-022,
  read, never set, by KILN), `requiredReviewers: { path: string; owners: string[]; approved: string[] }[]`
  (FR-021), `pullRequest: PullRequestResult | undefined` (data-model.md §5), `teammateEdits: TeammateEdit[]`
  (data-model.md §6), and `drift: RebaseResult | undefined` (data-model.md §7, from the most recent
  `rebase.completed` at the `"pre-pull-request"` point).
- **Verification / Code review briefs** gain: `baseline: VerificationClassification` (data-model.md §3) — the
  `newFailures`/`preExistingFailures`/`notProvable` split (FR-004), computed fresh from the current
  `BaselineDocData` (data-model.md §2), never cached.

## New events (`contracts/src/events/catalog/process-fit.ts`)

| Event | Data | When |
|---|---|---|
| `baseline.refreshed` | `{ commit: string; testsPassing: number; testsFailing: number; testsFlaky: number }` | gate0's own `approve` move settles (FR-003) |
| `pull-request.opened` | `{ rowId: string; url: string; recordRef: string }` (redacted per FR-023) | `openPullRequest` returns `status: "opened"` |
| `rebase.completed` | `{ point: "pre-implementation" \| "pre-pull-request"; outcome: "clean" \| "drifted" \| "conflict"; drifted: string[] }` | `rebaseAt` returns, any outcome (FR-030/031/032) |

Each is `emitted: false` in the catalog until a real commit site lands (the existing dead-type-check convention
every prior row's own new events already follow), with a matching example in `record/tests/support/examples.ts`
and an entry in `contracts/src/events/factory-log-map.ts`.
