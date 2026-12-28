# Implementation Plan: Deep research

**Branch**: `051-deep-research` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Summary

The single question on the Bench stays as it is. Deep research stands beside it and uses the same private store, the same access to the web and the same background work. Eight design points:

1. **KILN drives, the model answers.** The model has no tools. KILN asks for search words, searches, lets the model choose from the results, reads the pages, and asks about one source at a time. Each request is short and stands alone (R1).
2. **One step is one private session** of the Bench. Which step is next follows from what is stored, so a restart goes on where it was (R2).
3. **A finding counts when its quote stands in its source.** The prose is written from checked findings only, and a second reading looks for sentences that no finding carries (R3, R4).
4. **The page is a list of parts.** KILN puts it together from the template. A revision replaces parts, so every other part is the same letter for letter (R5).
5. **One purse for each research.** The most that a request can cost is reserved before it is sent. A share is kept for writing, so a research at its limit still becomes a page (R6).
6. **What it means for the factory is a page of the factory's own knowledge base.** KILN shows it inside the research to those who have the factory (R7).
7. **Completing uses the way that a confirmed report takes** into the workshop's knowledge base: written as it is, one commit, one addition to take back. Linking by meaning follows by itself (R8).
8. **A concept's link is a version that says of itself that it only adds a link.** Whoever asks what changed looks past it (R9).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser. **New dependencies**: none. **Storage**: nine tables in the private store; one new document in the factory's store; one page in the workshop's base and one in the factory's. **Testing**: `node:test`, played models, a played search service and sites on this machine, scratch knowledge bases, the installed Chrome without a window. A real model and the real search only for SC-003, after a yes to the cost. **Scale**: at most 45 sources, 12 sections and 15 pages of text in one research.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I, II. Author and judge | PASS | No gate is judged. The second reading is a help, and the person decides. |
| III. One lane | PASS | Every request is background work, and a feature gets its turn between two of them. |
| IV. Local models | PASS | Short requests with one source each fit a small context. The role may be local. |
| V, VI. People decide | PASS | A person approves the plan, completes the page and approves a concept's version. |
| VII. Everything is recorded | PASS | Who, how many, which sites, what it cost. No brief, no search words, no text. |
| VIII. Local by default | PASS, to be read closely | Nothing leaves before the approval, except the brief to the model that the brief's screen names. Restricted content is held back when a request is made, and not only when the plan is. |
| IX. One committed state | PASS, to be read closely | Until it is completed the private store counts, afterwards the page. Completing is done again after a kill and ends in one commit. |
| X. Knowledge is context | PASS | A completed research decides nothing. |
| XI, XII. Portable, sovereign | PASS | An ordinary page with ordinary links, readable in any editor. |

Looked at again after the design: no change.

## Structure

```text
kiln.config/agents/deep-researcher.md, tiers.yaml      # NEW role, standard; its text is read by the person first
kiln/packages/
├── bench/src/deep/records.ts                          # NEW: the tables, the purse
├── bench/src/deep/brief.ts                            # NEW, pure: the brief, its lengths, what is missing
├── bench/src/deep/plan.ts                             # NEW: sections, limits, what leaves, the digest
├── bench/src/deep/next.ts                             # NEW, pure: which step comes next
├── bench/src/deep/steps/{ask,plan,section,write,read-again,meaning,revise}.ts   # NEW: what is told, what of the answer counts
├── bench/src/deep/{sources,prose,page}.ts             # NEW: kind of a source; signs of poor prose; the template
├── bench/src/deep/session.ts                          # NEW: the handler for the Bench
├── bench/src/{store,session-task,events}.ts           # a session kind `deep`, a purse, a stop code
├── knowledge/src/{find,operations}.ts                 # the kind "research"; the name of a page written as it is
├── knowledge/src/concepts/{link-version,suggest}.ts   # NEW: a version with one line more; which concepts belong
├── knowledge/src/concepts/{blocks,set}.ts, durable/src/concept/{commands,documents,pin}.ts
├── contracts/src/events/catalog/{bench,concept}.ts
├── cli/src/deep-*.ts                                  # NEW: service, commands, routes; wiring in bench-port.ts
└── web/public/s17-research.{js,css}, document.js      # the approved screens; highlighted passages
```

## Order of work

One branch, a commit after each part, tests first.

- **A. The records, the brief and the plan**: no model yet. The purse, what leaves, what is approved
- **B. Asking and planning**: the questions and the sections
- **C. Researching**: search, choose, read, findings; limits, stop, go on, a kill at each point
- **D. Writing**: chapters, the second reading, summary, insights, answers, what it means for the factory
- **E. Reviewing and completing**: comments, own words, revision, versions, the page in the knowledge base
- **F. Concepts**: the version with a link, the suggestions, both sides shown
- **G. Browser and terminal**, from the approved designs
- **H. The trial with a real model and the real search**, then the notes, the requirement and the review

## Risks

- **A quote proves that the words are there, not that the sentence says the same.** The second reading looks for this, and SC-003 counts it. The person reads the page before it is completed.
- **Many scientific papers are PDF files, which KILN cannot read.** It then has the abstract, and says so. If the trial shows that this leaves too little, reading PDF files is a question of its own, because it needs a new dependency.
- **Prose cannot be measured.** KILN finds the signs of poor prose: lists, short paragraphs, sentences that only follow each other. Whether it reads well, a person says in SC-003a.
- **The highest cost is reckoned high**, because it assumes the longest reply each time. A research may therefore stop a little below its limit, and never above it.
- **The search service sees the words.** They come from the plan, which the person has read. The factory's pages are not in the request that asks for search words.
