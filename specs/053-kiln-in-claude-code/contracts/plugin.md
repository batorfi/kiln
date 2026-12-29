# Contract: commands, pages and the plugin

## Commands

```text
kiln confirm                       the steps that wait, with their numbers
kiln confirm --list [--all]        the same, for Claude Code too. --all: those that ended as well
kiln confirm <number>              shows it, asks, and carries it out. Not for Claude Code
kiln confirm <number> --drop       throws it away
kiln agent fits <number>           whether the plugin and KILN fit each other
kiln agent may-open <file>…        for the guard: 0 yes, 3 KILN holds one of them back
```

## What a command answers to Claude Code

| Case | Exit code | It says |
|---|---|---|
| it ran | that of the command | the answer, and at its end what was left out |
| prepared | 0 | "Nothing is done yet. This waits for you:", what, and where to confirm it |
| not allowed for this factory | 3 | that, and where the person can allow it |
| needs a terminal | 2 | the line to type |
| confirm a step | 3 | that only the person can do this |

With `--json` a prepared step is `{ "prepared": number, "says": text, "confirmAt": address }`.

## For the browser

| Address | What |
|---|---|
| `GET /prepared` | the steps that wait, for all factories or one gate |
| `POST /prepared/act` | `confirm`, `drop`. The number. A kept step never changes, and its state is looked at once more |

A step of a gate stands on the gate's page above everything else. The others stand on a page of their own under "Needs you", which shows one line with their number. They are not counted in the number beside "Needs you".

## The plugin

```text
name: kiln        skills: now gate roadmap concepts knowledge research spike explore team health setup
```

- Each `SKILL.md` has a description of at most 300 letters, and at most 120 lines.
- `commands.md` beside it is made from KILN's list. It is never written by hand.
- `bin/kiln` passes everything on and adds nothing but the plugin's own mark.
- `guard.mjs` answers `deny` with a reason, or nothing at all.
