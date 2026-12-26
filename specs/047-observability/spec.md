# Feature Specification: Observability in full

**Feature Branch**: `047-observability`

**Created**: 2026-12-26

**Status**: Draft, for review

**Input**: Roadmap row r36 — "Observability in full". PRD requirements OBS-2, OBS-4, EVT-6 and GATE-7. Proven when there is one trace per feature, insights with counts and sample sizes, and time travel to any moment. Screens S16 (Insights) and S13 (Flows, read-only). Concepts: `docs/concepts/insights.md`, `docs/concepts/the-record.md`, `docs/concepts/web-front-door.md` §6.6 to §6.8. The row it depends on (r27) is done. The release r32 depends on this row.

## What is there today

Looked up in the code on 2026-12-26.

- **A feature's record exists** (r61): its gates with rounds, moves and deciders, its steps, its requests to models, and two sums: time worked and time waited. It does not say how both spread over the gates, and shows no path.
- **Every entry of the record can be read** one by one, and KILN can say whether a record is whole. It cannot show a factory as it was at an earlier entry.
- **There is no trace.** Each event has a field for one, and it is always empty.
- **There are no insights**, and no page for them.
- **Flows can be written and checked**, but no page shows them.

What the record can tell decides what can be measured honestly:

| The record holds | It does not hold |
|---|---|
| when a gate opened and was settled, by which move, by whom | how long somebody had a brief open |
| when a step was queued, began and ended, or failed | how much of a step was loading a model |
| each request to a model: role, model, place, tokens, cost | when a request began, and which step made it |
| whether a round of fixes passed, and how many there were | how many findings a judge had. They are in the result of its step, which has no severity |
| when a model got the lane, when it changed, when it was given back | why the lane was idle |
| that a tool of a step ran, with the step's own data | when it ran |
| | problems found after a merge |

So some measures of the concept cannot be computed, and others only from now on.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Where the time of a feature went (Priority: P1)

A feature took five days. Its engineer opens it and sees its journey: gate by gate, each round with its decision, and beside it how long KILN worked and how long the gate waited. Two rounds of Code review went back to the build. Most of the five days, two briefs waited overnight. The page says so and blames nobody.

**Why this priority**: it needs nothing that is not recorded already, and it is what people ask first.

**Independent Test**: Walk prepared features through approvals, revisions, a restart, a skipped gate, a gate that does not apply, a handed-over tail and a crash. Compare each number with one worked out by hand from the events.

**Acceptance Scenarios**:

1. **Given** a feature, **When** its journey is opened, **Then** every gate is shown with every round, its move, who decided and when.
2. **Given** a gate that sent work back, **When** the journey is shown, **Then** it says where to, and which gates were passed again because of it.
3. **Given** each gate, **When** its times are shown, **Then** work of KILN and waiting for a person are apart, and time that is neither is named and not added to one of them.
4. **Given** a feature under way, **When** its journey is opened, **Then** the gates ahead are shown as ahead, without a guess when they come.
5. **Given** an archived feature whose archive file is gone, **When** its journey is opened, **Then** everything from the record is there, and what is missing is named.

---

### User Story 2 - Numbers one can trust (Priority: P1)

An engineer opens *Insights*. Code review sent work back in 4 of 6 cases, and KILN says that this is a small sample. For UI review there were three cases, so KILN lists them and gives no rate. They press the number and see the six features behind it. Beside each measure stands how it is defined. A measure that KILN cannot compute is named, with the reason.

**Why this priority**: it is the second part of the proof, and a wrong or proud number does more harm than none.

**Independent Test**: Give prepared records with 0, 4, 5, 19 and 20 cases of each measure. Compare every figure, its count and its cases with those worked out by hand.

**Acceptance Scenarios**:

1. **Given** fewer than five cases, **When** a measure is shown, **Then** the cases are listed and can be opened, without a rate, a chart or a trend.
2. **Given** 5 to 19 cases, **Then** a rate stands with its count and the words *small sample*, without a trend.
3. **Given** 20 cases or more, **Then** a trend may be shown, always with the count.
4. **Given** any number, **When** it is pressed, **Then** the features and entries of the record behind it are shown, and their number is the count.
5. **Given** any measure, **When** it is shown, **Then** its definition stands beside it in one or two sentences.
6. **Given** other people's decisions, **When** insights are shown, **Then** no person is named or compared. A person's own figures are shown to them alone.
7. **Given** data that began to be recorded later, **When** a measure uses it, **Then** it says from when on it counts.
8. **Given** any figure, **When** it changes, **Then** KILN changes nothing, asks for nothing and reminds nobody.

