# Contract: ingest (KNOW-2, FR-010-014)

## `kiln wiki ingest --source <path> [--focus <text>]`

1. CLI reads `<path>` (a file outside the vault — the source to teach the wiki), copies it verbatim into
   `knowledge/factory/raw/<slug>.md` (not yet committed), and sends `wiki.ingest` over the owner channel
   (research.md R10).
2. The owner commits `wiki.ingest_started { unit, source: slug }`, then calls `scheduleKeeperUnit("ingest", ...)`
   — a `kiln.unit`, role `keeper`, `workspace: knowledge/factory/` (research.md R2). The keeper's conversation
   reads `index.md`, `AGENTS.md` and the new `raw/<slug>.md` via `read-file`, writes new or updated `pages/*.md`
   via `write-file` (each write already gets r16's checkpoint/resume treatment — research.md R4), updates
   `index.md` to list anything new, and ends with a plain JSON final message: `IngestOutput` (research.md R3).
3. On settle, the finalize step (research.md R4): `git add <every path in pagesWritten, plus index.md if
   touched> && git commit -m "<summary>\n\nkiln-unit: <unit>"`, then `commitIngestCompleted` with the resulting
   commit hash. A crash between step 2 settling and this landing resumes by re-running finalize — the
   `--grep="kiln-unit: <unit>"` check (research.md R4) makes the git half idempotent; `f.commands.run`'s own
   id-keying makes the event half idempotent.
4. **One commit per ingest** (FR-011): exactly one `git commit` lands per completed ingest, whether it touched
   one page or several.
5. **Crash mid-ingest resumes, no partial commit** (FR-012): nothing is committed to the vault until step 3; a
   crash before then leaves the vault exactly as it was before the ingest started (the keeper's own `write-file`
   calls are real filesystem writes during step 2, but an uncommitted filesystem change outside git's HEAD is not
   "a partial commit" — a fresh finalize re-run after resume re-stages and commits whatever the resumed
   conversation ultimately produced; `write-file`'s own replay-interruption notice, r16, is what makes resuming
   the CONVERSATION safe in the first place).
6. **Immutability of `raw/`** (FR-011): nothing after step 1 ever rewrites a `raw/` file; an attempt (direct edit,
   or a keeper conversation that tries) is reported as a vault-contract violation (a lint finding), never
   silently allowed.

## Revert (`kiln wiki revert --ingest <unit-id>`)

Looks up the commit via the SAME `--grep="kiln-unit: <unit-id>"` query, runs `git revert --no-edit <commit>` in
the vault, commits `wiki.reverted { ingest: unit-id, commit: <revert-commit> }`. A revert is itself one more
ordinary git commit — the vault's history after a revert still shows the original ingest and its reversal, never
a rewritten past (append-only, matching Principle VII's own event-stream discipline, applied to the vault's own
history).
