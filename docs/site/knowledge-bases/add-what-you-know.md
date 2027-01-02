---
type: Guide
title: Add what you know
description: How you bring in a document, a decision or a thought, and how you take it back.
parent: Knowledge bases
nav_order: 4
tags: [user, knowledge]
minutes: 6
before: Find and ask
status: stable
---

# Add what you know

The best pages come from things that only you know. You can add a document, write a page yourself, or pass on a note.

## Add a document

In the browser: **Knowledge**, then **Add knowledge**. Choose a file or paste a text, and say in one sentence what matters most about it. That sentence helps more than you would think. Without it the keeper finds everything equally important.

In the terminal:

`kiln wiki ingest --source <path> --by <you> --focus "<what matters most>"`

Afterwards you see which pages are new and which were changed. Look at them once. It is the cheapest moment to find a misunderstanding.

**What is worth adding:**

- why something was decided, and what was tried before,
- rules from outside, such as a contract or a law,
- what went wrong, and how you found out,
- words that mean something special with you.

**What isn't:** what the code says already, minutes of meetings as they are, and everything just in case. Ten good sources are better than a hundred, because the other ninety make the ten harder to find.

## Write a page yourself

If you know exactly what should be there, you don't need an agent. Choose **Write a page** in the browser, or open the folder in your editor. Later the keeper extends what you have written and doesn't replace it.

To correct a page, choose **Edit** on it.

## Pass on a note

Your notebook is private. If a note turns out to be worth something, you make it knowledge:

`kiln note promote <note> --to factory`

KILN shows you first what would become of it. You confirm, and only then can others read it. Links and texts that you have thrown into the **Feed** go the same way, with **Send to knowledge**.

## Something that mustn't leave your Mac

Mark a source as restricted. KILN keeps it word for word, but never sends it to a model elsewhere. If your keeper runs elsewhere, it makes no pages from it. The document itself becomes one page, and you can still find and read it.

Passwords and keys don't belong here at all. KILN refuses what it recognises. It doesn't recognise everything.

## Take it back

In the browser, **Added** lists everything that came in, with the pages it changed. **Take back** undoes one of them as a whole. In the terminal it is `kiln wiki revert --ingest <id>`.

If you have changed one of these pages since, KILN doesn't simply throw your change away. It tells you what it couldn't undo.

The old version stays in the history of the folder, because that is a git repository. If something must be gone for good, such as personal data, taking it back isn't enough. Then you have to remove it from that history too.