---

### User Story 3 - The factory as it was (Priority: P2)

The machine stopped at night. In the morning an engineer opens the record, chooses 03:12, and sees the factory at that moment: which step ran, which gates waited, which model had the lane. They go on entry by entry and see how it went on. Nothing can be decided there, and it is always clear that this is the past.

**Why this priority**: it explains incidents, and it proves that everything shown comes from the record.

**Independent Test**: While a prepared factory works, keep what its overview and features show after each entry. Afterwards go to each entry and compare.

**Acceptance Scenarios**:

1. **Given** a record, **When** a moment or an entry is chosen, **Then** the overview of that factory and each of its features are shown as they were after that entry.
2. **Given** a moment in the past, **When** anything is shown, **Then** the page says which moment it is, offers no decision or change, and leads back to now with one press.
3. **Given** something that the record does not keep for the past, such as the name a feature had then, **When** it is shown, **Then** KILN says that this is from today, or that it is not known.
4. **Given** several factories, **When** a time is chosen for the workshop, **Then** each is shown as it was at that time.
5. **Given** an entry, **When** a person asks why it happened, **Then** the entries that led to it are shown, back to the first one that the record names.

---

### User Story 4 - What a feature did, step by step (Priority: P2)

A build took three hours. The engineer opens the trace of the feature: gates, in them the steps, in them the requests to models and the tools they used, on one line of time. One step made forty requests. They open it, and see the longest of them, with tokens and cost and without a word of what was asked.

**Why this priority**: it is the first part of the proof. It needs new data, so it is useful only for features from now on.

**Independent Test**: Run a prepared feature with known steps, requests and tools, also with a stop in the middle. Compare the trace with what was run.

**Acceptance Scenarios**:

1. **Given** a feature that began after this row, **When** its trace is opened, **Then** each request to a model and each tool stands in its step, and each step in its gate, with begin and end.
2. **Given** an older feature, **When** its trace is opened, **Then** gates and steps have their times, requests stand with the feature, and KILN says why.
3. **Given** a part of a trace, **When** it is opened, **Then** its entries in the record are shown, and an entry leads to its part of the trace.
4. **Given** any trace, **When** it is read, stored or exported, **Then** it holds no text of a question, an answer, a file or a tool's arguments.
5. **Given** details of a trace that are gone, **When** the feature is opened, **Then** its journey and every measure of decisions are complete without them.

---

### User Story 5 - The flows, to look at (Priority: P3)

Before the Roadmap gate, an engineer looks at what a feature will pass through. *Flows* shows the standard flow and the team's own, gate by gate: which are always there, which can be skipped, which join only for certain paths, which judge looks and what a person may decide.

**Why this priority**: useful and small. No other part depends on it.

**Independent Test**: Compare the page with prepared flow files, among them a broken one.

**Acceptance Scenarios**:

1. **Given** the workshop's flows, **When** the page is opened, **Then** each is shown with its gates in order, and added gates stand out by more than colour.
2. **Given** a gate, **When** it is opened, **Then** its question, its judge, its moves, and when it applies are shown in words.
3. **Given** a flow file with a mistake, **When** the page is opened, **Then** the mistake is told in words, and the other flows are shown.
4. **Given** the page, **When** somebody looks for a way to change a flow, **Then** it says that flows are changed in their files.

---

### User Story 6 - Into one's own tools (Priority: P3)

An engineer already looks at other programs with a collector on their machine. They turn the export on for one factory, after KILN has shown exactly what it sends. From then on traces arrive there. When the collector is gone, the factory goes on as if nothing had happened.

**Why this priority**: part of the requirement, for few people, and everything can be seen without it.

**Independent Test**: A played collector receives a prepared feature. Compare what arrives with the trace. Take the collector away, and let it answer slowly.

**Acceptance Scenarios**:

