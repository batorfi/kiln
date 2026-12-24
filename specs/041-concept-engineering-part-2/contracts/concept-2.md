# Contract: what `kiln concept` and the front door gain

The conventions of r59's [contract](../../039-concept-engineering-part-1/contracts/concept.md) apply. ● needs the factory running, because it uses a model.

## Stage 1

```text
kiln concept pinned <feature>                             # its versions, newer ones, and what changed
kiln concept adopt <feature> [<concept>...] --reason <text>   # without names: every newer version
kiln concept as-is [--area <name>] [--yes]             ●  # shows what it will read and send; then drafts
kiln concept as-is --from-space <space> [--area <name>]   # the same in an explore space, in place of --store
kiln concept as-is --measured-only                        # no model
kiln concept correct <name> <idea> --with <text>
kiln concept start <name> --departs-from <as-is-name>
kiln concept start <name> --experience                    # an experience concept
kiln concept differences [<difference>] [--all]
kiln concept resolve <difference> revise | propose | accept [--reason <text>] [--concept <name>]
kiln concept compare <feature>                         ●  # again, by hand
kiln roadmap proposals
kiln roadmap proposal accept | decline <proposal>
```

- `accept` of a difference needs `--reason`. So does `adopt`.
- `check` also lists requirements, waiting rows, features in progress and merged features that the change touches.
- `roadmap shape` and `roadmap alternative` answer with `{"kind": "proposals", "proposals": […]}` when the planner answers in words, which a real one always does. A proposal is `add` or `edit` of one row. It cannot change a pinned row, or a row that is a feature already.
- Accepting an `edit` is refused when the row has changed since it was proposed.
- `list` shows *as it is* or *as it should be* for each page.
- `--from-space <space>` in place of `--store` works on a draft in a space: `as-is`, `show`, `edit`, `correct`, `accept`, `drop`, `check` and `list`. `share` and `approve` refuse there. `kiln init --from-space` moves the drafts to the new factory.
- With a model in the cloud, `as-is` sends nothing without `--yes`: it lists the files and the model, and ends with 1. A local model needs no yes.
- `as-is` for the whole product drafts `as-is-map` and `as-is-vocabulary`. With `--area` it drafts `as-is-<name>`: an area of the map, a module or a folder.
- A new name that begins with `as-is-` can only come from `as-is`.
- `show`, `list`, `pinned`, briefs and wiki answers name the ideas whose code has changed since it was read, or say that it cannot be told.
- `as-is` on a draft that is open refuses, and names it. After an approval it proposes changes only.

## The brief

`evidence.conceptContext`, apart from `yardstick`:

```json
{
  "note": "Background. The work is not measured against it.",
  "concepts": [{ "id": "offline-capture", "version": 2, "view": "to-be", "status": "approved", "labels": "…", "sentence": "…" }],
  "versions": [{ "id": "offline-capture", "version": 2 }],
  "requirements": [{ "id": "CAP-1", "priority": "Must", "text": "…" }],
  "missing": [],
  "adopted": [],
  "newer": [{ "id": "offline-capture", "from": 2, "to": 3, "requirements": ["CAP-1"], "changed": "2 ideas changed, 1 added" }],
  "pinned": true
}
```

`concepts` and `requirements` hold this gate's part only; `versions` holds all that the feature is built from. `status` is `approved`, or `superseded` once a newer version is approved. `pinned: false` means that the feature was admitted before versions were recorded, and that these are the ones in force now. Without a concept set the key is absent.

At the Roadmap gate, `evidence.concepts` gains `changed` and `marked: [{ "rowId": "…", "because": [{ "concept": "…", "version": 3, "requirements": ["CAP-1"] }] }]`.

`evidence.judgeVerdict` gains `findings: [{ "text": "…", "basis": ["concept"], "restsOnlyOnBackground": true }]`, or `basisNamed: false`.

## `submit-verdict`

Gains, optional:

```json
"findings": [{ "text": "…", "basis": ["specification" | "design" | "constitution" | "charter" | "design-system" | "concept" | "other"] }]
```

A malformed list is dropped and the brief says so. The verdict counts all the same.

## The comparison's reply

