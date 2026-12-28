# Implementation Plan: KILN in Claude Code

**Branch**: `r68-claude-code-plugin` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Summary

Seven design points:

1. **One place decides.** Every command goes through one function. It asks who runs it before anything is loaded, so no command can forget to ask (R1).
2. **One list says what each command is**: its skill, its kind, what it does in words, and what it costs, sends or deletes. The skills' lists and the checks are made from it (R2).
3. **A prepared step is the command itself**, kept with its words and with the state it was made for. Confirming runs that command as the person, through the same checks as always (R3, R4).
4. **What Claude reads goes through two nets.** Commands that show content leave out what is held back, and what still comes out is compared with the restricted texts before it is printed (R5).
5. **Claude Code is one of the "other agents" of r44**, with the same list, the same permission for each factory, and the same page (R6).
6. **The plugin is texts, one small program that finds KILN, and one guard** that refuses known ways around it (R7, R8).
7. **The texts of the skills are read by the person before they go in**, as with the agent files.

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser and in the plugin; Markdown for the skills. **New dependencies**: none. **Storage**: one table in the workshop's store, three events. **Testing**: `node:test`, scratch workshops, a played Claude Code (its marks in the environment), the installed Chrome without a window, `claude plugin validate`, which asks no model. One trial with a real Claude Code (SC-002) is asked for first. **Scale**: 273 commands, up to 50 prepared steps.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I, II. Author and judge | PASS | Claude Code is neither. It writes at a gate only as the person's draft. |
| III. One lane | PASS | It uses no lane. |
| V, VI. People decide | PASS, and closes a gap | Today a command run by an agent counts as a human decision. Afterwards it waits for the person. |
| VII. Everything is recorded | PASS | Who decided, and that it was prepared with Claude Code. Names and numbers, not texts. |
| VIII. Local by default | PASS, to be read closely | Claude's model is elsewhere. Nothing of a factory goes there before a person allowed it, and never what its rules hold back. |
| IX. One committed state | PASS | A prepared step decides nothing. The factory's store changes only when it is confirmed. |
| X. Knowledge is context | PASS | Text from pages is content, and no skill treats it as an order. |
| XI, XII. Portable, sovereign | PASS | KILN needs neither the plugin nor Claude Code. |

Looked at again after the design: no change.

## Structure

```text
.claude-plugin/marketplace.json                        # NEW: this repository offers the plugin
kiln/plugin/
├── .claude-plugin/plugin.json                         # NEW
├── skills/<eleven>/{SKILL.md,commands.md}             # NEW: the text, and the list made from KILN's own
├── hooks/{hooks.json,guard.mjs}                       # NEW: refuses known ways around
└── bin/kiln                                           # NEW: finds KILN and starts it
kiln/packages/
├── cli/src/command-list.ts                            # NEW: skill, kind and words of every command
├── cli/src/{acting,prepared,prepared-commands,prepared-service,shown}.ts  # NEW: who runs it, keeping, confirming, the page, the second net
├── cli/src/{main,agent-*,gate-paper-commands,now-commands,...}.ts
├── contracts/src/events/catalog/client.ts             # three events
├── workshop/src/store.ts                              # the table
├── server/src/{read-model.ts,door/*}                  # "Needs you", the addresses
└── web/public/{prepared.js,gate.html,needs.html,agents page,screen-kit.css}
kiln/checks/                                           # every command has a skill and a kind; the lists are current
```

## Order of work

One branch, a commit after each part. A and B come first because they close the gap without any plugin.

- **A. Who runs it, and the list of all commands**
- **B. Prepared steps**: keeping, confirming in a terminal, what changed meanwhile, the record
- **C. What Claude may see**: the permission, both nets, the marked sentences in every kind of content
- **D. The pages**, from the approved designs
- **E. The plugin**: the program that finds KILN, the guard, the lists. The eleven texts go to the person first
- **F. The whole suite, a review for security, the trial with a real Claude Code after a yes, and the notes**

## Risks

- **Words for each command.** About half of the 273 need a sentence that says what will happen. A wrong one is worse than none, so the command line itself always stands beside it.
- **The second net can take out too much**, for example a short sentence that also stands elsewhere. Only lines of some length count, and the answer says that something is missing.
- **A command that asks in the middle.** In the browser nobody can answer it. Such a command names its questions in the list, and the step shows them before.
- **KILN's own tests** are often started from Claude Code. The test commands take the marks away, and the product has no switch for it.
- **Claude Code changes.** Its marks and the form of a plugin can be different in a later version. R1 looks at several marks, and a check says when the plugin is not valid any more.
