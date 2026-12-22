# Contract: bench commands, ports and tools

## Commands

All take `--by <person>` (default: the workshop owner) and `--json`. Exit codes: 0 done, 1 refused or failed, 2 wrong usage.

```text
kiln note "text"                                        # the one-command capture (SC-008)
kiln note add (--file <path> | --code <file>:<a>-<b> | --web <address> [--factory <name>] | --voice <path> | --item <kind>:<id>)
kiln note add                                           # reads piped input
kiln note list | show <id> | clear <id>                 # clear: accept a flagged secret
kiln note promote <id>... --to workshop|factory|team    # drafts takeaways to a file
kiln note promote --confirm <promotion> | --cancel <promotion>
kiln note suggestions [--accept <id> | --dismiss <id>]
kiln note ask "question" --store <dir>
kiln note settings [--folder <path>] [--suggestions on|off] [--remote-keeper on|off] [--transcriber <command>]

kiln research "question" --store <dir> [--note <id>]... [--web <address>]... [--path <glob>]...
kiln research plan <id> [--no-web] [--path <glob>] ...  # edit; prints the new plan
kiln research confirm <id> | cancel <id> | status [<id>] | show <id>
kiln research follow-up <id> "question"

kiln wiki maturity <page> --to validated --checked-against <code:|measurement:|source:>...
```

`confirm` takes the digest of the plan last shown. If the plan changed since, it is refused and shown again.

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
sources?: SourceAccess      // the only route to data for the bench tools
noFallback?: boolean        // never retry on another model
onUsage?: (u: { ms: number; usd: number; tokens: {…} }) => void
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
| `bench` | `bench` | start, cancel and status over the channel, by session identifier |
| `labels` | `knowledge` | labels of cited pages in briefs |
| `isExcluded` | `scan` | `.gitignore` and `.kilnignore` |
| `publishTeamPage` | `team` | promotion to team knowledge |
| `recordWorkshopEvent` | `server` | capture and request events, and `model.request-settled` for bench work |
