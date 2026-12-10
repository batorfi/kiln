# Contract: the workshop wiki (KNOW-6, FR-040-046)

## A second, separate vault (research.md R2/R3)

`knowledge/workshop/` — a self-contained git repository, sibling to `knowledge/factory/`, same shape (`AGENTS.md`,
`index.md`, `log.md`, `raw/`, `pages/`). `.gitignore` gains `knowledge/workshop/` next to the existing
`knowledge/factory/` line. Created on first use (`ensureVault`, unmodified, pointed at
`DEFAULT_WORKSHOP_VAULT_PATH`).

## Open to anyone — no Curator gate (FR-040)

`kiln wiki ingest|query|lint|revert --workshop` (research.md R13) reuses every existing `kiln wiki *` command,
routed to `DEFAULT_WORKSHOP_VAULT_PATH` instead of the factory vault when the flag is given. `--by` still carries
attribution only (unchanged from r23's own Clarification 1 for the factory wiki) — no access check is added for
the workshop wiki either, since "anyone may edit" is the row's own stated requirement, not a gap. Its own events
(`wiki.workshop-updated`, data-model.md §7) land in the SAME single Pi Durable record as every other event
(research.md R3) — a factory-wiki op and a workshop-wiki op differ only by which vault path and event name they
carry, never by which store they commit to.

## Included read-only in every factory vault, pinned per feature (FR-041-044)

1. At a feature's admission (the Roadmap gate settling for that feature — `gate.settled` with `gateKey` naming
   the admission gate, read the same way the digest consumer already filters `gate.settled`, research.md R5),
   a new step copies `knowledge/workshop/`'s current `HEAD` into the factory vault's own `workshop/` subdirectory
   (a plain recursive file copy of the workshop vault's working tree at that commit — not a git submodule, not a
   symlink, so the factory vault's own git history captures exactly what was pinned).
2. This pin does not move again until the SAME feature reaches the Merge gate (FR-044: "updated between
   features, never mid-feature") — re-admission of a DIFFERENT feature re-pins independently; concurrent
   features (if any exist) each keep their own pin, since the copy lives inside that feature's own factory vault
   state at the commit the admission's ingest produced.
3. A gate brief for a page cited from `workshop/` notes when the live workshop wiki holds a newer version
   (FR-044's own "briefs note newer versions of cited pages") — read live by comparing the pinned copy's own
   front-matter `updated` against the live workshop vault's `index.md`, the SAME kind of read-only diff the
   drift check (contract: drift-and-learnings.md) already performs, just comparing two vaults instead of a vault
   against the outer repository.

## An edit to the factory's own `workshop/` copy is reported, never kept (FR-045)

`lint.ts`'s mechanical pass gains a new check (alongside `checkDrift`/`checkCodeGroundedClaims`): any file under
a factory vault's `workshop/` subdirectory whose content no longer matches the pinned workshop-vault commit it
was copied from is a `wiki.conformance-failed { check: "workshop-copy-edited", page }` finding — the file is
left as-is (never silently reverted, matching Principle V: nothing is inferred or auto-corrected from an
anomaly) but the finding makes the drift visible to a person, who restores the pin manually if needed.

## Spare workshop capacity, never a factory's lane (FR-046)

No second `Factory`/lane exists in this codebase (research.md confirms exactly one today) — building a genuinely
separate scheduling surface for "workshop capacity" is explicitly out of scope for a row depending only on r23.
**This row's own stand-in** (flagged plainly, following r23's own Clarification 3 precedent of accepting a
narrower default now): every workshop-wiki `kiln.unit` (an ingest, a lint pass) runs on the SAME single factory's
one existing lane, ordered after any pending feature work by Principle III's own FIFO exclusivity — "low
priority, never delaying a feature step" is the SAME emergent scheduling-order convention r23's own ingest/
query/lint already rely on (no priority field exists anywhere in `durable/src/tasks/`), not a second, genuinely
separate capacity pool. A later row building the real multi-factory host (r25) is where a truly separate
workshop lane becomes buildable.
