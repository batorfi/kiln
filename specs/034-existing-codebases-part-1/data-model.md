# Data Model: Existing codebases, part 1

## 1. CodebaseProfile (BROWN-1 — new, in-memory/report shape; not a durable task's own checkpoint)

| Field | Type | Notes |
|---|---|---|
| `shape` | `{ languages: string[]; sizeLines: number; modules: string[]; entryPoints: string[]; generatedOrVendored: string[] }` | read-only, deterministic |
| `buildAndTest` | `{ buildCommands: string[]; testCommands: string[]; ciConfig: string[] }` | each command attributed to the file it was read from |
| `conventions` | `{ formatter?: string; linter?: string; commitStyle?: string; branchNaming?: string; prTemplate?: string; codeOwners: string[] }` | — |
| `existingGuidance` | `{ path: string; kind: "contributing" \| "adr" \| "architecture-note" \| "agent-instructions" }[]` | each with its own source shown (FR-001) |
| `historyFirstRead` | `{ activeAreas: string[]; staleAreas: string[]; maintainers: Record<string, string[]> }` | a first read, not pass 3's own deep history |
| `risks` | `{ kind: "untested" \| "frequently-fixed" \| "secrets-like"; location: string }[]` | FR-002: a `secrets-like` finding never carries the matched text itself, only its location |
| `corrections` | `{ field: string; correctedValue: string; by: string; at: string }[]` | FR-003: a correction always wins; stored separately from the inferred value so a later scan's disagreement is a visible contradiction, never an overwrite |

