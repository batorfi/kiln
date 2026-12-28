# Implementation Plan: Knowledge that links itself by meaning

**Branch**: `050-links-by-meaning` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Summary

Adding, taking back and checking knowledge stay as they are. Linking stands beside them. Seven design points:

1. **KILN picks, the model judges.** For each page KILN finds the eight likeliest other pages on this machine, by their words. A short request lets the model name at most four more from a list of titles. A second one asks it about the page and these others (R1, R2).
2. **The model has no tools and writes nothing.** Its message holds all that it may see. KILN checks each answer and writes the line (R2, R3).
3. **The page's file says what is linked.** The store holds only what waits, what was turned down, and which lines KILN wrote (R4).
4. **An addition is linked by a consumer of the record**, as digests are. So nothing waits for it, and every way of adding is covered (R5).
5. **Taking back first removes the lines, then the addition.** Otherwise a line would count as a later change, and taking back would be refused (R6).
6. **Whoever rewrites a page keeps its lines**: the keeper, the story of a feature, a person's edit (R7).
7. **A look is a list of pages with two units for each.** A unit's key names the look and the page, so a restart repeats none (R8).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser. **New dependencies**: none. **Storage**: three new documents in the factory's store, five new events, a section "Related" in a page's file. **Testing**: `node:test`, played models, scratch knowledge bases, the installed Chrome without a window. A real model only for SC-003, after a yes to its cost. **Scale**: up to 1,000 pages in a base, at most five new relations for one page.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I, II. Author and judge | PASS | No gate is judged. A person decides on every older page. |
| III. One lane | PASS | One request is one unit. Between two of them a feature gets its turn. |
| IV. Local models | PASS | The role may be local. An answer that cannot be read is counted, not guessed. |
| V, VI. People decide | PASS, to be read closely | KILN writes by itself only into the page that was just added. The specification says so, and taking back removes it. |
| VII. Everything is recorded | PASS | Who, how many, when and what it cost. No text of a page or a reason. |
| VIII. Local by default | PASS | The place of the model is said before a look. Restricted pages are left out when a look is made, and checked again right before each request is made. |
| IX. One committed state | PASS, to be read closely | File and store both know of a relation. R4 says which one counts. |
| X. Knowledge is context | PASS | A relation decides nothing. |
| XI, XII. Portable, sovereign | PASS | Ordinary links in ordinary Markdown. |

Looked at again after the design: no change.

## Structure

```text
kiln.config/agents/page-linker.md, tiers.yaml          # NEW role, cheap
kiln/packages/
├── knowledge/src/related/section.ts                   # NEW, pure: the section "Related" read, a line in, a line out
├── knowledge/src/related/likely.ts                    # NEW, pure: the likeliest pages for a page
├── knowledge/src/related/ask.ts                       # NEW: the message, the answer read and checked
├── knowledge/src/related/decide.ts                    # NEW: accept, turn down, bring back, remove, undo
├── knowledge/src/related/after-adding.ts              # NEW: the consumer
├── knowledge/src/related/look.ts                      # NEW: estimate, run, stop, go on
├── knowledge/src/{take-back,story,operations,edit-page,vault,link-fix}.ts   # keep, remove and leave out the lines
├── contracts/src/events/catalog/knowledge.ts          # five events
├── durable/src/{factory,types,store,spend}.ts, channel/*   # one operation `wikiRelated`; a unit that pays from a look's limit
├── cli/src/{knowledge-routes,knowledge-acts,knowledge-service,wiki-commands,wiki-usage,places}.ts
├── server/src/setup/{roles.ts,delivered-roles.json}   # the role for new projects
└── web/public/s8-knowledge.js, .css
```

## Order of work

One branch, a commit after each part.

- **A. The section and the likely pages** (pure). It ends with a measurement that costs nothing: in the base with planted relations, how many of the 20 pairs are among the pages KILN picks. Below 18 the way of picking changes before anything is built on it.
- **B. Asking and deciding**: the role, the checks, accept, turn down, remove, undo, with a kill at each point
- **C. When something is added**, and taking it back; rewritten pages keep their lines
- **D. The look**: estimate, limit, stop, go on, only what is new
- **E. Browser and terminal**, from the approved designs
- **F. The trial with a real model**, then the notes and the review

## Risks

- **Picking by words misses pages that say the same in other words, or in another language.** The model never sees such a pair. Part A measured 17 of 20 by words. The list of titles brings the other three (R1). In a base of more than about 150 pages the list ends before the last page, so a far pair may still be missed there.
- **A quote proves that the words are there, not that the relation is right.** SC-003 counts the wrong ones. On older pages a person decides.
- **A page that many others belong with** gets a long section. The screen shows the first ten and offers the rest.
- **Projects from before** have no role `page-linker`. Upkeep then says how to add it, and additions work as before.
