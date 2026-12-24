# Implementation Plan: Concept Engineering, part 2

**Branch**: `041-concept-engineering-part-2` | **Date**: 2026-12-23 | **Spec**: [spec.md](./spec.md)

## Summary

The concept set stays useful after the first roadmap. The row is built in three stages, each with its own pull request. Eight design points carry it:

1. **A feature is pinned to version numbers.** Approved versions are already commits, so nothing is copied (research R1).
2. **Roles get the pinned text as background**, just before the model is called. The factory's store still holds no sentence of a concept (R2).
3. **A judge may say what a finding rests on**, and KILN marks findings that rest only on a concept. The verdict is untouched (R3).
4. **In an as-is page, only KILN says *measured*.** The checks are those of r43 (R8).
5. **Drafting again only makes suggestions**, so a person's corrections stay (R9).
6. **Comparing after a merge is private background work on the local `explorer`** (R12).
7. **Terminal and browser call the same code** (R15).
8. **KILN computes a picture, the browser draws it.** So a terminal can check it too (R17).

Two existing faults are repaired on the way: shaping the roadmap again cannot work with a real model (R6), and publishing team knowledge stops working after the first admission (R21). Stage 3 found more: the team's signatures do not protect what they should (R23), and of two members who publish at once, one act is lost (R24).

## Technical Context

**Language/Version**: TypeScript on Node.js `^22.19.0 || >=24.1.0`, ESM. Plain JavaScript in the browser, without a build step.

**Primary Dependencies**: None new.

**Storage**: Factory store: four new document kinds without text of a concept, and optional fields. Vault: as-is pages and differences. Private: new session kinds in `bench.db`. Team space: signed files.

**Testing**: `node:test` with a scripted model and prepared repositories. Kill-point tests. Browser tests with an installed Chrome. Live runs with a real local model in stages 1 and 2.

**Target Platform**: The command line, and from stage 2 the front door.

**Project Type**: Additions to existing packages. No new package.

**Performance Goals**: Nothing waits for a comparison. Briefs, marks and checks need no model. Feature work waits for at most one reply.

**Constraints**: Local models may have only 8,192 tokens of context; the background takes at most a quarter. No concept text in events, errors or the factory store. A picture makes no request.

**Scale/Scope**: 52 requirements, 7 stories, 3 stages, 1 screen, no new role.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author/judge separation | PASS | Drafts, comparisons and second opinions approve nothing. |
| II. Judges on the strongest model | PASS | Binding is unchanged. Comparison and second opinion have no verdict and block nothing, so they are not judges (R12, R22). |
| III. One lane per factory | PASS | New model work uses r34's background queue. |
| IV. Model affinity | PASS, with a cost | A comparison can cause an extra model load after a merge. |
| V. A missing person never approves | PASS | Differences, proposals and adoptions wait without limit. |
| VI. Roadmap gate is human-only | PASS | Marks inform. A proposal becomes a row only by a person's accept, and admits nothing. |
| VII. Everything is recorded | PASS | Each act is an event with ids and versions. |
| VIII. Local by default | PASS | Comparing stays with the `explorer`. Code goes to a cloud model only for an as-is draft, after a person has seen how much. |
| IX. One committed state | PASS | Pins and versions are in the record; a running factory writes them itself. |
| X. Knowledge is context | PASS | Judges are told so, and no move, delegation or check reads a page. |
| XI. Portable factory | PASS | Private drafts stay on the old machine, as before. |
| XII. Sovereign workshops | PASS | A team's agreement changes which version is read, never a gate or a feature. |

**Experience charter**: stage 2 needs an amendment, approved by a person before the screen is built (R14). It is a gate in the order of work below.

**After design**: unchanged. No amendment of the constitution is needed.

## Project Structure