1. **Given** a new workshop, **Then** nothing is exported.
2. **Given** a person who may change the settings, **When** they turn the export on, **Then** KILN shows what is sent and where, and begins only after a second yes. Both are in the record.
3. **Given** a collector that is not on this machine, **When** it is named, **Then** KILN refuses it and says why.
4. **Given** a collector that does not answer, **When** features go on, **Then** none waits for it, and Health says that the export is not arriving.

### Edge Cases

- **A clock that was set back** while KILN worked: a time below zero is not shown. The measure leaves the case out and says so.
- **A crash in the middle of a step**: the time in which KILN did not run is neither work nor waiting for a person.
- **Two steps at the same time**: work is counted once for the clock of a feature, and by step in the trace. The page says which of the two it shows.
- **A gate settled by delegation** is no waiting for a person, and stands apart.
- **Features that were given up or not admitted** count where a measure says so, and are not silently left out.
- **A changed flow**: gates of different flows with the same name are not added together without saying so.
- **A factory that was taken off the list**: its features stay out of the insights of the workshop, and the page says how many factories it counts.
- **A large record** of 100,000 entries stays usable, both for insights and for going to a moment.
- **A record that is not whole**: insights and the past say so before they show anything.
- **Nothing recorded yet**: each page says what will be there and shows no example numbers.

## Requirements *(mandatory)*

### Functional Requirements

**The journey of a feature**

- **FR-001**: KILN MUST show, for each feature, every gate with every round, its move, its decider, its times, and where work went back to, from the record alone.
- **FR-002**: For each gate and for the whole feature, it MUST show apart: work of KILN, waiting for a person, and time that was neither.
- **FR-003**: The same MUST be available in the terminal.

**Insights**

- **FR-010**: Each measure MUST be computed from the record, have a written definition beside it, and show its count.
- **FR-011**: One threshold MUST hold everywhere: fewer than 5 cases are listed, 5 to 19 get a rate with its count and *small sample*, trends begin at 20.
- **FR-012**: Each number MUST lead to the features and entries behind it.
- **FR-013**: The measures of this row MUST be:
  - **People and gates**: how long a gate waits, how often it sends work back, how often it opened again, how many gates were passed by delegation, and how often an objection ended one.
  - **Time**: from admission to merge, per gate and per kind of step, and the gate or step with the largest share.
  - **Models**: requests, tokens and cost per feature, role, model and place; failed steps; and time per step.
  - **Judges**: how often each objected, how often work went back after it, and how often a person approved in spite of it.
  - **Fixes**: how many rounds verification needed, and how often they passed before the limit.
  - **Flows**: how often gates that depend on a condition applied.
- **FR-014**: Measures of the concept that the record cannot support MUST be named on the page with the reason, and MUST NOT be estimated.
- **FR-015**: Where measures need facts that are not recorded today, KILN MUST record them from now on, as numbers and without content: when each request to a model and each tool began and ended, which step made it, and how many findings a judge had.
- **FR-016**: KILN MUST NOT name, compare or order people. A person's own figures MUST be shown to them alone.
- **FR-017**: Nothing in KILN MUST act on an insight: no gate, model, rule, reminder or order of work.
- **FR-018**: Insights MUST be available for one factory and for all of the workshop, and for a chosen time.
- **FR-019**: A comparison of models or places MUST be of the same role, and MUST say when the cases are too few or too different.
- **FR-020**: The brief of a gate MUST show how long this gate usually waits and how often it sends work back, under the same threshold, and only as something to know.
- **FR-021**: KILN MUST NOT show a combined score of any kind.

**The past**

- **FR-030**: KILN MUST show a factory's overview and any of its features as they were after any entry of its record.
- **FR-031**: A page of the past MUST name its moment, offer nothing that decides or changes, and lead back to now.
- **FR-032**: What the record does not keep MUST be marked as from today or as not known.
- **FR-033**: The workshop MUST be shown as of a time, with each factory at its own entry.
- **FR-034**: For an entry, KILN MUST show the chain of entries that led to it.
- **FR-035**: Showing the last entry as the past MUST give the same as showing now.

**Traces**

- **FR-040**: Each feature MUST have one trace: feature, gate, step, request to a model, tool.
- **FR-041**: Entries of the record and parts of the trace MUST lead to each other.
- **FR-042**: A trace MUST hold no content. It MUST NOT be needed for any decision, any gate or any measure of decisions.
- **FR-043**: Details of traces MAY age out. How long they are kept MUST be told, and a person MUST be able to change it.

