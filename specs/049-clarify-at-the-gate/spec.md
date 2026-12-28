# Feature Specification: Clarify at the Specification gate

**Feature Branch**: `049-clarify-at-the-gate`

**Created**: 2026-12-28

**Status**: approved on 2026-12-28 by human@batorfi, with the designs in [`design/`](./design/README.md)

**Input**: Roadmap row r65, "Clarify at the Specification gate", asked for by human@batorfi on 2026-12-28: Spec Kit's clarification can be run at the Specification gate, and it is optional. It depends on r63, which is done. The release r32 waits for it. Concepts: `docs/concepts/the-flow.md`, `the-gate-brief.md`, `first-run.md` §8.1.

## What is there today

At the Specification gate a person reads `spec.md`, answers up to three questions of its writer, comments on parts, changes words and decides. Nobody looks for what the writer did not notice. No judge reads this document, and every later gate measures against it.

Spec Kit has a command for this, `clarify`. It looks through a specification for what is unclear or missing and asks about it. Whoever wants it today has to leave KILN and run it by hand in the feature's copy. KILN then only notices that the file has changed.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - I let KILN ask me what is still unclear (Priority: P1)

Anna has read the specification of "Retry a failed card payment". It looks complete, but she is not sure. She presses "Look for what is unclear". The page has said which model does it, where it runs and what the feature may still spend. After a moment the first question stands above the document, with the reason why it matters and a suggested answer. She writes her own answer. KILN puts it into the document and shows her the sentence that changed. The second question comes. She answers it, takes the suggestion for the third, and stops.

**Why this priority**: it is the feature.

**Independent Test**: In a scratch project with played models, start a clarification, answer two questions, take the suggestion of a third and stop. Compare `spec.md` before and after, in the browser and in the terminal.

**Acceptance Scenarios**:

1. **Given** an open Specification gate, **When** a person starts the clarification, **Then** they see one question at a time, never more than five in all, each with why it matters, a suggested answer and room for their own.
2. **Given** a question, **When** the person answers it, **Then** the answer stands in the document under Clarifications and in each part that it changes, and the page shows these changes before the next question.
3. **Given** a question, **When** the person takes the suggestion, **Then** the same happens with the suggested answer.
4. **Given** a question, **When** the person stops, **Then** the answers so far stay in the document, and nothing is written about the open question.
5. **Given** nothing important is unclear, **When** the look is over, **Then** KILN says so, names what it looked at, and the document is unchanged.
6. **Given** the gate, **When** the person approves without ever starting it, **Then** everything else is as it is today, and nothing beyond the offer on this page reminds them of it.

---

### User Story 2 - What I have already written stays (Priority: P1)

Before she started, Anna had commented on two requirements and changed a sentence in a third. While she answers the questions, both stay as they are. One answer changes a requirement that she has commented on. Her comment is still there, and says that the text has changed since.

**Why this priority**: losing a person's words is worse than not having the feature.

**Independent Test**: Write comments, own words and answers to the writer's questions, then clarify the same parts and others. Compare each remark before and after, also after a restart.

**Acceptance Scenarios**:

1. **Given** comments and changed words that are not sent yet, **When** a clarification runs, **Then** all of them are kept and still belong to the same parts.
2. **Given** a part that the person has put into their own words, **When** an answer would change it, **Then** KILN leaves these words alone, shows the proposed sentence beside them, and the person takes it or not.
3. **Given** questions of the writer that are still open, **When** the clarification runs, **Then** it does not ask them again, and they still have to be answered before an approval.
4. **Given** the document is sent back afterwards, **When** the writer writes the next version, **Then** each clarified answer is still in it, or the gate says which one is missing.

---

### User Story 3 - I can take an answer back, and nothing gets lost (Priority: P2)

Anna notices that her second answer was wrong. She takes it back, and the sentences are as they were before it. Then her machine restarts in the middle of a question. When KILN is back, the same question waits for her.

**Why this priority**: the answers change the measure of all later gates, so a slip must be easy to repair.

**Independent Test**: Take back each answer in turn, and kill KILN at every point: while it looks, while a question waits, while an answer is written in.

**Acceptance Scenarios**:

1. **Given** an answer that is in the document, **When** the person takes it back, **Then** its entry under Clarifications is gone and each part says again what it said before.
2. **Given** a part has changed again since, **When** the person takes back the older answer, **Then** KILN changes nothing and says which part is in the way.
3. **Given** a crash at any point, **When** KILN starts again, **Then** no answer is lost or written twice, and the same question waits.
4. **Given** the model fails, or the feature's spending limit is reached, **When** this happens, **Then** the gate stays usable, the answers so far stay, and the page says what happened and offers to go on.

### Edge Cases

