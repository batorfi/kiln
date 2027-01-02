# Implementation Plan: The documentation of KILN

**Branch**: `r70-documentation` | **Date**: 2027-01-02 | **Spec**: [spec.md](./spec.md)

## Summary

1. **One folder of Markdown, `docs/site/`, is the source of everything.** GitHub makes the website from it, and our release makes the bundle from it (R1, R4).
2. **A ready-made theme**, Just the Docs, with a style file of ours over it (R1, R2).
3. **The tone comes first.** One page is written in full and read by the person before the others are begun.
4. **What can be made from KILN is made from KILN**: the reference, the screens, the diagrams' look (R5 to R7).
5. **One test looks at every page**, so that a changed KILN makes it fail (R8).

## Technical Context

**Language**: Markdown; one style file; TypeScript for the bundle, the reference and the drawings. **New dependencies of KILN**: none. GitHub runs Jekyll and the theme on its side. **Testing**: `node:test`; the installed Chrome without a window. **Scale**: about 85 pages, 12 pages of commands, 40 diagrams and sequences, 25 screens.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I to IV | PASS | Untouched. |
| V, VI. People decide | PASS | The person reads every group of pages, switches the website on, and publishes. |
| VII. Everything is recorded | PASS | A page says whether a person has read it. |
| VIII. Local by default | PASS | The website asks nothing of other addresses. KILN itself asks nothing new. |
| IX to XII | PASS | Untouched. The bundle says that it is context and no order. |

Looked at again after the design: no change.

## Structure

```text
docs/site/                       # NEW: the pages
├── _config.yml, _sass/, _includes/   # the theme's settings, our look
├── index.md, <part>.md, <part>/*.md
└── pictures/
.github/workflows/website.yml    # NEW: GitHub builds docs/site with a release, or by hand
kiln/release/{bundle,draw,reference,screens}.ts   # NEW
kiln/packages/cli/tests/documentation.test.ts     # NEW
docs/start/*, docs/editor-zed.md # become one line that leads to the new page
```

## Order of work

One branch, a commit after each part. After B to F the person reads the group.

- **A. The first page**, in full, for the tone
- **B. The frame**: settings, look, checks, drawings, the workflow file; then parts 1 to 3
- **C. Parts 4, 5 and 8**: pipeline, building a product, knowledge bases
- **D. Part 6**: the story, with its screens
- **E. Parts 7, 9, 10 and 11**: every day, editors, services, teams
- **F. Parts 12 and 13**: architecture, reference, words
- **G. Moving, the bundle in the release, the ten questions, all checks, the notes**
- **H. After a yes for each**: push, merge, switch the website on, make and try 0.1.1 again. The person publishes it

## Risks

- **85 pages are much to read.** They come in groups with what needs attention first. 0.1.1 waits for them.
- **A page says what KILN does not do.** Commands and names are checked by a test, sentences are not. Each page is written beside the code or a running KILN and not from the design documents.
- **The theme cannot do what the designs show.** Seen in part B, before most pages are written. Differences are shown to the person.
- **GitHub's version of Jekyll is old** (3.10) and will be replaced one day. The pages are plain Markdown and can move.
