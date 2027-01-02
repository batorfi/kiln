# All commands of /kiln:team

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln roster show` | who may do what | reads |
| `kiln roster grant` | … gets the role --role | **prepared**, the person confirms |
| `kiln roster revoke` | … loses the role --role | **prepared**, the person confirms |
| `kiln team shared` | what colleagues shared | reads |
| `kiln team research` | tells the team what you look into: … | **prepared**, the person confirms |
| `kiln team research list` | what colleagues look into | reads |
| `kiln team claim` | …s a claim: … | **prepared**, the person confirms |
| `kiln team claim list` | who has claimed which work | reads |
| `kiln team request` | …s a request to a colleague | **prepared**, the person confirms |
| `kiln team request list` | what colleagues ask of each other | reads |
| `kiln team knowledge` | publishes the page --page to the team | **prepared**, the person confirms |
| `kiln team knowledge check` | whether the pages of the team are in order | reads |
| `kiln team roadmap` | signs or proposes a change to the roadmap of the team | **prepared**, the person confirms |
| `kiln team roadmap show` | what a vote on the team's roadmap would sign | reads |
| `kiln team rules` | signs or proposes a change to the rules of the team | **prepared**, the person confirms |
| `kiln team share` | shares … with the team, signed by you | **prepared**, the person confirms |
| `kiln team publish` | sends to the team what you have signed | **prepared**, the person confirms |
| `kiln team subscribe` | fetches what is new from the team | **prepared**, the person confirms |
| `kiln team init` | founds a team space | **prepared**, the person confirms |
| `kiln team join` | joins the team space … | **prepared**, the person confirms |
| `kiln team trust` | says that the team space is the right one | **prepared**, the person confirms |
| `kiln team members` | changes who belongs to the team: … … | **prepared**, the person confirms |
| `kiln team adopt` | takes … from the team's roadmap into the factory | **prepared**, the person confirms |
| `kiln team hand-over` | hands the gate … to --to | **prepared**, the person confirms |

## How each is written

```text
kiln team research say "<words>" [--yes]    tells the team what you look into. It keeps nobody from anything
kiln team research end <id> | list
kiln team share <note, research or spike> [--yes]    its text goes to the team, signed by you
kiln team shared [<id>] [--look]    what members shared; --look: fetch first
kiln concept team share <name>... | --all [--yes] | use | leave | list | agree <proposal> [--digest <digest>] | owner <name> --to <member> --store <dir>    one set for a team (kiln team init | join)
kiln roster show [--config-dir <dir>]
kiln roster grant <person> --role <role> --by <actor> [--config-dir <dir>] [--host-dir <dir>]
kiln roster revoke <person> --role <role> --by <actor> [--config-dir <dir>] [--host-dir <dir>]
kiln team init --member <id> [--remote <address>] [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
kiln team join <remote> --member <id> [--path <dir>] --by <actor> [--host-dir <dir>] [--config-dir <dir>]
kiln team trust [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team trust confirm <code> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team trust restore --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team subscribe --by <actor> [--keep mine|theirs] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team publish --by <actor> [--message <msg>] [--keep mine|theirs] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team members admit <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team members revoke <memberId> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team roadmap propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
kiln team roadmap show <proposalId> [--path <dir>]    what a vote would sign; signs nothing
kiln team roadmap vote <proposalId> --by <actor> [--path <dir>] [--config-dir <dir>]
kiln team rules propose --file <path> --by <actor> [--path <dir>] [--config-dir <dir>]
kiln team rules vote <proposalId> --by <actor> [--path <dir>] [--config-dir <dir>]
kiln team adopt <team-roadmap-item-id> --store <factory-store> --by <actor> [--path <dir>] [--config-dir <dir>]
kiln team hand-over <gateId> --to <person> --by <actor> --store <factory-store> [--key <key>]
kiln team claim make <team-roadmap-item-id> --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team claim refine <claimId> --paths <comma-separated-globs> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team claim release <claimId> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team claim list --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team request send --kind <opinion|required-review|delegated-decider|hand-over> --to <memberId> --feature <id> [--gate <gateId>] [--scope gate|feature] [--expires <ISO>] --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team request respond <requestId> --decision <text> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team request revoke <requestId> --by <actor> [--path <dir>] [--host-dir <dir>]
kiln team request list --by <actor> [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team knowledge publish --feature <id> --page <pageName> --by <actor> [--vault-path <dir>] [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team knowledge check [--path <dir>] [--host-dir <dir>] [--config-dir <dir>]
kiln team research say|end|list, kiln team share <note, research or spike>, kiln team shared [<id>]    from your bench (kiln team share --help)
```

For all of a group:

```text
all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]
all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]; a factory that does not run: [--factory <name>] [--vault-path <dir>]; a draft in an explore space: --from-space <space> [--home <folder>] in place of --store
```
