# Feature Specification: The release of KILN

**Feature Branch**: `r32-release`

**Created**: 2026-12-29

**Status**: approved by human@batorfi on 2026-12-29, with the designs in [`design/`](./design/README.md)

**Input**: Roadmap row r32, "Cut the kiln-v1 release": an installer, documents for newcomers, a demo factory, a release manifest and a version tag. Put on hold by human@batorfi on 2026-12-26 and brought back on 2026-12-29. All rows that it waits for are done. Added by human@batorfi on 2026-12-29, while this was written: "make sure kiln can be updated from github".

## What is there today

KILN works, and only from its source folder. Whoever wants it copies the repository with git, fetches its parts, and types `npm run kiln --` before every command. In the rehearsal of 2026-12-29 a feature went through all twelve gates that way, to a merged pull request.

On 2026-12-29 KILN was packed and started from another, write-protected folder with an empty home folder. What was found:

- **It runs.** Nothing has to be compiled. Packed it is 19 MB, unpacked 124 MB.
- **It keeps your things inside its own program.** The settings, the agents, the list of factories and a knowledge base stand by default in the folder of the program. A new version would lie on top of them. This is the main work of this feature.
- **It cannot say which version it is.** `kiln --version` and `kiln help` are unknown. `kiln` alone prints several screens of usage with internal numbers.
- **Most commands ask which factory is meant**, also when there is only one.
- **The demo cannot be looked at.** It exists since r28 as one file that is copied. It was made before the gates had documents, no page leads to it, and in a packed KILN the command ends in a fault.
- **An empty account with the host of the models stops a feature in the middle.** That happened in the rehearsal and in the trial of r69. KILN does not look before.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - I get KILN with one line (Priority: P1)

Anna has a Mac and heard of KILN from a colleague. She copies one line from the first page of the project into her terminal. KILN says what it will put where, fetches itself, checks that what came is what was published, and tells her that Spec Kit is missing and which line gets it. Then she types `kiln init`, and setup opens in the browser.

**Why this priority**: without it nobody but us uses KILN.

**Independent Test**: A Mac account that never saw KILN. Follow the first page and nothing else until setup is open.

**Acceptance Scenarios**:

1. **Given** a Mac with git and Node, **When** a person runs the line, **Then** the command `kiln` works in a new terminal, and no password was asked for.
2. **Given** something that KILN needs is missing or too old, **When** the line runs, **Then** it names it with the line that gets it, and installs nothing of the system by itself.
3. **Given** what was fetched is not what was published, **When** it is checked, **Then** nothing is installed and the reason is said.
4. **Given** a person who does not run lines from the internet, **When** they read on, **Then** the same is described in steps that they can check one by one.
5. **Given** any other system than a Mac with Apple silicon, **When** the line runs, **Then** it says that KILN is not tried there, and stops.

---

### User Story 2 - From nothing to my first decision in an hour (Priority: P1)

Anna follows setup: her machine, the models, the workshop, her project. She reads the constitution that KILN drafts and approves it. The planner proposes three features. She takes the first, and has decided her first Roadmap gate. It is 45 minutes since she copied the line.

**Why this priority**: it is what the release promises, and how it is proven.

**Independent Test**: Somebody who did not build KILN, on a project of their own, with the documents for newcomers and nobody to ask. Take the time, and write down where they stopped.

**Acceptance Scenarios**:

1. **Given** the documents for newcomers, **When** a person follows them, **Then** every line in them works as it is written, and every word that KILN uses in its own way is explained where it comes first.
2. **Given** one factory, **When** a person types a command for it, **Then** they need not say which. With several, KILN names them and asks.
3. **Given** models elsewhere, **When** a feature is about to begin, **Then** KILN says what the account with the host still has, and warns when it is less than the limit of the feature.
4. **Given** `kiln` alone or `kiln help`, **When** a person runs it, **Then** they get one screen: what to do first, what to do each day, and how to find the rest.
5. **Given** a command that is not known, **When** a person types it, **Then** KILN names the nearest one and does not print everything.

---

### User Story 3 - I look at a finished feature first (Priority: P2)

