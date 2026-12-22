# Quickstart: Existing codebases, part 2

Validates the baseline, territory, process-fit, and base-drift mechanisms end to end, against a real existing
repository. See `contracts/territory-baseline-process.md` for each surface's own contract and `data-model.md` for
the shapes referenced below. Unlike r30, this row adds no new CLI command — territory is set through the existing
web front door's `/roadmap/row` endpoint, and the baseline/process-fit/drift mechanisms are observed through an
ordinary feature's own gate briefs as it walks the flow.

## Prerequisites

- A factory already exists (r28), pointed at an existing repository with real history, real tests (some passing,
  ideally one flaky or failing on purpose for Scenario 1), and — for Scenario 3 — a real git remote and `gh`
  authenticated on the host (`gh auth status`).
- r30's codebase profile and full scan have already run at least once (territory/baseline both build on their
  own output).

## Scenario 1 — The baseline tells failing from flaky, and pre-existing failures never block alone (US1)

```sh
# Seed one always-failing test and one intermittently-failing (flaky) test in the target repository, then:
curl -s -X POST localhost:PORT/gate/move -d '{"gateId":"gate0:...","move":{"kind":"approve"}, ...}'  # admit a feature
```

**Expect**: `baseline.refreshed` commits (contracts §"New events"); the next Verification/Code review brief for
any feature shows the always-failing test as `failing` and the intermittent one as `flaky`, each with `runsTotal:
3` (data-model.md §2, per the 2026-12-22 clarification). Run the feature's own Verification and confirm its brief
separates `newFailures`/`preExistingFailures`/`notProvable` into three distinct sections (SC-002) and that the
seeded pre-existing failure alone never blocks the feature.

## Scenario 2 — A write outside the territory pauses; one inside proceeds (US2)

```sh
curl -s -X POST localhost:PORT/roadmap/row -d '{"rowId":"<id>","territory":["services/billing/**"]}'
```

**Expect**: `roadmap.row-edited` commits (no new event, research.md R6). Then run a feature whose work touches a
file inside `services/billing/**` (proceeds with no pause) and one outside it (pauses for a person; `kiln gate
decide-risky`/the web front door's own equivalent allow-or-refuse surface settles it, committing
`tool-approval.decided`). Confirm a second, later out-of-territory call pauses again rather than reusing the
earlier allowance (SC-003), and that the feature's own diff touching the out-of-territory file is flagged at Code
review (SC-004).

## Scenario 3 — The Merge gate opens a real pull request (US3)

```sh
# Against a real or realistic test repository with a remote configured and gh authenticated:
# walk a feature through to an approved Merge gate ("ship it")
```

**Expect**: `pull-request.opened` commits, carrying a real URL; the pull request uses the repository's own branch
naming/commit style/PR template (as the codebase profile reports them); the Merge gate brief shows the real CI
result and the real `CODEOWNERS`-derived required reviewers (SC-005). Push a direct commit to that open pull
request from a second, real account; confirm the next Merge gate brief shows it as a `TeammateEdit` with its real
author, and that Verification re-runs before merge is allowed (SC-006). Separately, repeat this scenario against
a factory with NO remote configured at all, and confirm the Merge gate commits directly instead (the 2026-12-22
clarification; no `pull-request.opened` event, no behavior change from before this row).

## Scenario 4 — Base drift is shown before it becomes a conflict (US4)

```sh
# From OUTSIDE the factory, while a feature is mid-flight, change a file the feature's own work plan also names,
# then let the feature reach its next rebase point (before the Implementation gate, or before opening the PR).
```

**Expect**: `rebase.completed` commits with `outcome: "drifted"` and the changed file named in `drifted`; the
feature's next brief shows it (SC-007). Repeat with a change that conflicts on the same lines as the feature's
own edit, and confirm the rebase stops with `outcome: "conflict"`, surfaced as a decision for a person rather
than resolved automatically (SC-008).
