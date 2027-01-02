---
type: Guide
title: Use it outside KILN
description: How you open the knowledge base in Obsidian, in Zed or with git, and what to look out for.
parent: Knowledge bases
nav_order: 8
tags: [user, knowledge, obsidian, zed]
minutes: 5
before: Yours, the factory's, the team's
status: stable
---

# Use it outside KILN

A knowledge base is a folder of Markdown files in a git repository. You can open it with whatever you like, and it stays readable without KILN.

For a factory it is usually here:

```
~/kiln/factories/<name>/wiki/
```

## What is in the folder

| | |
|---|---|
| `pages/` | The pages. You may change them |
| `raw/` | The sources, word for word. Leave them as they are |
| `index.md` | The list of all pages. KILN keeps it |
| `log.md` | What was added and when. KILN writes it from the record |
| `AGENTS.md` | The conventions, for people and for agents |

Two rules keep everything together. **The name of the file is the name of the page**, and links use it: `[[Holidays]]`. And no name exists twice.

## Obsidian

Choose **Open folder as vault** and take the folder. Links, backlinks, properties and the graph work at once. You need no extension.

The graph is good for one thing above all: pages that hang alone at the edge. Nobody finds them.

If you rename a page in Obsidian, let it change the links as well.

## Zed

Zed shows the pages as text. To follow links with a click, it needs a small file with settings. KILN shows it to you with `kiln wiki for-zed`, and adds it if you say `--yes`. [Read and write knowledge in Zed](../work-in-your-editor/read-and-write-knowledge-in-zed.md) has the details.

## Git

Every change is a commit: one for each source, one for each correction.

```
git log --oneline
git show <commit>
```

So you can see what the keeper did last night, and in which words. You can also put the folder on a server of your own as a backup. Before you do, think of who can read it there. It holds more about your product than the code does.

## When you change something outside

Write and save, then commit. KILN reads the files each time, so your change is there at once. It counts as yours, and the keeper leaves your words standing.

- Change nothing under `raw/`. A source that was changed later is no source any more.
- If you delete a page, links may lead nowhere. The next check finds them.
- Don't work in the folder while the keeper writes. In the browser you see whether it is busy.

## For other assistants

An agent that can read files can use this folder directly. It is better to let it [ask KILN](./find-and-ask.md#ask-from-your-editor-or-from-claude-code): then restricted pages stay restricted, and you see what it read.

And if you stop using KILN one day, this folder is yours. Nothing in it needs the program.