Ben wants to know what he is getting into. On the first page of setup he takes "Look at a finished feature first". He walks through a small shop's feature: what each gate asked, which documents stood there, what the judges objected to, what was decided, what was built and what it cost. Nothing runs and nothing costs. Then he goes back to setup.

**Why this priority**: it shows in five minutes what KILN is. But one can start without it.

**Independent Test**: On a machine without any model, open the demo and go from the Roadmap gate to Merge.

**Acceptance Scenarios**:

1. **Given** KILN is installed and nothing is set up, **When** a person asks for the demo, **Then** KILN says how large it is, fetches it after a yes, and opens it.
2. **Given** the demo, **When** a person goes through it, **Then** they see all twelve gates of one feature with a screen, each with its document, what the judge said and what was decided.
3. **Given** the demo is open, **When** a person tries to decide or change something, **Then** nothing can be decided, and every page says that this is a demo.
4. **Given** the demo is no longer wanted, **When** the person removes it, **Then** nothing of it stays, and it never was in the own workshop, its record or its costs.

---

### User Story 4 - I update KILN from GitHub, and my things stay (Priority: P1)

Two months later Anna opens Health and presses "Look for a new version", or types `kiln update`. KILN asks its release page on GitHub and says what is new, that two agent files changed of which she has changed one herself, and that a feature is waiting at a gate. She says yes. The new version is there, her settings, factories and knowledge are untouched, and the feature waits where it was. When something is wrong she goes back with one command.

**Why this priority**: asked for by the user, and the first release decides where a person's things lie. That cannot be put right later without moving them.

**Independent Test**: Install one version, set up a factory, bring a feature to a gate, change an agent file, install the next version. Compare everything of the person before and after. Go back.

**Acceptance Scenarios**:

1. **Given** an installed KILN, **When** anything is set up, changed or built with it, **Then** nothing is written into the folder of the program.
2. **Given** a newer version on GitHub, **When** a person asks for it on the page or in the terminal, **Then** they see what is new and what it needs, and after a yes it is fetched from there, checked and installed.
3. **Given** a step runs, **When** the person updates, **Then** KILN says so and updates only when nothing runs any more.
4. **Given** the new version keeps its record in another form, **When** it opens a factory the first time, **Then** it keeps a copy of the old one. An older version refuses a record that it cannot read, and changes nothing.
5. **Given** an agent file that the person changed, **When** KILN has a newer one, **Then** theirs stays and the difference is shown, as today.
6. **Given** KILN that runs from its source folder, **When** the person updates, **Then** it takes the newest from the main branch on GitHub and says what came. With changes of the person in that folder it changes nothing and says which files they are.
7. **Given** GitHub cannot be reached, **When** a person asks, **Then** KILN says so and works on as before.
8. **Given** a person who wants to be rid of KILN, **When** they run `kiln uninstall`, **Then** the program goes, and KILN says where their workshop lies and leaves it.

---

### User Story 5 - We publish a release that we can stand behind (Priority: P1)

All checks passed. One command makes the package and a list of what is in it, from a clean copy of exactly one commit. A second one installs that package on an empty account and walks a feature through it with played models. The person reads the notes and says yes. Then the release stands on GitHub.

**Why this priority**: what is once fetched by others cannot be taken back.

**Independent Test**: Make the package twice from the same commit: it is the same. Put a wrong file, a key and a failing test in: each stops it.

**Acceptance Scenarios**:

1. **Given** a commit on the main branch, **When** the package is made, **Then** a list beside it names the version, the commit, every file with its checksum, the parts of others with their licences, and the checks that passed.
2. **Given** a key, an email address, a path of somebody's machine or a file that does not belong there, **When** the package is made, **Then** it stops and names it.
3. **Given** the package, **When** it is tried, **Then** what is tried is the package itself and not the source folder.
4. **Given** all is well, **When** it is to be published, **Then** a person says yes to exactly this version. Nothing publishes by itself.
5. **Given** a published version with a serious fault, **When** it is withdrawn, **Then** the line installs the version before it, and the release page says why.

### Edge Cases

