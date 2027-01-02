# All commands of /kiln:setup

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln doctor` | what this machine can do | reads |
| `kiln init` | sets KILN up | in a terminal of the person |
| `kiln demo` | opens a finished feature of an invented shop, to read | in a terminal of the person |
| `kiln owner` | starts one factory, and runs until it is ended | in a terminal of the person |
| `kiln workshop start` | starts the workshop with all its factories, and runs until it is ended | in a terminal of the person |
| `kiln update` | fetches the newest KILN from GitHub and changes to it | **prepared**, the person confirms |
| `kiln update --look` | whether there is a newer KILN, and what is new in it | reads |
| `kiln update --back` | goes back to the KILN of before | **prepared**, the person confirms |
| `kiln update --weekly` | KILN asks GitHub once a week for a newer version: --weekly | **prepared**, the person confirms |
| `kiln uninstall` | removes the program KILN. The settings, factories and knowledge stay | **prepared**, the person confirms |
| `kiln mcp` | answers another agent, by the permission of that agent | reads |
| `kiln workshop list` | the factories of this workshop | reads |
| `kiln workshop register` | takes the factory --name into the workshop | **prepared**, the person confirms |
| `kiln workshop retire` | takes the factory --factory-id out of the workshop. Its files stay | **prepared**, the person confirms |
| `kiln factory spec-kit` | what setup made and the main branch does not have yet | reads |
| `kiln factory spec-kit --to-main` | puts Spec Kit and the approved constitution on the main branch of this project, as one commit. Nothing is sent to a code host | **prepared**, the person confirms |
| `kiln factory set-profile` | the factory … works with the profile …: which models it may use, and where they run | **prepared**, the person confirms |
| `kiln flow list` | which gates a feature passes | reads |
| `kiln skeleton init` | writes the first feature of a new product | **prepared**, the person confirms |
| `kiln skeleton verify` | tries the first feature of a new product: commands run on this machine | **prepared**, the person confirms |
| `kiln agent list` | which other agents may ask KILN | reads |
| `kiln agent show` | what another agent may ask and what it got | reads |
| `kiln agent fits` | whether the plugin and KILN fit each other | reads |
| `kiln agent may-open` | whether Claude Code may open these files, or KILN holds one of them back | reads |
| `kiln agent allow` | … may ask about --about | **prepared**, the person confirms |
| `kiln agent change` | changes what … may ask about: --about | **prepared**, the person confirms |
| `kiln agent end` | … may not ask any more | **prepared**, the person confirms |
| `kiln agent leave` | does not show … any more, which nobody allowed | writes the person's own |
| `kiln editor text` | the tasks and keys for Zed | reads |
| `kiln editor copy` | where your copies of the projects are | reads |
| `kiln editor open` | opens … in Zed | writes the person's own |

## How each is written

```text
kiln mcp --client <name> [--host-dir <dir>] [--config-dir <dir>]    another agent starts this. What it may ask, a person says first: kiln agent allow
kiln agent list
kiln agent show <name>    what it may, what it was given, and the text for its settings
kiln agent allow <name> --about <factory or space>… --runs here|elsewhere [--yes]    shows first what it would be given; add --yes
kiln agent change <name> --about <factory or space>… --runs here|elsewhere [--yes]
kiln agent end <name>    it may not ask any more
kiln agent leave <name>    one that nobody allowed is not shown any more
kiln agent fits <number>    whether the plugin of Claude Code and KILN fit each other. 0 yes, 1 no
kiln agent may-open <file>…    for the guard of that plugin. 0 yes, 3 KILN holds one of them back
kiln factory set-profile <factory> local-only|hybrid|remote-first --store <dir> [--config-dir <dir>]    where its models may run
kiln demo [--file <package>] [--yes]    fetches one finished feature of an invented shop after a yes, and opens it to read
kiln demo --remove    removes it again
kiln doctor [--json] [--profile <local-only|remote-capable>]
kiln editor open <file[:line[-last]]> [--in <folder>] [--as-of <commit>] [--anyway]    opens it in Zed. With a commit, KILN first looks whether it still reads as it did there
kiln editor text    the tasks and keys for Zed, to copy
kiln editor copy [<factory or space> <folder>]    where your copies are, or where one of them is
kiln flow list [--flow <name>] [--store <dir>] [--host-dir <dir>] [--config-dir <dir>] [--json]    which gates a feature passes, flow by flow. With --flow: each gate of one, in full. With --store: counted in that record only
kiln owner --store <dir> [--config-dir <dir>] [--host-dir <dir>] [--factory-id <name>] [--vault-path <dir>]  (for a factory that kiln init made, --store is enough. For another, --vault-path says where its knowledge base is: without it, the one beside KILN itself)
kiln init [--no-browser] [--step <name>] [--config-dir <path>] [--host-dir <folder>] [--web-port <n>]    opens setup in the browser, and runs the workshop and its first factory until it is ended; --no-browser does setup here
kiln init --from-space <name> [--step first_factory] [--home <folder>] [--host-dir <folder>]    in the terminal; the factory starts with what an explore space has learned
kiln init --no-browser --step first_factory --repo-source-kind local-clone --repo-source-path <folder> --factory-name <name> [--speckit-add-approve true]    one more factory, for the project in that folder; with the last one Spec Kit is added to it
    steps: …
kiln brief draft|approve|show  ·  kiln constitution|charter|design-system draft|approve|amend  ·  kiln decision propose|approve-list|list|decide|show  ·  kiln skeleton init|verify  (a new product — run any with no arguments for its own usage)
kiln skeleton init --store <dir> --config-dir <dir> --by <person> [--out <walk-input.json>]
kiln skeleton verify --store <dir> --host-dir <dir> [--factory-id <id>] [--feature <name>] [--json]
kiln factory spec-kit [--in <factory>|--store <dir>]    what setup made and the main branch does not have yet
kiln factory spec-kit --to-main [--yes]    puts it there, as one commit. Nothing is sent to a code host
kiln uninstall [--yes]    removes the program. Your settings, factories and knowledge stay
kiln update [--to <version>] [--file <package>] [--yes]    the newest version from GitHub: what is new, a question, and then it is in use
kiln update --look    only says what there is
kiln update --back [--yes]    the version before
kiln update --weekly on|off    asks GitHub once a week whether there is a newer one. It never installs by itself. Off at first
kiln workshop start [--host-dir <path>] [--repo-root <path>] [--budget-bytes <n>] [--port <n>] [--config-dir <path>] [--web-port <n>]
    serves all factories of this workshop at one address, which stays the same. --port is the one of the model server
kiln workshop register --store <path> --name <name> [--host-dir <path>]
kiln workshop retire --factory-id <id> [--host-dir <path>]
kiln workshop list [--host-dir <path>]
```

For all of a group:

```text
all: [--host-dir <dir>] [--config-dir <dir>] [--json]
text and copy: [--host-dir <dir>] [--config-dir <dir>]
```
