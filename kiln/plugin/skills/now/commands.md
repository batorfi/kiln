# All commands of /kiln:now

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln now` | where each feature is, whose turn it is, and since when | reads |
| `kiln needs` | what waits for you, in the order to look at it | reads |
| `kiln status` | how the factory is | reads |
| `kiln factories` | what each factory builds, and where features meet | reads |
| `kiln factories --no-warning` | --no-warning needs no warning in this project any more | **prepared**, the person confirms |
| `kiln here needs` | what waits for you in the factory of this folder | reads |
| `kiln here status` | what the features of this folder's factory do now | reads |
| `kiln here known` | the module of a file, and its page | reads |
| `kiln here gate` | opens the open gate of this branch in the browser | writes the person's own |
| `kiln here ask` | opens a question about a place in the code in the browser | writes the person's own |
| `kiln notify set` | changes which notices you get | **prepared**, the person confirms |
| `kiln confirm` | carries out a step that was prepared | **prepared**, the person confirms |
| `kiln confirm --list` | the prepared steps that wait for you | reads |

## How each is written

```text
kiln notify set --store <dir> --person <actor> --gates <key,key,…>  (which gate kinds should actively notify this person — information only)
kiln needs --store <dir> [--order default|oldest-first|teammates-first|by-factory]  (Needs you — waiting on you, suggestions, worth knowing)
kiln status --store <dir>  (the same workshop/factory projection the browser's live view shows)
kiln here needs    what waits for you in the factory of this folder
kiln here status    what its features do now
kiln here gate    the open gate of this branch, opened in the browser
kiln here ask <file:line>    opens a question about this place in the browser
kiln here known <file>    the module of this file, and its page in the browser
kiln factories [--meetings] [--json]    what each factory builds; with --meetings, which files two features change, and who waits for whom
kiln factories --no-warning <file or folder> [--undo] --in <factory>  it needs no warning in this project any more; --undo takes that back
kiln now [--in <factory>|--store <dir>] [--json]    where each feature is, whose turn it is, and since when
kiln confirm [--list] [--all]    what Claude Code prepared and what waits for you. --all: also what ended
kiln confirm <number> [--drop]    shows it, asks you, and carries it out. --drop throws it away
    Every one takes --host-dir and --json.
```

For all of a group:

```text
all: [--factory <name>] [--host-dir <dir>] [--config-dir <dir>]    a factory or explore space, where there are several
Exit: 0 done, 1 refused, 2 wrong use, 3 the factory does not run.
all: [--host-dir <dir>] [--config-dir <dir>]
```
