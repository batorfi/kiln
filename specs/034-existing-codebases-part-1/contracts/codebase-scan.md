# Contract: Existing codebases, part 1 — `kiln scan`, the `kiln.scan` task, and the events it commits

## `kiln scan profile`

Runs the codebase profile (BROWN-1) against the current factory's own repository checkout. Read-only — no file in
the repository changes (FR-001). Returns within minutes for a repository under roughly 200,000 lines (SC-001).

- **Input**: none beyond the factory's own worktree path (resolved the same way every other `cli` command already
  resolves it).
- **Output** (`--json`): `CodebaseProfile` (data-model.md §1), plus `{ writtenTo: "wiki/pages/codebase/profile.md" }`.
- **Exit codes**: `0` success; `1` the repository could not be read at all (e.g. not a git checkout); `2` bad
  arguments.
- **Side effects**: commits `codebase.profiled`. Writes the profile as the first page of the knowledge base
  (FR-004).

## `kiln scan correct <field> <value>`

Records a person's correction to a profile field (FR-003). The corrected value is shown thereafter; a later scan
finding that disagrees becomes a recorded contradiction, never a silent overwrite.

- **Input**: `field` (a `CodebaseProfile` field path), `value` (the corrected value), `--by <person>`.
- **Output**: `{ field, correctedValue, by, at }`.
- **Exit codes**: `0` success; `2` unknown field or missing `--by`.
- **Side effects**: commits `codebase.profile-corrected`.

## `kiln scan start [--estimate-only]`

Shows the full scan's scope, its seven passes, and a machine-time estimate (FR-010); with no flag, asks for
confirmation before actually starting the `kiln.scan` task. `--estimate-only` shows the estimate and exits without
starting anything.

- **Input**: `--estimate-only` (optional).
- **Output** (`--json`): `{ scope: "whole-repository" | { territory: string[] }, passes: string[], estimateMs: number }`
  before starting; `{ taskId: TaskId, started: true }` once confirmed and started.
- **Exit codes**: `0` success (either estimate shown, or started); `1` a scan is already running; `2` bad
  arguments.
- **Side effects**: commits `scan.estimated` always; commits `scan.started` only once a person actually confirms
  (never on `--estimate-only`).

## `kiln scan status`

Reports the running (or last completed) scan's own progress — which phase, which module (during
`understanding-run`/`understanding-collect`), and whether it is currently paused for lane contention.

- **Output** (`--json`): `{ taskId, phase, moduleIndex?: number, modulesTotal?: number, waitingOnLane: boolean }`.
- **Exit codes**: `0` success; `1` no scan has ever run.

## `kiln scan report`

Reads the synthesis pass's own `ScanReport` (data-model.md §6) once the scan has completed at least its structural
passes.

- **Output** (`--json`): `ScanReport`.
- **Exit codes**: `0` success; `1` no scan report exists yet.

## Events this row commits

All seven live in `contracts/src/events/catalog/codebase.ts` (research.md R7), each `emitted: false` until its own
real commit site lands during implementation.

| Type | Subject | Data | Committed by |
|---|---|---|---|
| `codebase.profiled` | `codebase` | `{ categories: string[] }` | `kiln scan profile`'s own commit site |
| `codebase.profile-corrected` | `codebase` | `{ field: string, value: string, by: string }` | `kiln scan correct`'s own commit site |
| `scan.estimated` | `scan:<taskId>` | `{ scope: JSON, passes: string[], estimateMs: number }` | `kiln scan start`'s own estimate path |
| `scan.started` | `scan:<taskId>` | `{ scope: JSON }` | `kiln scan start`'s own confirm path |
| `scan.pass-completed` | `scan:<taskId>` | `{ pass: string, pagesWritten: string[] }` | the `kiln.scan` task's own `inventory`/`structure`/`repository`/`build-ci`/`reconciliation`/`synthesis` phases |
| `scan.module-written` | `scan:<taskId>` | `{ module: string, label: "measured" \| "inferred" }` | the `kiln.scan` task's own `understanding-collect` phase |
| `scan.completed` | `scan:<taskId>` | `{ passesRun: string[], modulesWritten: number, durationMs: number }` | the `kiln.scan` task's own `synthesis` phase, on terminal completion |

No event this row emits reuses or repurposes a name belonging to the baseline, territory, team-process-fit,
adoption-stage, rehearsal, or incremental-re-scan mechanisms (FR-062) — `baseline.recorded`, `territory.changed`,
`adoption.stage-changed`, `rehearsal.*`, `scan.incremental`, and `pr.*` are explicitly none of this row's own
event types.
