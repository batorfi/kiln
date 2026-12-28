# Deep research

A deep research gives you a page about a topic: a summary, key insights, an answer to each of your questions, chapters with a source behind each finding, and what it means for your factory. It joins the workshop's knowledge base after you have reviewed it. For one quick answer there is **Bench › Research › Ask one question**.

## Before the first one

- **A model** on the tier `standard`, named under **Models & policy**.
- **Web search**, if it shall find sources by itself. Set the key of the search service, `PARALLEL_API_KEY`, in the environment in which you start KILN, and start KILN again. KILN never asks for the key on a page and never stores it. The factory's rules must allow the web and search. Without search a research reads only the addresses that you name.

## The way

1. **The brief.** Under **Bench › Research** choose **Start a deep research**, or begin on the page of a concept. Say what it is about, one to three questions, how long, who reads it, and whether the sources are industrial, academic or both. You choose which approved pages of your factory KILN may read.
2. **Its questions.** KILN asks at most five. Take its suggestion, answer in your words, or skip.
3. **The plan.** Change, move, add or remove sections. The plan says how many searches and sources it may use, what it may cost at most, and what leaves your machine. Nothing is searched before you approve it.
4. **The research.** You can leave it alone. If it is stopped, or KILN is started again, it goes on where it was. What was found is not paid for twice.
5. **The review.** Only you see the page. A number leads to the source and to the words that the page rests on. Coloured words are those that an insight or a point about your factory refers to. Comment on a part and ask for a revision, or change the text yourself. A revision changes only the parts with a comment, and never your own words.
6. **Completing.** KILN shows what would be added, and warns of names that only people of your factory know. Then the page is in the workshop's knowledge base. What it means for your factory stays with the factory.

Afterwards KILN looks for pages that belong with it. If a concept rests on it, KILN suggests a new version of the concept with one line more. It is added only when you approve it.

| Length | Pages | Sources, at most | Searches, at most |
|---|---|---|---|
| short | about 2 | 8 | 16 |
| standard | about 6 | 20 | 40 |
| deep | about 15 | 45 | 90 |

## In the terminal

```text
kiln research new "How apps keep changes without a connection" --store <dir>
kiln research plan <id> --store <dir>          kiln research approve <id> --store <dir>
kiln research read <id> --store <dir>          kiln research comment <id> <part> "…" --store <dir>
kiln research revise <id> --store <dir>        kiln research complete <id> --store <dir>
kiln concept links --store <dir>
```

`kiln research` without words shows all of them.

## Good to know

- KILN drops a finding when its quoted words do not stand in the source. It counts them on the page. That does not make a source right: read the ones that matter to you.
- "KILN's conclusion" marks a paragraph that no source says in these words.
- A page behind a login or a payment is not read. Of some papers only the abstract is open, and the page says so.
- Search words can reveal parts of your brief to the search service. The plan says so before you approve it.
