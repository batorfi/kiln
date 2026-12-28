# All commands of /kiln:concepts

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln concept list` | the concepts and how settled each is | reads |
| `kiln concept map` | how concepts hang together | reads |
| `kiln concept show` | one concept | reads |
| `kiln concept edit` | where your draft lies, for your own editor | reads |
| `kiln concept check` | what is missing or unclear in a draft | reads |
| `kiln concept diff` | what changed in a concept | reads |
| `kiln concept diff --confirm` | confirms the differences of … | **prepared**, the person confirms |
| `kiln concept coverage` | which requirements have a planned feature | reads |
| `kiln concept pinned` | which versions of the concepts a feature is built from | reads |
| `kiln concept differences` | where merged code and a concept say different things | reads |
| `kiln concept links` | links from a concept to research that KILN suggests | reads |
| `kiln concept links --approve` | approves the link --approve, in a new version of the concept | **prepared**, the person confirms |
| `kiln concept links --turn-down` | turns down the link --turn-down | **prepared**, the person confirms |
| `kiln concept links --bring-back` | brings back the link --bring-back | writes the person's own |
| `kiln concept start` | begins a draft of … | writes the person's own |
| `kiln concept import` | takes a document in as the draft --as | writes the person's own |
| `kiln concept correct` | puts your words in place of one sentence of … | writes the person's own |
| `kiln concept accept` | takes suggestions into your draft of … | writes the person's own |
| `kiln concept take` | brings findings of a research into your draft of … | writes the person's own |
| `kiln concept talk` | a talk about a concept | in a terminal of the person |
| `kiln concept say` | says to KILN about …: … | **prepared**, the person confirms |
| `kiln concept write-up` | KILN writes your ideas on … as finished text | **prepared**, the person confirms |
| `kiln concept research` | KILN researches for …: … | **prepared**, the person confirms |
| `kiln concept opinion` | another model says what it thinks of your draft of … | **prepared**, the person confirms |
| `kiln concept opinion --last` | what another model said of your draft | reads |
| `kiln concept opinion --take` | takes a remark of the other model into your draft of … | writes the person's own |
| `kiln concept as-is` | KILN writes down what the code is today, as a draft | **prepared**, the person confirms |
| `kiln concept as-is --measured-only` | writes down what can be measured of the code today, as a draft | writes the person's own |
| `kiln concept setup` | changes which models may work on concepts, and what may leave this machine | **prepared**, the person confirms |
| `kiln concept share` | puts your draft of … where everybody of the factory sees it | **prepared**, the person confirms |
| `kiln concept approve` | approves the concept … | **prepared**, the person confirms |
| `kiln concept owner` | --to answers for the concept … from now on | **prepared**, the person confirms |
| `kiln concept drop` | throws away suggestions, or your draft, of … | **prepared**, the person confirms |
| `kiln concept defer` | the requirement … waits | **prepared**, the person confirms |
| `kiln concept adopt` | the feature … takes newer versions of the concepts from its next step on | **prepared**, the person confirms |
| `kiln concept resolve` | decides the difference …: … | **prepared**, the person confirms |
| `kiln concept compare` | compares the merged feature … with the concepts again | **prepared**, the person confirms |
| `kiln concept team` | changes the concepts that the team has in common | **prepared**, the person confirms |
| `kiln concept team list` | the concepts that the team has in common | reads |
| `kiln concept decline` | KILN does not offer concepts for this code again | **prepared**, the person confirms |
| `kiln concept forget` | forgets the talk about … | **prepared**, the person confirms |
| `kiln brief draft` | a model drafts the product brief | **prepared**, the person confirms |
| `kiln brief show` | the product brief | reads |
| `kiln brief approve` | approves the product brief | **prepared**, the person confirms |
| `kiln constitution draft` | a model drafts the constitution | **prepared**, the person confirms |
| `kiln constitution approve` | approves the constitution | **prepared**, the person confirms |
| `kiln charter draft` | a model drafts the experience charter | **prepared**, the person confirms |
| `kiln charter approve` | approves the experience charter | **prepared**, the person confirms |
| `kiln design-system draft` | a model drafts the design system | **prepared**, the person confirms |
| `kiln design-system approve` | approves the design system | **prepared**, the person confirms |
| `kiln decision propose` | a model proposes which choices are open | **prepared**, the person confirms |
| `kiln decision approve-list` | approves the list of open choices | **prepared**, the person confirms |
| `kiln decision list` | open choices and decisions | reads |
| `kiln decision show` | one choice or decision, with its reasons | reads |
| `kiln decision decide` | decides …: --option | **prepared**, the person confirms |

## How each is written

```text
kiln brief draft --store <dir> --config-dir <dir> --factory-id <id> --model <id> --workspace <dir> [--from <notes-file>] [--vault-path <dir>]
kiln brief approve --file <path> --interface true|false --store <dir> --vault-path <dir> --config-dir <dir> --by <person> [--json]
kiln brief show --store <dir> [--vault-path <dir>] [--json]
kiln concept setup --store <dir> [--model <id> | --local] [--research off|named|search] [--this-factory-only] [--yes]    what may leave this machine
kiln concept as-is --store <dir> | --from-space <space> [--area <name>] [--measured-only] [--yes]    what the code is today, as a draft (the factory must run, unless --measured-only)
kiln concept correct <name> <idea> --with <text> --store <dir>    your words in place of one sentence; it is not offered again
kiln concept start <name> --store <dir> [--from <file> | --note <id> | --concept <name>] [--with-brief] [--departs-from <as-is page>] [--experience]    vision, brief, prd, map, vocabulary, decisions, or a name of your own
kiln concept talk <name> --store <dir>    a conversation (the factory must run)
kiln concept say <name> "text" --store <dir>    one message (the factory must run)
kiln concept show <name> --store <dir> [--approved | --version <n>]
kiln concept edit <name> --store <dir>    where your draft is: open it in any editor
kiln concept accept <name> (<suggestion>... | --all) --store <dir>
kiln concept drop <name> (<suggestion>... | --draft) --store <dir>
kiln concept write-up <name> --store <dir> [--section <heading>]    your ideas as finished text, to accept or not
kiln concept research <name> "question" --store <dir> [--web <address>]... [--path <pattern>]...    shows a plan (the factory must run)
kiln concept take <name> <research> [<finding>...] --store <dir> [--section <heading>]    shows its findings, or brings some in
kiln concept opinion <name> --store <dir> [--model <id>] [--yes] | --last | --take <n>    what another model says of your draft: shown first which and where, then asked (the factory must run)
kiln concept check <name> --store <dir>
kiln concept diff <name> --store <dir> [--with <version>] [--confirm]
kiln concept share <name> --store <dir>    puts the draft in the shared set, as a draft
kiln concept approve <name> --digest <digest> --store <dir> [--interface true|false]
kiln concept owner <name> --to <person> --store <dir>
kiln concept import <file> --as <name> --store <dir>    a PRD or concept you already have, as a draft
kiln concept coverage --store <dir>    which requirements have a roadmap row, and how settled the concepts behind the rows are
kiln concept defer <requirement> (--reason <text> | --undo) --store <dir>
kiln concept pinned <feature> --store <dir>    which versions a feature is built from, and which are newer
kiln concept adopt <feature> [<concept>...] --reason <text> --store <dir>    the feature takes newer versions, from its next step on
kiln concept differences [<difference>] [--all] --store <dir>    where merged code and the concept say different things
kiln concept resolve <difference> revise | propose | accept [--reason <text>] [--concept <name>] --store <dir>    you decide; KILN changes neither
kiln concept compare <feature> --store <dir>    compares a merged feature again (the factory must run)
kiln concept team share <name>... | --all [--yes] | use | leave | list | agree <proposal> [--digest <digest>] | owner <name> --to <member> --store <dir>    one set for a team (kiln team init | join)
kiln concept links [<name>] [--all] [--approve <n> [--digest <digest>] | --turn-down <n> | --bring-back <n>] --store <dir>    lines that would lead from a concept to a research
kiln concept decline --store <dir>    do not offer a concept set for this codebase again
kiln concept list | map [<name>] --store <dir>
kiln concept forget <name> --store <dir> [--yes]    deletes the conversation
kiln decision propose --store <dir> --config-dir <dir> --factory-id <id> --model <id> --workspace <dir> --vault-path <dir>
kiln decision approve-list --file <path> --store <dir> --by <person>
kiln decision list [--open | --decided] --store <dir> [--json]
kiln decision decide <choiceId> --option <text> --consequences <text> --store <dir> --vault-path <dir> --by <person>
    [--evidence note:<text> | link:<url> | bench:<ref>]... [--binds-constitution --constitution-file <path> --worktree <dir> --config-dir <dir>]
kiln decision show <choiceId|decisionId> --store <dir> [--json]
kiln brief draft|approve|show  ·  kiln constitution|charter|design-system draft|approve|amend  ·  kiln decision propose|approve-list|list|decide|show  ·  kiln skeleton init|verify  (a new product — run any with no arguments for its own usage)
```

For all of a group:

```text
all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]; a factory that does not run: [--factory <name>] [--vault-path <dir>]; a draft in an explore space: --from-space <space> [--home <folder>] in place of --store
```
