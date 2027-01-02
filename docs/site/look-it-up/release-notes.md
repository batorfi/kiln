---
type: Reference
title: Release notes
description: What is new in each version of KILN, and what you have to do when you update.
parent: Look it up
nav_order: 6
tags: [user]
minutes: 3
status: stable
---

# Release notes

What changed in KILN, for the people who use it. The newest version is at the top. `kiln update` shows the same words before it changes anything, and so does each [release on GitHub](https://github.com/batorfi/kiln/releases).

## 0.1.1

The first version of KILN that others can install. It is for Macs with Apple silicon.

### New
- KILN is installed with one line, without a password. It works from every folder, and is removed with `kiln uninstall`
- Everything of yours lies in `~/kiln`, apart from the program
- `kiln update` takes a newer version from GitHub after a yes, and `kiln update --back` returns to the one before
- `kiln demo` shows a finished feature, from the first gate to the last
- Before a feature begins KILN says when the OpenRouter account does not cover it
- A feature begins with what your knowledge base says about it: KILN gives up to four fitting pages to the agent that gathers what is known
- The constitution, the experience charter and the design system are approved only by somebody with the role Decider
- The documentation at [batorfi.github.io/kiln](https://batorfi.github.io/kiln/): from the first idea to the architecture, with a story, every command and every word. It is also one file for your AI assistant
- A team can begin in an empty repository that all of you reach, such as a private one on GitHub: `kiln team init --remote <address>`

### Checked
- Whole suite: 3,892 of 3,905 tests passed. The 13 others compare our source with older rules of ours, and failed before this version too
- Crash tests: 190 passed. KILN is killed at every step, and goes on where it was

### Known to be wrong
- It was never tried on Linux, on Windows or on a Mac with an Intel chip
- No real team has used the parts for teams, and two factories with real models have not run side by side
- A factory that you ended is started again in the terminal, with `kiln owner`. The pages cannot do it
- After a merge on GitHub, `main` in your own folder stays behind until you run `git pull`
- While KILN builds, some pages show it under Code review and not under Implementation
- The Merge gate counts one commit too few
- The checksum shows that a file arrived as it was published. It does not protect against somebody who takes over the project on GitHub
