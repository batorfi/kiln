# Research: Knowledge on the web

## R1. A restricted page reaches a cloud model today

**Tried on 2026-12-24** with this repository's own configuration (keeper on `gemini-4-neon` through OpenRouter) and a played model connection, so nothing was sent. The keeper opened a page marked `restricted: true` that held a planted sentence. The sentence stood in the second request, the one that would have gone out. The factory's rules allow the category *source*, and no rule knows of restricted pages.

The knowledge base of this workshop holds no restricted page today, so none has left this way from here. Another workshop's may.

It concerns every step that reads the knowledge base with `read-file`: ingest, ask, lint, and the check of claims.

**Private research** has a reader of its own. By its code it hands over a restricted page and only marks it afterwards. The worker did not hold such text back in the trial either; the reader itself was not part of it. The plan a person confirms does say that everything that is read goes to the model, but not that restricted pages are among it.

**Built on 2026-12-24** on the branch `fix-restricted-pages`, wider than first planned: concept pages as background, sessions and opinions about a concept, comparisons, the explorer and the scan had the same gap.

**Decision**: the worker checks before a request goes to a model that is not on this machine. The rule stands in `record`, which the worker may import, so there is no port that a caller could forget to hand in. For a file in a knowledge base:

- `read-file` of a restricted page answers *withheld*, with no part of it. A page counts as restricted when it, or a page it cites, is marked (`pageIsRestricted`, as for promotions).
- a raw source that a restricted page cites is withheld too: the page was made from it.
- lines of `index.md` and `log.md` that name a restricted page are left out, because the index holds a sentence about each page.
- what earlier rounds had read is checked again, so that a change of model during a step leaks nothing.
- an ingest of restricted material is not begun with such a model. KILN says that a local keeper is needed. For a promotion, KILN writes the page itself, as it does when a keeper names none.
- such a model cannot write over a restricted page, and index lines it was not shown are kept.
- private research gets the same through its reader, and its plan says so.

When it cannot be told whether a page is restricted (unreadable front matter), it is withheld.

*Rejected*: a rule in the factory's policy (a person would have to know of it; the default must be safe). Checking in each caller (the next caller forgets it).

*Not covered*: a page that repeats restricted text without citing its source. Nothing can recognise it.

## R2. A question is a private session

**Decision**: a session of kind `knowledge` in the private store, run by the owner through the lane, with the role `keeper`. The channel carries only the session's id.

**Why**: what the specification asks for exists there: private to the owner of the bench, stoppable, kept over a restart, never asked twice, with caps on time and money and an estimate of cost. It has been in use since r34 and r43.

*Rejected*: keeping the factory step and removing the text from its events. The step's inputs hold the question, and they are in the factory's store.

**Consequence**: a question needs a bench, and with it an owner's name. The front door already runs as that person. On the terminal `--by` stays; another name than the bench's owner is refused, as in an explore space.

## R3. What the keeper is given, and what is checked

**Decision**: the keeper gets `list-sources`, `search-sources` and `read-source`, answered by a reader over the covered knowledge bases. KILN puts the best hits for the question's words in front, within a third of the model's context. The reader keeps a list of what was read and what was held back.

The answer has to be `{"answer": …, "citedPages": […], "missing": …}`. KILN then:

1. removes citations of pages that do not exist, and of pages that were **not read** in this session. A page that exists but was never opened supports nothing.
2. asks once more when the reply is not in the form, or has an answer and no citation left.
3. keeps the words as *unchecked* when the second reply is no better.

Outcomes are told apart: answered; not in the knowledge base (with what was read); unchecked; stopped; failed (with the reason).

KILN does not check that a page *supports* the sentence. The screen says "drawn from", not "proven by".

*Role file*: `keeper.md` version 7 names the three tools and the new form for a question. Its ingest part is unchanged. For ingest it keeps `read-file` and `write-file`; a private session can only read.

## R4. Filing

**Decision**: KILN composes the page: title, labels, `sources:` with the cited pages, the question, the answer, who filed it and which model wrote it. It shows the page before, with a digest; the confirmation names that digest. It is written and committed by KILN under a name that must be new. If a cited page is restricted, so is the filed one (R1's rule, applied forward).

Origins are combined from the cited pages as today. Maturity is *exploratory*.

The page also gets its line in `index.md`, so that the next question finds it.

Workshop knowledge: any person of the factory, as today. Factory knowledge: a person with the Curator role. Asking needs no role. Today `kiln wiki query --file-as` asks for none either; the plan makes filing follow KNOW-4.

## R5. Flags

Three judgements exist: `checkDrift` (pages that name `code: path@commit`), `checkPageDrift` (scan pages), `sayStanding` (concepts). Each looks at pages the others pass over.

**Decision**: `flagsOf(vault, page, {code, findings})` calls all three and returns a list of `{flag, state, reason}`. `state` is `yes`, `no` or `unknown`. *Unknown*: the repository or the commit cannot be read. A page that cites no code has no drift flag at all: "cites no code".

*Contradicted* comes from open findings that name the page. *Orphaned*: no page and no index line links to it. *Due for review*: `checkReviewAges`.

`labels-port.ts` and `kiln wiki` use the same function, so FR-013 holds because nothing else judges.

Restricted is shown for the page itself and, with its reason, for a page that cites a restricted one.

## R6. Search

**Measured** on this machine: 5,000 pages of about 5 kB, read and searched, 211 to 228 ms over five runs. With an index there would be a copy that can be wrong (FR-002). So none.

**Decision**: all words must occur; upper and lower case and accents do not matter. Order: words in the title, then in a heading, then how often in the text, then the name. At most 50 hits, and the number of all. Labels in the front matter are not searched. Raw sources are not searched; a page's sources are listed on it.

## R7. One service, two surfaces

`knowledge-service.ts` holds each act once; `wiki-commands.ts` and `knowledge-routes.ts` call it. Routes follow `concept-routes.ts`: reads are GET, one POST takes a named act from a fixed list, each with the page's secret and the content policy.

The page is sent as blocks (heading, paragraph, list, table, code, picture), not as markup. `concepts/blocks.ts` does this for concepts. It is extended where ordinary pages need more; what it does not know becomes plain text.

Paths: a page is asked for by knowledge base and name, and the name is looked up in the listing. No path from a request is opened. Links in the folder are not followed.

**Which folders**: `factory` (without its copies `workshop/` and `team/`, which are pinned for features and would show pages twice), `workshop`, and the knowledge folder of the team space where one is joined. The screen shows the team's present pages and says so when a feature works with an older copy.

## R8. The record

**Decision**: from this row on, `wiki.query-answered` is not written. `bench.*` events tell that a session ran, with ids and numbers. `wiki.answer-filed` gains `feature`, `by` and the digest of the page. Old events stay valid and readable; nothing in the record is rewritten, because it is a chain.

The brief's list "questions asked for this feature" is built from `wiki.query-answered`. It will be built from filed answers, plus the old events. So `--feature` takes effect when the answer is filed, and `kiln wiki query --feature` without `--file-as` says so.

*Rejected*: writing the event with the texts blank. It would tell in the brief that somebody asked something, and nothing more.

## R9. Designs that are missing

The approved sample shows one page and one good answer. To be drawn: search hits; a page with each flag; restricted; the question before it is sent, with its model; waiting; no answer; unchecked; a citation removed; filing; the findings with a page; empty; narrow. Since the wider scope of 2026-12-24 also: adding a document before, during and after; a document that is refused; editing, preview and conflict; a check; maturity; taking back; learnings; a Feed item. Colour is never the only sign.
