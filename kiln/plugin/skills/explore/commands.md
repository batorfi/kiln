# All commands of /kiln:explore

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln explore list` | the spaces in which code is explored | reads |
| `kiln explore status` | how far a space is read | reads |
| `kiln explore map` | the modules of the code, or one of them | reads |
| `kiln explore entries` | what enters the program: requests, jobs, events, commands | reads |
| `kiln explore hotspots` | where the code changes most and is most tangled | reads |
| `kiln explore questions` | your questions about the code, with the answers | reads |
| `kiln explore correct` | corrects a sentence on the page … | writes the person's own |
| `kiln explore keep` | makes the answer … a page of the space | writes the person's own |
| `kiln explore scan` | KILN reads the code and writes its pages | **prepared**, the person confirms |
| `kiln explore scan --no-model` | reads the code again, without a model | writes the person's own |
| `kiln explore open` | makes a private copy of … to explore | **prepared**, the person confirms |
| `kiln explore ask` | asks about the code: … | **prepared**, the person confirms |
| `kiln explore trace` | follows … through the code | **prepared**, the person confirms |
| `kiln explore tests` | runs the tests of the code | **prepared**, the person confirms |
| `kiln explore model` | changes which model reads the code of a space | **prepared**, the person confirms |
| `kiln explore forget` | forgets the question … | **prepared**, the person confirms |
| `kiln explore remove` | removes the space … | **prepared**, the person confirms |
| `kiln scan status` | how far the scan of the project is | reads |
| `kiln scan report` | what the scan of the project found | reads |
| `kiln scan profile` | measures the project anew and writes its profile | **prepared**, the person confirms |
| `kiln scan correct` | corrects the profile of the project: … is … | **prepared**, the person confirms |
| `kiln scan start` | KILN reads the whole project and writes its pages | **prepared**, the person confirms |
| `kiln scan start --estimate-only` | says how long a scan would take, and notes it | **prepared**, the person confirms |

## How each is written

```text
kiln explore open <repository> [--name <name>] [--exclude <folder>]...    makes a private copy and a profile
kiln explore list
kiln explore scan [<space>] [--background] [--no-model]    reads the current commit and writes the knowledge base
kiln explore status [<space>]
kiln explore map [<space>] [<module>]
kiln explore hotspots [<space>]
kiln explore tests [<space>] [--setup <command>] [--env <NAME>]... [--yes]    shows the commands; with --yes, runs them
kiln explore ask [<space>] "<question>"    answers from the code, with each place checked. Only you see it, until you keep it
kiln explore entries [<space>] [<word>]    lists what enters the program: requests, jobs, events and commands
kiln explore trace [<space>] <entry | file:line>    follows one of them to where it ends
kiln explore questions [<space>]
kiln explore keep <question> [--as <page>]    makes the answer or trace a page of the knowledge base
kiln explore correct [<space>] <page> --replaces "<text>" --with "<text>"
kiln explore forget <question> | --all
kiln explore model [<space>] [<id>] [--allow-remote]
kiln explore remove <space> [--keep-knowledge <folder>] [--yes]
kiln scan profile --store <dir> --repo-path <path> --vault-path <path> [--json]
kiln scan correct <field> <value> --store <dir> --by <person> [--json]
kiln scan start [--estimate-only] --store <dir> --repo-path <path> --vault-path <path> --config-dir <dir> --factory-id <id> --model <id> [--json]
kiln scan status --store <dir> [--json]
kiln scan report --store <dir> [--repo-path <path> --vault-path <path>] [--json]
```

For all of a group:

```text
all: [--by <person>] [--home <folder>] [--host-dir <folder>] [--config-dir <folder>] [--json]
```
