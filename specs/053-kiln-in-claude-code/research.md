# Research: KILN in Claude Code

What is said here about Claude Code was read in its documentation on 2026-12-28 (plugins, skills, hooks, marketplaces, permissions), or seen in version 2.1.358.

## R1. How KILN knows who runs a command

Seen in a shell that Claude Code opened: `CLAUDECODE`, `CLAUDE_CODE_SESSION_ID`, `CLAUDE_CODE_ENTRYPOINT`, `AI_AGENT` and others stand in the environment.

**Decision**: any one of these marks is enough. The function in `main.ts` through which every command goes looks before it loads anything. The program of the plugin sets a mark of its own as well, so that KILN knows it also when Claude Code renames its marks.

**Instead of**: asking whether a terminal is there. Scripts have none either, and an agent can have one.

**What it cannot do**: a program that takes the marks away on purpose passes for the person, because it runs on the same account. The guard (R8) refuses the plain ways. The page says that this protects from mistakes.

**Tests** take the marks away in their own start commands. No switch for that goes into the product.

## R2. One list of all commands

**Decision**: `cli/src/command-list.ts` names for each command its skill, its kind, one sentence of what it does, and for those of the person what it costs, sends or deletes. A check compares it with `places.ts`, which a test holds to the commands that exist. A command without an entry counts as "for the person".

Options can change the kind: `kiln check config` reads, with `--apply` it changes the rules. Such options stand in the list too, and an option that the list does not know makes a reading command one of the person.

**Instead of**: a mark in each command's own file. Forty files, and nobody sees the whole.

## R3. What a prepared step is

**Decision**: the words of the command line, the folder it was run in, the sentence, and a fingerprint of what it belongs to: for a gate the brief and its version, for others the state of the thing it names. A file that the command names is copied into the step, up to 200 KB. At confirming, the copy is used and not the file, which may have changed.

The same command for the same state is the same step. What looks like a key or password in it is refused.

**Instead of**: a form of its own for each decision. That would be a second way to decide, with its own mistakes.

## R4. Confirming

- **In a terminal**: `kiln confirm <number>` shows the step, asks, and runs the command in the same process.
- **In the browser**: the front door starts the command as a process of its own, without the marks, with the option that says yes. It shows what the command answered.

Before that the fingerprint is taken again. If it differs, nothing runs. The gate's own command also sends the version it was read with, so a change in the last moment is refused by the factory as today.

A step can be confirmed once: it is marked as taken in the same transaction that reads it. After a crash in between it says "it is not known whether this was carried out" and is not run again by itself.

Where Claude Code runs `kiln confirm <number>`, it is refused. `kiln confirm --list` is allowed.

## R5. What Claude sees

**First net**: the rules of r44 (`termsFor`). What shows pages, documents, code or names of an allowed factory asks them. What lists several factories leaves out those that are not allowed and says how many.

**Second net**: all output to Claude Code is held until the command ends, looked through for secrets, and compared with the lines of the restricted pages and documents of the factory. If a line of at least 24 letters is found, it is taken out, and the answer says so. Output over 2 MB is cut.

**Instead of only the second**: it does not find a restricted title or a text that was put in other words. **Instead of only the first**: one of about 120 reading commands would be forgotten.

## R6. The permission

**Decision**: "Claude Code" is an entry in the list of other agents, always with "its model runs elsewhere". Without it a command about a factory says that it is not allowed, and the page shows that it knocked, as for others since r44. A factory that works only on this machine cannot be allowed: its rules let nothing leave.

Commands that concern no factory and no content (`doctor`, `check`, the list of commands) work without it.

## R7. The plugin

From the documentation:

- A plugin has a folder `.claude-plugin/` with its name, and beside it `skills/`, `hooks/` and `bin/`. What is in `bin/` can be run by its bare name while the plugin is on.
- A skill is called as `/kiln:gate`. In the list that Claude always has, its description is cut at 1,536 letters.
- A skill's folder can hold further files, which are read only when needed. The complete list of commands goes there.
- `/plugin marketplace add` takes a repository that has a `marketplace.json`.
- It is not written that a plugin can bring rules for permissions. So nothing here depends on that.

**Decision**: the plugin lies in `kiln/plugin/`, and the repository is the marketplace. `bin/kiln` looks for KILN in this order: a folder that the person named, the folder one is in and those above it, a `kiln` that is installed. r32 decides about the last one.

Each side carries one number for what they expect of each other. If they differ, the program says which one is older.

## R8. The guard

A hook before a tool can refuse with a reason, and a refusal wins over every permission. It looks at three things: a shell command that takes the marks away and starts KILN, a shell command that speaks to KILN's front door itself, and opening a file that is a restricted page or lies in KILN's store.

It has no model, sends nothing, and ends within a moment. If it fails, Claude Code goes on, so nothing important depends on it alone.

## R9. Not known yet

- Whether a line that the person types with `!` carries the same marks. The specification treats it as Claude's either way.
- Whether Claude picks the right one of eleven skills. That is SC-002, and needs the trial.
