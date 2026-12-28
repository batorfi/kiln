# Notes on deep research (r67)

## Found in the security review (T040)

2026-12-28. The whole change was read in full: what reaches a model elsewhere, a search word, the record and the workshop's page. These faults were found and mended, each with a test that fails without the change unless it says otherwise.

| Found | What it could do | Now |
|---|---|---|
| With a model on this machine, findings of a restricted note were followed by searches, in a section and in a revision | words from restricted text could reach the search service, against FR-029 | no search follows from something restricted; a research that read any is revised without a new search |
| A concept or page that is restricted was read for the questions and the plan, by a model on this machine | the same, because search words follow from the plan | the questions and the plan are made without it, and only the last part, about the factory, may read it on this machine |
| An answer to KILN's question and a changed section were not looked at for keys | a pasted key could be sent to a model elsewhere | refused, as in the brief, a comment and a wish |
| Code on the page could end its own frame, and the title of a section that was not researched was written as it is | a picture in the file could have been loaded by an editor, which tells its address to a site | the frame is longer than any in the code, and the title is text |
| A link with a space before its address was still a link | one that KILN did not make, in the file | it is text |
| The person's questions, and sections that were not researched, stand on the workshop's page and were not looked at for names of the factory | a name that was not pointed out before completing | they are among the places that are named |
| The factory's own page was written without looking whether there is one of this name | a person's page could be written over (Git still had it) | the name counts as taken |
| The approval did not notice that the same model is now run by somebody else | the text could go to another provider than the plan said | the plan is made again and shown (no test of its own) |

What the review does not change: search words are chosen by the model from the brief and the plan, and can say something about both. The plan says so before the approval, and the words can be read afterwards.

**Outside this change:** the single question of r34 has the same gap. A model on this machine that has read a restricted page or note may still search afterwards in the same session. It is not mended here.

## Tried with a played model (T037)

KILN as a person starts it, a played model and played sites, the browser closed in between, and KILN ended by force while it reads. The research came to its page and into the knowledge base. The part about the factory and the link from a concept were not in this walk, because its factory has no approved concept. Other tests cover both.

## A first try with a real model and the real search (T038)

2026-12-28, one short research on an invented topic, `gemini-4-neon` over OpenRouter and Parallel, in a scratch factory. It cost $0.26 of its $0.50 and four searches, and **gave no result**: no source was put to the model, and the page said that nothing was found.

| Step | Requests | Cost |
|---|---|---|
| Four questions about the brief | 1 | $0.04 |
| The plan, three sections | 1 | $0.07 |
| Search words of the first section | 1 | $0.02 |
| Choosing among 24 results | 2 | $0.12 |

What worked: the four questions were to the point, the plan divided the subject well, and the results were good (MDN, WebKit, the WHATWG standard). What did not, and is mended:

- **Small jobs were thought over at length.** To name six numbers of a list the model used 7,000 tokens. Its first answer was cut off at the limit and paid for all the same. Small jobs are now asked with little thought.
- **What is held back for a request did not fit any more.** KILN reserves the price of the longest answer before it asks. With less thought the longest answer to a source can be shorter.
- **A page that answers nothing passed for a result**, and could have been completed. The research stops now and says that the money did not suffice; with a higher limit it goes on where it was.
- **A plan would have said that it costs about nothing.** The price in the settings is for one token and was read as one for a million. It also did not name who runs the model. Both were found before anything was sent.
- **What a plan is reckoned with left out the brief and the plan itself**, about $0.11, which are paid from the same limit.

human@batorfi raised the limits of $0.50, $1.50 and $4 to $1.25, $2.50 and $4.50 the same day.

## The second try

The same brief, $1.08 of $1.25, 12 searches, 525 seconds. **It found much and wrote no page.** From eight sources, seven of which were put to the model (WebKit, MDN, web.dev, SQLite, Firebase, Dropbox, Couchbase), it kept 44 findings, and none was dropped: the quoted words of each stand in their source. Then both answers for the first chapter were cut off at 12,000 tokens, of which about 10,000 were thinking ($0.39), and the money did not suffice for more. What was changed:

- **Every step is asked with little thought**, not only the small jobs. A step is one bounded job, and KILN checks its answer.
- **A cut-off answer is known as one.** What was whole inside it passed for the answer, so the model was told that it had no paragraphs, and wrote as much again.
- **A section leaves two sources for each one after it.** The first had taken five of eight, and the third got none.
- **Five or six findings of a source, not eight.** 44 findings are too many for two pages, and each is paid for twice, when it is found and when it is written up.

With what was measured, a short research is reckoned at about $1.04, a standard one at $1.99 and a deep one at $3.94. A deep one could reach the 60 percent that finding out may use, before its last sections.

## The third try: a page

The same brief with `deepseek-v4.1-flash` first ($0.02, 260 seconds), to see that KILN gets to the end, and then with `gemini-4-neon`: **$1.07 of $1.25, 507 seconds, 10 searches, 8 sources, 37 findings, none dropped, two chapters, and both questions answered.** It was reckoned at $1.04. The factory's page has four conclusions, and each rests on a line of its Vision or PRD.

| Step | Requests | Cost |
|---|---|---|
| Questions and plan | 2 | $0.05 |
| Search words and choice of pages | 5 | $0.10 |
| Reading 8 sources | 8 | $0.34 |
| What is still missing | 2 | $0.05 |
| Two chapters, each written twice | 4 | $0.26 |
| The second reading and one mending | 3 | $0.13 |
| Summary, insights and answers | 1 | $0.08 |
| What it means for the factory | 1 | $0.06 |

Read by hand, the page had faults of KILN's own, which are put right:

- "What was not found" named things that the chapters tell: it was noted before the last search. Now the one who has read the chapters says what is still open.
- "F5 and F9 state" and `[chapter-2/1]` are KILN's own names, and stood in the text.
- Both chapters were sent back for no good reason: "PUT, PATCH, DELETE" counted as unexplained, and a 7 was not found in "seven days".
- A source was named by a leftover of its web page, and another by its maker twice.

human@batorfi read the two pages of the Gemini research on 2026-12-28 and found them really good. That is one short research, not the five of T038.

These four were tested without a model, not with another paid research. Neither research found an academic source, though both were asked to.

## Not tried yet

The five researches of standard length of T038. So SC-001, SC-003 and SC-003a are open.
