# Research: The bench, part 1

Each decision names what was read in the code. "Port" means the existing pattern where `durable` declares an interface and `cli` injects the implementation.

## R1 — A new `bench` package, already reserved

**Decision**: Build in `packages/bench`. `checks/boundaries.json` already reserves the layer (`contracts, record, durable, workers, knowledge`). Add `bench` to `cli`'s imports and `#bench/*` to `package.json`.

**Rationale**: `bench` cannot import `lane`, `scan`, `team` or `workshop`. What it needs from them (exclusion rules, team push, workshop events) arrives as functions injected by `cli`, as the Feed and scan already do.

**Alternatives**: Extending `knowledge` — rejected: private material and shared vaults should not share a module.

## R2 — Private content lives outside the factory store

**Finding**: A `kiln.unit` checkpoint holds every tool result, and its outcome holds the final text, both in the factory's store. Using `kiln.unit` for research would break FR-010.

**Decision**: A separate task kind, `kiln.bench`, whose input is `{ sessionId, kind }` and whose checkpoint is `{ round }`. The question, plan, conversation, sources and draft live in a private store in the person's KILN home. Each round reads the private checkpoint, calls the existing `WorkersApi.runTurn`, writes the new private checkpoint, then commits the round number. The outcome is `{ sessionId, status }`.

**Crash safety**: The private write comes first and is keyed by round, so a kill between the two writes finds the finished round and does not run it again. A kill during a model reply repeats only that reply. Read tools are replay-safe.

**Errors**: Task errors may carry content. `kiln.bench` catches every error, stores the detail privately and commits only a code from a fixed list.

**One kind for all private model work**: research, takeaways, tending and the owner's questions. The keeper's ordinary query must not be used here, because it records the question in the factory store.

## R3 — Background priority on the lane

**Finding**: `lane-task.ts` has one first-come-first-served queue, and `unit.ts` holds the lease for a whole conversation. `hold` is recorded, but only tests set it to true today; a unit may still ask for it.

**Decision**: Two additions to `LaneApi`:
- `acquire(..., { background: true })` puts the request in a second queue, served only when the ordinary queue is empty and the lane is not held. That queue is first asked, first served.
- `contended(step)` tells the holder whether ordinary work is waiting. `kiln.bench` checks it after every round and releases only then.

**Rationale**: Research keeps the lane, and its loaded model, while nobody is waiting, so there is no reload between rounds. Feature work waits for at most the reply in progress (SC-005). Existing callers do not change.

**A held lane**: `hold` stays set on the document after a release until the next ordinary request. Background work waits for that, as FR-036 asks. Since a waiting person could leave it set for a long time, the plan and status output name it as the reason for waiting.

**Limit**: In the short gap between two feature steps, research may start and cost the next step one reply plus, if models differ, a model load. R4 makes the second rare.

**Alternatives**: Stopping a reply part-way — rejected by B4. A general priority number — more than this row needs.

## R4 — Role and model

**Decision**: A new role `researcher` (kind `researcher`), bound to `strongest` by default, which is what planner and keeper already do. Judges use the same tier, so its model is usually the one loaded. That is how "prefer the model already loaded" is met without breaking first-asked-first order. Private keeper work uses a `notebook-keeper` role with the same read tools.

**Config check**: A role of either kind that lists any tool outside the read set is refused by `kiln check config`.

**No fallback**: `callModel` silently retries on a configured fallback model, which could be remote. For bench work this would send private text somewhere the plan never named. `TurnInput` gains `noFallback`, and `kiln.bench` always sets it.

## R5 — Read-only tools bound to the plan

**Decision**: Four new tools in `contracts/tools.ts`: `list-sources`, `read-source`, `search-sources`, `read-web` (which also takes a search query when a search source is configured). None writes or runs commands. They reach data only through a `sources` object passed in `TurnInput`; without it they refuse. `read-file` is not given to these roles, since it can read anything in a workspace.

**Code** is read at the commit fixed in the plan, through `knowledge/code.ts`'s `contentAt`, never the working tree. Exclusions come from `scan/kilnignore.ts`, injected by `cli`. **Knowledge** is the factory and workshop vaults. **Notes** are only those attached.

**Size**: The configured local models have an 8,192-token context and there are at most 20 rounds. Reads return pages of up to 6,000 characters, and older tool results are shortened to a reference once the conversation passes 60% of the model's context. The full text stays in the private store for citation checks.

## R6 — Web reading

**Decision**: One module, `bench/src/web.ts`, using Node's `https`/`http`:
- the name is resolved once, every address checked against loopback, private, link-local, unique-local, multicast and reserved ranges, and the connection made to that checked address, so a second lookup cannot change it;
- redirects are followed by hand, at most 5, each checked the same way and against the plan;
- `http` and `https` on their standard ports only; no cookies, credentials or scripts; 5 MB and 20 seconds per page; text and HTML only;
- the User-Agent is the generic `KILN-research`, with no name, project or contact detail;
- `robots.txt` is honoured, and 401, 403 and 429 are reported as *could not be read*.

Each page is saved as received, with extracted text, address, date and digest. HTML is reduced to text by a small in-house function, so there is no new dependency.

**Instructions in pages**: Page text is given to the model inside a marked block as material. The real protection is structural: the tools can only read, and only within the plan. Because an address can itself carry information out, a page cannot cause a request to an arbitrary address: only addresses the person gave, links that appear literally in a page already read, on hosts the plan allows, and results from the configured search source are accepted.

**Network check**: `checks/network-lint.ts` requires `loopbackOnly: true` on every entry. Add a second form, `egress: "policy"`, which must name the policy key and a test file. `bench/src/web.ts` is its only entry.

