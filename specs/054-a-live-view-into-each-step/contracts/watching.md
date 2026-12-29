# Contract: watching a step

## In the browser

| Address | Does |
|---|---|
| `GET /f/<factory>/api/record/step?unit=&name=&after=` | The step, its tries, what is used of its limits, its words with their states, and the lines after `after`. `name`: the feature. Also when the factory does not run |
| `POST /f/<factory>/api/gate/act` with `act: "steer"` | As before |
| `POST /f/<factory>/api/gate/act` with `act: "stop-step"`, `unit`, `confirmed` | Asks once with what is kept and what may still be paid, then stops it |
| `POST /api/policy/act` with `act: "courses-kept"`, `factory`, `days`, `confirmed` | How long the text is kept. Fewer days are asked twice |

The page is `/f/<factory>/step#/<step>/<feature>`. It looks every second while the step works.

A step that is not there is 404. A text of a judge that has not decided is never in an answer, only `held: true`.

## In the terminal

```text
kiln watch [--in <factory>] [--step <n>] [--lines read|changed|ran] [--all] [--once] [--json]
kiln watch say "<words>" [--in <factory>] [--step <n>]
kiln watch stop [--in <factory>] [--step <n>] [--yes]
kiln watch keep [<days>] [--in <factory>] [--yes]
```

Without a terminal, or with `--once`, `kiln watch` prints what is there and ends. Ctrl-C ends the watching and not the step.

For Claude Code, `watch` and `watch keep` without days read. The rest is prepared for the person.
