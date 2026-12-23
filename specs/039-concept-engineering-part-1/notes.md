# Implementation notes: Concept Engineering, part 1 (r59)

## Baseline, before any code change (T001, commit 6c0a2f6, 2026-12-23)

`npm run check`: only `record` fails (`catalog-dead-type: agent.try-run`), as for r34.

The suite was run in a separate checkout, in parallel parts. 25 tests fail. They are those of r34's baseline (`specs/038-the-bench-part-1/notes.md`), with these differences:

- also failing: `kiln gate brief: all ten parts appear as readable text, …`, and `a second kiln init --no-browser resumes: …`
- `the small-interface walk, with every author/judge step a real conversation, …` (the file that r34 stopped after 9 minutes) now ends, as a failure
- one part waited 30 minutes for a `kiln owner` process that a failed test had left behind

## After phase 3

The three main parts of the suite were compared with the baseline by test name. One new name: `kiln check model coexists with a live kiln owner process …`, a live model test that passes when run alone. The slow files are not compared yet.

## Decisions made while building

- **A running factory does the writing.** Research R5 assumed that a command can write its approval beside a running factory (`durable/src/admin.ts`). It cannot, safely. Each connection counts new ids in its own memory (r17's research R19), so the factory's next write is refused. With the ids taken from the file instead, the clash went away, but two of four events were missing from the record, probably because each connection also keeps documents in memory. That change was undone. Concept writes are now plain requests (`durable/src/concept/commands.ts`): sent to the factory when it runs, carried out under its owner lock when it does not.
- **Older commands still have that weakness**: `brief`, `decision`, `skeleton`, `scan`, `check model` and `check config --apply` write through `admin.ts`. Not changed here.
- A shared draft of a concept that has an approved version is `drafts/<name>-draft.md`, not `drafts/<name>.md`: two pages must not have one name (R5, R21).
- Words a model wrote and a person then changed name both: `written up by concept-maker, accepted by ana, changed by ana`.
- `concept-maker` may have read tools only, checked like the bench's other roles. Its tier is `strongest` unless a configuration says otherwise (`benchModelFor`), so `config-roster.ts` needed no change.

### Phase 4

- **A brief on the vision's page** has a version of its own that names that page (`page: "vision"`). `kiln brief approve` then refuses and names the vision, since there is no separate page to approve.
- **The guard** looks at the Roadmap gate (`gate0`) and only at `approve`. It names every missing part and the command that makes it.
- **`FR-001` and `FR-1` are one requirement id.** An import keeps an id as it was written.
- **`kiln brief approve` is stricter than in r29**: it goes through the same checks as any concept, so it records both `brief.approved` and `concept.approved`. A brief approved by r29 still counts.
- **Setup writes the owner as `zsolt`, with the role `decider`; a gate asks for `human@zsolt` with `Decider`.** So the owner of a new workshop could approve nothing at any gate. T040 found it. `roleFor` now compares as `server/setup/approver.ts` already did. Another kind of actor, such as `script:zsolt`, is still somebody else.
- `kiln concept start vision --from <file> --with-brief` ignored `--with-brief`. T040 found this too.

## Known limits

- The keeper's `read-file` and research read concept pages from disk, so an edit made there by hand can be read before it is approved, though it is not in force.
- A page names its owner at the time of approval; the record has the current one.
- An approval commits `index.md` as it is, including changes somebody left there uncommitted.
- An idea a person said in the conversation counts as theirs only when the suggestion keeps nearly all their words. A freer rewording is recorded as *suggested*.

## A session with a real model (T027)

`gemma4:31b-mlx` on this machine, a factory in a copy of this repository, 2026-12-23. The session was held by Claude in the part of the author, "Ana". The pages are in [live-session](./live-session/), as KILN wrote them.

- **Conversation**: one question each time, few suggestions, each with a reason. In both concepts it named a real gap: how the office can know of a record that never arrived, and that nothing was said of the office staff's needs. It once said that it "added" something, which it cannot; the role now forbids it.
- **Form**: all 19 replies (4 messages, 15 write-up turns) ended in the agreed form. KILN does not record whether it had to ask for one twice.
- **Time**: about a minute for the first message, then 20 to 60 seconds for each reply or section.
- **Prose, first attempt**: it set the ideas one after another. The task now shows one example of the difference and gives the person's own messages for the reasons. The second attempt gave connected paragraphs.
- **What the author had to correct**: five passages. Two were wrong: "records are not lost if a device fails" and "the office knows about defects immediately". One was close to that, and two were weak wording. No check finds these; reading does.
- **Still weak**: the text repeats itself between sections, and named people appear too often. The instruction for the second was softened after the session and not tried again with a model.
- `offline-capture` names Ana alone for the wording of three paragraphs. That was the fault corrected above, after it was approved.

## The second session (after the two changes to authorship and writing)

Same model, same two concepts, an empty start. The pages are in [live-session/second](./live-session/second/).

- Short sections with different content, no invented people, and nothing found that is false.
- One suggestion was recognised as the author's own words ("you said this yourself") and is recorded as *from you*.
- Remaining fault: *What it is not* in the vision gives the belief again, as a reason nobody gave. The instruction now forbids invented reasons, and a check points out a sentence that says what another section says. Neither was tried again with a model.

## Drafts with a real model (T032)

`gemma4:31b-mlx`, from the two approved pages above. Every `draft` command failed with any real model before this. The first drafts are in [live-session/second/drafts](./live-session/second/drafts/).

| Draft | Time | Result |
|---|---|---|
| Product brief | 48 s | Usable. Every fact is in the sources, and the open question is marked. |
| Constitution | 68 s | Six principles, each with its source. One is weak: it makes "not a chat application" a principle, with an invented reason. |
| Experience charter | 30 s | Usable, but voice and accessibility were only "Not decided yet". |
| Design system | 66 s | Nearly empty: tokens and foundations only "Not decided yet". |
| Technology choices | about 3 min | Six choices with two or three options each, none decided; three open questions, all reasonable. |

The charter and design system were drafted again after the instruction let them propose (research R8): 46 s and 53 s. Both now give concrete values with reasons, such as 48 dp touch targets for people in gloves, each marked "Proposed:", and the facts about users still come from the approved pages. Two small faults: the charter puts its sources in brackets after each line, and a few of the design system's examples lack the mark.

## After phase 4

The whole suite, slow files included, was compared with the baseline by test name. 19 tests fail and 2 were cancelled (4 in the baseline). Two names are new, and both pass when run alone: the Merge gate (9-pr) story, known to fail now and then, and `re-running the SAME (modelId, version) …`, where the local model did not answer in time while real drafts were being made on the same machine. Six names no longer fail; several of them need a live model, so that may be luck. `npm run check`: only the baseline's `record` failure.


## Phase 5: cloud models and public research (T041–T051)

**Decided while building**

- **Search limits and costs.** A search counts, and costs, from the moment it is sent, also when it then fails: KILN cannot know whether the provider charged for it. The monthly limit also holds for r34's own form with an `endpoint`. A failure that concerns the provider as a whole (no key, key refused, limit reached) ends searching for that research; it goes on with pages.
- **Words sent** are kept in the private store with the research, for its author. The factory's record has the number and the cost.
- **`take` needs a source.** A finding that rests on nothing that was read is refused, and so is everything from a research that read any restricted page, as with promotion.
- **A model of its own.** `--model` needs a model whose tier no other model has, because KILN chooses models by tier. Setup says so instead of moving other roles to the cloud with it.
- **A restricted note** can no longer begin a concept.
- **`doctor`** needed no change: it never asked for a provider.

**Faults found and corrected**

- `credentials: env:NAME`, the form r33 and r34 document, was refused by the check for secrets, so no configuration with it could be recorded. The check now accepts it. `kiln init` wrote cloud providers with the bare name, which the check also refuses; it now writes `env:NAME`. Both forms are resolved.
- Recording a change of configuration beside a running factory made the factory's next write fail ("ID … already belongs to document"). `concept setup` now asks the running factory to record it (`config.apply`). `kiln check config --apply` and `check model` still write beside it, and should follow.

**Not tried**: a real search with a real key, and a real cloud model. Every answer of the provider in the tests is made after its public documentation.

**Checks after phase 5.** The whole suite against the baseline by test name: 15 tests fail and 2 were cancelled. One name is new, the Merge gate (9-pr) story, which fails now and then. `npm run check` shows only its known failure (`record`: `agent.try-run`).

## Phase 6: the roadmap and the concept (T052–T056)

**Decided while building**

- A deferred requirement is counted once, as deferred, also when a row serves it.
- A row that names a requirement which was retired later is listed as such, and the retired id counts for nothing. The PRD's approval does not change rows.
- **Open questions at the gate.** The factory's record holds no text, so the gate gives the concept and the number of its open questions. `kiln concept coverage` reads the pages and shows the questions themselves. Story 4, scenario 3 is met there in full, at the gate by number.
- **The offer** to begin a concept set appears where none was begun, and goes away once somebody declines or begins one. A brief alone does not count as begun, because it may be older than concept sets.
- **What the planner reads**: brief, vision, PRD, then each concept in a sentence or paragraph, up to a bit under half of what the model can hold. What did not fit is named to the planner, kept with the draft and shown to the person.
- `brief-feed.ts` needed no change: goals and limits reach the roadmap brief when the brief is approved.

**Limit.** The first roadmap names requirements for each row. Later planner sessions (`kiln roadmap shape` and `alternative`) read the approved set too, but the form in which they propose rows has no field for a row's content (r22, research R10), so a person adds `--serves` to those rows.

**Checks after phase 6.** The whole suite against the baseline by test name: one new name again, the Merge gate (9-pr) story. Its cause is in the test: it writes an event and opens a gate, and fails when both get the same millisecond. r59 changed neither the test nor the code it measures. It failed 1 time in 6 when repeated. `npm run check` shows only its known failure.
