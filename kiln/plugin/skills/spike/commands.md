# All commands of /kiln:spike

Made from KILN's own list. Not written by hand: `node cli/tests/tools/gen-skills.ts`.

| Command | What it does | Which kind |
|---|---|---|
| `kiln spike list` | the spikes | reads |
| `kiln spike show` | one spike, or one of its commands | reads |
| `kiln spike commands` | what was run in a spike | reads |
| `kiln spike report` | the report of a spike, every number looked up again | reads |
| `kiln spike branches` | branches that spikes left | reads |
| `kiln spike measure` | writes down a measurement: … | writes the person's own |
| `kiln spike start` | begins a spike: …. It gets a copy of the project | **prepared**, the person confirms |
| `kiln spike ask` | an agent works on: … | **prepared**, the person confirms |
| `kiln spike steer` | tells the agent of …: … | **prepared**, the person confirms |
| `kiln spike run` | runs a command in the copy of the spike … | **prepared**, the person confirms |
| `kiln spike allow` | allows the command …, after you have read it | in a terminal of the person |
| `kiln spike refuse` | refuses the command … | **prepared**, the person confirms |
| `kiln spike clear` | says that the output of … holds no secret | **prepared**, the person confirms |
| `kiln spike extend` | the spike … gets --minutes more minutes | **prepared**, the person confirms |
| `kiln spike pause` | pauses the spike … | **prepared**, the person confirms |
| `kiln spike resume` | the spike … goes on | **prepared**, the person confirms |
| `kiln spike stop` | stops the spike … | **prepared**, the person confirms |
| `kiln spike conclude` | ends the spike … with the answer --answer. The keeper drafts the report | **prepared**, the person confirms |
| `kiln spike abandon` | gives up the spike … | **prepared**, the person confirms |
| `kiln spike hand-on` | hands the spike … to --to | **prepared**, the person confirms |
| `kiln spike take` | goes on with the spike … of a colleague | **prepared**, the person confirms |
| `kiln spike take` without a name | the spikes that colleagues handed to you | reads |
| `kiln spike forget` | forgets the spike … | **prepared**, the person confirms |

## How each is written

```text
kiln spike start "<question>" --judged-by "<how the answer is recognised>" --store <dir> [--minutes 90] [--name <branch>] [--for <candidate>]
kiln spike list [--all] | show <spike or command> | commands <spike>
kiln spike ask <spike> "<task>" --store <dir> [--yes] [--wait]    an agent works on it
kiln spike steer <spike> "<text>"
kiln spike run <spike> [--times <n>] [--limit <minutes>] [--env <NAME>]... [--store <dir>] -- <command>
kiln spike allow <command> [--again]    --again: the same words, for the rest of this spike
kiln spike refuse <command> [--because "<text>"]
kiln spike measure <spike> "<name>" <value> [--unit <unit>] --from <command>    <value>: as it stands in the output, or time, or exit
kiln spike clear <command>    its output holds no secret
kiln spike extend <spike> --minutes <n> | pause <spike> | resume <spike> | stop <spike>
kiln spike conclude <spike> --answer yes|no|partly --store <dir>    the keeper drafts the report; --no-model: from the record alone, without --store
kiln spike report <spike>    with every figure looked up again
kiln spike abandon <spike> --because "<text>" [--yes]
kiln spike hand-on <spike> --to <member> [--outputs] [--yes]    pushes its branch to the team's repository; --outputs: what its runs printed goes along
    [--not-secret <finding>]...                     a line that was taken for a secret and is none
kiln spike take [<spike>] --store <dir> [--minutes 90]    goes on with one that was handed to you; without a name: which there are
kiln spike branches | forget <spike> [--yes]
```

For all of a group:

```text
all: [--by <person>] [--host-dir <dir>] [--config-dir <dir>] [--json]
```
