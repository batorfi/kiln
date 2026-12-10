# Contract: the vault and `packages/knowledge`

## The vault contract (FR-030-035)

A factory wiki vault (`knowledge/factory/`, research.md R6) MUST at all times be:
- a valid git repository (its own `.git/`, `git status` clean after every ingest/query/lint finalize — no
  finalize step ever leaves an uncommitted change it itself made);
- a valid Obsidian vault: every internal reference is a `[[wikilink]]`, every file name is globally unique across
  the whole vault (`raw/` and `pages/` share one namespace for this check), every file is UTF-8, LF line endings,
  no BOM, every front-matter block uses only Obsidian's simple property types (text, number, date, checkbox, list,
  link) — never a nested object a community plugin would be needed to render;
- readable with no warnings in Zed (plain markdown + YAML front-matter — nothing Zed does not already render).

`kiln wiki lint` (`packages/knowledge/src/lint.ts`'s deterministic pre-check, run before the lint role's own
conversation) checks the mechanical half of this list (file naming, encoding, front-matter shape) without a model
call at all — a cheap, pure function over the vault's files, same "deterministic check before any model call"
shape `checkDraft` already uses (research.md R3's note that this mirrors, not reuses, that function — `knowledge`
does not import `director`). The keeper-role lint pass adds the half a deterministic check cannot: stale claims,
missing citations, contradictions between pages.

A violation of any mechanical rule is ALWAYS a lint finding (`kiln.wiki-finding`, never a blocked ingest) — FR-034:
malformed front-matter is flagged, never refused, so a crash or an odd source never wedges the wiki shut.

## `packages/knowledge`'s shape

```text
packages/knowledge/
├── kiln.json                 # responsibility statement (pattern: packages/workers/kiln.json)
├── src/
│   ├── paths.ts              # FACTORY_VAULT_PATH constant (research.md R6)
│   ├── vault.ts              # the one seam to `git` (research.md R7): init, add <paths>, commit, log --grep,
│   │                         #   revert; also raw/pages/index/AGENTS.md read+write helpers (plain fs, no git)
│   ├── keeper.ts             # scheduleKeeperUnit (ingest|query|lint — research.md R2), output parsing
│   │                         #   (research.md R3), the finalize step (research.md R4)
│   ├── lint.ts                # the mechanical, model-free vault-contract check described above
│   └── store.ts               # commitIngestStarted/Completed, commitQueryAnswered, commitAnswerFiled,
│                               #   commitLintFinding, commitFindingResolved, commitSchemaChanged
└── tests/
```

Imports exactly `contracts`, `record`, `durable`, `workers` (already declared in `checks/boundaries.json`,
research.md R1). The one boundary edit this row makes is adding `"knowledge"` to `cli`'s own `imports` array in
that same file — `knowledge` is otherwise a leaf package, imported by nothing but `cli` this row (`explore`/`bench`
are later rows' own concern).
