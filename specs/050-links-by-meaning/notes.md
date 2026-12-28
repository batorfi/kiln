# Notes on the trial with a real model (T026, SC-003)

2026-12-28, `deepseek-v4.1-flash` over OpenRouter, through KILN's own look, checks and limit. The base is the invented one of T002: 40 pages, 20 planted relations, five of them between pages that share hardly a word, and eight pairs that only look alike.

| Run | Text of the role | Planted pairs found | Of the five far ones | With the planted kind | Suggested | Right, as read by the author | Time | Cost |
|---|---|---|---|---|---|---|---|---|
| 1 | first draft | 15 | 5 | 12 | 31 | about 22 (71 %) | 998 s | $0.011 |
| 2 | first draft | 18 | 5 | 14 | 28 | about 23 (82 %) | 957 s | $0.010 |
| 3 | revised | 15 | 3 | 10 | 18 | about 16 (89 %) | 960 s | $0.011 |

- **SC-003 wants 14 found and 8 of 10 right. Run 3 meets it, and it is one run.** With the first draft the second half was met once of two times (76 % over both).
- What was revised after run 2: no cause or purpose that neither page names; figures are compared before a kind is chosen; an event does not contradict a rule; `see also` only where most readers need it. The example of a reason was a planted pair, and is another one now. So runs 1 and 2 had been given the answer to one pair, and found it once.
- The revision makes it careful: fewer suggestions, fewer wrong ones, and two of the far ones are missed. The kind is the weaker part: the pair is right more often than its kind. A person sees the kind, the reason and both quotes before an older page changes.
- **The worst mistake**: runs 1 and 2 said that a weekly copy of the database supports a promise to lose at most one hour of work. The two contradict each other. Run 3 no longer said it, and did not find the contradiction either.
- "Right" was judged by the author of the base, who knew the planted pairs.
- Each look asked 80 times and cost less than was said before (likely $0.017, at most $0.05). One to three answers a run were dropped because their quoted words do not stand in the page.
- **It is slow**: about 24 seconds a page, one after the other. 200 pages take about 80 minutes. The offer says so now, once KILN has seen how long the model takes.
- If the standard model took over, a look at these 40 pages would cost about $2 by its price.

The first try was stopped before anything was sent: the trial's factory had no rules that allow a model elsewhere. The screen said that the model could not be reached; now it says that the factory's rules do not allow it.

In all $0.03. Not tried: a real knowledge base, and pages in another language.

## Found in the security review (T027)

The task was ticked before the whole diff had been read. The full reading found one fault: a page that was restricted after an open page had got a line to it stayed named on the open page, against FR-019. KILN takes the line out now: at once when the page is restricted through KILN, and the next time it works on links when the file was changed by hand. The restricted page keeps its own line. The history of the knowledge base still holds the old line. A contradiction between the two that is already listed under Upkeep keeps its wording.
