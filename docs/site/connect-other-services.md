---
type: Explanation
title: Connect other services
description: What each service is for, what it gets to see, what it costs, and how to end it.
nav_order: 12
tags: [user]
status: stable
---

# Connect other services

KILN works on your Mac, and it works alone. Each service on this page adds something, and most of them get to see something. You need only two: Spec Kit, and models from somewhere.

| Service | What it is for | What it gets | Costs |
|---|---|---|---|
| [GitHub](./connect-other-services/github.md) | Pull requests and reviews | The branch, after you approve the Merge gate | What GitHub costs you already |
| [Spec Kit](./connect-other-services/spec-kit.md) | The form of specification, plan and tasks | Nothing. It runs on your Mac | Nothing |
| [Ollama](./connect-other-services/ollama.md) | Models on your Mac | Nothing leaves your Mac | Memory and time |
| [OpenRouter](./connect-other-services/openrouter.md) | Strong models elsewhere | The text that your policy allows | By use |
| [Parallel](./connect-other-services/parallel.md) | Search on the web, for research | Search words | $1 for 1,000 searches |
| [Claude Code](./connect-other-services/claude-code.md) | Asking and preparing in your own words | What you allow, for each factory | Your plan for Claude |
| [Traces and monitoring](./connect-other-services/traces-and-monitoring.md) | Your own charts of time and cost | Names, times and amounts. No text | Nothing |

Two connections have their place elsewhere: [Zed](./work-in-your-editor.md) and other editors, and [Obsidian](./knowledge-bases/use-it-outside-kiln.md).

## Three rules for all of them

- **KILN never asks for a password or a key.** It uses the sign-in that a program already has, or reads a key from your terminal, and it doesn't write the key down.
- **The policy of the factory comes first.** A factory that works only on this machine sends nothing to a model elsewhere, whatever you connect.
- **You can end each of them**, and your factory goes on. Each page says how, and what then is missing.