- **The connection breaks while it is fetched.** Nothing half stands there. The line can be run again.
- **KILN is there already.** The line says which version, and offers the newer one.
- **`kiln` means something else on this machine.** The installer says so and does not take its place.
- **The folder for commands is not known to the terminal.** The installer gives the one line that makes it known, and does not change the person's files unasked.
- **A machine without a connection.** The package can be brought there as a file and installed from it.
- **Not enough memory for models on the machine.** Setup says so plainly and shows the way with models elsewhere, as today.
- **KILN from its source folder.** It works as today, with its things where they are. Both can be on one machine; `kiln --version` says which one runs.
- **An update that is started on the page.** KILN ends, starts again as the new version, and the page comes back by itself. When the new one does not start, the old one does.
- **Two versions at once.** Only one runs a workshop. The other is refused with the version that holds it.
- **The host does not say what an account has left.** KILN says that it does not know, and goes on.
- **The Claude Code plugin.** It finds an installed KILN without a setting, and says when the versions do not fit.

## Requirements *(mandatory)*

### Functional Requirements

**Getting it**

- **FR-001**: One line on the first page of the project MUST install KILN for the person who runs it, without a password of the machine and without an account.
- **FR-002**: The installer MUST say before it begins what it puts where, and MUST put nothing anywhere else. `kiln` MUST work from every folder in a new terminal window: where the terminal does not know the folder of the command, the installer adds one line to its settings, names the file before, and `kiln uninstall` removes the line (asked for by the person on 2027-01-02).
- **FR-003**: It MUST check git, Node and Spec Kit, name what is missing with the line that gets it, and MUST NOT install any of them.
- **FR-004**: It MUST compare what it fetched with the published checksum, and install nothing when they differ.
- **FR-005**: It MUST leave either a working version or what was there before, at whatever moment it is broken off.
- **FR-006**: It MUST install from a file as well, and the steps MUST also be described one by one.
- **FR-007**: `kiln uninstall` MUST remove the program and nothing of the person's.

**Where things lie**

- **FR-008**: An installed KILN MUST keep settings, agents, factories, knowledge, notebooks and records in one folder of the person, `~/kiln` unless they choose another. It MUST work with a program folder that it cannot write to.
- **FR-009**: Everything that KILN brings with it MUST be read from the program. The person's own files MUST be made from it once and never written over.
- **FR-010**: KILN from its source folder MUST keep its places as they are.

**Finding one's way**

- **FR-011**: `kiln --version` MUST say the version, the commit, and whether it is installed or runs from source. Health and the file for reporting a fault MUST say the same.
- **FR-012**: `kiln` and `kiln help` MUST fit on one screen. `kiln help <word>` MUST show the commands for it. No internal number or name MAY stand in any help text.
- **FR-013**: With one factory no command MAY ask which is meant. A command that is not known MUST be answered with the nearest one.
- **FR-014**: The documents for newcomers MUST be: getting started, the first feature, what it costs and where words go, when something goes wrong, and a list of words. A test MUST run every line in them.
- **FR-015**: Before a feature begins, and in setup, KILN MUST say what the account with the host of the models has left when the host tells it, and warn when it is less than the limit of the feature.

**The demo**

- **FR-016**: The demo MUST be one feature with a screen, from the Roadmap gate to Merge, with the documents, judgements, decisions, steps and costs that a real one has.
- **FR-017**: It MUST be fetched only after a yes, checked like the program, kept apart from the workshop, and removable.
- **FR-018**: It MUST be open to reading on KILN's own pages, before anything is set up, and MUST NOT let anybody decide, change or start anything. Every page MUST say that it is a demo.
- **FR-019**: It MUST hold no real name, address, key or path.

**A new version**

- **FR-020**: A person MUST be able to update KILN from its releases on GitHub, with `kiln update` and on the page Health. It MUST show what is new and what it needs, ask, check what it fetched against the published checksum, and install beside the version that is there. No account at GitHub MUST be needed.
- **FR-021**: A person MUST be able to return to the version before, with `kiln update --back` and on the page. When that version cannot read what was written since, KILN MUST offer the copy it kept, and first name what was decided and built since and would be missing.
- **FR-022**: KILN MUST NOT look for a new version by itself, unless the person switches on "look once a week". That is off at first, sends nothing but the question, and never installs.
- **FR-023**: KILN from its source folder MUST update from the main branch on GitHub, and MUST NOT touch a folder that holds changes or stands on another branch.
- **FR-024**: It MUST NOT change versions while a step runs.
- **FR-025**: A newer version MUST open what an older one of the same first number has written. Before it changes the form of a record it MUST keep a copy. An older version MUST refuse what it does not know.

