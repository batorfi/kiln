# Research: Clarify at the Specification gate

## R1. Who writes into the document

**Decision**: KILN. The model gives a list of changes: a part by its key and its new words, or a new requirement, measure or edge case and the part that it follows. KILN applies them with `withWords` and a new `withPart`, and then runs the check that the writer's documents get.

**Why**: FR-013 asks that a change of a part that was not named is refused. If the model has no way to touch another part, there is nothing to refuse. `withWords` already compares all other parts after each change.

**Instead of**: letting the model edit the file, as the writer does, and comparing afterwards. It needs more requests, costs more, and a wrong edit has to be undone.

**For Spec Kit's command**: KILN gives the model the project's own text of `clarify` and says which steps KILN does itself: asking the person, writing and saving. The script `check-prerequisites.sh --json --paths-only` is run by KILN, contained, if the project has it.

## R2. How many requests

**Decision**: the first request gives up to five questions with a short name each ("the longest time"). KILN shows one. The request after an answer gives the changes and the questions that are still worth asking. KILN never shows how many are waiting, only "at most 5".

At the end KILN itself writes the summary (FR-010): clear now are the names of the answered questions, still open the names of the others. No request is needed for it, so stopping takes no time and costs nothing.

**Instead of**: one request for each question and one for each change. Twice the waiting.

## R3. An answer is safe first

**Decision**: with the answer KILN writes `- Q: … → A: …` under `## Clarifications`, `### Session <date>`. This is the form that KILN reads already, and an answered question asks nobody again. Only then the model is asked for the changes. If it fails twice, the entry stays, and the page names it.

Stopping while a change is being worked out does the same: the entry stays, and an answer of the model that comes later changes nothing.

## R4. Where the state is

**Decision**: a document `kiln.clarify` for each gate and round, and a task of its own, `kiln.clarify`, for each request. The walk waits for the decision as before and knows nothing of it. The same shape as `look-again.ts`.

**Instead of**: a phase of the walk. The person could then not decide while a question is open.

## R5. The store and the file

At a gate the store holds the document as it was read, and the copy holds the file. Before a decision KILN reads the file again, and what is in the file counts, because somebody may have used an editor.

**Decision**: each change goes in three steps: (1) the store keeps the text before and after; (2) the file is written, if it still is the text before; (3) the document of the gate is changed and the change is marked as done. After a crash step 2 finds either text and goes on. If the file is a third text, somebody changed it: KILN takes that in, and puts the changes into it if their parts still say what they said.

A move is refused between 1 and 3, in words, and so is a second answer.

## R6. A decision names what was read

**Decision**: `Move.clarified` is the number of the last change by a clarification that the page showed. Missing or lower than the current one: refused as `stale`, "the document was clarified since you read it". A gate that was never clarified needs no such field, so nothing changes there (SC-003).

## R7. The spending limit

A step that would go over the limit waits today until a person raises it, and it holds the lane. For an optional thing this is wrong: the gate would hang on it.

**Decision**: the unit is told `atLimit: "end"`. It then ends with that reason, and the page offers to raise the limit or to stop. Reservation and price stay as they are.

## R8. Which model

**Decision**: the role `spec-clarifier`, bound when the person starts and not when the feature begins, so that features which are under way can use it. If its model is the one that wrote the specification, KILN takes the first other one that `modelsFor` allows for this role, in the order strongest, standard, cheap. If there is none, the same model asks, and the page says so.

The page is told this before the start. If the settings changed between the page and the button, the start is refused and shows the new model.

## R9. Words of the person

**Decision**: protected are the words in the draft of this gate and those from earlier rounds (`kiln.own-words`). A change of such a part becomes a proposal. "Take it" puts the proposed text into the draft as the person's own words; "Keep mine" drops it.

A comment stays with its part. Its page says "the text has changed since" when a change of that part is later than the comment.

## R10. The next round

**Decision**: the answers are kept for the feature in `kiln.clarified`. The writer is told them as decided, in a section of their own. After it has written, KILN looks for each question with its answer. What is missing is shown at the gate, like changed words of a person. It is no fault that sends the writer back: the person may have asked for the change.

## R11. Taking back

**Decision**: no model. Each answer keeps, for each part, the words before and after. If all parts still say "after", also with the person's own words, KILN puts back "before", removes parts that it added, and removes the entry. If not, it names the parts and changes nothing. The question may be asked again by a later clarification.
