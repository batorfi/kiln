# All commands of /kiln:knowledge

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln wiki search` | looks for words in a knowledge base | reads |
| `kiln wiki read` | a page, with what it is related to | reads |
| `kiln wiki questions` | your questions, with their answers | reads |
| `kiln wiki links` | links between pages that KILN suggests | reads |
| `kiln wiki links accept` | accepts the links … | **prepared**, the person confirms |
| `kiln wiki links turn-down` | turns down the links … | **prepared**, the person confirms |
| `kiln wiki links bring-back` | brings back the links … | **prepared**, the person confirms |
| `kiln wiki links remove` | removes the links … | **prepared**, the person confirms |
| `kiln wiki links undo` | takes back what was decided on link … | **prepared**, the person confirms |
| `kiln wiki links look` | KILN reads the knowledge base and looks for new links | **prepared**, the person confirms |
| `kiln wiki links stop` | ends the search for links | **prepared**, the person confirms |
| `kiln wiki links go-on` | the search for links goes on | **prepared**, the person confirms |
| `kiln wiki links leave` | gives up the search for links | **prepared**, the person confirms |
| `kiln wiki findings` | what is wrong in a knowledge base | reads |
| `kiln wiki findings --resolve` | settles the finding --resolve | **prepared**, the person confirms |
| `kiln wiki findings --link` | sets the link --link right | **prepared**, the person confirms |
| `kiln wiki findings --unlink` | takes back the change to the link --unlink | **prepared**, the person confirms |
| `kiln wiki for-zed` | the file that KILN would add so that Zed follows links | reads |
| `kiln wiki for-zed --yes` | adds the file so that Zed follows links | writes the person's own |
| `kiln wiki ingest` | the keeper makes pages from --source | **prepared**, the person confirms |
| `kiln wiki query` | asks the knowledge base: … | **prepared**, the person confirms |
| `kiln wiki file` | makes the answer … a page of the knowledge base | **prepared**, the person confirms |
| `kiln wiki stop` | ends the question … | **prepared**, the person confirms |
| `kiln wiki forget` | forgets the question … | **prepared**, the person confirms |
| `kiln wiki lint` | KILN looks through the whole knowledge base for mistakes | **prepared**, the person confirms |
| `kiln wiki revert` | takes back what was added with --ingest | **prepared**, the person confirms |
| `kiln wiki propose` | proposes the learning --learning for the knowledge base of the workshop | **prepared**, the person confirms |
| `kiln wiki maturity` | says how far the page … can be trusted: --to | **prepared**, the person confirms |
| `kiln note` | writes a note into your notebook | writes the person's own |
| `kiln note add` | writes a note into your notebook | writes the person's own |
| `kiln note add --web` | fetches --web for your notebook | **prepared**, the person confirms |
| `kiln note list` | your notes | reads |
| `kiln note show` | one note | reads |
| `kiln note link` | puts … beside a feature or an idea | writes the person's own |
| `kiln note clear` | says that the note … holds no secret | **prepared**, the person confirms |
| `kiln note promote` | makes the note … knowledge of the --to | **prepared**, the person confirms |
| `kiln note promote --show` | what a note would become | reads |
| `kiln note suggestions` | what KILN noticed about your notes | reads |
| `kiln note suggestions --accept` | follows the suggestion --accept | writes the person's own |
| `kiln note suggestions --dismiss` | puts the suggestion --dismiss aside | writes the person's own |
| `kiln note ask` | asks your notebook: … | **prepared**, the person confirms |
| `kiln note settings` | the settings of your notebook | reads |
| `kiln note settings --folder` | changes a setting of your notebook: folder --folder | **prepared**, the person confirms |
| `kiln note settings --remote-keeper` | changes a setting of your notebook: remote-keeper --remote-keeper | **prepared**, the person confirms |
| `kiln note settings --suggestions` | changes a setting of your notebook: suggestions --suggestions | **prepared**, the person confirms |
| `kiln note settings --transcriber` | changes a setting of your notebook: transcriber --transcriber | **prepared**, the person confirms |
| `kiln note settings --focus` | changes a setting of your notebook: focus --focus | **prepared**, the person confirms |
| `kiln feed capture` | puts something into the Feed | writes the person's own |
| `kiln feed list` | what is in the Feed | reads |
| `kiln feed item` | one thing of the Feed, and where it could go | reads |
| `kiln feed sort` | KILN sorts --id again | **prepared**, the person confirms |
| `kiln feed route` | sends --id to --destination | **prepared**, the person confirms |
| `kiln feed unroute` | takes back where --routing was sent | **prepared**, the person confirms |
| `kiln feed share` | shares --id with the team | **prepared**, the person confirms |
| `kiln feed clear` | says that --id holds no secret | **prepared**, the person confirms |
| `kiln feed settings` | the settings of the Feed | reads |
| `kiln feed settings --sorting` | the Feed is sorted: --sorting | **prepared**, the person confirms |
| `kiln feed settings --folder` | KILN takes in every new file of the folder --folder | **prepared**, the person confirms |

## How each is written

```text
kiln feed capture --text "…" | --file <path> | < input
kiln feed capture --code <file>:<first>-<last>    lines of a file, with their commit. From an editor: --code <file>:<line> --selected "…"
kiln feed list [--waiting | --unsorted | --dealt-with]
kiln feed item --id <item>    the original, the draft, where it went, and what can be chosen
kiln feed sort --id <item>    again, or now; the running factory does it
kiln feed route --id <item> --destination <place> [--target <gate or step>] [--feature <feature>] [--yes]
kiln feed route --id <item> --destination candidate [--name "…"] [--sentence "…"] [--assumes "…"]... --store <dir> [--yes]
    what you leave out is taken from KILN's draft
