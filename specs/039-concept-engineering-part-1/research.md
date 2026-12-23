# Research: Concept Engineering, part 1 (r59)

Findings are from reading the code on `main` at 84e4799. Paths are under `kiln/packages/`.

## R1. Where a session runs

**Decision**: a session is a private record in the bench's store. Each message from the person starts one `kiln.bench` task of a new kind, `concept`, linked to the one before it.

**Why**: r34 already gives such tasks what FR-015, FR-018 and SC-008 ask for: private text, waiting behind feature work, giving way after a reply, and resuming after a kill without repeating a saved reply. Follow-up questions already work as linked sessions.

**Rejected**: one long task that waits for the person. It would sit open in the factory for days, and each message would need a new way in.

## R2. What the concept-maker returns

**Decision**: one JSON object: what it says, at most one question with its reason, proposals, open points, and whether the talk has gone too deep. A proposal adds, changes or removes one idea and gives a reason. KILN turns each into an open suggestion. The model has no tool that writes.

A reply in the wrong form is asked for once more. If it is wrong again, its text is shown as talk and proposes nothing.

**Why**: FR-012 must hold *whatever the model returns*. If the only path into the draft is a person's accept, it does.

## R3. What a key idea is

**Decision**: one block of a concept page: a paragraph, a list item or a requirement. Headings, tables of links and diagrams are not ideas. Each block has a permanent id, written at its end as `^i7`. Obsidian reads that as a link target, and other editors show it as plain text.

KILN keeps the origin of each id privately while the page is a draft, and writes it into the page's *Sources and origins* section when it is shared or approved.

**When a person edits the file**, blocks are matched by id and then by text:

| The block | Origin |
|---|---|
| unchanged, or only spacing and punctuation differ | stays as it was |
| changed | *from you*; its history says what it was |
| new | *from you* |
| gone | removed; its id is not used again |

**Limit**: text a person pastes from elsewhere is marked *from you*. KILN cannot know better.

**An idea the person said and the concept-maker took down** (added while building): KILN compares the suggestion with each message of the person (`bench/src/concept/said.ts`). At least 85% of its content words must stand there, in the same order and close together. Every *not*, *only*, *always*, *must*, *maybe* and number must match on both sides, and a question states nothing.

**Rejected**: marking sentences (too fine to read or edit), and asking the model for origins (FR-022).

## R4. The working draft

**Decision**: a markdown file in `<host dir>/bench/concepts/`, readable only by its owner. The person opens it in any editor. KILN reads it again at every command and never overwrites a version it has not read: it compares the digest just before writing.

## R5. The shared set

**Decision**: pages in the factory's vault.

| Part | Page |
|---|---|
| Vision, PRD, system map, vocabulary, open decisions | `pages/concept/<part>.md` |
| Concept docs | `pages/concept/docs/<name>.md` |
| Concept map (generated) | `pages/concept/concept-map.md` |
| Product brief | `pages/product-brief.md`, where r29 put it |
| Drafts someone shared | `pages/concept/drafts/<name>.md` |

Drafts have their own folder, so sharing one never disturbs the approved page. The factory store records for each concept its owner, its approved versions, and each version's digest and vault commit. **What is in force is the recorded commit, not the file on disk.** An edit made outside KILN is therefore shown as unapproved and used by nobody.

**Approval** writes the page and its commit first, then the record and event in one transaction. Both are keyed by concept, version and digest, so a retry after a kill completes the same version (FR-033). `openAdminWriter` can write beside a running factory, so approval needs no new channel operation.

**Changed while building** (see [notes.md](./notes.md)): a running factory writes approvals itself, over its channel; and the shared draft of an approved concept is `drafts/<name>-draft.md`.

## R6. Keeping the keeper away

**Decision**: two barriers.

1. `write-file` refuses paths under `pages/concept/` and `pages/product-brief.md` for every role. KILN writes these pages itself, without that tool.
2. The step that commits a keeper's work leaves such paths out.

The approved commit in R5 is a third: even a change that got past both would not be in force.

## R7. The required step

**Decision**: creating a factory from an empty repository also stores `kiln.concept-policy {required: true}`, in the same transaction as `factory.created`. A factory without that document is not required to do anything (FR-065, SC-010).

