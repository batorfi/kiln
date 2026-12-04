# Code review: The director (row r18)

**Run via**: `/code-review` (forked execution) · **Date**: 2026-12-04 · **Target**: `git diff main...HEAD` on branch `016-the-director` (the new `director` package: planner drafts, proposal accept/reject, Q&A templates, CLI commands, plus supporting contracts/schemas/tests).

**Method**: every changed hunk and its enclosing function read directly; callers/callees traced across `director`, `durable`, `workers`, and `cli`. The two correctness findings were put through a dedicated verification pass against `durable/src/commands.ts`'s transaction-rollback contract and `durable/src/store.ts`'s `Tx.doc` "create-from-seed-if-absent" semantics before being reported — both came back **CONFIRMED**, not merely plausible.

## Findings

### 1. Accepting a proposal never verified its blob was actually written — CONFIRMED, fixed

- **File**: `kiln/packages/durable/src/record/proposal.ts` (was line 74)
- **Severity**: important (correctness)
- **Failure scenario**: a planner's structured output (consumed verbatim by `director/src/planner.ts`'s `draftFromUnitOutput`, which never calls `writeProposedContent`/`writeConfigBlob`) names a well-formed but never-written `proposedRef`. `digestFromRef` only checks the ref's string *shape*, not blob existence. On accept, `tx.doc("kiln.config-blob", digest, {content: ""})` creates-and-returns the empty seed, and `target.content = blob.content` wipes the target's content to `""` — the transaction commits `"applied"` and `director.proposal-decided` is emitted as a success, silently destroying the row's content with no error surfaced to the accepting human.
- **Fix**: after fetching the blob, recompute `digestOf(blob.content)` and compare it against the requested `digest`. A never-written blob's seed hashes to `sha256("")`, never the real digest, so the mismatch is caught and refused `invalid-move` by name before anything is applied.
- **Regression test**: `durable/tests/record/proposal.test.ts` — *"accepting a proposal whose proposedRef blob was never written is refused by name, never applied as empty content"*.

### 2. `liveTargetDigest` conflated "never seeded" with "seeded, legitimately empty" — CONFIRMED, fixed

- **File**: `kiln/packages/durable/src/record/proposal.ts` (was line 40)
- **Severity**: important (correctness)
- **Failure scenario**: `seedDraftTarget(commands, ref, "")` stores a target with real content `""` (no non-empty guard existed). Its matching `DraftProposal.originalDigest` is `sha256Hex("")` — a real, non-empty hash string. At decide time, `liveTargetDigest` saw `existing.content === ""` and returned `undefined` (treating it as missing), so `undefined !== proposal.originalDigest` was *always* true — `decideProposal` refused every accept/reject on that proposal as `"stale"` permanently, even though the target had never changed since the draft.
- **Fix**: `DraftTarget.content` is now `string | null`; the seed is `{ content: null }` ("never seeded," distinct from any real string, including `""`). `liveTargetDigest` and `director/src/store.ts`'s `seedDraftTarget` updated to match.
- **Regression test**: `durable/tests/record/proposal.test.ts` — *"a target whose live content is legitimately the empty string is not mistaken for a missing (stale) target"*.

### 3. Redundant `tasks.list()` fetch — nit, fixed

- **File**: `kiln/packages/director/src/planner.ts` (was line 64)
- **Severity**: nit (efficiency)
- **Issue**: `runPlannerUnit` fetched the task list a second time, right after `until()`'s own polling loop had already found the terminal task on its last successful check — a redundant store round-trip on every planner-unit completion for data already in hand.
- **Fix**: the poll's own closure now captures the matched task directly; no second fetch.

### 4. Tests reimplemented `sha256` instead of reusing the production hash — nit, fixed

- **Files**: `kiln/packages/durable/tests/record/proposal.test.ts` (was line 20), `kiln/packages/cli/tests/director-commands.test.ts`
- **Severity**: nit (test quality)
- **Issue**: both files hand-rolled a local `sha256` helper via `node:crypto` instead of importing `durable/src/canonical.ts`'s own `sha256Hex` — if the production hashing convention ever changed, both tests would silently drift from it instead of failing loudly.
- **Fix**: both now import and alias `sha256Hex` directly.

## Outcome

All four findings fixed, two with new regression tests. Full suite re-confirmed green after the fixes (1029 new / 500 legacy tests, 0 failures; `kiln check` 6/6 PASS) — committed as `7c109d9`.

See `notes.md` #11–#14 for the same findings in the row's own running implementation log, and `implementation-report.md` §3a for the one-paragraph summary.
