# Data Model: Existing codebases, part 2

## 1. `RoadmapRowDocData` — one new field (existing durable document, `durable/src/types.ts`)

| Field | Type | Notes |
|---|---|---|
| `territory` | `string[] \| undefined` | gitignore-style glob patterns (e.g. `"services/billing/**"`); `undefined`/absent means "no territory set" — the factory's writes are unrestricted, exactly as before this row (FR-015) |

**Validation rules**: Patterns use the same syntax `contracts/src/glob.ts` (R7, shared with `scan/src/kilnignore.ts`)
already parses — allow-semantics here (a path matching any pattern is inside the territory), deny-semantics there.
An empty array is distinct from `undefined`: an empty array means "this factory may change nothing," `undefined`
means "no territory decided yet, unrestricted." `editRoadmapRow`'s own patch type gains `territory?: string[]`,
committed through the SAME `roadmap.row-edited` event every other row-field edit already uses (R6) — no new event.

## 2. `BaselineDocData` — new durable document kind, `kiln.baseline` (one per factory, overwritten in place)

| Field | Type | Notes |
|---|---|---|
| `commit` | `string` | the base commit this baseline was measured at |
| `refreshedAt` | `number` | epoch ms of the most recent refresh |
| `tests` | `{ name: string; status: "passing" \| "failing" \| "flaky"; runsFailed: number; runsTotal: 3 }[]` | FR-001: `runsTotal` is fixed at 3 per the 2026-12-22 clarification |
| `buildWarnings` | `string[]` | FR-002, as reported by the build command itself |
| `lintFindings` | `string[]` | FR-002 |
| `untestedAreas` | `string[]` | module/path identifiers with zero test coverage, per FR-002 |

**Validation rules**: `refreshedAt` always advances — a refresh overwrites the document in place (not an
append-only history); Verification/Code review briefs always compare against the CURRENT document, never a
stale one (FR-003's own "refreshed at each Roadmap gate" is enforced by the gate0-approve trigger in R2, not by
this document's own shape). `tests[].status` is derived, never stored redundantly with ad-hoc booleans:
`failing` iff `runsFailed === 3`, `flaky` iff `0 < runsFailed < 3`, `passing` iff `runsFailed === 0`.

**State transitions**: None of its own — this document has no lifecycle beyond "exists" / "most recently
refreshed"; it is read fresh by every Verification/Code review brief computation, never cached elsewhere.

## 3. `VerificationClassification` — a derived, per-feature-Verification-run value (not stored; computed fresh)

| Field | Type | Notes |
|---|---|---|
| `newFailures` | `string[]` | failing in this feature's own Verification run but not in the current `BaselineDocData.tests` |
| `preExistingFailures` | `string[]` | failing in both — never blocks a feature on its own (FR-005) |
| `notProvable` | `string[]` | a requirement whose own area is in `BaselineDocData.untestedAreas` |

**Relationships**: Computed by comparing a feature's own fresh test run against the CURRENT `BaselineDocData` —
never persisted on its own; a Verification/Code review brief computes and shows it, same as `DiffFacts` is
computed fresh rather than stored (R5).

## 4. `CodeownersRule` / `ownersFor` (new, `workshop/src/codeowners.ts`)

| Field | Type | Notes |
|---|---|---|
| `pattern` | `string` | `CODEOWNERS`' own gitignore-style path pattern |
| `owners` | `string[]` | the GitHub-style `@user`/`@org/team` or bare email strings on that line |

**Validation rules**: `ownersFor(rules, path)` applies `CODEOWNERS`' own documented precedence — the LAST
matching rule in file order wins, never the first and never a merge of several matches (FR-021).

## 5. `PullRequestResult` (new, `workshop/src/pull-request.ts`)

| Field | Type | Notes |
|---|---|---|
| `status` | `"opened" \| "no-remote" \| "failed"` | `"no-remote"` is the expected, non-error outcome of `hasRealRemote` returning `false` (2026-12-22 clarification) |
| `url` | `string \| undefined` | present only when `status === "opened"` |
| `failureReason` | `string \| undefined` | present only when `status === "failed"` (network, auth, egress-refused — Edge Cases) |

**Relationships**: On `status === "opened"`, commits a `pull-request.opened` event (R6) carrying `url` and the
feature's own record link (redacted per FR-023). `status === "no-remote"` commits NOTHING of its own — it is the
unchanged, pre-existing direct-commit path (FR-023's own clarification), not a new recorded outcome.

## 6. `TeammateEdit` (new, part of `workshop/src/pull-request.ts`'s own detection, surfaced in the Merge gate brief)

| Field | Type | Notes |
|---|---|---|
| `author` | `string` | the real, external author `gh`/the code host reports — never attributed to KILN |
| `commitSha` | `string` | the teammate's own commit on the open pull request |
| `detectedAt` | `number` | epoch ms |

**Relationships**: Detecting one triggers a re-verification (FR-025) before merge is allowed to proceed — shown
in the brief as evidence, never as a gate decision of its own (Constitution XII: a teammate's review/edit is a
person's evidence, never a model's verdict, never a decision on the owning workshop's behalf).

## 7. `RebaseResult` (new, `workshop/src/rebase.ts`)

| Field | Type | Notes |
|---|---|---|
| `point` | `"pre-implementation" \| "pre-pull-request"` | FR-030's own two defined points |
| `outcome` | `"clean" \| "drifted" \| "conflict"` | `"drifted"` still succeeds; `"conflict"` stops and waits for a person (FR-032) |
| `drifted` | `string[]` | files the feature's own work plan names that also changed upstream (FR-031); empty when `outcome !== "drifted"` |
| `conflictFiles` | `string[] \| undefined` | present only when `outcome === "conflict"` |

**Relationships**: On any outcome, commits a `rebase.completed` event (R6) carrying `point`, `outcome`, and
`drifted`/`conflictFiles` — the next brief after this rebase point reads this event's own data to show drift or
a conflict decision, rather than recomputing it a second time.

## 8. Shared primitive: `GlobPattern` (new, `contracts/src/glob.ts`, no I/O)

| Function | Signature | Notes |
|---|---|---|
| `parsePattern` | `(raw: string) => GlobPattern` | gitignore-style syntax (`**`, `*`, trailing `/` for directories) |
| `matches` | `(pattern: GlobPattern, relPath: string) => boolean` | pure, no I/O — the primitive both `territory.ts` (allow-semantics) and `scan/src/kilnignore.ts` (deny-semantics, refactored to call this instead of its own inline matcher) build their own semantics on top of |
