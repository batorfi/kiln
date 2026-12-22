# Quickstart: Existing codebases, part 1

Validates the codebase profile and the full scan end to end, against a real, existing repository. See
`contracts/codebase-scan.md` for each command's own contract and `data-model.md` for the shapes referenced below.

## Prerequisites

- A factory already exists, pointed at an existing repository checkout (any repository with real history and, for
  the US4 scenarios, a real frontend works best — this repository itself, `kiln`, is a reasonable target).
- `kiln doctor` passes (git, Node available).

## Scenario 1 — The profile returns fast, read-only, and correctable (US1)

```sh
kiln scan profile --json
```

**Expect**: a `CodebaseProfile` (data-model.md §1) within minutes, every category populated or marked
unavailable, and `git status` on the scanned repository shows no changes — the profile is read-only (FR-001).

```sh
kiln scan correct historyFirstRead.staleAreas.0 "actually actively maintained" --by you@example.com
kiln scan profile --json   # re-run: the correction still shows
```

**Expect**: the corrected value persists; a later full scan that disagrees records a contradiction, never a
silent overwrite (FR-003, SC-005).

## Scenario 2 — The full scan's structural passes, interrupted and resumed (US2)

```sh
kiln scan start --estimate-only --json   # see scope, passes, and the time estimate first (FR-010)
kiln scan start                          # confirm and actually start it
# while it runs its structural passes, kill the process (Ctrl-C or kill -9 the worker)
kiln scan start                          # re-run: resumes, does not restart
kiln scan status --json
```

**Expect**: the scan resumes from its last completed phase (SC-002); `wiki/pages/codebase/*` pages appear as each
pass finishes, each citing the scanned commit and a `measured`/`inferred` label (SC-003); `kiln scan report --json`
names what was skipped (generated/vendored/binary/`.kilnignore`-excluded) and why (SC-006).

## Scenario 3 — The understanding pass yields to gate work and resumes per module (US3)

```sh
kiln scan status --json   # during understanding-run/understanding-collect
```

Start an ordinary gated feature (any existing `kiln feature`/`kiln owner` walk) while the scan's own understanding
pass is running.

**Expect**: the gate's own unit runs first; `kiln scan status --json`'s `waitingOnLane` reports `true` while it
waits, and resumes automatically once the lane frees up (SC-008). Killing the process mid-module and restarting
resumes at the next unfinished module, never re-summarizing a finished one (US3 Acceptance Scenario 3).

## Scenario 4 — A real discovered charter/design-system draft (US4)

Run the same flow against a repository with a real frontend (tokens, screens, routes) and, separately, against one
with none.

**Expect**: for the frontend repository, `.specify/memory/experience-charter.md` and
`.specify/memory/design-system/design-system.md` name real screens/routes or real tokens/components (SC-007),
still only committed once the workshop owner approves them through r28's own existing, unchanged mechanism
(FR-052). For the repository with no interface, both drafts stay empty and say so plainly — never fabricated.
