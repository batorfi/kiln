---
name: knowledge
description: 'Find, read and add knowledge in KILN: the pages of a factory or the workshop, the person''s notebook and the Feed. Use it for "what do we know about", "what did we learn", "write this down", "put this into the Feed", and for findings about pages and links between them.'
---

# What is known

| The person asks | Run |
|---|---|
| What do we know about something | `kiln wiki search <words> --store <store>` |
| What does a page say, and what is related | `kiln wiki read <page> --store <store>` |
| What did I ask before | `kiln wiki questions --store <store>` |
| What is wrong in the knowledge base | `kiln wiki findings --store <store>` |
| Which links does KILN suggest | `kiln wiki links --store <store>` |
| What have I noted | `kiln note list`, one of them `kiln note show <note>` |
| What is in the Feed | `kiln feed list`, one of them `kiln feed item --id <item>` |

## Answering from the pages

1. Search with one or two words that would stand on the page. If nothing comes, try another word for the same thing once or twice.
2. Read the pages that fit. Do not answer from the search result alone.
3. Say which page each statement comes from, and how far it can be trusted if the page says so.
4. If two pages disagree, say that. If there is no page, say that KILN knows nothing about it. What you know yourself is not what the factory knows: keep the two apart.
5. `kiln wiki query "<question>" --store <store>` lets KILN's own keeper answer. It asks a model and can cost money, so search first.

## Writing something down

- A note only for the person: `kiln note add --text "<text>"`. Lines of code: `kiln note add --code <file>:<first>-<last>`.
- Something that KILN should sort and bring to the right place: `kiln feed capture --text "<text>"` or `kiln feed capture --file <path>`.
- If it is not clear which one is meant: a thought of their own is a note, and something that others or the factory should act on goes into the Feed.

Never write a key or a password into either.

## What the person confirms

To send a Feed item on (`kiln feed route`), to make a note knowledge (`kiln note promote`), to take a source in (`kiln wiki ingest`), to accept a link (`kiln wiki links accept <number>`), and to settle a finding (`kiln wiki findings --resolve <id>`). Show the item or the page first, so that they know what they agree to.
