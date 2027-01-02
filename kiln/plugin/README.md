# KILN in Claude Code

Ask KILN in your own words. Claude finds the right command, explains what comes back, and prepares what you want to do. **You confirm every decision in KILN.**

## Put it in

KILN itself is on this machine already ([how](../../README.md)). Then, in Claude Code:

```text
/plugin marketplace add batorfi/kiln
/plugin install kiln@kiln
```

The plugin finds an installed KILN by itself. If you run KILN from its source, and do not work in that folder, say once where it is. In the settings of Claude Code (`~/.claude/settings.json`):

```json
{ "env": { "KILN_FOLDER": "/where/kiln/is" } }
```

Then ask `/kiln:setup`. It says what is there and what is missing.

## Let Claude read a factory

What Claude reads leaves this machine. So KILN tells it nothing until you allow it, for each factory: in KILN under **Models & policy**, then **Other agents**. There you also see what it was given, and end it.

A factory with the profile "local-only" tells Claude nothing, also with a permission.

## What Claude can do

| | |
|---|---|
| Read | what KILN knows about the factories that you allowed. Not what is restricted, and no keys or passwords |
| Write | comments, answers, notes and drafts of yours. You can take them back |
| Prepare | all that decides, costs, sends, deletes or gives a right. KILN keeps it and does nothing until you confirm it: at the gate, on the page **Prepared steps**, or with `kiln confirm` in a terminal of your own |

A step that nobody confirms ends after seven days, and nothing happens.

## What it does not protect from

KILN knows Claude Code by marks that it sets on its commands. A program that hides them on purpose could pass for you. The plugin refuses the known ways to do that. This protects you from mistakes, not from an attack on your account.

The plugin runs the KILN of the folder that you are in, if no other is named. Name yours in `KILN_FOLDER` if you also work in copies of KILN that others changed.

## What is in it

- `skills/`: eleven skills, one for each kind of work. `commands.md` in each is made from KILN's own list of commands.
- `bin/kiln`: finds KILN and passes everything on.
- `hooks/guard.mjs`: refuses to open restricted pages and KILN's own store. It has no model and sends nothing.
