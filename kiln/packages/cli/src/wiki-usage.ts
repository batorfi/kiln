export const WIKI_USAGE = `usage: kiln wiki search <words> [--vault factory|workshop|team] [--json] [--store <dir>] [--vault-path <dir>] [--config-dir <dir>] [--host-dir <dir>]
       kiln wiki ingest --store <dir> --source <path> --by <actor> [--focus <text>] [--vault factory|workshop]
       kiln wiki query <question> --store <dir> [--vault factory|workshop|team] [--feature <id>] [--file-as <page>] [--yes]    asks the keeper's model; only you see the answer
       kiln wiki questions [<question>] [--store <dir>]    yours, with their answers
       kiln wiki file <question> --as <page> --store <dir> [--vault factory|workshop] [--feature <id>] [--yes]    makes the answer a page
       kiln wiki stop <question> --store <dir>
       kiln wiki forget <question>
         these five: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]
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
The same can be done in the browser, on the Knowledge screen of kiln owner.`;
