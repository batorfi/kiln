# All commands of /kiln:research

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln research list` | the researches | reads |
| `kiln research status` | how far a research is | reads |
| `kiln research show` | what a research found | reads |
| `kiln research read` | the page of a research | reads |
| `kiln research diff` | what changed on the page of a research | reads |
| `kiln research plan` | the plan of a research | reads |
| `kiln research plan --again` | the agent makes another plan: --again | **prepared**, the person confirms |
| `kiln research plan --edit` | changes the plan of the research … | **prepared**, the person confirms |
| `kiln research plan --note` | changes the plan of the research … | **prepared**, the person confirms |
| `kiln research plan --path` | changes the plan of the research … | **prepared**, the person confirms |
| `kiln research plan --web` | changes the plan of the research … | **prepared**, the person confirms |
| `kiln research plan --no-web` | changes the plan of the research … | **prepared**, the person confirms |
| `kiln research comment` | writes a comment on a part of the page | writes the person's own |
| `kiln research edit` | puts your words in place of a part of the page | writes the person's own |
| `kiln research source` | says what kind of source … is | writes the person's own |
| `kiln research back-to` | the page is as it was in version … | writes the person's own |
| `kiln research` | plans a research: … | **prepared**, the person confirms |
| `kiln research new` | begins a research on “…”. The agent asks you what is not clear | **prepared**, the person confirms |
| `kiln research brief` | changes what the research … is about | **prepared**, the person confirms |
| `kiln research answer` | answers the agent of the research …: … | **prepared**, the person confirms |
| `kiln research approve` | approves the plan of …, and the research begins | **prepared**, the person confirms |
| `kiln research confirm` | confirms the plan of …, and the research begins | **prepared**, the person confirms |
| `kiln research follow-up` | asks further in the research …: … | **prepared**, the person confirms |
| `kiln research revise` | the agent revises the parts of … that your comments are about | **prepared**, the person confirms |
| `kiln research again` | the agent writes once more what … means for the factory | **prepared**, the person confirms |
| `kiln research go-on` | the research … goes on | **prepared**, the person confirms |
| `kiln research stop` | stops the research … | **prepared**, the person confirms |
| `kiln research cancel` | gives up the research … | **prepared**, the person confirms |
| `kiln research complete` | completes the research …. Its page goes into the knowledge base of the workshop | **prepared**, the person confirms |
| `kiln research take-back` | takes the page of … out of the knowledge base | **prepared**, the person confirms |
| `kiln research drop` | drops the research … | **prepared**, the person confirms |

## How each is written

```text
kiln research new ["what it is about"] --store <dir> [--question "…"]... [--length short|standard|deep] [--for "who reads it"] [--sources industrial|academic|both] [--web <address>]... [--note <id>]... [--from-concept <name>] [--no-factory] [--without <page>]...    asks for what is missing
kiln research brief <id> --store <dir>    with the same options, changes it
kiln research answer <id> ["…"] --store <dir> [--take] [--skip] [--enough]
kiln research plan <id> --store <dir> [--edit] [--again "what shall be different"]
kiln research approve <id> --store <dir> [--digest <digest>] [--wait]
kiln research list --store <dir>
kiln research read <id> --store <dir> [--part <part>] [--version <n>]
kiln research diff <id> --store <dir> [--from <n>]
kiln research comment <id> <part> "…" --store <dir> [--words "…"] [--take-back <n>]
kiln research edit <id> <part> ["your words"] --store <dir>    without them, in your editor
kiln research revise <id> --store <dir> [--wait]
kiln research back-to <id> <version> --store <dir>
kiln research again <id> --store <dir>    writes once more what it means for the factory
kiln research source <id> <number> <industrial or academic> --store <dir>
kiln research stop <id> --store <dir>
kiln research go-on <id> --store <dir> [--most <dollars>] [--write-now] [--wait]
kiln research complete <id> --store <dir> [--digest <digest>] [--name <page>]
kiln research take-back <id> --store <dir>
kiln research drop <id> --store <dir>
kiln research "question" --store <dir> [--note <id>]... [--path <file, folder or pattern>]... [--web <address>]... [--no-web]
kiln research plan <id> --store <dir> [--note <id>]... [--path <pattern>]... [--web <address>]... [--no-web]    shows it; with options, changes it
kiln research confirm <id> --store <dir> [--digest <digest>] [--wait]
kiln research cancel <id> --store <dir>
kiln research status [<id>] [--store <dir>]
kiln research show <id>
kiln research follow-up <id> "question" --store <dir> [--note <id>]... [--path <pattern>]... [--web <address>]... [--wait]
```

For all of a group:

```text
all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]
```
