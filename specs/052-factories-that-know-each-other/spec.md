# Feature Specification: Factories that know of each other

**Feature Branch**: `052-factories-that-know-each-other`

**Created**: 2026-12-28

**Status**: approved on 2026-12-28 by human@batorfi, with the designs in [`design/`](./design/README.md)

**Input**: Roadmap row r66, "Factories that know of each other", asked for by human@batorfi on 2026-12-28 after the question "how can we make sure factories are not interferencing with each others?". It closes three gaps: no early warning, conflicts of meaning, and the shared knowledge base of the workshop. It depends on r25, r31, r39, r63 and r64, which are done. The release r32 waits for it. Reserving files, which the row also names, is left out: decided by human@batorfi on 2026-12-28.

## What is there today

Each feature has its own copy of the project on its own branch, so two factories never write into the same files on the disk. At Merge, KILN brings in the newest main, shows where lines conflict, and runs the project's commands again.

Three things are missing. All three were looked at in the code on 2026-12-28, and the third was tried.

- **Nobody is told early.** KILN has a check for files that two factories both change, but it looks for a branch with the factory's name. Since r63 each feature has a branch with its own name, so the check finds nothing. No screen shows its result either.
- **Lines that do not conflict count as fine.** A feature is tested with main, never with another feature that is nearly finished. When one changes what a function does and the other starts to use it, this comes out after the second merge.
- **The workshop's knowledge base takes turns only inside one factory.** In a trial, four processes wrote 60 pages into an invented base at the same moment. 14 pages were not saved to its history, and 5 were missing in its list of pages. With one process nothing was lost.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - I hear early that two features meet (Priority: P1)

Mara approves the work plan of "Retry a failed card payment" in the factory *billing*. Under the tasks she reads that "Vouchers" in the factory *shop-web* also changes `src/checkout/summary.ts`, with which task, and that it is already being built. She lets her feature wait. The gate leaves her list. When "Vouchers" is merged, it comes back and says so.

**Why this priority**: at the plan, waiting or splitting costs minutes. After both are built it costs a day.

**Independent Test**: Two factories on one invented project, with plans that name one file in common, one folder in common, and nothing in common. Read the gates, let one wait, merge the other.

**Acceptance Scenarios**:

1. **Given** another feature of this project is under way, **When** a person decides at the Roadmap gate what begins next, **Then** they see each such feature, its factory, its gate, and the folders it changes. KILN says that it does not know yet which files the new one will change.
2. **Given** a design or a work plan that names a file which another feature also changes, **When** the Architecture or the Work plan gate opens, **Then** the brief names the file, the other feature and factory, its task and how far it is.
3. **Given** two features that change different files of one folder, **When** the gate opens, **Then** this stands there as a remark and not as a warning.
4. **Given** such a meeting, **When** the person lets this feature wait for the other one, **Then** the gate leaves "Needs you", says what it waits for, and comes back when the other one is merged, dropped or stopped, or when the person ends the waiting.
5. **Given** features that meet nowhere, **When** the gate opens, **Then** one line says so.

---

### User Story 2 - Two changes that break each other come out before the merge (Priority: P1)

"Retry a failed card payment" is at Merge. Main has not moved, and no line conflicts. But KILN has put the feature together with "Vouchers", which waits at Verification, and has run the tests of both. One fails: "Vouchers" calls `takePayment` and expects an error when the bank does not answer, and Mara's feature now answers "later". Each of the two passes alone. Mara opens the pull request all the same. "Vouchers" is told, and its worker gets the failing test as soon as Mara's change is in main.

**Why this priority**: it is the gap that nothing in KILN closes today, and the most expensive one to find late.

**Independent Test**: An invented project with two features that change different files. In one pair each passes alone and the two fail together. In a second pair they fit. In a third a line conflicts.

**Acceptance Scenarios**:

1. **Given** a feature before Merge and another whose code is written, **When** the Merge gate opens, **Then** it says for each such feature whether the two fit, and which commands ran on both together.
2. **Given** a test that passes in each feature alone and fails with both, **When** the person reads the gate, **Then** they see the test, the end of its output, and the files of both features that it touches.
3. **Given** a function that one feature changed and the other newly calls, **When** all tests pass, **Then** the gate still names the function and both places, as something to look at.
4. **Given** two features that do not fit, **When** the person approves, **Then** nothing holds them back, and the other feature shows at its next gate what it has to follow.
5. **Given** the first one is merged, **When** the other brings in main, **Then** its worker gets the failing test and the places that belong to it, and no person has to explain it again.
6. **Given** the commands together take long, **When** the feature reaches Merge, **Then** the gate opens without waiting for them and shows that they run.

