# Data model: Explore space (r43)

## 1. A space on disk

```text
<host dir>/explore/<name>/
├── space.json        # name, repository path, commit, opened by and at, excluded folders, state
├── config/           # providers, models, roles; policy local-only
├── store/            # its durable store and record
├── code/             # its own clone, no remote
└── knowledge/        # the knowledge base: index.md, pages/, raw/scan/<commit>/
```

`state`: `opening`, `ready`, `removing`. A space left in `opening` or `removing` is finished or undone by the next command. All of it is readable by its owner only.

A repository is recognised by its resolved path and its first commit.

## 2. Scan facts (`raw/scan/<commit>/`)

| Fact | New or changed fields |
|---|---|
| `structure` | module: `id`, `name`, `root`, `declaredBy` (a file, or `folder`), `language`, `files`, `entryPoints`, `dependsOn[]` of `{module, evidence: {file, line}}`; `unresolved[]` of `{file, line, name, why}`; `notParsed` by language; `unreadable[]` of `{file, why}`; `leftOut[]` of `{path, why}` (data for tests, other people's code) |
| `definitions` (new) | `{name, kind, file, line, endLine, module}` |
| `imports` (new) | `{file, line, name, names[], files[], folders[]}`: where each import leads inside the repository |
| `entries` (new) | `{kind: http, job, event or command, name, file, line, endLine, handler, handlerFile}`. `handler` is the name as written, or null when it is written in place; `handlerFile` only where a manifest names the file |
| `repository` | `period` read; `bulkCommits` left out of pairs (more than 50 files) |
| `complexity` (new) | file → `{value, lines}` |
| `tests` | module → `{files, matchedBy}` |

`id` is safe as a page name and unique. Facts from an earlier scan without the new fields stay readable; the pages they made are not changed until the next scan.

A git failure is a fact with its reason, never an empty result.

## 3. Pages

| Page | Label |
|---|---|
| `Start here`, module pages | *inferred*, with KILN's own lists marked *measured* |
| `Architecture map`, one map per group, `Hot spots`, `Test overview`, `Scan report` | *measured* |
| `answers/<name>` (kept answer or trace) | each claim its own |

A kept page's front matter: `type: answer` or `trace`, `commit`, `kept-by`, `kept-at`, `digest`, and the existing origin and maturity labels (`exploratory`).

## 4. Claim

| Field | Rule |
|---|---|
| `text` | the model's, or KILN's own sentence for a checked fact |
| `label` | `measured` only for KILN's own; `from a person` only for a correction; else `inferred` |
| `citations[]` | `{file, from, to, commit, digest}`, `{commit, subject}`, `{page, from, to}` or `{correction, page, by}`; lines computed by KILN |
| `state` | `confirmed` or `not confirmed` |

A **trace step** is a claim with `step: {does, target}` (`does`: handles, applies, reads, writes, sends, fails) and, when nothing in the code leads to it, `gap` with the reason. The claims stand in the order of the steps. Between them stand the calls that KILN found, as *measured* claims with `leads`. A trace also has `trace: {start, stopped[], boxes[], links[]}`: where it began, why it stopped, and its drawing.

## 5. Private store (`bench.db`)

`session.kind` gains `explore`. One new table:

| Table | Fields |
|---|---|
| `explore_question` | `sessionId`, `space`, `mode` (ask, trace), `text`, `commit`, `answer` (checked claims), `keptAs`, `askedAt` |

Deleting a question also deletes its session, rounds and saved sources. A kept page stays.

## 6. Store of a space

| Document | Fields |
|---|---|
| `kiln.space` | name, commit scanned, scan task, model choice |
| `kiln.baseline` | as today |

In the store of a factory that began with a space, `kiln.space` has the key `adopted`: space, commit, digest, exclusions, the result of the space's last scan, by, at.

A **correction** (`id`, `page`, `replaces`, `text`, `by`, `at`) is a file in the knowledge base, `raw/corrections/<id>.md`, and not a document of the store. So it goes with the knowledge when a space is removed or adopted, and the scan finds it without the store.

A space's store holds no roadmap, feature or gate document. The task kinds for them are not registered there.

## 7. Events

| Event | Where | Data |
|---|---|---|
| `explore.opened`, `explore.removed` | workshop log | space, commit, by |
| `explore.model-allowed` | space | model, locality, by |
| `explore.answer-kept`, `explore.trace-kept` | space | page, digest, counts of claims by label, by |
| `explore.corrected` | space | page, correction id, by |
| `explore.adopted` | factory | space, commit, page count, digest, by |

Scan, profile and baseline events stay as they are. No event holds a question, an answer or a correction's text. A kept page is named after its question, so an event calls it `answer:<digest>`. `codebase.profile-corrected` keeps its existing form, value included.