```text
specs/041-concept-engineering-part-2/
├── spec.md  plan.md  research.md  data-model.md  quickstart.md
├── contracts/concept-2.md
├── design/                             # stage 2, before its code
└── tasks.md                            # next step

kiln/packages/
├── durable/src/concept/pin.ts          # NEW: pin, adopt, notice, marked rows, touches
├── durable/src/concept/differences.ts  # NEW: record and resolutions
├── durable/src/walk/                   # pin at admission; background on a unit; brief
├── workers/src/                        # background in the message; findings with a basis
├── knowledge/src/concepts/             # as-is view, port, difference pages
│   └── picture/                        # NEW, stage 2: source, scene, checks
├── director/src/roadmap/reshape.ts     # NEW: proposals for rows
├── explore/src/as-is/                  # NEW: draft, areas, vocabulary, draft again
├── explore/src/compare.ts              # NEW: after a merge
├── bench/src/                          # session kinds; opinion in stage 3
├── cli/src/concept-service.ts          # NEW, stage 2: shared by terminal and browser
├── cli/src/concept-routes.ts           # NEW, stage 2
├── web/public/s21-concepts.*           # NEW, stage 2
└── team/src/concepts.ts                # NEW, stage 3; quorum.ts gains a target
```

**Structure Decision**: what follows from recorded links goes into `durable`, what reads pages into `knowledge`, and what checks claims against code into `explore`. `cli` joins them, as in r59.

## Order of work

**Stage 1: stories 1 to 3, the proof of the row**

1. Foundations: pin, port, background, judge's findings, events.
2. Story 1: notice and adopt, marked rows, touches, context per gate, proposals for rows.
3. Story 2: as-is pages, measured draft, checked claims, correction, drafting again, spaces.
4. Story 3: files of a merge, comparison, resolutions.
5. Live run with a real model (SC-006), security review, documents, pull request.

**Stage 2: stories 4 and 5**

6. Designs and the charter amendment. **Stop until a person has approved them.**
7. The shared service, with the commands' tests unchanged.
8. Pictures: reader, scene, checks, the concept-maker's proposal.
9. The screen, then accessibility, a live run, pull request.

**Stage 3: stories 6 and 7**

10. The repair of the team space: what may be believed, publishing, the team's knowledge (R21, R23, R24). Its own pull request, before anything is built on it.
11. Shared set, reviews, quorum, announcements.
12. Second opinion. It does not depend on 10 and 11.
13. Designs of the new views, approved by a person; then the screen.
14. Final review and documents, pull request, row closed.

A real model answers as soon as each part that needs one works, not at the end of its stage.

## Risks

| Risk | Handling |
|---|---|
| Local models find few differences or report wrong ones | Quotations are checked, a person decides, and SC-006 publishes the rate |
| Background text crowds out the work in a small context | At most a quarter; what is left out is named; a test at 8,192 tokens |
| Background sways a judge anyway | The rule stands beside the text, and findings are marked. It cannot be excluded |
| The pull request changes after the Merge gate | A difference names its commit; comparing again by hand |
| As-is drafts are long to review | One page per area, a person can begin with one; measured and inferred are told apart |
| Moving the commands' logic breaks them | Their tests stay unchanged and must pass before the first route |
| The part of Mermaid is too small in practice | It covers what KILN's own maps use; refusals name the line; it can grow |
| The browser acts as the bench's owner | Same process, secret and machine as today; approvals record the name, and the security review covers it |
| The row is large | Three pull requests; stage 1 alone fulfils the row's proof |

## Complexity Tracking

| Addition | Why needed | Simpler option rejected because |
|---|---|---|
| A port for concept text | FR-001 without text in the store | putting text into the step would store it |
| `kiln.row-proposal` beside r18's drafts | FR-006, FR-033 | r18's form has no place for a row's content and no real model can fill it |
| KILN's own picture reader and layout | FR-042 in a terminal, FR-044 | Mermaid needs a browser and is a large dependency |
| A small outline language for mock-ups | FR-040, FR-041 | HTML and SVG can carry scripts and are hard to compare |
| Separate keys for a team's versions | FR-073 | one series would renumber versions that features are pinned to |