`gate/concept-guard.ts` refuses `approve` at the Roadmap gate while a required part has no recorded approval. It follows `clean-clone-guard.ts` from r29: the gate stays open and only the move is refused. It reads the record, never a page.

**Constitution**: VI holds, because a person still makes every move and nothing else can. X holds, because the cause is a recorded approval by a person. **No amendment is needed.** This confirms assumption 1 of the spec.

**Effect on `kiln init`**: for an empty repository it can no longer draft the first roadmap in the same run. It finishes setup, says what comes next, and `kiln init --step first_roadmap` continues later. Existing repositories are unaffected. Tests that walk `init` on an empty repository change for this reason.

## R8. r29's drafting does not work with a real model

**Found**: `runFramingUnit` expects a unit to end with `{kind, markdown, citations}`. A real conversation ends with `{label, results}` (`workers/src/conversation.ts:858`), so every real draft ends in *returned no brief draft*. The model is also told only `framing:brief`, not what to write or in what form, and the wait is 10 seconds. The tests use a scripted worker that returns the expected object. r29's live walk (its task T042) was never completed, so this was not seen.

This breaks `draft` for the brief, constitution, charter, design system and technology choices, which FR-064 needs.

**Decision**: fix it here. The step gets written instructions and the source text itself, the reply is read from the real result, a malformed reply is asked for once more, and the wait is 10 minutes, as for the keeper.

**Added after the run with a real model**: the answer is the Markdown document itself, not an object around it. The experience charter and the design system may propose where the approved pages are silent, because those pages seldom speak of design; each such line begins with "Proposed:". Every other draft writes "Not decided yet:" and the question.

**Same weakness, not fixed here**: `kiln roadmap`'s shaping questions and alternatives (`director/src/roadmap/session.ts`) read a structure that no real model returns. The code says so itself. `proposeFirstRoadmap` does parse real replies, so FR-070 is built there. Fixing the others needs a way to apply a draft's changes to rows, which does not exist and is separate work.

## R9. One role only

**Found**: the model can be chosen per role (`tier_overrides`). The two permissions that let data out cannot: `egress.rules` and `egress.web` apply to the whole factory.

**Decision**: both gain an optional `roles` list. Without it they mean what they mean today. With it, other roles are treated as if the rule were not there. Research started from a session counts as the `concept-maker`'s.

The setup command writes the model binding and rules for exactly this role, checks them, and records the change with the existing configuration command. A `local-only` factory must become `hybrid` for this, because its profile forbids any such rule. The command says so before it does it.

**Principle II**: judges must run on the strongest model *available to the factory*. A model that policy permits only for the `concept-maker` is not available to judges. The configuration check still requires judges to be bound to `strongest`.

**Found**: outgoing text is sorted into categories by its headings, so a concept with a *Research* heading counts as `design`. The rules for this role therefore name `source`, `spec` and `design`.

## R10. The PRD

**Decision**: one list item per requirement: `- **PAY-3** (Must) text → [[concept]] ^i12`. KILN gives out the numbers; a person or the model names only the area. The store keeps the highest number per area and all retired ids, so none is reused. Import keeps an id if it has this shape and is unique; otherwise KILN gives a new one and shows both.

## R11. The roadmap link

**Decision**: a row gains `serves`, a list of requirement ids. The store keeps the approved PRD's ids, priorities, states and concept links, without text. A pure function compares the two, and the Roadmap gate's brief shows the result. An unknown id is refused, both from the planner and from a person.

Requirement coverage is separate from the existing journey coverage, which is unchanged.

**The planner's input**: the brief, the vision, the PRD and each concept's idea in one paragraph, cut to the model's context in that order. What was left out is named in the draft.

## R12. Context size

**Decision**: each turn is built afresh from the instructions, the draft, one line for each other concept and the newest messages in full. Older messages become one line each. If the draft itself is too long, the parts the person's message does not mention are given as headings, and the concept-maker is told so. Small local models have 8,192 tokens, so this matters.

## R13. Taking in research

**Decision**: a session starts an ordinary r34 research step, with its plan, limits and saved copies. Taking in a finding creates an idea *from research* with its citation: address and date, or code and commit, and the quotation. The saved copy stays private. A finding from restricted material cannot be taken in, as with promotion.

## R14. Deleting a transcript

