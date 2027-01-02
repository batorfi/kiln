---
type: Guide
title: Parallel
description: Search on the web for your research. What leaves are the search words, and even these can tell something.
parent: Connect other services
nav_order: 5
tags: [user, research]
minutes: 4
before: OpenRouter
status: stable
sources:
  - id: parallel-eu
    title: "Parallel documentation: EU Data Residency"
    resource: https://docs.parallel.ai/resources/eu-data-residency.md
---

# Parallel

Parallel finds pages on the web for you, when KILN researches something. Without it KILN can only read pages that you name. What leaves your Mac are the search words, and KILN then reads the pages itself.

## Set it up

1. Make an account at [parallel.ai](https://parallel.ai) and a key.
2. Put it into `~/.zshrc`, and open a new terminal window:

   ```text
   export PARALLEL_API_KEY="…"
   ```

3. Switch the search on for the factory, under **Models & policy**, in the card **For concepts**.

In the terminal the same is `kiln concept setup` with `--research search`. It first shows what would leave, and asks.

## What it gets to see

| It gets | It doesn't get |
|---|---|
| The search words, up to 200 characters each | Your draft and your conversation |
| The sites to which a plan is limited | Your name |

> **Careful.** A model chooses the search words, and it has read your draft. So the words can give away what you are planning. Before each research you see the plan, and afterwards every search that was sent. If an idea is really secret, choose **only pages that you name**.

KILN uses only Parallel's address in Europe. Its documentation says that nothing is kept there.[^parallel-eu] Parallel's terms for customers didn't say so when we read them in December 2026. If that matters to you, ask them to confirm it in writing.

## What it costs

$1 for 1,000 searches, as we read it in December 2026. KILN stops at 1,000 a month. The model that reads the pages costs more than the search.

## Three settings

| Setting | What it means |
|---|---|
| `search` | KILN searches, and reads what it finds |
| `named` | Only pages that you name, and links in them |
| `off` | Nothing leaves for research |

A factory that works **only on this machine** has no search. If you switch it on there, this setting becomes "here, and elsewhere where it is allowed". KILN says so before you agree. No model elsewhere gets your text by that, as long as you allow nothing else.

## End it

Choose `off` or `named`, and delete the key. Researches that are done stay, with their sources.

[^parallel-eu]: [Parallel documentation: EU Data Residency](https://docs.parallel.ai/resources/eu-data-residency.md), read on 2027-01-02.
