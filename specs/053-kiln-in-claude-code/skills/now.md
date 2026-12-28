---
name: now
description: 'What needs the person in KILN and what each factory does now. Use it for "what does KILN need from me", "what is going on", "how far is this feature", "does anything wait", and as the first look when a question about KILN fits no other skill.'
---

# What needs you, and what happens now

| The person asks | Run |
|---|---|
| What does each factory do, how far is a feature | `kiln now`, for one factory `kiln now --in <factory>` |
| What waits for me, and in which order | `kiln needs --store <store>`, for each factory that is meant |
| What waits in the project I am in | `kiln here needs` |
| What is under way everywhere, who waits for whom | `kiln factories` |
| Do two features change the same files | `kiln factories --meetings` |
| Which part of the code is this file, and what is written about it | `kiln here known <file>` |
| What have you prepared for me | `kiln confirm --list` |

## In this order

1. In a project folder start with `kiln here needs`. Elsewhere start with `kiln now`.
2. Name what waits longest first, with the factory, the feature, the gate and since when.
3. Say what you would look at first and why, in one sentence. Do not say how they should decide.
4. To read a gate with them, go on with /kiln:gate. If something stands still or is broken, with /kiln:health.

`kiln here gate` and `kiln here ask <file:line>` open a page in their browser. Use them when they ask to see it.