**Decision**: messages, replies and usage details of the session are deleted from the private store, which already overwrites deleted data. The amounts spent per day stay, for the caps. Origins live with the concept, not the transcript, so pages keep theirs.

## R15. How a person talks in the terminal

**Decision**: `kiln concept talk` is a plain prompt in the terminal; `kiln concept say` sends one message and exits. Both do the same work, so everything can be tested and scripted without a terminal.

## R16. The search provider

**Decision** (human@batorfi, 2026-12-23): **Parallel Search**, EU address, `fast` mode. The comparison is in `docs/concepts/search-providers.md`.

**Found**: r34 can call a search source (`askSearch` in `bench/src/web.ts`), but only with a GET request that carries the words in the address. Parallel takes a JSON POST. r34's module already gives the rest: https only, a checked public address, no redirects, limits on size and time, and a key read from the environment.

**Request**, built by a new `bench/src/search.ts` and sent by `web.ts`:

```text
POST https://eu.parallel.ai/v1/search        x-api-key: <from the environment>
{ "search_queries": ["<words>"], "mode": "fast",
  "advanced_settings": { "max_results": 10, "source_policy": { "include_domains": [...] } } }
```

- `source_policy` is sent only when the plan limits the sites. KILN still checks every result against the plan.
- `objective` is optional and left out, because it would describe the goal. Whether that costs quality is part of the trial. `session_id` and `client_model` are left out too.
- `mode` is always sent: the EU address refuses the default, `advanced`.
- From the reply only `results[].url` and `results[].title` are used. Extracts are dropped before anything is saved.
- The address is fixed in the code. A setting cannot point the key at another host.

**Rejected**: Parallel's own client package (a dependency for one request), its page extraction (KILN reads pages itself), and its default address (it keeps and may train on searches).

**What cannot be prevented**: the model picks the words from everything it reads, the private draft included. r34 already limits them to 200 characters, checks them for secrets and says this in the plan. This row also shows the person the words that were sent. They stay in the private store.

## R17. Limits, reuse and failures

**Limits**: r34's plan already limits searches to its number of pages. New: `searches_per_month`, default 1,000, counted per KILN home in the private store before each request. Parallel's own limit only sends an email. The cost, $1 per 1,000, is a dated value in the adapter. It is shown in the plan and added to the research's cost, so r34's daily cap applies.

**Reuse**: today a follow-up reuses the searches of the research it follows. For every provider this changes: a restart reuses a search, a follow-up asks again. Pages already read are still reused.

**Failures**: each is told in words, and the research goes on with the named pages.

| Reply | Said |
|---|---|
| no key | the key is not set on this machine |
| 401 | the key was refused; a new key can take about an hour to work on the EU address |
| 402 | the account has no credit |
| 429 | asked to slow down; not repeated in this research |
| 422 or an unexpected form | the provider's interface may have changed |

## R18. Turning search on

**Found**: the search source is one setting for the whole workshop (`policies/research.yaml`), used wherever a factory may read the web. A concept-maker limited to named pages would still search, and turning search on could give it to other factories.

**Decision**: `egress.web` gains an optional `search: true|false`. Left out, it means what it means today. `kiln concept setup` always writes it for the `concept-maker`. Before it does so for the first time it lists every other factory that would gain it, and shows what Parallel's documentation promises and its terms do not. Then a person confirms.

**On by default** (human@batorfi, 2026-12-23), in three steps:

1. **Proposed.** Setup offers web search as the default answer. Pressing Enter accepts it. Nothing is sent before that.
2. **Accepted once.** The workshop's `policies/research.yaml` records `search.default: on`, with the person's name in the configuration change.
3. **Inherited.** Each new factory is then created as `hybrid` with `egress.web` and `search: true` for the `concept-maker` and the `researcher`, and records it. `--profile local-only` overrides this. Existing factories change only through their own setup.

The researcher is included so that `kiln research` can search as well as a concept session. Workers and judges never gain it, and a cloud model stays a separate choice.

**Found**: factory creation knows two profiles, `local-only` (the default) and `remote-capable`, and `kiln init` uses the second only for a cloud model provider. The configuration uses `local-only`, `hybrid` and `remote-first`. A factory with search and local models must be created as `remote-capable` without a provider, and creation must write its `hybrid` configuration file with the two roles. `kiln doctor` must not then ask for a provider. When a person gives no `--profile`, the workshop's default decides; without one it stays `local-only`.

