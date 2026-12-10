# Contract: lint (KNOW-2/3, FR-030-035) and Curator attribution (KNOW-4, FR-040-042)

## `kiln wiki lint`

1. `wiki.lint` over the owner channel runs the deterministic, model-free vault-contract check first
   (`packages/knowledge/src/lint.ts`, contracts/vault-and-package.md) — file naming, encoding, front-matter
   shape. Every violation becomes one finding immediately, no model call needed for these.
2. The owner then calls `scheduleKeeperUnit("lint", ...)`, role `wiki-lint` (research.md R8 — its own, separate
   role file, `tools: [read-file]` only — a runtime-enforced read-only guarantee, not a convention). The
   conversation reads pages and `index.md`, ends with a plain JSON `LintOutput`: `{ findings: [{ page?, text }] }`
   — stale claims, missing citations, contradictions between pages.
3. **Lint never edits** (FR-030): the role's own tool list makes a write physically impossible this row — there
   is no "lint tries to fix and we refuse it," there is no write tool to call.
4. Every finding (mechanical or model-found) becomes one `wiki.lint-finding` event + one `kiln.wiki-finding`
   document, `status: "open"` (data-model.md §3).
5. **Strongest tier, no family check** (Clarification 3, research.md R8): `wiki-lint` is absent from
   `tiers.yaml`, so `config-roster.ts`'s extended silent-default resolves it to `"strongest"` — the same
   mechanism, not a new one.

## `kiln wiki findings [--resolve <id>]`

Lists open findings by default; `--resolve <id>` commits `wiki.finding-resolved { findingId, resolvedBy }` and
flips the document's `status` to `"resolved"`, `resolvedBy` the invoking person's id. A finding is resolved only
by an explicit person's command — nothing ever auto-resolves one (Principle V's "nothing is ever inferred from
absence," read onto this row's own small piece of state).

## Curator edit rights — attribution only (Clarification 1, FR-040-042)

A Curator may edit any `pages/*.md` file directly (outside any keeper unit) with a normal `git commit` in the
vault. This row adds NO permission check on that commit — there is no person/role ACL yet to check against (r25).
What this row DOES add: `kiln wiki` detects a new commit in the vault's own history that no ingest/query/revert
produced (its message carries no `kiln-unit:` trailer) and commits `wiki.page-edited { page, by: <git
commit author>, commit }` for it — attribution recorded, never enforcement. `AGENTS.md` itself is just another
page under this same rule: a Curator's edit to it also commits `wiki.schema-changed { commit }` (FR-042) exactly
like any other direct edit, with no special-cased approval step.