**Export**

- **FR-050**: Export MUST be off until a person who may change settings turns it on for a factory, after they were shown what is sent and where.
- **FR-051**: It MUST go only to a collector on this machine, in the common open form for traces, and carry nothing that the record marks as private.
- **FR-052**: A collector that is slow or gone MUST NOT delay or stop any work.

**Flows**

- **FR-060**: KILN MUST show every flow of the workshop with its gates, in words, and changes nothing there.

**Limits of this row**

- **FR-070**: Every new page MUST have its command, and every new command its place in the browser or a stated reason why not.
- **FR-071**: Charts MUST have a table with the same numbers, and MUST NOT rely on colour alone.
- **FR-072**: Reading insights, traces or the past MUST change nothing, and MUST NOT slow down the work of a factory noticeably.
- **FR-073**: This row MUST NOT build: a comparison between workshops, targets, insights about hosts (r37) or knowledge use, an editor for flows, or an export to another machine.

### Key Entities

- **Journey**: the gates of one feature in the order they were passed, with rounds, decisions and times.
- **Measure**: a name, a definition, the cases it counts, and since when its data is recorded.
- **Case**: one thing that a measure counts, such as one decision at one gate, with its entries in the record.
- **Moment**: an entry of one factory's record, or a time for the whole workshop.
- **Trace**: the parts of a feature with begin and end, one inside the other. It is not part of the record.
- **Export setting**: for which factory, to which collector, who turned it on and when.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: For ten prepared features, every number of the journey is the one worked out by hand from the events.
- **SC-002**: Of all measures with 0, 4, 5, 19 and 20 prepared cases, each is shown in the form its count allows, and none in another.
- **SC-003**: For every number on the page, the count of cases that it leads to is its count.
- **SC-004**: At every entry of a prepared record, the factory and its features are shown as they were shown live at that entry.
- **SC-005**: For a prepared feature with known steps, requests and tools, the trace holds each of them exactly once, in its place, also after a stop.
- **SC-006**: Of phrases and names planted in questions, answers, files, arguments and notes, none is in a trace, an insight or an export.
- **SC-007**: With a record of 100,000 entries, insights are there within three seconds when they are opened again, and any moment within three seconds.
- **SC-008**: With the export turned off, nothing is sent. With a collector that does not answer, a feature takes no longer than without export.
- **SC-009**: Someone who has not used Insights says correctly, for five numbers, how many cases stand behind each and what it means. A person has to try this.
- **SC-010**: Nobody finds a figure about another person on any page. A second person has to look.

## Assumptions

The author's own calls, open to change on review.

1. **The order of building**: the journey, then insights from what is recorded today, then the past, then traces with their new data and the export, then flows. Each part is usable without the next and can have its own pull request.
2. **New designs are needed** for the journey, Insights, the past, the trace and Flows. The mockups 16, 17, 18, 52 and 72 in the concepts give direction. The charter gives S13 and S16 no wireframe. They are drawn for approval before the plan.
3. **Few cases will be the rule.** Most workshops have fewer than twenty features for a long time. The pages are designed for lists first and for charts second.
4. **The threshold is fixed** at 5 and 20 in this row. The concept lets a workshop change it; nobody has asked for that.
5. **A judge's findings are counted, not weighed.** Judges give no severity, so *major finding* in the concept becomes *objection*.
6. **"Confirmed" findings and problems after a merge are left out**, since the record does not say which finding led to which change.
7. **The insights of one's own decisions** are for the person that KILN knows on this machine. That is a courtesy and no wall: whoever can read the record can read who decided.

## Questions for you

1. **May KILN record more from now on?** It would note when each request to a model and each tool began and ended, which step made it, and how many findings a judge had. Only numbers and names of tools, never content. Without this there is no real trace. *Suggested: yes.*
2. **May targets and the comparison between workshops wait?** Both are in the PRD (OBS-4). Targets need more cases than a new workshop has, and the comparison needs three workshops that share their numbers. *Suggested: yes, both after the release, as their own roadmap row.*
3. **Shall the export be built now?** It is off by default and goes only to a program on the same machine. The PRD says "an allowed collector", which could also mean another machine. *Suggested: yes, now, and only to this machine.*