**Publishing**

- **FR-026**: The package MUST be made from one commit without changes beside it, and MUST be the same when made again.
- **FR-027**: It MUST hold only what KILN needs to run, with its licence and those of others.
- **FR-028**: It MUST stop on keys, email addresses, paths of a machine and unknown files.
- **FR-029**: A list MUST go with it: version, commit, files with checksums, parts of others with licences, the oldest Node, the system, and which checks passed.
- **FR-030**: The package itself MUST be tried before it is published: installed on an empty account, set up, a feature with played models to Merge, updated, taken back, removed.
- **FR-031**: Only a person MUST be able to publish, for one named version. The version tag and the notes MUST be made with it. The notes of all versions MUST stand in one file of the repository, and GitHub, the update in the terminal and the update on the page MUST show the same words (asked for by the person on 2027-01-02).
- **FR-032**: The product documents MUST say what the release holds, what was never tried, and what is known to be wrong.

### Key Entities

- **Package**: KILN of one version as one file.
- **List of the release**: what is in the package, from which commit, and what was checked.
- **Program folder**: where a version lies. The person's things are never in it.
- **KILN home**: the one folder with all that is the person's.
- **Demo**: a finished feature to read, apart from everything else.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Somebody who did not build KILN gets from the first page to their first decided Roadmap gate on a project of their own in under an hour, with nobody to ask. The time to fetch models for the machine is told apart.
- **SC-002**: From the line to an open setup takes under three minutes with git, Node and Spec Kit there.
- **SC-003**: After setup, a feature to Merge, an update and the way back, not one file in the program folder has changed.
- **SC-004**: An update leaves every file and every record of the person as it was, apart from the ones that KILN named before.
- **SC-005**: The installer is broken off at each of its steps. Each time either the version before works or none is there, and running it again succeeds.
- **SC-006**: Every line in the documents for newcomers runs as written, on an empty account.
- **SC-007**: The demo is open two minutes after it was asked for, on a machine without models, and nothing in it can be decided.
- **SC-008**: Two packages from one commit are the same. Each of five prepared mistakes stops the making.
- **SC-009**: While KILN is used with models on the machine only, nothing is sent anywhere after the installation, unless a person asks for a new version or switched on that KILN looks.
- **SC-010**: From "Look for a new version" to the new version running takes under two minutes on an ordinary connection, also when it is started on the page.
- **SC-011**: The new pages can be used with the keyboard and at a width of 390 pixels.

## Assumptions

- **The package lies on GitHub, on the release page of KILN's own repository, and is fetched with one line.** It needs no new account, KILN runs as it is, and the file can be checked. The other ways are worse now: the name `kiln` is taken on npm, KILN would have to be translated first because Node does not run its files from there, and a publisher's account would be needed; Homebrew needs a second repository to look after. Both can follow.
- **Macs with Apple silicon only.** All that was tried ran there. KILN has the parts for Linux, and nobody has walked a feature on it. Linux follows once somebody has.
- **The first version is 0.1.1**, as the person decided on 2026-12-29 (first planned: 1.0.0 after a 1.0.0-rc.1). Nothing is published before it. The newcomer of SC-001 tries 0.1.1, and what they stumble over is put right in the next one.
- **The demo is made anew**, for the invented tea shop, with played models and invented people. The rehearsal of 2026-12-29 would be more real, but it holds the decisions of a real person, and they would be public for good.
- **`~/kiln`** is the folder that the concept of first run names, and it can be chosen in setup.
- **What was set up from the source folder stays there.** Moving such a workshop into an installed KILN is not part of this.
- **What is not part of it**: a background service, installing new versions by itself, sending faults or numbers to us, Windows, an app with an icon.
- **No new requirement is needed.** SETUP-1 to SETUP-11 and M14 of the product requirements cover it. FR-015 goes beyond SETUP-3 and joins it with this approval.
- **A person is needed for SC-001, and a feature of theirs costs money** if their models are elsewhere. Who it is, the user says.
