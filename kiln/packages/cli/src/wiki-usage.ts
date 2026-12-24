export const WIKI_USAGE = `usage: kiln wiki search <words> [--vault factory|workshop|team] [--json] [--store <dir>] [--vault-path <dir>] [--config-dir <dir>] [--host-dir <dir>]
       kiln wiki ingest --store <dir> --source <path> --by <actor> [--focus <text>] [--vault factory|workshop]
       kiln wiki query --store <dir> --question <text> --by <actor> [--feature <id>] [--file-as <page-slug>] [--vault factory|workshop]
       kiln wiki lint --store <dir> --by <actor> [--vault factory|workshop]
       kiln wiki findings --store <dir>
       kiln wiki findings --resolve <id> --store <dir> --by <actor>
       kiln wiki revert --ingest <unit-id> --store <dir> --by <actor> [--vault factory|workshop]
       kiln wiki propose --learning <id> --store <dir> --by <actor>
       kiln wiki maturity <page> --to validated --checked-against <code:…|measurement:…|source:…> --store <dir> --by <actor> [--vault factory|workshop]
       kiln wiki maturity <page> --to exploratory --store <dir> --by <actor> [--vault factory|workshop]`;
