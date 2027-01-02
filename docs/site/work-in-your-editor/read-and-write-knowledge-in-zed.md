---
type: Guide
title: Read and write knowledge in Zed
description: How to open the knowledge base as a project, follow its links, and correct a page.
parent: Work in your editor
nav_order: 6
tags: [engineer]
minutes: 5
before: Use it outside KILN
status: stable
---

# Read and write knowledge in Zed

The knowledge base is a folder of Markdown files, so Zed opens it like any project. Reading, searching and correcting work at once. To follow links with a click takes one more step.

## Open it

In the browser, choose **Knowledge**, then **Read these pages in Zed**. Or open the folder yourself. For a factory it is usually `~/kiln/factories/<name>/wiki/`.

Zed's search over the whole project is a quick way to find a word. To find by meaning, [ask KILN](../knowledge-bases/find-and-ask.md).

## Follow links

Pages name each other in double square brackets: `[[Holidays]]`. Zed doesn't know this form by itself. An extension can teach it.

**1. Let KILN prepare the folder.** The command shows what it would add. With `--yes` it adds it:

```sh
kiln wiki for-zed
```

It is one small file with settings, `.zed/settings.json`. No page is changed, and nothing is committed. If you have such a file already, yours stays as it is. To add it you need the role Curator, as for everything that is written there.

**2. Install the extension.** In Zed run `zed: extensions` and look for *Markdown Oxide*. It is made by Felix Zeller, not by KILN and not by Zed.

> **Careful.** We haven't tried this extension in Zed ourselves. Its makers say that it completes such links and marks those that lead nowhere. If it doesn't work for you, the pages remain readable, and **Knowledge** in the browser follows every link.

A knowledge base that you share with a team is left alone. A file of your own in it would get in the way when changes are exchanged.

## Correct a page

Change the text, save, and commit. KILN reads the files anew each time.

- **Leave the head of the page**, between the two lines with `---`. Labels and sources stand there.
- **Write what is true, and how you know it.** "Since 1 March, says Ben" helps more than "new".
- **Change nothing under `raw/`.** These are the sources, word for word.
- **Don't rename pages in Zed.** Other pages name them, and Zed doesn't change those links.

Your words stay. The keeper extends a page later, and leaves standing what a person has written. More about this is in [Keep it true](../knowledge-bases/keep-it-true.md).

## Write a new page

A new file in `pages/` is a new page, and its name is the name that links use. Link it from at least one other page, or nobody will find it.

If you don't want to think about the form, give KILN your notes instead. The keeper makes pages of them: [Add what you know](../knowledge-bases/add-what-you-know.md).
