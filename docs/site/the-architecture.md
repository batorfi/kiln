---
type: Explanation
title: The architecture
description: How KILN is built, for engineers who want to check it, trust it or change it.
nav_order: 14
tags: [engineer, architecture]
status: stable
---

# The architecture

This part is for experienced engineers. You don't need it to use KILN. It says how KILN keeps its promises, where the code for that stands, and what we decided against.

| Page | Its question |
|---|---|
| [The system at a glance](./the-architecture/the-system-at-a-glance.md) | Which parts are there, and who may use whom? |
| [Work that survives a crash](./the-architecture/work-that-survives-a-crash.md) | How does nothing get lost, and nothing get approved by accident? |
| [From a decision to its effect](./the-architecture/from-a-decision-to-its-effect.md) | What happens after you press "Approve"? |
| [How models are run](./the-architecture/how-models-are-run.md) | How are they chosen, loaded, limited and watched? |
| [The record and its views](./the-architecture/the-record-and-its-views.md) | How is one truth read in many ways? |
| [Security and privacy](./the-architecture/security-and-privacy.md) | What is protected from whom, and what is not? |

## Four ideas behind all of it

1. **Only a person decides.** No timer, no crash and no model can settle a gate that waits for you.
2. **A change and its entry in the record are one.** Both are saved, or neither is.
3. **Programs check, models propose.** Whatever a program can find out, no model is asked.
4. **It runs on one machine and belongs to you.** There is no server of ours, and your files are files.

Each of them costs something. The pages say what.
