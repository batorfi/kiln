# Contract: bench commands, ports and tools

## Commands

All take `--by <person>` (default: the workshop owner) and `--json`. Exit codes: 0 done, 1 refused or failed, 2 wrong usage.

```text
kiln note "text"                                        # the one-command capture (SC-008)
kiln note add (--text <text> | --file <path> | --code <file>:<a>-<b> | --web <address> [--factory <name>] | --voice <path> | --item <kind>:<id>)
kiln note add                                           # reads piped input
kiln note list | show <id> | clear <id>                 # clear: accept a flagged secret
kiln note promote <id>... --to workshop|factory|team    # drafts takeaways to a file
kiln note promote --confirm <promotion> | --cancel <promotion>
kiln note suggestions [--accept <id> | --dismiss <id>]
kiln note ask "question" --store <dir>
kiln note settings [--folder <path>] [--suggestions on|off] [--remote-keeper on|off] [--transcriber <command>]

kiln research "question" --store <dir> [--note <id>]... [--web <address>]... [--path <file, folder or pattern>]... [--no-web]
kiln research plan <id> --store <dir> [--no-web] [--path <pattern>] ...  # shows it; with options, changes it. What is not named again stays
kiln research confirm <id> --digest <digest> --store <dir> [--wait]
kiln research cancel <id> --store <dir> | status [<id>] [--store <dir>] | show <id>
kiln research follow-up <id> "question" --store <dir> [--note <id>]... [--path <pattern>]... [--wait]

kiln wiki maturity <page> --to validated --checked-against <code:|measurement:|source:>... --store <dir> --by <person> [--vault factory|workshop]
kiln wiki maturity <page> --to exploratory --store <dir> --by <person> [--vault factory|workshop]
```

`confirm` takes the digest (at least its first 8 characters) of the plan last shown. Without one, or if the plan or the model changed since, it starts nothing, shows the plan as it is now and exits 1. A follow-up that reads nothing more and sends nothing new starts at once; any other shows its plan. `--store` names the running factory. `status` with `--store` also says why a session waits.

### The plan, as shown

```text
Reads     code at abc1234: packages/lane/**; factory and workshop knowledge; 2 notes
Web       2 addresses you gave; up to 10 pages, links 1 deep, on example.org
Model     researcher on gemma4:12b (this machine)
Estimate  about 6 minutes (from 4 earlier runs) · no cost
Leaves    requests to example.org. Nothing else.
```

With no earlier runs the estimate reads *not known yet*. An invented figure is never shown.

## Lane

```ts
acquire(step, opts?: { …existing; background?: boolean }): Promise<Lease>
contended?(step: TaskId): boolean   // true when ordinary work is waiting
```

1. A background request is granted only when the ordinary queue is empty and the lane is not held.
2. Ordinary requests are served in exactly today's order.
3. After a restart, background requests queue behind ordinary ones.

## Turn input

```ts
brief?: string              // the task itself, when it may not be stored as an input reference
sources?: SourceReader      // { call(tool, args, signal) }: the only route to data for the bench tools
noFallback?: boolean        // never retry on another model
onUsage?: (u: TurnUsage) => void   // { requestedModel, servedModel, provider, locality, tokens, costUsd, ms }
```

## Tools

| Tool | Arguments | Refuses |
|---|---|---|
| `list-sources` | `scope, prefix?` | a scope outside the plan |
| `read-source` | `ref, page?` | unplanned or excluded paths, unattached notes, path escapes |
| `search-sources` | `query, scope` | a scope outside the plan |
| `read-web` | `url` or `query` | web not in the plan, private addresses, unapproved hosts, unknown links, page limit |

A refusal is returned to the model as an error and listed in the draft under *Could not read*.

## Ports injected by `cli`

| Port | From | Used for |
|---|---|---|
| `bench` | `bench` | start, cancel, status (with `waitingFor`) and about over the channel. `about` says which bench, configuration, repository and vaults the factory uses, so the command line and the factory cannot disagree |
| `promotion` on `wiki.ingest` | `bench` | the labels and identifier a confirmed promotion gives its page |
| `labels` | `knowledge` | labels of cited pages in briefs |
| `isExcluded` | `scan` | `.gitignore` and `.kilnignore` |
| `publishTeamPage` | `team` | promotion to team knowledge |
| `recordWorkshopEvent` | `server` | capture and request events, and `model.request-settled` for bench work |
