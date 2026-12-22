# Contract: framing, decisions and skeleton commands

The only external interfaces r29 adds are `kiln` subcommands (no web screen). Every command takes `--json`; exit code
0 = done, 1 = refused (with a one-line reason on stderr), 2 = usage. Drafting subcommands need the owner running (they
need the lane); every other subcommand reads/writes store and files directly.

## Product brief

```
kiln brief draft   [--from <notes-file>]            planner drafts → <worktree>/.specify/drafts/product-brief.md
kiln brief approve --file <path> --interface true|false [--by <actor>]
kiln brief show    [--json]
```

- `draft` never commits; it writes an editable file. The person edits it.
- `approve` runs `framing-checks` (all seven headings non-empty), then in one transaction writes the vault page, the
  `kiln.product-brief` document and `brief.approved`, then feeds `roadmap-brief.md` (R2/§2). `origin` is `drafted` when the file
  came from `draft` unmodified-at-start, else `written`.
- Refused when: a heading is missing/empty; `--interface` absent (the approver must say; there is no default).

## Constitution, charter, design system

```
kiln constitution   draft|approve|amend
kiln charter        draft|approve|amend
kiln design-system  draft|approve|amend [--add | --change]
```

- `draft` requires an approved brief (`constitution`, `charter`) / an approved charter (`design-system`), else refused
  "approve the product brief first". `charter` and `design-system` are refused outright when the brief says
  `hasInterface: false` ("the brief names no interface").
- `constitution draft` output cites a source per principle (`citedFrom`: a brief heading, a quality attribute, or a
  workshop-standing-preference page); checked by `framing-checks` before the file is written.
- `approve` writes via r28's `settle*` (`origin: "drafted"`) and commits via r28's `commit*Approved`. **`charter` and
  `design-system` `approve`/`amend` first call `requireDecider`; a non-Decider is refused** ("a decider's approval is
  needed"). `constitution approve/amend` is not role-guarded (spec scope).
- `amend` increments `version` (semver minor by default, `--major` for a breaking change). For the **charter and design system** it is **refused unless gate0 is
  open** — except `design-system amend --add`, also allowed while that feature's `2a-experience` gate is open
  (`--feature <name>`); the constitution's amendment is versioned but not time-gated. Same event type, higher `version`.
- A constitution approved at `kiln init` is amended, not replaced, by a brief-drafted one.

## Decisions

```
kiln decision propose                               planner drafts open choices → <worktree>/.specify/drafts/open-choices.yaml
kiln decision approve-list --file <path>            persists kiln.open-choice documents
kiln decision list [--open|--decided]
kiln decision decide <choiceId> --option <text> --consequences <text> \
                     [--evidence note:<text> | link:<url> | bench:<ref>]... [--binds-constitution]
kiln decision show <choiceId|decisionId>
```

- `decide` is one transaction: page + `kiln.decision` + `decision.recorded` (+ `decision.superseded` for the displaced
  current decision of the same `choiceId`). Evidence is optional and never validated against the bench.
- `--binds-constitution` additionally requires the constitution to be re-approved at the next version in the same run
  (the command invokes `kiln constitution amend` logic and refuses to report done otherwise).
- No default option is ever pre-selected; `decide` requires `--option`.

## Skeleton

```
kiln skeleton init  [--factory <id>]                writes kiln.config/flows/foundation.yaml, adds the skeleton roadmap row,
                                                    prints the `kiln feature start --walk` input (flow: "foundation")
kiln skeleton verify [--feature <name>]             runs the clean-clone check now (diagnostic); same document + event as the gate's
```

- `init` is refused unless a brief and a constitution are approved (Framing precedes the skeleton, FR-004).
- `verify` is a manual re-run of exactly what the Verification gate's task runs; it never settles a gate.

## Gate-move contract (the only engine behaviour change)

At gate `7-verification`, in `judgeExtras`: an `approve` is **refused** with detail
`"clean-clone verification has not passed for the current commit"` when **all** hold — the feature's pinned flow has
`verifyFromCleanClone`; the latest `kiln.clean-clone` for the feature is absent, `fail`, or for a commit other than the
current head. `reject`, `revise` and every other gate are unaffected. The refusal never changes gate state.

## Clean-clone run contract (`CleanCloneApi.run`)

1. Resolve the committed head of the factory's repository; refuse (`fail`, step `build`, `tail: "nothing committed"`) if
   the worktree has no commit.
2. `git clone <local path> <os.tmpdir()>/kiln-clean-clone-<random>` — local path only, no remote contacted.
3. Run, in order, in the clone: each discovered **build** command, each discovered **test** command, then `thin_path`
   from `kiln.skeleton.yaml`. Stop at the first failing step (later steps recorded `ok:false, tail:"not run"`).
4. Remove the clone directory in a `finally`, success or failure.
5. Return `{ commit, steps }`; the task writes the document and event.