- **A change that KILN does not accept.** The model changes a part that it did not name, gives a requirement another number, or leaves words of a template. KILN asks it once more. If it is still wrong, only the entry under Clarifications is written, and the page says that the person has to change the part themselves.
- **The person decides while a question is open.** Their move counts, and the question is dropped. While an answer is being written in, a move has to wait these few seconds.
- **The person changes the file in an editor meanwhile.** KILN reads it again before the next question, as it does today before a decision.
- **Two windows.** An answer to a question that is already answered changes nothing and shows the answer that counts.
- **A second clarification.** It can be started again at the same gate, at most three times in one round. It knows the earlier answers and does not ask about them again.
- **Only one model is set up.** The writer's own model asks. The page says that it may miss the same things again.
- **The project has no Spec Kit command `clarify`.** The offer says so and how to add it. Nothing else changes.

## Requirements *(mandatory)*

### Functional Requirements

**Starting and stopping**

- **FR-001**: At an open Specification gate a person MUST be able to start a clarification, in the browser and in the terminal, whether or not they have written comments, words or answers there.
- **FR-002**: Before the start KILN MUST say which model asks, whether it runs elsewhere, and what the feature may still spend.
- **FR-003**: Only a person MUST be able to start it. No step, gate or approval MAY wait for it or remind of it.
- **FR-004**: The person MUST be able to stop at any time. What was answered stays.
- **FR-005**: A clarification MAY be started at most three times in one round of the gate.

**Asking**

- **FR-006**: KILN MUST carry out the project's own command `clarify` of Spec Kit and run its scripts itself, as it does with `specify`.
- **FR-007**: The questions MUST come from another model than the one that wrote the specification, if the project has one. Otherwise the page MUST say that it is the same.
- **FR-008**: The person MUST get one question at a time and at most five in one clarification. Each MUST have a reason why it matters, a suggested answer with its reason, and room for an answer in the person's own words.
- **FR-009**: KILN MUST NOT ask what the writer has asked or what was clarified before.
- **FR-010**: At the end KILN MUST say in at most five lines what is clear now and what is still open.

**Writing it in**

- **FR-011**: Each answer MUST be written into `spec.md` before the next question: once under Clarifications with question, answer and date, and in each part that it changes.
- **FR-012**: The page MUST show each change as before and after, next to the answer that caused it.
- **FR-013**: KILN MUST check the document after each answer as it does after its writer, and MUST refuse a change of a part that was not named. After a refused second try only the entry under Clarifications is written, and the page says so.
- **FR-014**: Comments, own words and answers that are not sent yet MUST be kept. Words of the person MUST NOT be replaced without their yes.
- **FR-015**: While the gate is open the person MUST be able to take back each answer. If a part has changed since, KILN MUST say so and change nothing.
- **FR-016**: When the document is sent back, its writer MUST be told the clarified answers as decisions of the person. KILN MUST name each that is missing in the next version.

**Record**

- **FR-017**: The record MUST hold who started and stopped, how many questions were asked, answered, taken as suggested and taken back, and the cost. It MUST NOT hold the text of questions or answers.
- **FR-018**: After a crash at any point KILN MUST go on with the same question, without losing an answer or writing one twice.
- **FR-019**: The clarification MUST count towards the feature's spending limit.

### Key Entities

- **Clarification**: one run at one gate: who started it, which model asks, its questions and how it ended.
- **Question**: what is unclear, why it matters, the suggested answer and other choices.
- **Answer**: what the person said, the parts it changed, and what they said before.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: A person answers two questions, takes one suggestion and stops. `spec.md` then holds three entries under Clarifications, every named part says the answer, and all other parts are the same letter for letter.
- **SC-002**: In a walk with four comments, two changed sentences and one answer to the writer, all seven remarks are the same after five clarified questions.
- **SC-003**: Another feature goes through the gate without a clarification. Apart from the offer on the gate's page, its pages, record and cost are the same as before this feature existed.
- **SC-004**: A kill at each point of a clarification loses no answer and writes none twice.
- **SC-005**: Of 10 invented specifications with one planted gap each, a real model asks about the gap in at least 8. For two complete specifications it asks at most one question each. *It needs a paid trial, which is asked for first.*
- **SC-006**: Everything can be done with the keyboard, at a width of 390 pixels, and in the terminal.

## Assumptions

- **Which model asks**: a new role, `spec-clarifier`, on the standard model. In KILN's own settings this is Gemini, while the specification is written by Claude Opus. The same role writes the answers into the document.
- **It can begin after comments were left.** Whoever reads closely comments first and then notices that something is missing.
- **Only the Specification gate.** The other document gates keep the questions of their writers.
- The writer's own up to three questions stay as they are.
- Nothing is committed before the approval, as with every other change at a gate.
- One person clarifies at one gate. Several people together stay out, as in r63.
- **For the product requirements** this is new, and was added with the approval of this specification: "GATE-8 (Must): at the Specification gate a person can have the specification questioned. At most five questions, one at a time, each answer written into the document at once. It is optional, and nothing waits for it."
