# Contracts: KILN in Zed, part 1

## Browser

| Path | Does |
|---|---|
| `POST /place/open` `{seal, anyway?}` | opens, or says what is different |
| `GET /place/lines?seal=` | the cited lines with some around them; those there now, if the cited ones were not kept |
| `GET /place/editor` | whether there is a Zed on this machine |
| `POST /place/copy` `{seal, folder}` | names the person's own copy of that repository, when KILN cannot know it |
| `GET /agents`, `GET /agents/one?name=` | clients, refused ones, what one was given |
| `POST /agents/act` | `allow`, `change`, `end`, and `leave` for one that asked and that nobody allowed; the first two show first and ask again |
| `GET /editor`, `POST /editor/act` | the texts to copy, whether Zed is there; `copy`: name a folder |
| `POST /knowledge/act` `for-zed` | prepare a knowledge base, after a second yes |

## Terminal

`kiln here needs | status | gate | ask <file:line> | known <file>` `[--factory <name>]` · `kiln agent list | show | allow | change | end | leave` · `kiln editor open <file[:line[-last]]> [--in <folder>] [--as-of <commit>] [--anyway] | text | copy` · `kiln wiki for-zed` · `kiln mcp --client <name>`

`mcp` has no place in the browser: it is for programs.

## Tools for agents

All only read. Each takes `about`, which may be left out if the client may ask about one thing only. Each result has text and the same as data, with `heldBack: true` where something was left out.

| Tool | Takes | Gives |
|---|---|---|
| `kiln_who_builds` | `paths` | claims of the team and own features on them; how old that knowledge is; `nobody` or `not known` |
| `kiln_search` | `words` | pages, with labels and places |
| `kiln_module` | `file` | its module, what uses it, its page |
| `kiln_calls` | `from` (file and line) | the calls that KILN found by itself, and where it stopped |
| `kiln_territory` | – | where the factory may write |
| `kiln_status` | – | feature, gate, what waits |
| `kiln_ask` | `question` | statements with place, commit and *measured*, *inferred* or *not confirmed* |

Unknown tool: error `-32602`. Refused, or wrong fields: a result with `isError` and one sentence, so that the model of the agent can read what was wrong.
