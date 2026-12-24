# Research: Concept Engineering, part 2 (r60)

Findings are from reading the code on `main` at f501493, and from two small trials. Paths are under `kiln/packages/`.

## Stage 1

### R1. What a feature is pinned to

**Decision**: a new document, `kiln.concept-pin`, one per feature, written in the same commit as `walk.admitted`. It holds the requirements its row serves, and the version of the vision, the PRD and each concept behind those requirements. For each it takes the last version approved no later than the Roadmap gate's decision.

**Why**: every approved version is already a commit in the vault, so a pin only needs numbers. Taking the time of the decision closes the gap between the person's approval and the walk's first step.

**Rejected**: copying pages at admission, as `workshop-pin.ts` does. It keeps one copy for the whole factory, replaced at every admission.

### R2. What a feature's roles are given

**Finding**: today a feature's roles get their instructions, a model and a workspace. `walk.ts` gives them no concept at all.

**Decision**: the step records the pinned ids and versions when it is created. Just before the model is called, a new port, `ConceptsApi`, turns them into text. `workers` puts that text in the message between markers, as background. It gets at most a quarter of the model's context, and names what was left out.

**Why**: the factory's store must not hold a sentence of a concept. Recording versions at creation also means that adopting a newer one reaches later steps only (FR-003).

KILN writes the rule "do not raise findings against this" beside the text itself, so it also holds in configurations with older role files.

### R3. A finding that rests only on a concept

**Finding**: a judge returns a verdict and one free note. There is no list of findings.

**Decision**: `submit-verdict` gains an optional list of findings, each with its text and what it rests on: specification, design, constitution, charter, design system, concept or other. When every basis of a finding is *concept*, the brief marks it. The verdict and the words stay as they are. Without a list, the brief says that no basis was named. KILN does not guess from the note.

**Limit**: a judge can name the wrong basis. The mark helps the person; it is no control.

### R4. Marked rows

**Decision**: computed when the Roadmap gate's brief is read. A row is marked when it has not been admitted, and it serves a requirement which was itself changed, or whose concept has a version newer than the last approval at any Roadmap gate. A new vision or brief is shown as one line and marks no row, unless a requirement links to it.

The gate's `stateVersion` does not change. An extra read there once upset a race test (`full-brief.ts`), and a concept is background, so no move should depend on it.

### R5. What a revision touches

**Decision**: the checks before approval list requirements, waiting rows, features in progress and merged features, from links and pins alone. No model is asked about merged features in this row. Story 3 compares after merges, and its open differences are listed too.

### R6. Rows proposed when the roadmap is shaped again

**Finding**: `kiln roadmap shape` and `alternative` expect a structured reply that no real model conversation can give (r22 research R10). Their proposals also have no field for a row's content.

**Decision**: one new document, `kiln.row-proposal`: add or edit a row, its title, the requirements it serves, a reason, and who proposed it. Shaping asks for JSON and reads it defensively, as `first-draft.ts` does. A person accepts each proposal, which makes the row and a new roadmap version. "Propose a feature" in story 3 uses the same document.

### R7. As-is pages beside to-be pages

**Finding**: `partOf` allows one map and one vocabulary per set, so an as-is map and a to-be map would collide.

**Decision**: as-is concepts have ids that begin with `as-is-`, such as `as-is-map`, and their own folder, `pages/concept/as-is/`. The front matter says `view: as-is`, and the record keeps it. A page without the field is *as it should be*, so r59's sets need no change. A concept already recorded with such a name keeps its part and view. A to-be page may carry `departs-from`.

**Why**: the name itself says which it is, in links, answers and briefs.

### R8. Making the as-is draft

**Decision**: the draft starts like r59's import: the text is in a private draft, and approval is the review. The new origin is *read from the code*.

| Content | Made by | Label |
|---|---|---|
| modules, dependencies, entry points, data stores, tests | KILN, from the scan's facts | *measured* |
| what a part is for, functional areas, meaning of a term | a model, each with a quotation that KILN finds in the code | *inferred* |
| what a document says and the code does not | KILN, from the scan's reconciliation, which gains line numbers | both shown |

The checking is r43's (`explore/src/claims.ts`, `facts.ts`). Its `Material` is made to read a factory's repository as well as a space. An unconfirmed claim is left out and counted. Without a model, KILN still drafts the measured part.

**What leaves**: with a cloud model, code passages would leave the machine. KILN shows the number of files and the model first, and asks for `--yes`. Secrets are withheld as in a scan.

### R9. Drafting again after a newer scan

**Decision**: the new draft starts from the approved page. What the new scan adds, changes or removes becomes suggestions. A person's words are never replaced; a disagreement is a suggestion with its reason. When a person corrects a claim, the page keeps the sentence it replaced, so the same claim is not offered again, also on another machine.

Whether a claim's code has changed is found by comparing the cited lines at the cited commit with the newer one. If that commit is gone, KILN says it cannot tell.

### R10. From an explore space

**Decision**: a draft can be made and worked on in a space, with `--from-space` where a factory is named otherwise. The space's own model reads the code. Approving needs a factory, because its record says what is in force. `init --from-space` moves open drafts to the new factory.

### R11. Which commit and files a merge has

**Finding**: KILN has one worktree per factory, not one per feature, and it is rebased during a feature. With a remote, the Merge gate opens a pull request that people merge later.

**Decision**: the commit compared is the head of the worktree when the Merge gate was approved. The pin also records the head at admission. The feature's files are the commits since then, without those that exist on the base or are copies of earlier ones:

