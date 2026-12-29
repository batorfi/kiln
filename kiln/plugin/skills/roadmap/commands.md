# All commands of /kiln:roadmap

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln roadmap rows` | the planned features, in their order | reads |
| `kiln roadmap proposals` | changes to the roadmap that wait for you | reads |
| `kiln roadmap evidence` | what speaks for each planned feature, and what against one | reads |
| `kiln roadmap version` | earlier versions of the roadmap, and what changed between two | reads |
| `kiln roadmap brief` | replaces what the roadmap is planned for | **prepared**, the person confirms |
| `kiln roadmap brief show` | what the roadmap is planned for | reads |
| `kiln roadmap row` | changes the roadmap: … … | **prepared**, the person confirms |
| `kiln roadmap shape` | the planner makes a new draft of the roadmap | **prepared**, the person confirms |
| `kiln roadmap alternative` | the planner makes an alternative: … | **prepared**, the person confirms |
| `kiln roadmap ask` | answers from the record why the roadmap is as it is | reads |
| `kiln roadmap ask --model` | asks the planner's model about the roadmap | **prepared**, the person confirms |
| `kiln roadmap proposal` | …s the proposal … | **prepared**, the person confirms |
| `kiln roadmap correction` | a finding does not count any more | **prepared**, the person confirms |
| `kiln roadmap correction flag` | a finding speaks against the planned feature …. Nothing changes, and people see it | writes the person's own |
| `kiln director ask` | answers from the record what the director did and why | reads |
| `kiln director ask-draft` | why a draft of the roadmap is as it is | reads |
| `kiln director accept` | accepts the director's proposal … | **prepared**, the person confirms |
| `kiln director reject` | turns down the director's proposal … | **prepared**, the person confirms |
| `kiln candidate list` | ideas that could become features | reads |
| `kiln candidate show` | one idea, with what speaks for it | reads |
| `kiln candidate propose` | writes down the idea “--name” | writes the person's own |
| `kiln candidate evidence` | adds what speaks for the idea … | writes the person's own |
| `kiln candidate edit` | changes the idea … | writes the person's own |
| `kiln candidate merge` | puts the idea … into --into | **prepared**, the person confirms |
| `kiln candidate close` | closes the idea … | **prepared**, the person confirms |
| `kiln candidate reopen` | opens the idea … again | **prepared**, the person confirms |
| `kiln candidate to-roadmap` | proposes the idea … for the roadmap | **prepared**, the person confirms |
| `kiln candidate to-team` | proposes the idea … to the team | **prepared**, the person confirms |

## How each is written

```text
kiln candidate list [--all]    --all: merged and closed ones too
kiln candidate show <candidate>
kiln candidate propose --name "…" --sentence "…" [--assumes "…"]... [--from <note, research or spike>] [--yes]
kiln candidate evidence <candidate> --page <page> | --shared <id> [--says "…"] [--proves <number of an assumption>]... [--yes]
kiln candidate edit <candidate> [--name "…"] [--sentence "…"] [--assumes "…"]... [--drop <number>]... [--unproven <number>]... [--without <page>]... [--yes]
kiln candidate merge <candidate> --into <candidate> [--yes]
kiln candidate close <candidate> --because "…" | reopen <candidate> --because "…"
kiln candidate to-roadmap <candidate> [--serves <requirement>]... [--yes]    a proposed row that waits for a person
kiln candidate to-team <candidate> [--yes]    a proposal that the Deciders of the team sign
kiln director accept <proposal-id> --store <dir> --draft <draft-id> --key <key> --by <actor>
kiln director reject <proposal-id> --store <dir> --draft <draft-id> --key <key> --by <actor>
kiln director ask-draft <draft-id> --store <dir>
kiln director ask <template> --store <dir> [--feature <id>] [--gate <key>] [--since <seq>] [--event <id>]
kiln roadmap brief show [--config-dir <path>]
kiln roadmap brief edit [--config-dir <path>]    (reads new YAML content from stdin; invalid content is refused, the previous content is kept)
kiln roadmap rows --store <dir>
kiln roadmap row add|edit <row-id> --store <dir> --by <actor> [--short <text>] [--deps <id,id,...>] [--pinned true|false] [--serves <requirement,...>]
kiln roadmap row pin|unpin <row-id> --store <dir> --by <actor>
kiln roadmap row move <row-id> up|down --store <dir> --by <actor>    by one place; never above a feature that it needs
kiln roadmap row drop <row-id> --store <dir> --by <actor> [--because <text>]    what needed it no longer does; it can be put back
kiln roadmap row put-back <row-id> --store <dir> --by <actor>
kiln roadmap shape --store <dir> --key <k> --model <m> --workspace <w> --tier <t> --session <id>
kiln roadmap ask <template-or-question> --store <dir> --session <id> --by <actor> [--model <m> --workspace <w>] [template args as --<name> <value>]
kiln roadmap alternative <request> --store <dir> --session <id> --by <actor> --model <m> --workspace <w> --tier <t>
kiln roadmap version list --store <dir>
kiln roadmap version diff <version-a> <version-b> --store <dir>
kiln roadmap proposals --store <dir> [--all]    changes to rows that wait for you
kiln roadmap proposal accept|decline <proposal-id> --store <dir> --by <actor>    one of those
kiln roadmap evidence --store <dir> [--vault-path <dir>] [--json]    what speaks for each planned feature, what was learned, and what speaks against one
kiln roadmap correction flag <row-id> --page <page> --because <text> --store <dir> --by <actor>    a finding speaks against a planned feature; nothing changes, and people see it
kiln roadmap correction settle <correction-id> --because <text> --store <dir> --by <actor>    it no longer applies
kiln roadmap proposal accept|reject <proposal-id> --store <dir> --draft <draft-id> --key <k> --by <actor>
```

For all of a group:

```text
all: --store <dir> [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]
all but list and show need the factory running (--vault-path <dir>: its knowledge, for a list without it). Work that belongs to a candidate: kiln note link
```
