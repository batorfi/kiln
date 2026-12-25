# Contract: the Feed, part 2

● needs the factory running.

## Terminal

```text
kiln feed capture --text "…" | --file <path> | --code <file>:<first>-<last> | < input
kiln feed capture --code <file>:<line> --selected "…"      from an editor that knows only the line of the cursor
kiln feed list [--waiting|--unsorted|--dealt-with]
kiln feed item --id <item>                          the original, the draft, the trail, and what can be chosen
kiln feed sort --id <item>                          again, or for the first time; the running factory does it
kiln feed route --id <item> --destination <place> [--target <gate|step>] [--feature <feature>]
kiln feed route --id <item> --destination note
kiln feed route --id <item> --destination candidate [--name "…"] [--sentence "…"] [--assumes "…"]… [--yes]   ●
kiln feed unroute --routing <choice>
kiln feed clear --id <item>                         you looked, and it holds no secret
kiln feed share --id <item> [--store <dir>] [--yes]
kiln feed settings [--sorting local|elsewhere|off] [--folder <path> [--yes] | --folder off]
```

Places: `roadmap-input`, `gate-evidence` ●, `knowledge-page` ●, `step-question` ●, `suggestion`, `note`, `candidate` ●, `not-now`.

- The person's name comes from KILN's settings, as on the bench. `--by` is still accepted, and refused when it names somebody else.
- What others will read is printed first and has to be confirmed: `candidate`, `gate-evidence`, `step-question` and `share`. `--yes` answers that and is needed without a terminal. The same holds for `--folder`.
- `--json` prints what r53 printed, with the new fields. Without it, the output is made for reading.

Exit codes as in r53: 0 done; 1 refused or not found; 2 wrong use; 3 the factory does not answer.

## Browser

All need the session's secret. The person comes from the session, never from the request.

| Address | Does |
|---|---|
| `GET /feed` | the list, its counts, the state of sorting and folder |
| `GET /feed?only=count` | how many wait, for the number in the rail |
| `GET /feed/item?id=` | one item with its text, draft, trail and possible places |
| `GET /feed/original?id=` | the file: a picture of a known type, or a download |
| `POST /feed/capture` | text, with the page it was fed from |
| `POST /feed/upload` | one file, up to 25 MB |
| `POST /feed/act` | one act by name, with the same rules as in the terminal |

An act that others will read is made in two calls: the first returns exactly what they will read with a digest, the second carries that digest. If it changed in between, KILN shows it again.

Answers: 200 done, 400 wrong form, 403 without the secret, 404 no such item, 409 somebody was faster or it changed, 422 refused with a reason, 503 the factory does not answer.

## What the sorter may answer

```json
{ "gist": "one sentence", "findings": ["up to three"], "destinations": [{ "destination": "candidate", "target": null, "wording": "one sentence", "name": "…", "sentence": "…" }] }
```

`name` and `sentence` only for `candidate`. The whole draft is dropped when a place is not on the list, stands there twice, or names a gate or step that is not there. Lengths are limited, and control characters are refused.

## Settings that others see

Under *Changes*: "Watched folder of the Feed: turned on" and "Sorting of the Feed: a model elsewhere may sort", each with person and time.