---

### User Story 3 - What factories learn at the same moment is all kept (Priority: P1)

Three factories finish a feature in the same minute, and each writes what it learned into the workshop's knowledge base. Ben adds a document in the browser meanwhile. Each waits a moment for its turn. Later all four additions stand in the base, in its list and in its history.

**Why this priority**: today pages get lost without anybody noticing. It is the smallest of the three and helps from the first day.

**Independent Test**: Several processes write to one invented base at once, and one of them is killed while it has its turn. Compare pages, list and history.

**Acceptance Scenarios**:

1. **Given** several factories and a person, **When** they write to the same base at once, **Then** each addition is complete: page, list and history.
2. **Given** one has its turn, **When** another wants to write, **Then** it waits and does not fail. If a person waits longer than two seconds, they read who is writing.
3. **Given** a factory is killed in its turn, **When** the next one wants to write, **Then** it goes on within ten seconds, and what the killed one had half written is finished or taken back when it starts again.
4. **Given** pages that are missing in the list from before this feature, **When** KILN writes to the base the next time, **Then** it adds them to the list and says how many.

---

### User Story 4 - I see on one page who works where (Priority: P2)

Ben has four factories on one project. The Factories page says "billing and shop-web both change the checkout". He opens it and sees the two features, the file, both tasks and what each of them can do.

**Why this priority**: it answers the question without waiting for a gate. The gates work without it.

**Independent Test**: Open the page with features that meet, that wait for each other and that meet nowhere. Do the same in the terminal.

**Acceptance Scenarios**:

1. **Given** features that meet, **When** a person opens Factories, **Then** they see each meeting once, with both features, where, and since when.
2. **Given** a worker changes a file that its plan did not name, **When** another feature changes it too, **Then** the meeting shows there and at the next gate of both. No worker is interrupted.
3. **Given** the terminal, **When** a person asks which features meet, **Then** they read the same.

### Edge Cases

- **Factories of different projects.** They never meet in files. Only the turns in the workshop's knowledge base concern them.
- **Two features of one factory.** They are compared like those of two factories.
- **Both wait for each other.** KILN refuses the second wait and says why.
- **The other feature stops, is dropped or sent back to its plan.** The waiting ends, and the gate says what happened. KILN never starts one by itself.
- **Three or more nearly finished features.** Each is tried with this one alone, so that the gate can say which one does not fit. Then all are tried together once.
- **A test that fails now and then.** What fails together is run a second time. If it passes then, the gate says that it is unsteady, and not that the two do not fit.
- **The other feature fails alone.** Then nothing can be said about both, and the gate says that.
- **A project without commands to run, or a language that KILN cannot read.** Lines and files are still compared. The gate names what could not be checked.
- **Files that many features change**, such as a list of dependencies. They count like others. The person can say for a file of this project that it is not worth a warning.
- **A feature changes again after both were tried.** The result is marked as old and tried again before the next gate.
- **The page of another feature is restricted.** Its title and task are not named to somebody who may not read them, only that another feature changes this file.
- **A colleague's factory on another machine.** That is what claims in the team space are for (r31). They stay as they are.

## Requirements *(mandatory)*

### Functional Requirements

**Early warning**

- **FR-001**: KILN MUST know for each feature under way which files it changes: what its design and work plan name, and what its branch has really changed.
- **FR-002**: Two features of one project that change the same file MUST count as a *meeting*. The same folder without a common file MUST count as a remark. Documents that KILN writes for each feature MUST NOT count.
- **FR-003**: The Roadmap gate MUST list the features under way in the same project with factory, gate and folders, and MUST say that the files of the new one are not known yet.
- **FR-004**: The briefs of Architecture, Work plan and Merge MUST name each meeting: the file, the other feature and factory, its task and its gate. Without one they MUST say so in one line.
- **FR-005**: At Work plan and at Merge a person MUST be able to let the feature wait for another one. This decides nothing: the gate stays open, leaves "Needs you", and shows what it waits for.
- **FR-006**: The waiting MUST end when the other feature is merged, dropped or stopped, or when the person ends it. KILN then says what happened and compares again.
- **FR-007**: A meeting that begins while a worker builds MUST show at the next gate of both features and on the Factories page. It MUST NOT stop a worker.
- **FR-008**: A person who may decide at the gates MUST be able to say for a file or folder of the project that it needs no warning, and take this back.

