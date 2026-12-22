# Quickstart: validating r29 end to end

A validation guide, not an implementation. Runs against a scratch directory with an isolated `HOME` (so no real team
keys are touched) and a test model, the same way earlier rows' quickstarts do. Contracts: see
[`contracts/framing-decisions-skeleton.md`](./contracts/framing-decisions-skeleton.md); entities: [`data-model.md`](./data-model.md).

## Prerequisites

`git`, `specify` on PATH; `kiln init` run once with `--repo-source-kind new-empty` (r28) so a factory exists with Spec
Kit added; `kiln owner` running for the drafting steps.

## 1. Framing (User Story 1)

1. `kiln brief draft` → edit `.specify/drafts/product-brief.md` so every one of the seven headings has content.
2. `kiln brief approve --file … --interface true` → expect `brief.approved`, `pages/product-brief.md` in the wiki,
   `roadmap-brief.md` goals/mustNots/constraints gained the brief's entries. Re-run with an empty heading → refused.
3. `kiln constitution draft` → every principle shows a `citedFrom`; `kiln constitution approve` → `constitution.approved`
   (`origin: drafted`). If `kiln init` already approved a placeholder: expect the new one at an incremented `version`.
4. `kiln charter draft` / `approve` as the owner → `charter.approved`. As a non-Decider actor → **refused**. Then
   `kiln design-system draft` / `approve` → `design-system.approved`.
5. Repeat 2 with `--interface false` on a fresh factory → `kiln charter draft` is refused ("names no interface").

## 2. Technology decisions (User Story 2)

1. `kiln decision propose` → edit the list → `kiln decision approve-list --file …`; `kiln decision list --open` shows all.
2. `kiln decision decide language --option "TypeScript" --consequences "…" --evidence note:"team knows it"` →
   `decision.recorded`; `kiln decision list --decided` shows it, `--open` no longer does.
3. Decide `language` again with a different option → `decision.superseded` for the first; both visible via `show`.
4. Decide one choice with `--binds-constitution` → the constitution's `version` increments.
5. Open the Roadmap gate: its brief's `evidence.openChoices` lists decided and open; admitting is **not** blocked.
6. Later, any feature's Architecture brief carries `evidence.decisions`.

## 3. Walking skeleton (User Story 3)

1. `kiln skeleton init` → `kiln.config/flows/foundation.yaml` exists with the three keys; a skeleton row exists.
2. Start the skeleton with the printed `--walk` input. Confirm Concept and Architecture both open (no triage skip) even
   for a deliberately tiny feature.
3. Let the skeleton be built (layout, build, tests, CI, formatter/linter, a thin path, quickstart, conventions page,
   `kiln.skeleton.yaml`). For an interface product, its screens use the design system's tokens; UI review's yardstick
   cites **this** product's charter/design-system versions, not KILN's (R4).
4. At Verification, expect `evidence.cleanClone` and `skeleton.verified_from_clean_clone` with `result: pass`.
5. **Negative check**: before approving, create a file the skeleton's build needs but do not commit it; re-run
   `kiln skeleton verify` → `result: fail` (the clone lacks the file); attempt `approve` at Verification → **refused**.
   Commit the file, re-verify → `pass`; `approve` now succeeds.
6. Library variant: `thin_path` runs one public function; no UI path and no charter/design-system are involved.

## Checks to run in the repository

`npm run check` (includes `kiln check network` — the new `workshop/src/clean-clone.ts` entry — and `kiln check record`'s
catalog-dead-type scan: each new event type flips to `emitted: true` only when its commit site exists).
