# All commands of /kiln:health

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln health` | what is wrong in the workshop | reads |
| `kiln health bundle` | writes what helps to find a mistake in this workshop into a file | **prepared**, the person confirms |
| `kiln health ack` | you know about …. It stays on the list, and quiet | **prepared**, the person confirms |
| `kiln health snooze` | … is quiet for --for | **prepared**, the person confirms |
| `kiln insights` | what the record says in numbers | reads |
| `kiln record show` | the record of a feature | reads |
| `kiln record at` | a factory as it was at a moment | reads |
| `kiln record why` | what led to an entry of the record | reads |
| `kiln record status` | how long the record is and whether it is whole | reads |
| `kiln record verify` | whether nobody changed the record | reads |
| `kiln record archive-show` | an older part of the record | reads |
| `kiln record rebuild-log` | writes the log of the record anew | **prepared**, the person confirms |
| `kiln trace export` | whether traces are sent to a program on this machine | reads |
| `kiln trace export --to` | changes whether traces of a factory are sent to a program on this machine | **prepared**, the person confirms |
| `kiln trace export --off` | changes whether traces of a factory are sent to a program on this machine | **prepared**, the person confirms |
| `kiln trace export --again` | changes whether traces of a factory are sent to a program on this machine | **prepared**, the person confirms |
| `kiln trace export --yes` | changes whether traces of a factory are sent to a program on this machine | **prepared**, the person confirms |
| `kiln trace keep` | how long KILN keeps which step used which tool | reads |
| `kiln trace keep --days` | KILN keeps for --days days which step used which tool | **prepared**, the person confirms |
| `kiln check` | whether KILN itself is in order | reads |
| `kiln check config` | whether the settings are in order | reads |
| `kiln check config --apply` | the changed settings and agent files count from now on | **prepared**, the person confirms |
| `kiln check model` | tries the model … | **prepared**, the person confirms |

## How each is written

```text
kiln check model <id> --store <dir> [--by <actor>] [--config-dir <dir>]  (a real round trip, commits model.checked)
kiln check config --apply --store <dir> [--by <actor>] [--config-dir <dir>]  (commits config.changed/agent.version-changed for every file changed since the record's last word on it)
kiln record show|status|verify --store <dir> [--run <feature>] [--from <n>] [--to <n>]
kiln record rebuild-log --store <dir> --run <feature> [--out <file>]
kiln record archive-show --store <dir> --archive <name|path> [--verify yes] [--kind header|doc|task|event|text]
kiln health [--host-dir <path>] [--json]
kiln health ack <signal-id> [--host-dir <path>] [--by <actor>]
kiln health snooze <signal-id> --for <duration> [--host-dir <path>] [--by <actor>]
kiln health bundle [--out <path>] [--host-dir <path>] [--config-dir <path>]
kiln insights [gates|time|models|judges] [--in <factory>|--store <dir>] [--days 30|90|365|0] [--cases <name>] [--host-dir <dir>] [--config-dir <dir>]    what the record says in numbers
    --cases lists what is behind a number, as --cases "Code review". --days 0 counts everything. KILN changes nothing because of a number
kiln check […]… [--json]
kiln check config --dir <path> [--json]  (check a kiln.config/-shaped tree other than the repository root's)
kiln record at <entry|"18 Dec 03:12"> [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]    a factory as it was. With a time and neither --in nor --store: every factory of the workshop
kiln record why <entry> [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>]    what led to an entry
kiln trace export [--to 127.0.0.1:<port>] [--off] [--again] [--yes] [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>] [--json]    sends the traces of a factory to a program on this machine: shown first, then asked. Without an option: how it stands
kiln trace keep [--days <number>] [--yes] [--in <factory>|--store <dir>] [--host-dir <dir>] [--config-dir <dir>] [--json]    how long KILN keeps when each step used which tool
```