kiln feed unroute --routing <choice>
kiln feed share --id <item> [--store <dir>] [--yes]    its text goes to the team, signed by you. --store: of a factory whose restricted pages are looked at
kiln feed clear --id <item>    you looked, and it holds no secret
kiln feed settings [--sorting local|elsewhere|off] [--folder <path> [--yes] | --folder off]
    every new file in this folder is fed; KILN only reads there
kiln note "text"
kiln note add (--text <text> | --file <path> | --code <file>:<first>-<last> | --voice <path> | --web <address> [--factory <name>] | --item <page|brief|finding|verdict|feed>:<id> [--store <dir>])
kiln note add    keeps what is piped in
kiln note list | show <note> | clear <note>    clear: a flagged text is not a secret
kiln note promote <note>... --to <workshop|factory|team> --store <dir>
kiln note promote (--show | --confirm | --cancel) <promotion> [--store <dir>]
kiln note suggestions [--accept <id> | --dismiss <id>]
kiln note ask "question" --store <dir>
kiln note link <note, research or spike> --candidate <candidate> --store <dir>    its time and cost count there, without your name
kiln note link <note, research or spike> --gate <feature>:<gate> [--off] --store <dir>    once it is knowledge, the brief of that gate shows it
kiln note settings [--folder <path>] [--remote-keeper on|off] [--suggestions on|off] [--transcriber <command>]
kiln note settings --focus on|off [--store <dir>]    on: only judged gates and policy stops reach you. off: says what was held back
kiln wiki search <words> [--vault factory|workshop|team] [--json] [--store <dir>] [--vault-path <dir>] [--config-dir <dir>] [--host-dir <dir>]
kiln wiki ingest --store <dir> --source <path> --by <actor> [--focus <text>] [--vault factory|workshop]
kiln wiki query <question> --store <dir> [--vault factory|workshop|team] [--feature <id>] [--file-as <page>] [--yes]    asks the keeper's model; only you see the answer
kiln wiki questions [<question>] [--store <dir>]    yours, with their answers
kiln wiki file <question> --as <page> --store <dir> [--vault factory|workshop] [--feature <id>] [--yes]    makes the answer a page
kiln wiki stop <question> --store <dir>
kiln wiki forget <question>
kiln wiki lint --store <dir> --by <actor> [--vault factory|workshop]
kiln wiki findings --store <dir>
kiln wiki findings --resolve <id> --store <dir> --by <actor>
kiln wiki findings --links --store <dir>    the links to look at, with what would change
kiln wiki findings --link <id>|all [--to <page>] [--remove] --store <dir> --by <actor>    sets a link right: as shown, to a page you name, or without the link
kiln wiki findings --unlink <id> --store <dir> --by <actor>    takes that back
kiln wiki read <page> [--vault factory|workshop|team] [--store <dir>]    the page, with what it is related to
kiln wiki links --store <dir> [--kind <kind>] [--json]    the links by meaning that KILN suggests, one after the other: accept, turn down, later
kiln wiki links accept|turn-down|bring-back|remove <number…> --store <dir>
kiln wiki links undo <number> --store <dir>    takes the last decision on it back, with all that was decided in the same step
kiln wiki links look [--yes] [--most <dollars>] [--all] --store <dir>    reads the knowledge base and looks for new links: says the size, the model and the cost, then asks
kiln wiki links stop | go-on [--most <dollars>] | leave --store <dir>    all of these also take --vault factory|workshop and --by <actor>
kiln wiki revert --ingest <unit-id> --store <dir> --by <actor> [--vault factory|workshop]
kiln wiki propose --learning <id> --store <dir> --by <actor>
kiln wiki for-zed [--vault factory|workshop|team] [--store <dir>] [--by <person>] [--yes]    shows the one file that KILN adds so that Zed follows links; adds it with --yes
kiln wiki maturity <page> --to validated --checked-against <code:…|measurement:…|source:…> --store <dir> --by <actor> [--vault factory|workshop]
kiln wiki maturity <page> --to exploratory --store <dir> --by <actor> [--vault factory|workshop]
```

For all of a group:

```text
places: …
…: with --store <dir> of the running factory
all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]
these five: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]
The same can be done in the browser, on the Knowledge screen of kiln owner.
```