```json
{ "differences": [{ "idea": "offline-capture#i4", "source": 2, "code": "lines copied from the code", "why": "one sentence" }] }
```

| KILN does | Because |
|---|---|
| takes the concept's sentence from the page by its id | FR-031 |
| finds the quotation at the commit, or drops the difference and counts it | FR-031 |
| ignores any label, line number or resolution in the reply | FR-021, FR-032 |

## Stage 2: routes

All behind the front door's secret. Reads are GET. Writes are POST, need the secret in the header, and act as the bench's owner.

| Route | For |
|---|---|
| `/concepts`, `/concepts/page`, `/concepts/versions`, `/concepts/trace` | set, page (`shared=1`: a draft that somebody shared), versions, from idea to feature and back (`name` or `feature`) |
| `/concepts/prd`, `/concepts/differences`, `/concepts/check` | requirements and their coverage; where code and concept disagree; the checks and what an approval would change |
| `/concepts/draft`, `/concepts/session` | the draft and conversation, for their author |
| `/concepts/act` | one command of `kiln concept`, with its arguments and `read`: the digest of the draft it was made from |
| `/concepts/picture` (POST) | a picture drawn while its source is typed; nothing is kept |

`/concepts/act` answers 409 with both texts when `read` is no longer the draft. It takes named commands only and never a command line. Beside those of the terminal it has `text` (the whole draft), `picture` (a source and its sentence), `import` with the text of the file, `research-start` and `stop`. `setup` is not among them: what may leave the machine is chosen in the terminal. `say`, `write-up`, `compare` and `as-is` can answer 202: they go on, and `/concepts/session` tells what came of it.

Only a draft that somebody shared is *waiting on you* in `kiln needs` and on the front door.

The concept-maker's reply gains the proposal `{"op": "picture", "kind": "system" | "flow" | "mockup" | "infographic", "section": "…", "source": "…", "sentence": "…"}`.

## Stage 3

```text
kiln team trust                                           # shows deciders, quorum, short keys and a code
kiln team trust confirm <code> | restore                  # a person confirms what was shown; puts the agreed version back
kiln team subscribe | publish [--keep mine|theirs]        # a file changed on both sides is a person's decision
kiln team knowledge check                                 # reports a git repository inside knowledge/, and what to do

kiln concept team share <name>... | --all [--yes]         # shows what goes, and refuses restricted content
kiln concept team use | leave                             # which set this factory reads
kiln concept team list                                    # owners, who revises what, open proposals and who is still asked
kiln concept team agree <proposal> [--digest <digest>]    # shows the text and what changes; signs only with the digest it showed
kiln concept team owner <name> --to <member>              # its owner hands it over; anybody else proposes it to the deciders
kiln concept opinion <name> [--model <id>] [--yes]     ●  # shows the model, where it runs and what it reads first
kiln concept opinion <name> --last | --take <n>           # the last one again; a remark becomes a suggestion
```

`approve` in a factory that reads the team's set signs the version and publishes it. If the team space cannot be reached, it answers *signed, not published yet*, and the earlier version stays in force. For the vision and the PRD, and for a page somebody else owns, it opens a proposal with the author's own signature. `start` first fetches, tells who else is revising, and tells the members who began; `drop --draft` and `approve` end that. `share` and `owner` of one's own set point to the team's commands. Accepted versions come in with `kiln team subscribe | publish` and with every `kiln concept` command.

The screen has three more reads. They show what this workshop fetched last, ask no network and change nothing:

| Route | For |
|---|---|
| `/concepts/proposal` (`id`) | one proposal: its text, what changes, the signatures, and the digest to sign |
| `/concepts/shareable` | what this factory could place in the team's set, whole, or why it may not go |
| `/concepts/opinion` (`name`, `model`) | who may be asked and what that model would read; what the last one said; what is under way |

`/concepts` also says what the team has, and `/concepts/check` whose signatures an approval takes. `/concepts/act` takes `team` with the words of the terminal, `opinion` and `opinion-take`. From the screen, `team share` needs `yes` and the digests that were shown. Only `team` asks the network. A proposal that asks for this person's signature is *waiting on you*; that somebody revises a concept is not.

A fetch answers with what was accepted, and with what was refused and why. What was refused is used nowhere.
