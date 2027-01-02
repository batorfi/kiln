---
type: Guide
title: For your AI assistant
description: All of this documentation as one file, so that your AI assistant answers questions about KILN from it.
parent: Look it up
nav_order: 7
tags: [user, assistants]
minutes: 3
status: stable
sources:
  - id: okf
    title: Open Knowledge Format, version 0.2
    resource: https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md
    author: Google Cloud
  - id: agents-md
    title: AGENTS.md
    resource: https://agents.md/
  - id: claude-memory
    title: How Claude remembers your project
    resource: https://code.claude.com/docs/en/memory
    author: Anthropic
---

# For your AI assistant

All of this documentation is also one file, made for assistants that read files. Your assistant then answers questions about KILN from it, and names the page.

**[Download kiln-docs.tgz](https://github.com/batorfi/kiln/releases/latest/download/kiln-docs.tgz)**, always for the newest version of KILN. Its checksum is in `release.json` on the [same page](https://github.com/batorfi/kiln/releases/latest).

## What is in it

The same pages as here, as plain Markdown in the Open Knowledge Format.[^okf] Each page says in its first lines what it is about, for which version of KILN it was made, and where it stands on this website.

```text
kiln-docs/
  index.md                     begin here: what is where
  understand/
  the-key-concepts/
    gates-and-decisions.md
  look-it-up/
    terms.md
    the-command-line/gate.md
  pictures/
  …
```

## Give it to your assistant

**1. Put it into your project**, for example into the folder `docs`:

```sh
mkdir -p docs
curl -fsSL https://github.com/batorfi/kiln/releases/latest/download/kiln-docs.tgz | tar -xz -C docs
```

**2. Tell your assistant that it is there.** Write these two sentences into the file that it reads at the beginning:

```text
For questions about KILN, read docs/kiln-docs/index.md first.
Answer from those pages and name the page.
```

| Assistant | The file |
|---|---|
| Claude Code | `CLAUDE.md` in your project[^claude-memory] |
| Codex, Cursor, Gemini CLI, GitHub Copilot, Zed and many more | `AGENTS.md` in your project[^agents-md] |
| Any other that reads files | Say the two sentences at the beginning of your talk |

**3. Try it.** Ask something that you can check, such as "Who can approve the constitution in KILN?". The answer should name a page.

If you don't want the folder in your repository, put it somewhere else and write its full path into the sentence. Some assistants ask before they read outside the project.

## When KILN is updated

The folder doesn't change by itself. After `kiln update`, remove `docs/kiln-docs` and fetch it again. The first file says which version it belongs to.

## What it doesn't do

Your assistant can read **about** KILN with it. It doesn't see your factories, and it can't do anything in them. For that there is the [plugin for Claude Code](../connect-other-services/claude-code.md). With both, decisions stay yours.

An assistant can still be wrong, also with the right page in front of it. If an answer matters, open the page that it names.

[^okf]: [Open Knowledge Format, version 0.2](https://github.com/GoogleCloudPlatform/knowledge-catalog/blob/main/okf/SPEC.md), Google Cloud.
[^agents-md]: [AGENTS.md](https://agents.md/) lists the assistants that read this file.
[^claude-memory]: [How Claude remembers your project](https://code.claude.com/docs/en/memory), Anthropic.
