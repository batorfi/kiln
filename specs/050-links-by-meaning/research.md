# Research: Knowledge that links itself by meaning

## R1. Which pages are compared

**Decision**: for each page KILN takes its 40 most telling words (those that stand often in it and in few others) and weighs all other pages by them, with the measure that questions use already (BM25 in `find.ts`). The best eight are given to the model. Left out are pairs that are related, linked in a sentence of either page, turned down, or judged already in this look and not changed since.

**Why**: it needs no model, no index and no download, and 1,000 pages take seconds.

**Instead of**: comparing by embeddings. It needs a model of its own on every machine. It stays the way out if part A's measurement is poor and the first step under Risks does not help.

**A pair that is linked in a sentence** is still worth a stronger kind: it may be "rests on". It is given to the model with that note, and "see also" is dropped for it.

**After part A's measurement (2026-12-28)**: by words 17 of the 20 planted pairs are picked. The other three share no telling word ("Why we run in two places" rests on "The day everything stood still"). So a first, short request comes before the judging: the page, and a list of the other pages with title and first 120 letters, the likeliest first, at most 24,000 letters in all. The model names at most four more. With it all 20 were picked, by a model on this machine ([notes.md](./notes.md)). This takes the place of the first step under Risks: it needs no words stored for each page, so it also works for the first addition. A restricted page is not in the list when the model runs elsewhere.

## R2. One request to judge a page

**Decision**: the message holds the page (at most 12,000 letters) and the others, eight by words and at most four from the list (at most 2,500 each, the part that fits best, by `likelyPart`). The role has no tools, so a request is one turn, and its price is known before.

**Instead of**: the keeper reading the base with `read-file`, as the check does. Its cost cannot be said before, and it cannot be cut into pieces that survive a restart.

The page may have its instructions for the model in it. The message says that pages are material. More than a wrong suggestion cannot come of it: no tools, and every answer is checked.

## R3. What KILN checks

In this order; the first fault drops the answer and is counted by its name: the page was among those shown; one of the six kinds; both quotes stand in the pages word for word (only runs of blanks and line ends count as one blank) and have at least three words; the pair is not related and not turned down; the reason is one line of 1 to 200 characters without a link, code or HTML, holds nothing that looks like a secret, and names nothing restricted unless its page is restricted. At most five for a page: the model puts the best first.

The quotes come from the part that the model saw, and never from the section "Related".

## R4. The file and the store

**Decision**: the file counts for what is related. The section is the last one of the page:

```text
## Related

- Rests on [[card-payments-bank]]: The bank allows three tries in a day.
```

A line of another form under this heading is a person's. It is shown as it stands and never changed. The store holds each pair with its state, and what KILN wrote. When both differ, KILN follows the file: a line that KILN wrote and somebody took out is a pair that was turned down.

Before a line is written the store keeps the intention; then comes the commit in the knowledge base, with a trailer that names the decision; then the store is brought up to it. After a crash the trailer says whether the commit was made.

Both pages of a pair change in one commit, so undoing is one step.

**Letter for letter**: with the first line KILN adds the heading, and keeps in the store how the file ended. When the last line goes, the heading goes and the file ends as before.

## R5. When something is added

**Decision**: a consumer of the record, `knowledge-related`, on `wiki.ingest-completed`, `wiki.answer-filed`, `wiki.digest-added` and `wiki.page-edited`. It asks only about pages that are new since the event before; Git says which. An older page that the addition changed is not asked about: the next look reads it. It begins with the next event after the update, so pages that exist already are left to a look.

A model that fails: tried once more with the next event, then the list of additions offers "Look again". A failure never stops the consumer.

**Workshop**: a new page of the factory is also compared with the workshop's pages, and gets the line. The other direction is not suggested. A name that both bases have cannot be linked clearly, and is left out.

## R6. Taking back

Taking back compares the addition with what the page is now. A line that was added since is a later change, and the page is refused as a conflict.

**Decision**: the plan first takes out, in a tree beside the files, every line that KILN wrote for a page which goes: on the page itself and on all others. Only then the addition is taken out of that tree. The person sees both in one list, and one commit does both. Open suggestions for these pages end with it. If the addition stays, nothing was touched.

## R7. Pages that are written again

- **The keeper** may write an existing page as a whole and forget the section. As with concepts, KILN puts the section back before it commits.
- **The story of a feature** grows at its end. A new entry goes before the section.
- **Reference pages** are made anew from the code, and approved concepts are changed only by approval. KILN writes no line into them, and the suggestion is made only for the other page.
- **A person** may change the section in the editor. What they do counts (R4).
- **The age of a page**: a commit that only sets relations is no update. Otherwise a link would put off the review that is due. `lastPageCommits` leaves them out.
- **The check for missing links** looks for its words outside of the section.

## R8. A look

**Decision**: a document holds the pages with their digests, those that are done, and the limit. A driver in the owner makes one unit after the other, with the keys `related:<look>:<page>:list` and `:judge`. A unit that ran before a crash is found again by its key, and its answer is used.

What a look has read is kept with the digests. A later look reads pages with another digest, against all others. A pair that both pages would ask about is asked once.

After a restart a look goes on by itself, unless a person stopped it or the model in the settings is another one now: the person said yes to one model. Then it waits for "Go on".

## R9. The price before

**Decision**: the letters of each message are counted. The first one of a page is known before; of the second the eight pages are, and four of the longest are added for the most. The likely cost takes the median of the output of this role's last 50 units, and 1,500 tokens before there are any. The most it can cost is three times that, at least $0.05, and a person can name another one with `--most`.

The limit is held as for a feature (`kiln.spend`, `purseFor` with `ends`): the most a request can cost is reserved before it is sent. If it does not fit, the look stops there, with what it has. A model on this machine costs nothing; then the time is said, once there are units to tell it from.

## R10. Which model

**Decision**: the role `page-linker`, tier `cheap`. KILN's settings give it DeepSeek V4.1 Flash. For a restricted page it is asked only if it runs on this machine. The model of a look is the one that the page showed: if the settings changed in between, the start is refused and shows the new one.