**Validation rules**: `corrections` entries are append-only — a later correction to the same `field` adds a new
entry (with its own `at`), it never mutates or removes an earlier one, so the correction history itself is never
lost (mirrors the vault's own immutability discipline, `knowledge/src/vault.ts`'s `addRawSource`'s "never
overwrite" rule).

## 2. `kiln.scan` task — checkpoint shape (durable, one per scan run)

```ts
type ScanCheckpoint =
  | { phase: "inventory" }
  | { phase: "structure" }
  | { phase: "repository" }
  | { phase: "build-ci" }
  | { phase: "understanding-run"; moduleIndex: number; unitIds: TaskId[] }
  | { phase: "understanding-collect"; moduleIndex: number; unitIds: TaskId[] }
  | { phase: "reconciliation" }
  | { phase: "synthesis" };
type ScanResult = { commit: string; passesRun: string[]; modulesWritten: number; pagesWritten: string[] };
```

**Relationships**: Owns one `kiln.unit` child task per module during `understanding-run`/`understanding-collect`
(per R2 in research.md), created with `{ kind: "task", taskId: <scan task id> }` as its owner — the exact
ownership shape `kiln.row`'s own SCRIPT form already uses for its own child units.

**State transitions**: `inventory → structure → repository → build-ci → understanding-run ⇄ understanding-collect
(looped once per module) → reconciliation → synthesis → terminal`. A crash mid-phase resumes at the last
committed phase; a crash mid-`understanding-run`/`understanding-collect` resumes at `moduleIndex`, never
re-processing an already-written module (SC-002).

## 3. RawScanFact

| Field | Type | Notes |
|---|---|---|
| `path` | `string` | under `wiki/raw/scan/<commit>/`, one file per deterministic pass's own machine output |
| `pass` | `"inventory" \| "structure" \| "repository" \| "build-ci"` | which pass produced it |
| `commit` | `string` | the scanned commit |
| `content` | `string` (JSON or plain text) | written once via `addRawSource` — immutable after that (vault contract) |

## 4. CodebasePage / ModulePage

| Field | Type | Notes |
|---|---|---|
| `relativePath` | `string` | under `wiki/pages/codebase/` or `wiki/pages/codebase/modules/<module>.md` |
| `citedCommit` | `string` | FR-040: every page cites the commit it was built from |
| `label` | `"measured" \| "inferred"` | FR-041: the page's own prevailing label (frontmatter); a claim that disagrees carries an inline `[inferred]`/`[measured]` tag (research.md R5) |
| `wikilinks` | `string[]` | FR-042: dependency-graph neighbors, exposed interfaces, shaping history |
| `driftFlag` | `{ drifted: boolean; asOfCommit: string }` | FR-043: set when the scanned commit moves on; cleared only by a later scan (r40's own scope, not built here) |

**Relationships**: A `ModulePage` links (via wikilinks) to the `ModulePage`s of its dependency-graph neighbors
(from pass 2's own structure output) and to the `CodebasePage`s it is part of (architecture map, interfaces).

## 5. Label

A two-value type, `"measured" | "inferred"` (research.md R5) — `measured` for anything read directly from code,
history, or a deterministic pass; `inferred` for anything reasoned by a model in pass 5. Carried at the page level
(frontmatter) and, where a claim disagrees with its page's own prevailing value, inline per claim.

## 6. ScanReport

| Field | Type | Notes |
|---|---|---|
| `read` | `{ path: string }[]` | what was actually read |
| `skipped` | `{ path: string; reason: "generated" \| "vendored" \| "binary" \| "too-large" \| "kilnignore" \| "gitignore" }[]` | FR-026 |
| `notUnderstood` | `string[]` | module names pass 5 could not fully infer |
| `durationMs` | `number` | — |
| `modelsUsed` | `string[]` | empty when only the structural passes ran |
| `leftMachine` | `"nothing"` \| `{ what: string; policy: string }[]` | FR-026/FR-015: "nothing" by default |

## 7. OpenQuestion

| Field | Type | Notes |
|---|---|---|
| `module` | `string` | — |
| `question` | `string` | what pass 5 could not infer |
| `raisedAtCommit` | `string` | — |
| `answered` | `boolean` | answering is never required for the scan to be considered complete (Key Entities, spec.md) |

## 8. DiscoveredSignal (feeds `settleCharter`/`settleDesignSystem` unchanged — research.md R4)

| Field | Type | Notes |
|---|---|---|
| `kind` | `"screen" \| "route" \| "flow" \| "token" \| "component"` | — |
| `name` | `string` | — |
| `label` | `"measured" \| "inferred"` | — |

`scan/src/discovery.ts` produces `DiscoveredSignal[]`; `cli/src/scan-commands.ts` formats each as a single string
(e.g. `"screen: /dashboard (measured)"`) before passing the resulting `string[]` into the existing, unchanged
`settleCharter(worktreePath, origin, signals, existingText)` / `settleDesignSystem(worktreePath, origin, signals,
existingText)` — no change to either function's own signature.

## 9. `.kilnignore`

A plain text file at the repository root, gitignore-style pattern syntax, read by `scan/src/kilnignore.ts`
alongside `.gitignore`. Patterns are additive only: a `.kilnignore` pattern may exclude more than `.gitignore`
already does; it never re-includes something `.gitignore` already excludes (Edge Cases, spec.md).

## 10. `codebase-understanding` role (`kiln.config/agents/codebase-understanding.md`)

| Frontmatter field | Value |
|---|---|
| `role` | `codebase-understanding` |
| `kind` | `work` |
| `tools` | `[read-file, write-file]` |
| `judges_gate` | `null` |
| `version` | `1` |

Bound to a model tier the same way every other role is (`resolveModelFor(parsedConfig, "codebase-understanding")`,
`cli/src/real-workers.ts`) — a cheap producer tier, since pass 5 is not a flow gate's own producer and nothing
bounds it from a far gate the way the constitution's tier rule describes for a flow role; it defaults to the same
tier `worker`/`keeper` already use. Scheduled per module as a plain `kiln.unit` spec: `{ label: "codebase-understanding",
steps: 1, needsLane: true, model, workspace: <staged per-module dir>, role: "codebase-understanding" }` — the
exact shape `director/src/planner.ts`'s `schedulePlannerUnit` already uses for the planner role.

## Relationships (summary)

- `CodebaseProfile` is written first, into the knowledge base, before the full scan starts (FR-004) — it is not a
  phase of `kiln.scan` itself, since it must return within minutes and never needs a durable checkpoint of its
  own (a single, short-lived read never needs crash-resume).
- `kiln.scan`'s `inventory`/`structure` phases produce the module list and dependency graph that
  `understanding-run`/`understanding-collect` consume one module at a time.
- Every `RawScanFact` and `CodebasePage`/`ModulePage` cites the one `commit` the whole scan run was taken against.
- `DiscoveredSignal`s produced during `structure`/`synthesis` feed r28's own, unchanged `settleCharter`/`settleDesignSystem`
  — a one-way flow, never a second write path into the charter/design-system files.