**Still in the way of a mistake**: every research plan is confirmed by a person before the first search, as in r34. A missing key means named pages only, and KILN says so.

**Why not on without asking**: Principle VIII requires a recorded choice, and says the default must keep data on the machine without configuration. That would need an amendment.

**Trial**: 20 real questions, judged by the person, before search is relied on (SC-012). It needs their account and key. Without them the row is complete except for SC-012, and is reported that way.

## R19. From ideas to prose

**Problem**: a session collects separate statements. Approved as they are, they make a page of fragments that only the people in the conversation understand.

**Decision**: a write-up step. The proposals of R2 gain an operation, `compose`: a section's text and, for each paragraph, the ids of the ideas it carries. The person sees each section beside the ideas it would replace, and accepts, edits or drops it.

- A composed paragraph is a block like any other (R3) with a new id. It keeps the list of ideas it came from and shows their origins. Who worded it is recorded separately, so *from you* still means whose idea it was.
- KILN compares ids and reports which accepted ideas no paragraph carries, and which paragraphs carry none. A paragraph that carries none is an ordinary suggestion.
- **Limit**: KILN can compare ids, not meaning. Whether the prose says the same thing is for the person to judge, which is why both are shown together.
- One section is written per model call, with the other sections as headings and their first sentences, because small models have little room (R12). The opening paragraph is written last.

**The writing standard** is a part of `kiln.config/agents/concept-maker.md`, which a workshop can edit: the outline of `concept-engineering.md` §5.2, FR-009, plain and exact words, active sentences, no sales language, no filler, claims with their sources, assumptions called assumptions. [contracts/example-concept.md](./contracts/example-concept.md) shows the expected result.

**Checks without a model**: placeholder text or an empty section stops approval. Shown only: a section made of single-line fragments or bullets, a missing opening paragraph, an abbreviation or vocabulary term used before it is explained, and very long sentences. They find signs of poor writing, not good writing.

**Rejected**: rewriting the whole page in one go (too much to compare, and too long for small models); writing up automatically at approval (the person would approve text they had not read); and a model's score for the writing (a second opinion is r60).

## R20. Saved so that it is found

**Found**: a question to the knowledge starts from the vault's `index.md` and follows it to pages. Only the keeper writes that file, so an approved concept would be saved but not found.

**Decision**: approval writes the page and its line in `index.md`, the title and its one sentence, in one commit. When the keeper's work is committed, KILN puts back any line of a concept in force that is missing or changed. Shared drafts are listed as drafts. A superseded version has no line of its own; it stays readable in the page's history.

## R21. A concept space that can be navigated

**Problem**: an approved page is locked (FR-004), so a new concept cannot add a link back to it. Without that, links run only from newer pages to older ones, and a reader of an old page never learns about the new one.

**Decision**: two layers.

1. **Links in the text**, `[[name]]`, written or accepted by a person. *How it connects* says what each relation is: depends on, supplies, limits, replaces. A link can point at one idea or requirement with the permanent ids of R3: `[[prd#^i12]]`.
2. **A generated map**, `pages/concept/concept-map.md`. KILN reads the links of the pages in force and of shared drafts, and writes for each page its one sentence, status, *links to* and *linked from*, with the vision, brief and PRD first. No model is used, and the same set always gives the same file. It is written in the approval's own commit and restored like the index lines (R20).

Every page starts with a line that leads to the map. KILN writes it, and it is not a key idea.

- **Names**: a concept's name is its file name and never changes; its title may. A name already used by another page in the vault is refused, because `[[name]]` would be ambiguous.
- **Concepts not written yet**: a link to one is a broken link, so the text names it without a link. When it is approved, `kiln concept check` on the older page shows the mention, and its next version can link it. Until then the map connects the two only if the new page links to the old one.
- **Checks**: a mention is found by comparing names, titles and vocabulary terms. KILN cannot tell whether a relation is described correctly.
- **The system map** remains a page a person approves: it explains how the building blocks work together. The concept map is only a list of what links to what.

**Rejected**: adding links to approved pages automatically (it changes approved text); relying on Obsidian's backlinks panel alone (other tools and agents do not have it); a drawn graph (visuals are r60).