## R7 — Policy and limits

**Decision**: `factories/<name>.yaml` gains `egress.web: { allow, hosts? }`, and `policies/egress.yaml` the same as the workshop's floor. A `local-only` factory with any `egress` is already refused by the config check. A new `policies/research.yaml` holds daily caps, per-research limits (default 10 pages, link depth 1), the search source and the review ages.

**Search source**: address, query parameter, result paths and a credential reference. Unset by default. The plan shows its host.

**Remote models**: The existing per-factory egress check still runs on every remote request, in addition to the owner's agreement (FR-012).

## R8 — Two existing defects this row depends on

1. **Redaction has no effect.** `conversation.ts:601` calls `checkEgress` and discards the text it returns. With a rule of `redact: true`, the secret is sent as it was. No test covers it. **Decision**: fix first, by applying the redaction to the actual messages, with a test that inspects what is sent.
2. **Requests are not accounted for in the running factory.** `real-workers.ts` builds the workers without the `health` port, and `unit.ts` never passes `row`, so `recordModelRequest` is not reached there. FR-041 needs real figures. **Decision**: `TurnInput` gains `onUsage`, and `kiln.bench` reports each request through the injected `recordWorkshopEvent` as `model.request-settled` with row `bench`, in the workshop log where the factory budget check (`pause-rules.ts`) already reads it. Repairing accounting for ordinary steps is separate work and is reported, not done here.

## R9 — The notebook

**Decision**: Notes are markdown files in `<KILN home>/notebook/`, which first run already creates, made a git repository on first use. Each captured item is one file, plus an attachment where needed. Private bookkeeping is in `<KILN home>/bench/bench.db`, readable only by the user account.

**An existing vault**: KILN writes only to a `KILN/` folder inside the chosen folder and records each file it creates. It never runs git there. The path is resolved through links and refused if inside a factory repository, knowledge vault or team space.

**Link from a note to its page**: Notes must not be changed by KILN except for this link (US1 scenario 3). It is one front-matter line, written only if the file still matches the last known digest; otherwise the link is kept in `bench.db` and shown by `kiln note show`.

**Owner**: `workshop.yaml` names one owner. The notebook is theirs. Other people use their own workshop, and `--by` with another name is refused.

**Voice**: The person sets a local command in their notebook settings. It is run without a shell. KILN cannot prove a command stays offline, so setup says so.

## R10 — Promotion

**Decision**:
1. A private session drafts takeaways, each naming its sources.
2. The person edits and confirms a file, as r29's framing commands do.
3. KILN writes only the confirmed text as the ingest source `raw/bench/<promotionId>.md`, and runs the existing `runIngest`. Its resume and one-commit-per-unit rules give FR-025.
4. KILN stamps origins, maturity and `promoted-from: private note (<owner>, <id>)` on the pages written.

**Team tier**: `bench` cannot import `team`, and the team vault has no keeper. The confirmed takeaways are written directly as a page and pushed by the same path as `kiln team knowledge publish`.

**Permission**: factory needs the Curator role through the existing `roleFor`; workshop is open to members; team needs membership.

**Restricted sources**: Capturing a knowledge page records its vault and whether `pageIsRestricted`. Research drafts inherit this from what they read. Promotion outside the original vault is refused.

## R11 — Labels

**Decision**: Two front-matter keys, `origins` (list) and `maturity`. `brief.md` already uses `origin: person`, so the plural avoids a clash. One pure module in `record` parses and writes them, so both `durable` and `knowledge` can use it. KILN stamps them after a page is written; a model's own claim is overwritten.

| Route | Origins | Maturity |
|---|---|---|
| ordinary ingest, workshop seed | external | exploratory |
| digest of an approved gate, reference page | factory-produced | decided |
| scan page | factory-produced | exploratory |
| product brief, decision page | human research | decided |
| learning, filed answer | factory-produced, plus those of cited pages | exploratory |
| promotion | those of its notes and research | exploratory |

When a page is updated, origins are combined and the lower maturity wins. Pages without labels stay *not labelled* until updated.

**Caution**: *decided* on a digest page means a gate decision stands behind the subject, not that every model-written sentence was checked. Constitution X applies regardless of label.

**Briefs**: A new `labels` port lets `full-brief.ts` show labels for the pages it cites. The director cites no knowledge pages today, so that half of FR-063 is met by providing the same port for when it does.

**Review ages**: Measured from the last commit to the page, 30 and 180 days. Findings use a fixed identifier per page and commit, so repeated lint runs do not add duplicates.

## R12 — Keeper suggestions

**Decision**: Tending runs as background sessions, at most once a day and only over notes changed since the last run, while a factory is running. Suggestions live in `bench.db`, keyed by type, targets and note digests; a dismissed key does not return until a digest changes. Accepting a link prints the text to add; the person adds it.

## R13 — Commands

**Decision**: `kiln note` (add, list, show, clear, promote, suggestions, ask, settings) and `kiln research` (ask, plan, confirm, status, show, follow-up, cancel). Capture works with no factory running. Research needs a running factory (`--store`), reached over the existing local channel with only the session identifier.

## R14 — Events

**Decision**: Eight events, identifiers and numbers only: `bench.note-captured`, `bench.note-promoted`, `bench.research-requested`, `bench.research-confirmed`, `bench.research-completed`, `bench.research-stopped`, `bench.web-read` (host and policy key only, because constitution VIII requires every egress to be recorded) and `wiki.maturity-changed`. Capture and request go to the workshop's log; the rest to the factory's, in the same commit as the task's state.

**Trade-off**: `bench.web-read` shows which hosts a person's research contacted. The full address stays private.
