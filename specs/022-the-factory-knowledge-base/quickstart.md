# Quickstart: validating r23 end to end

Prerequisites: a running `kiln owner` (as r16-r22 already require), a factory with no `knowledge/factory/`
directory yet (first run initializes it — `git init` inside it, `AGENTS.md`/`index.md`/`log.md` scaffolded,
directory added to the repo's own `.gitignore`).

## 1. Ingest a first source (US1)

```sh
kiln wiki ingest --source docs/concepts/factory-wiki.md
```
Expect: exactly one new commit in `knowledge/factory/.git` (`git -C knowledge/factory log --oneline -1`), at least
one new file under `pages/`, `index.md` updated to list it, a `wiki.ingest_started` then `wiki.ingest_completed`
event pair in the factory's own record (`kiln check record` or the event stream directly).

## 2. Ask a cited question (US1/US2)

```sh
kiln wiki query --question "What are the three layers of a factory wiki?"
```
Expect: an answer naming `citedPages` that actually exist under `pages/`; a `wiki.query_answered` event. Ask an
unanswerable question (e.g. about a source never ingested) and confirm it is REFUSED, not guessed (contracts/
query.md step 3).

## 3. File an answer back, tag a feature (US1, BRIEF-5)

```sh
kiln wiki query --question "..." --feature 022-the-factory-knowledge-base --file-as answer-three-layers
```
Expect: a new `pages/answer-three-layers.md`, one more vault commit, `wiki.answer_filed`. Pull that feature's own
gate brief (`kiln gate brief` or the equivalent channel op) and confirm a "Context from the wiki" entry citing
`answer-three-layers` appears — and confirm the gate's own move/decision is unaffected by its presence (FR-051).

## 4. Lint, see findings, resolve one (US3)

Hand-edit a page to break a rule (e.g. an unknown front-matter key, or a dangling wikilink) directly with `git` in
the vault, then:
```sh
kiln wiki lint
kiln wiki findings
```
Expect: the mechanical violation appears as a finding with no delay; a `wiki.page_edited` event recorded for your
direct edit, attributed to your own git author (Curator attribution — Clarification 1). Then:
```sh
kiln wiki findings --resolve <id>
```
Expect: the finding's status flips to resolved, `wiki.finding_resolved` recorded, `resolvedBy` is your person id.

## 5. Revert an ingest (Edge Case, FR-013-ish)

```sh
kiln wiki revert --ingest <unit-id-from-step-1>
```
Expect: a NEW commit (a `git revert`) — the original ingest's commit still exists in history, never rewritten;
`wiki.reverted` recorded.

## 6. Crash-resume (FR-012)

Kill `kiln owner` mid-ingest (after the keeper unit starts, before it settles — e.g. `kill -9` right after the
`wiki.ingest_started` event appears), restart it, and confirm: the resumed unit continues from its last
checkpoint (r16's own guarantee), finalize lands exactly once (`git log --grep` check, research.md R4), and `git
status` inside the vault is clean afterward — no half-written page, no double commit.

## 7. Boundary and config checks stay green

```sh
cd kiln && npm run check   # boundaries, config, flow, record, network-lint — all must still pass
npm test                   # full suite, including new packages/knowledge/tests
```
