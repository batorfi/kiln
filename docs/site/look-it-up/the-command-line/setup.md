---
type: Reference
title: Commands to set up and run KILN
description: Begin, start and update KILN, and say what other programs may do.
parent: The command line
nav_order: 11
tags: [user, commands]
minutes: 6
status: stable
---

# Commands to set up and run KILN

Begin, start and update KILN, and say what other programs may do.

27 commands, made from KILN itself. What they are about: [Set up your workshop](../../get-started/set-up-your-workshop.md).

<span class="k-mark reads">reads</span> changes nothing. <span class="k-mark">keeps</span> writes something of yours that you can take back. <span class="k-mark yours">yours</span> decides, costs, sends or deletes. An AI assistant can only prepare it, and you confirm it.

## kiln doctor

<span class="k-mark reads">reads</span> What this machine can do.

```text
kiln doctor [--json] [--profile <local-only|remote-capable>]
```

## kiln init

<span class="k-mark yours">yours, in a terminal</span> Sets KILN up.

```text
kiln init [--no-browser] [--step <name>] [--config-dir <path>] [--host-dir <folder>] [--web-port <n>]
kiln init --from-space <name> [--step first_factory] [--home <folder>] [--host-dir <folder>]
kiln init --no-browser --step first_factory --repo-source-kind local-clone --repo-source-path <folder> --factory-name <name> [--speckit-add-approve true]
```

- `kiln init …`: opens setup in the browser, and runs the workshop and its first factory until it is ended; `--no-browser` does setup here.
- `kiln init --from-space <name> …`: in the terminal; the factory starts with what an explore space has learned.
- `kiln init --no-browser --step first_factory --repo-source-kind local-clone --repo-source-path <folder> --factory-name <name> …`: one more factory, for the project in that folder; with the last one Spec Kit is added to it.

## kiln demo

<span class="k-mark yours">yours, in a terminal</span> Opens a finished feature of an invented shop, to read.

```text
kiln demo [--file <package>] [--yes]
kiln demo --remove
```

- `kiln demo [--file <package>] [--yes]`: fetches one finished feature of an invented shop after a yes, and opens it to read.
- `kiln demo --remove`: removes it again.

## kiln owner

<span class="k-mark yours">yours, in a terminal</span> Starts one factory, and runs until it is ended.

```text
kiln owner --store <dir> [--config-dir <dir>] [--host-dir <dir>] [--factory-id <name>] [--vault-path <dir>]
```

For a factory that kiln init made, `--store` is enough. For another, `--vault-path` says where its knowledge base is: without it, the one beside KILN itself.

## kiln workshop start

<span class="k-mark yours">yours, in a terminal</span> Starts the workshop with all its factories, and runs until it is ended.

```text
kiln workshop start [--host-dir <path>] [--repo-root <path>] [--budget-bytes <n>] [--port <n>] [--config-dir <path>] [--web-port <n>]
```

Serves all factories of this workshop at one address, which stays the same. `--port` is the one of the model server.

## kiln update

<span class="k-mark yours">yours</span> Fetches the newest KILN from GitHub and changes to it.

```text
kiln update [--to <version>] [--file <package>] [--yes]
kiln update --look
kiln update --back [--yes]
kiln update --weekly on|off
```

- `kiln update [--to <version>] [--file <package>] [--yes]`: the newest version from GitHub: what is new, a question, and then it is in use.
- `kiln update --look`: only says what there is.
- `kiln update --back [--yes]`: the version before.
- `kiln update --weekly on|off`: asks GitHub once a week whether there is a newer one. It never installs by itself. Off at first.

- With `--look`: <span class="k-mark reads">reads</span> Whether there is a newer KILN, and what is new in it.
- With `--back`: <span class="k-mark yours">yours</span> Goes back to the KILN of before.
- With `--weekly`: <span class="k-mark yours">yours</span> KILN asks GitHub once a week for a newer version: `--weekly`.

## kiln uninstall

<span class="k-mark yours">yours</span> Removes the program KILN. The settings, factories and knowledge stay.

```text
kiln uninstall [--yes]
```

Removes the program. Your settings, factories and knowledge stay.

**Deletes:** the program with all its versions, and nothing of the person's.

## kiln mcp

<span class="k-mark reads">reads</span> Answers another agent, by the permission of that agent.

```text
kiln mcp --client <name> [--host-dir <dir>] [--config-dir <dir>]
```

Another agent starts this. What it may ask, a person says first: kiln agent allow.

## kiln workshop list

<span class="k-mark reads">reads</span> The factories of this workshop.

```text
kiln workshop list [--host-dir <path>]
```

## kiln workshop register

<span class="k-mark yours">yours</span> Takes the factory `--name` into the workshop.

