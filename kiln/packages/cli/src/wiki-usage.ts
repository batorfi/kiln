export const WIKI_USAGE = `usage: kiln wiki ingest --store <dir> --source <path> --by <actor> [--focus <text>]
       kiln wiki query --store <dir> --question <text> --by <actor> [--feature <id>] [--file-as <page-slug>]
       kiln wiki lint --store <dir> --by <actor>
       kiln wiki findings --store <dir>
       kiln wiki findings --resolve <id> --store <dir> --by <actor>
       kiln wiki revert --ingest <unit-id> --store <dir> --by <actor>`;
