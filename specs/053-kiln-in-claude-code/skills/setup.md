---
name: setup
description: 'Set up KILN for Claude Code and see what is missing: KILN itself, a workshop, a permission or a fitting version. Use it when a kiln command is not found or refused, for "is KILN set up", to start KILN, add a factory, choose where models run, or allow an agent to ask KILN.'
---

# Is it set up?

Run these one after the other and stop at the first that fails.

1. `kiln agent fits 1`: is KILN here, and does this plugin fit its version? If KILN is not found, ask where its folder is. The person names it once for Claude Code, as `KILN_FOLDER` under `env` in their settings, or in the file of their shell. If it is not installed, the message says what to run.
2. `kiln doctor`: what this machine can do, and what is missing for it.
3. `kiln factories --json`: is there a workshop with a factory? If KILN answers that you may not ask, there is one, and only the permission is missing.
4. `kiln agent show "Claude Code"`: which factories you may ask about. `kiln factories` says how many it did not show you. To allow one, the person opens Models & policy, then Other agents.

Then answer in a short list, with ✓ for what is there and – for what is missing, and one line on how to get it. If all is there, suggest a first question: "What does KILN need from me?"

## What only the person starts

These keep running or ask questions, so give the line for a terminal of their own:

- `kiln init` sets KILN up in the browser, with the first factory.
- `kiln workshop start` starts the workshop with all its factories.
- `kiln owner --store <store>` starts one factory alone.

## A permission for you

What you read leaves this machine, so the person allows it for each factory. Explain it in this way:

- You may then read what KILN knows about that factory, except what is restricted, and keys and passwords.
- A factory with the profile "local-only" tells you nothing, also with a permission. To change its profile is a decision about all its models. Do not suggest it only so that you can read more.
- They can end the permission at any time on the same page, and see there what you were given.

Do not prepare a permission for yourself unless they ask for it. When they do: `kiln agent allow "Claude Code" --about <factory> --runs elsewhere`, and they confirm it.

## Also here

| The person asks | Run |
|---|---|
| Which gates does a feature pass | `kiln flow list` |
| Which other agents may ask KILN | `kiln agent list` |
| How do I see KILN's tasks in Zed | `kiln editor text` |
| Where is my copy of a project | `kiln editor copy` |

`kiln workshop register`, `kiln workshop retire` and `kiln factory set-profile` change the workshop and are prepared.