```text
kiln workshop register --store <path> --name <name> [--host-dir <path>]
```

## kiln workshop retire

<span class="k-mark yours">yours</span> Takes the factory `--factory-id` out of the workshop. Its files stay.

```text
kiln workshop retire --factory-id <id> [--host-dir <path>]
```

## kiln factory spec-kit

<span class="k-mark reads">reads</span> What setup made and the main branch does not have yet.

```text
kiln factory spec-kit [--in <factory>|--store <dir>]
kiln factory spec-kit --to-main [--yes]
```

- `kiln factory spec-kit --to-main [--yes]`: puts it there, as one commit. Nothing is sent to a code host.

- With `--to-main`: <span class="k-mark yours">yours</span> Puts Spec Kit and the approved constitution on the main branch of this project, as one commit. Nothing is sent to a code host.

## kiln factory set-profile

<span class="k-mark yours">yours</span> The factory `<factory>` works with the profile: which models it may use, and where they run.

```text
kiln factory set-profile <factory> local-only|hybrid|remote-first --store <dir> [--config-dir <dir>]
```

Where its models may run.

## kiln flow list

<span class="k-mark reads">reads</span> Which gates a feature passes.

```text
kiln flow list [--flow <name>] [--store <dir>] [--host-dir <dir>] [--config-dir <dir>] [--json]
```

Which gates a feature passes, flow by flow. With `--flow`: each gate of one, in full. With `--store`: counted in that record only.

## kiln skeleton init

<span class="k-mark yours">yours</span> Writes the first feature of a new product.

```text
kiln skeleton init --store <dir> --config-dir <dir> --by <person> [--out <walk-input.json>]
```

## kiln skeleton verify

<span class="k-mark yours">yours</span> Tries the first feature of a new product: commands run on this machine.

```text
kiln skeleton verify --store <dir> --host-dir <dir> [--factory-id <id>] [--feature <name>] [--json]
```

## kiln agent list

<span class="k-mark reads">reads</span> Which other agents may ask KILN.

```text
kiln agent list
```

## kiln agent show

<span class="k-mark reads">reads</span> What another agent may ask and what it got.

```text
kiln agent show <name>
```

What it may, what it was given, and the text for its settings.

## kiln agent fits

<span class="k-mark reads">reads</span> Whether the plugin and KILN fit each other.

```text
kiln agent fits <number>
```

Whether the plugin of Claude Code and KILN fit each other. 0 yes, 1 no.

## kiln agent may-open

<span class="k-mark reads">reads</span> Whether Claude Code may open these files, or KILN holds one of them back.

```text
kiln agent may-open <file>…
```

For the guard of that plugin. 0 yes, 3 KILN holds one of them back.

## kiln agent allow

<span class="k-mark yours">yours</span> `<name>` may ask about `--about`.

```text
kiln mcp --client <name> [--host-dir <dir>] [--config-dir <dir>]
kiln agent allow <name> --about <factory or space>… --runs here|elsewhere [--yes]
```

- `kiln mcp --client <name> [--host-dir <dir>] [--config-dir <dir>]`: another agent starts this. What it may ask, a person says first: kiln agent allow.
- `kiln agent allow <name> --about <factory or space>… --runs here|elsewhere …`: shows first what it would be given; add `--yes`.

**Sends:** what it asks for, to the model of that agent.

## kiln agent change

<span class="k-mark yours">yours</span> Changes what `<name>` may ask about: `--about`.

```text
kiln agent change <name> --about <factory or space>… --runs here|elsewhere [--yes]
```

**Sends:** what it asks for, to the model of that agent.

## kiln agent end

<span class="k-mark yours">yours</span> `<name>` may not ask any more.

```text
kiln agent end <name>
```

It may not ask any more.

## kiln agent leave

<span class="k-mark">keeps</span> Does not show `<name>` any more, which nobody allowed.

```text
kiln agent leave <name>
```

One that nobody allowed is not shown any more.

## kiln editor text

<span class="k-mark reads">reads</span> The tasks and keys for Zed.

```text
kiln editor text
```

The tasks and keys for Zed, to copy.

## kiln editor copy

<span class="k-mark reads">reads</span> Where your copies of the projects are.

```text
kiln editor copy [<factory or space> <folder>]
```

Where your copies are, or where one of them is.

## kiln editor open

<span class="k-mark">keeps</span> Opens `<file[:line[-last]]>` in Zed.

```text
kiln editor open <file[:line[-last]]> [--in <folder>] [--as-of <commit>] [--anyway]
```

Opens it in Zed. With a commit, KILN first looks whether it still reads as it did there.

## For several of them

- all: [`--host-dir <dir>`] [`--config-dir <dir>`] [`--json`]
- text and copy: [`--host-dir <dir>`] [`--config-dir <dir>`]
