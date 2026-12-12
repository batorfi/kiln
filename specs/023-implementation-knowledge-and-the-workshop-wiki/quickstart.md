# Quickstart: validating r24 end to end

Prerequisites: a running `kiln owner` with r23 already in place (a `knowledge/factory/` vault exists); no
`knowledge/workshop/` directory yet (first use initializes it, same scaffolding as the factory vault).

## 1. A gate settling writes a digest automatically (US1/US4, FR-001-004)

Move a feature's gate forward as usual (e.g. `kiln gate move --gate <id> --key <k> --kind approve ...`), then:
```sh
kiln check record    # or read the event stream directly
```
Expect: `wiki.digest-proposed` then `wiki.digest-added` for that `gateId`, with no command of your own having
asked for either — the digest consumer (research.md R5) scheduled it off `gate.settled`. Confirm `raw/record/
<gateId>.md` now exists in `knowledge/factory/` and at least one page under `pages/` was opened or extended.
Confirm the feature's own work was never delayed waiting for this — the digest's unit runs after any pending
feature-step unit on the same lane (FR-003).

## 2. The feature story grows across several gates (US1)

Move the SAME feature through two or three more gates. After each, confirm the SAME `pages/<feature>-story.md`
(or equivalent) was EXTENDED, not replaced — `git -C knowledge/factory log --oneline -- pages/<feature>-
story.md` shows one commit per gate, each citing that gate's own `record/<gateId>` source.

## 3. A technical overview appears after Architecture, a how-to after Verification (US2)

Confirm the page-type table (data-model.md §3) is visible in practice: after the Architecture gate's digest, a
`pages/<feature>-overview.md` exists; after Verification, a `pages/<feature>-howto.md` exists. Neither existed
before its own triggering gate.

## 4. Merge generates the reference page deterministically — no model call (US2, FR-014)

```sh
kiln gate move --gate <id> --key 9-pr --kind approve ...
```
Expect: `pages/<feature>-reference.md` is written, but **no new `kiln.unit` task appears for it** (`kiln check
record` shows no task tied to its commit) — confirming `reference.ts` (research.md R8) never schedules a
conversation.

## 5. Drift is flagged when cited code moves (US3, FR-020/021)

After step 1-4 produced at least one page with a `code: [...]` citation, change the cited file in the outer
repository (any commit touching that path) and run:
```sh
kiln wiki lint
kiln wiki findings
```
Expect: a `wiki.page-drifted` finding naming the page, the cited commit, and the current commit. Pull that
feature's own gate brief and confirm the drift flag appears as read-only context (FR-051) — and confirm no
gate's own move/decision is affected by its presence (Constitution Article X, unchanged).

## 6. A learning is captured the moment something goes wrong (US4, FR-030)

Force a fix round to fail, or kill a unit mid-run so it aborts (the SAME kind of fault r23's own crash-resume
testing already injects). Expect: `wiki.learning-recorded` appears with no command of your own, naming the
event that revealed it; `raw/record/learning-<eventId>.md` exists in `knowledge/factory/`.

## 7. A restricted learning is blocked automatically from reaching the workshop (US5, FR-032, Clarification 1)

Mark the learning's own source page `restricted: true` in front-matter, then:
```sh
kiln wiki propose --learning <id>
```
Expect: refused outright — `kiln.wiki-learning`'s own `status` becomes `"refused-restricted"`; nothing lands in
`knowledge/workshop/`.

## 8. An unrestricted learning reaches the workshop wiki, open to anyone (US5, FR-040)

Without the restricted flag:
```sh
kiln wiki propose --learning <id>
kiln wiki query --vault workshop --question "..." --by <actor>
```
Expect: the learning's own content is ingested into `knowledge/workshop/` (a SECOND git repository — `git -C
knowledge/workshop log --oneline -1` shows a commit distinct from the factory vault's own history); the query
against `--workshop` answers from it.

## 9. The workshop wiki is pinned, read-only, inside the factory vault (US6, FR-041-045)

At the NEXT feature's own admission:
```sh
ls knowledge/factory/workshop/   # the read-only pinned copy
```
Expect: it matches `knowledge/workshop/`'s `HEAD` as of admission. Hand-edit a file under it directly, then:
```sh
kiln wiki lint
```
Expect: a `wiki.conformance-failed { check: "workshop-copy-edited" }` finding — and confirm the file is left
exactly as you edited it (FR-045: reported, never reverted).

## 10. Boundary and config checks stay green

```sh
cd kiln && npm run check   # boundaries, config, flow, record, network-lint — all must still pass
npm test                   # full suite, including extended packages/knowledge/tests
```