`git log --cherry-pick --right-only --no-merges <admission>...<approved> ^<base>`

A trial with a rebase in between: a plain diff also named another person's file; this command named only the feature's.

**Limit**: changes made in the pull request afterwards are not seen. The difference names its commit, and `kiln concept compare` can be run again by hand.

### R12. Comparing

**Decision**: a private background session of a new kind, `compare`, as r34's tending is. It waits behind feature work and survives a kill. It runs as the `explorer`, which uses a local model unless a person chose otherwise.

**Why not the concept-maker**: a person may have allowed it a cloud model for conversations. Sending merged code there after every merge, unasked, would go beyond that choice.

- Compared are the current versions of the concepts the feature serves, and the as-is pages that cite a changed file. Vision, brief and PRD are not.
- The model gets the concept's sentences with their ids and the changed passages with numbers. It names a sentence, a passage and a quotation.
- KILN takes the concept's words from the page, and finds the lines of the code itself. What it cannot find is dropped and counted.
- Without a model or the role, the comparison is listed as not done, with the reason, and tried again later.

**Principle II**: this is advice with no verdict, and nothing can wait for it. It is not a judge.

### R13. A difference

**Decision**: its text is a page KILN writes, `pages/concept/differences/<id>.md`. The record holds ids, versions, places, digests and state. Its fingerprint is the concept's sentence and the code passage. The same fingerprint is reported once, and an accepted one returns only when either side changes. Several sentences contradicted by one passage are one difference.

*Needs you* shows one line under *worth knowing* with the number of open differences.

## Stage 2

### R14. The charter must change first

**Finding**: beyond adding a screen, three sentences of KILN's experience charter conflict with this row: there are 20 screens; "no screen offers a decision other than a gate move or an explicit step-in action"; and "no design or visual editor inside KILN".

**Decision**: the amendment (0.4.0) adds S21 Concepts and its journey, allows a recorded approval of a concept there, and says that editing a picture's source as text is not a visual editor. A person approves it, with designs, before any screen code.

### R15. One implementation for terminal and browser

**Decision**: the logic in `cli/src/concept-commands.ts` moves to `cli/src/concept-service.ts`. The commands and new routes both call it, so checks and refusals are the same. `cli` is the only layer that may reach both `bench` and `knowledge`.

**Who acts**: gate moves in the browser are made as `human@web`. A private draft has a real owner, so the concept routes act as the bench's owner. The front door already runs in that person's process, behind its secret and only on this machine.

**Two places at once**: every change sends the digest of the draft it was made from. If the draft has changed, nothing is saved and both texts are shown. An open page looks for changes every two seconds.

### R16. Showing text safely

**Decision**: the screen builds elements and sets text; it never inserts markup. Its script and style are files of their own, and its pages get a content policy that allows only this server. That also gives SC-010 a second barrier.

### R17. Drawing

**Finding**: the approval check must know whether a picture can be drawn, also in a terminal where there is no browser.

**Decision**: KILN reads the source and computes a scene: boxes, lines and text with positions. The browser draws that scene. The check uses the same reader. No library is added and nothing is installed.

| Picture | Source |
|---|---|
| system picture, flow | a named part of Mermaid: flowcharts and sequence diagrams |
| mock-up, one-page infographic | a short indented outline of KILN's own |

Ordinary editors that know Mermaid draw the first two. The others appear there as readable text with their sentence.

Anything outside the named part is refused with its line: links, addresses, HTML, styles from elsewhere, directives. So an approved page holds nothing that another editor might run or fetch.

**Rejected**: Mermaid itself (large, and it needs a browser to check a source), and SVG or HTML as source (hard to edit, and can carry scripts).

### R18. A picture as an idea

**Decision**: a fenced source followed by its sentence, which carries the idea's id. Origin, suggestion, accept and comparison then work as for text. A change to the source changes the idea. Other code blocks in r59's pages stay what they are.

### R19. Accessibility

**Decision**: tests drive an installed Chrome through its own debugging interface: names and roles, focus order, keyboard use, contrast. They are skipped where there is no Chrome, and the notes say so. Whether to add a well-known checker as a development tool is asked at that stage, because it is a download.

## Stage 3

### R20. How a team's set reaches a factory

**Decision**: the team space holds signed approvals and pages. When a workshop fetches it, KILN checks signatures and digests, and then records the versions in the factory under keys of their own. Pins, briefs and coverage work on them unchanged. A document says whether the factory reads its own set or the team's; its own set stays untouched. If the team space cannot be reached, the last versions stay.

- **Ordinary concepts**: the owner's signed approval, with the reviews that the team's rules ask for.
- **Vision and PRD**: a proposal of a third kind in `quorum.ts`, beside roadmap and rules.
- **Announcing a revision**: a small signed file with the concept, the member and the base version.

### R21. A defect in the team's knowledge

**Finding**: `team-pin.ts` calls `ensureVault` on the team space's `knowledge/` folder, which creates a git repository inside the team's repository. In a trial, `git add` of a page in it then reported success and staged nothing. Publishing knowledge to the team is therefore likely to stop working after the first admission.

**Decision**: a failing test through the real commands first, then the repair, before stage 3 builds on that folder. Existing inner repositories are reported, not deleted by KILN.

### R22. The second opinion

**Decision**: a private session of a new kind, `opinion`, under the concept-maker's own rules for what may leave. The model is any configured one that took no part in this draft. It is shown with its location before anything runs. Remarks point at ideas by id, and one taken into the draft is *suggested*. No new role, so no new permission to set.