**Together before the merge**

- **FR-009**: When a feature reaches Merge, KILN MUST put it together with main and with each other feature of the project that is past Implementation, in a place of its own. No branch and no copy of a feature MAY change by it.
- **FR-010**: KILN MUST run the project's own commands on both together, with the rules and limits that they have at the gates, and MUST NOT hold up the gate for them.
- **FR-011**: The Merge gate MUST say for each other feature one of: they fit, lines conflict, a command fails only with both, it could not be tried and why, or it runs still.
- **FR-012**: A command that fails only with both MUST be shown with the end of its output and the files of both features that it touches. Before that it MUST have failed twice.
- **FR-013**: For the languages that KILN can read, the gate MUST name what one feature changed or removed and the other newly uses, with both places, also when all commands pass.
- **FR-014**: No result of this MAY hold back a decision. KILN MUST NOT recommend which feature goes first.
- **FR-015**: The other feature MUST show the same finding at its next gate. After the first is merged, its worker MUST get the finding when main is brought in and the same command fails.

**Turns in a knowledge base**

- **FR-016**: Writing to a knowledge base MUST take turns across all factories, commands and pages of this machine. One turn holds the page, the list and the history.
- **FR-017**: A writer MUST wait for its turn and not fail. No model is asked and nothing is fetched during a turn.
- **FR-018**: The turn of a writer that is gone MUST be free within ten seconds. What it left half written MUST be finished or taken back, and MUST NOT get into somebody else's change.
- **FR-019**: What a person changed in a base by hand and has not saved MUST stay as it is.
- **FR-020**: Pages that KILN wrote and that are missing in the list MUST be added to it, and KILN MUST say how many.

**Seeing it, and the record**

- **FR-021**: The Factories page MUST show each meeting of this machine once, and who waits for whom. The terminal MUST show the same.
- **FR-022**: All of this MUST work without a model, and MUST cost nothing but time on this machine.
- **FR-023**: The record MUST hold each meeting, each wait with who began and ended it, and each trial of two features with its result. It MUST NOT hold code or output.

### Key Entities

- **Meeting**: two features of one project and the files that both change, with where it is known from: a plan or a branch.
- **Wait**: a feature, the one it waits for, who said so, and how it ended.
- **Trial of two**: the state of both features and of main, which commands ran, and the result.
- **Turn**: who may write to a knowledge base now, and since when.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In an invented project with 10 pairs of features, 5 of which change a common file, the Work plan gate names all 5 and warns of none of the others.
- **SC-002**: Of 6 prepared pairs that pass alone and break together without a conflict of lines, all 6 are named at Merge before anything is pushed. Of 6 that fit, none is said to fail.
- **SC-003**: Four processes write 60 pages to one base at once, ten times. All 600 pages are in the base, in its list and in its history.
- **SC-004**: A writer is killed at every point of its turn. The next one writes within ten seconds, and no page is half there.
- **SC-005**: The Merge gate opens as fast as before. A person reads there in under a minute which other feature does not fit, and why.
- **SC-006**: With four features under way, comparing their files takes less than a second and is not noticed at any gate.
- **SC-007**: Everything can be done with the keyboard, at a width of 390 pixels, and in the terminal.

## Assumptions

- **No file can be reserved.** A person sees the meeting and decides. If warnings turn out not to be enough, reserving can be added later.
- **A feature counts as nearly finished when it is past Implementation**: its code is written and its commands pass. Before that, a failing test would mostly say that it is not finished.
- **Architecture is one gate more than the roadmap row names.** The design already names files, and a warning there comes a gate earlier.
- **Only the project's own tests can find what breaks.** Where no test looks, KILN shows what one feature changed and the other uses (FR-013), and says no more than that.
- **The trials use this machine**, one after the other and behind the work of the factories, so that they slow none of them down.
- **The old check** for common files is replaced and not kept beside this.
- **For the product requirements** this is new, and was approved with this specification: "WORK-7 (Must): features of one machine know of each other. A person hears at the plan that two features change the same files, and before a merge whether nearly finished features work together. What several factories write into a shared knowledge base at once is all kept."
