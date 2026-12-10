# Data Model: The factory knowledge base (r23)

Most entities in spec.md's "Key Entities" are filesystem artifacts inside the vault, not Durable documents — this
row's event stream and ONE new document carry the state that actually needs to be queried.

## §1 — The vault (filesystem, not a document)

A self-contained git repository at `knowledge/factory/` (research.md R6), also a valid Obsidian vault (FR-030-035):

```text
knowledge/factory/
├── AGENTS.md          # the schema: what a page must contain, page-type conventions (Karpathy pattern)
├── index.md           # the index: every page, one line each, always current
├── log.md             # the log: projected from wiki.* events, never hand-edited
├── raw/               # immutable sources, named by ingest (never edited after landing)
│   └── <source-slug>.md
└── pages/             # LLM-written pages, wikilinked, YAML front-matter
    └── <page-slug>.md
```

- **Source** (`raw/<slug>.md`): one file per ingest's input, copied in verbatim at ingest time, never edited again
  (FR-011; an edge case reports any attempt as a vault-contract violation, not a silent allow).
- **Page** (`pages/<slug>.md`): front-matter `{ title, created, updated, sources: [path, ...] }` (simple Obsidian
  property types only — FR-032), body cites every claim back to a `raw/` path or another page via a wikilink
  (Principle X, FR-052). Globally-unique file name across the whole vault (FR-032).

## §2 — Ingest, Query, Lint (ephemeral — a `kiln.unit` task + its events, never their own document)

An ingest, a query and a lint pass each exist only as:
1. one `kiln.unit` task (role `keeper` or `wiki-lint`, `kind: "factory"` scope — research.md R2), and
2. the `wiki.*` events it causes (§4), and
3. for ingest/query, the git commit the finalize step makes in the vault (research.md R4) — the commit's own
   `kiln-unit: <id>` trailer is the join key back to the task that produced it.

No `kiln.wiki-ingest`/`kiln.wiki-query` document exists; replaying the event stream plus reading the vault's own
git log fully reconstructs every ingest's and query's history (Principle VII).

## §3 — LintFinding (`kiln.wiki-finding`, NEW Durable document, research.md R5)

```ts
interface WikiFindingDocData {
  id: string;            // stable, assigned at wiki.lint-finding
  page?: string;         // the page the finding is about, if any (a vault-contract violation may name none)
  text: string;           // the finding itself — never a fix, lint never edits (FR-030)
  status: "open" | "resolved";
  openedAt: number;
  resolvedAt?: number;
  resolvedBy?: string;    // a person's id — a finding is resolved by a person's own action, never inferred
}
```
Keyed by `id`. Added to `durable/src/store.ts`'s `DocName`/`DOC_NAMES` as `"kiln.wiki-finding"`. Committed
atomically with its causing event, same discipline as `kiln.evidence`/`kiln.risky-decision`.

## §4 — Events (NEW catalog file `contracts/src/events/catalog/knowledge.ts`)

| Event | Carries | Caused by |
|---|---|---|
| `wiki.ingest-started` | `{ unit, source }` | `kiln wiki ingest` scheduling the unit |
| `wiki.ingest-completed` | `{ unit, pagesWritten: string[], commit?: string, contradictions?: string[] }` | the finalize step |
| `wiki.page-edited` | `{ page, by: "curator", commit }` | a Curator's direct, attributed edit (FR-040/041) |
| `wiki.reverted` | `{ ingest: string, commit }` | `kiln wiki revert` |
| `wiki.query-answered` | `{ unit, question, answer, citedPages: string[], featureId?: string }` | a completed query unit |
| `wiki.answer-filed` | `{ unit, page, commit }` | a query that chose to file its answer back |
| `wiki.lint-finding` | `{ findingId, page?, text }` | a lint pass, per finding |
| `wiki.finding-resolved` | `{ findingId, resolvedBy }` | `kiln wiki findings --resolve` |
| `wiki.schema-changed` | `{ commit }` | an ingest or edit that touched `AGENTS.md` |

Every event's cause and actor follow Principle VII exactly as every existing event already does; `by` on
`wiki.page-edited` is attribution only (Curator edits are never permission-checked this row — Clarification 1).

## §5 — Keeper / Curator (roles, not documents)

- **Keeper** (`agents/keeper.md`, `kind: "keeper"`): the real-worker role that runs ingest and query conversations.
  `agents/wiki-lint.md` (also `kind: "keeper"`, research.md R8) runs lint passes read-only. Neither is a Durable
  entity — both resolve through the SAME `kiln.config/` role-file + `tiers.yaml` mechanism every existing role
  already uses.
- **Curator**: a person's own `by` string on a direct edit or a `kiln wiki revert` — attribution, not an access-
  control entity; no document, no role file (Clarification 1; r25 is where a real person/role entity would live).

## §6 — Wiki citation (a projection, never a document — research.md R9)

A gate brief's "Context from the wiki" entries are `wiki.query-answered`/`wiki.answer-filed` events whose
`featureId` matches the brief's own feature, read live by `durable/src/walk/full-brief.ts` at brief-assembly time —
exactly how every other brief section is a fresh projection, never a cached citation list.
