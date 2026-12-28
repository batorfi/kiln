# Research: Deep research

## R1. Who drives

**Decision**: KILN. For a section it makes these requests: search words (at most four); a choice from what was found; one request for each source that was read, for findings with quotes; and, once, whether something is still missing. The model has no tools.

**Why**: a model that reads by itself gets everything it has read again with each round. With ten rounds for each of six sections this is about a million tokens, or $3. Short requests with one source each are reckoned at about $1 for the standard length, before any trial. They also hold a web page apart: what a page tells the model to do can reach only the findings of this page, and those are checked.

**Instead**: the conversation of today's researcher (it stays for the single question); a research product of the search service (decided against by the person).

## R2. Steps and restarts

**Decision**: a step is one session of the kind `deep` on the Bench: `ask`, `plan`, `section`, `write` (one chapter), `read-again`, `around` (summary, insights, answers), `meaning`, `revise`. A table holds one row for each step, named by what it is for, so it exists once. A pure function reads the rows and says which step is next. It is asked when a step ends, when the factory starts, and each minute.

**Why**: `kiln.bench` already saves a reply before the factory hears of it, gives the model back when a feature waits, and repeats nothing after a kill. Sessions of one research follow each other as parent and child, so sources keep one numbering through the whole research and a page is fetched once.

**One at a time**: the oldest research that can go on gets the next step.

## R3. What a finding is

**Decision**: a statement, the number of its source, words copied from it, and which question it helps to answer. KILN looks for the words in the stored text with today's `checkAnswer`. What fails is dropped and counted. A finding is numbered F1, F2… for the whole research.

**The kind of a source**: academic when its host is a known publisher, archive or university, or when the page itself carries the marks of a scientific article (`citation_title` and others). KILN shows which of these it was. A person can correct it. "Abstract only" when an academic page is short and has an abstract and no references.

## R4. From findings to prose

**Decision**: one request for each chapter. It gets the section's findings, the audience, the outline of all chapters and the terms explained so far. Each sentence that states something names its findings, `[F12]`. KILN then checks:

- every paragraph names at least one finding that exists; numbers and versions in a paragraph stand in its findings or their sources;
- quotation marks hold only words that stand in a source;
- signs of poor prose: more lines in lists than in paragraphs, paragraphs of one sentence, three sentences in a row that begin alike, an abbreviation without its words at first use.

What fails is said to the model once, and it writes the chapter again. What still fails stays out, or is marked if it is only style. After the last chapter a second reading gets each paragraph with its findings and names sentences that they do not carry. Those are rewritten once or taken out.

A sentence without a finding must begin as a conclusion ("This suggests", "It follows") and is shown as one.

## R5. The page as parts

**Decision**: a version is a list of parts with fixed names, such as `answers/2` or `chapter-3/4`. Each has its text, its findings, and who wrote it. KILN renders the page from it. A person's change makes the part theirs, and no step may write into it. A revision gets the commented parts and what stands around them, and returns only these. A comment is answered in one sentence, whether the part changed or not.

**In the file**: `==passage==` for a highlight and `^chapter-2-1` for the place an insight leads to, both understood by Obsidian. Sources stand as `[1]` in the text and as a numbered list at the end, renumbered in the order in which they are cited. A source that nothing cites is left out of the page and stays in the private store.

## R6. What it costs

**Decision**: a purse in the private store with the same rules as the one for features: reserve the most that a request can cost, then put the real cost in its place. A reservation left over by a kill counts as spent. Research steps may use 60 percent of the limit; the rest is for writing. Searches are paid from it as well.

**At the limit**: open sections are closed as "not researched", and writing begins. "Go on" with a higher limit opens them again and writes only the chapters and parts that this touches, except those that are a person's own.

**What is said before**: the likely cost is reckoned from the plan (sections, sources, the model's price). After three researches of a length it is the middle of what they cost. A model on this machine costs nothing, and only its time is said.

## R7. What it means for the factory

**Decision**: a step of its own after the chapters. Only this step, the questions and the plan get the factory's pages that the brief lists, each at its version in force. A point names a passage of the research and words from the factory's page; KILN checks both. It is kept as `pages/research/<name>-for-this-factory.md` in the factory's base, with the versions it was written from. KILN shows it inside the research page when the factory's base has it, and marks its passages.

**Why a page**: it is in Git, it can be searched by those who have the factory, and it goes when the factory's base goes. The workshop's page does not know of it.

**Guard**: before completing, KILN looks for the factory's name, its repository's name and the titles of its concepts in all other parts, and warns.

## R8. Completing

**Decision**: `runIngest` with `asWritten`, as for a spike's report, with the page's own path `pages/research/<name>.md` and the mark `research:` in its front matter. The right to write in the workshop's base is asked first. The factory's page is a second addition. Both have fixed names, so doing it again after a kill finds what is there. Taking back the research takes both. r64 links both as it links every addition; a line about a factory's page never goes into the workshop's base, as today.

## R9. A concept's link

**Decision**: a version is made by KILN from the version in force: the same page with one line more in a section "Related", in the form of r64: `- Rests on [[offline-sync]]: the reason`. Ideas, origins and their numbers stay. The record marks the version `linkOnly`. Marking rows (`markedRows`), offering newer versions (`newerThan`) and "what this touches" (`touchedBy`) use the last version that is not `linkOnly`. The section is not a key idea. A later draft keeps it, and its check of links also knows the workshop's pages.

**Which concepts belong**: asked with r64's two short requests and its role `page-linker`, once the research is saved. Only approved concepts of the factory's own set are offered. Restricted ones are left out for a model elsewhere.

**Waiting**: while the author has an open draft of the concept, or a shared draft exists, the suggestion cannot be approved and says why. Somebody else's private draft is not visible. When they approve it, KILN tells them as today that a newer version exists.
