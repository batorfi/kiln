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

Refined on 2026-12-24 (T084), after reading the team's code and trying it with real git repositories. R23 and R24 are new.

### R20. How a team's set reaches a factory

**Decision**: the team space holds signed approvals and pages. When a person fetches the team space, KILN checks each version (R23) and records what is new in the factories that read the team's set.

- **Kept apart**: the documents `kiln.concept` and `kiln.prd` stand under `team:<id>`. `readConcept`, `readConcepts` and `readPrd` look up which set the factory reads, in that one place, so their 25 or so callers do not change. The factory's own set stays untouched and comes back with `leave`.
- **Pages** are committed in the factory's vault under `team/concepts/`. A pin says from which set each version came, so a feature that began on one set keeps its text after a change to the other.
- **When it takes effect**: with the fetch, never by itself. Queued rows and running features see a newer version as they do for the factory's own set (story 1). Putting a requirement off stays each factory's own decision.
- **An ordinary concept**: its owner approves and signs. A Decider of one workshop has no say over a concept of the team: that right (r59 FR-030) holds for a factory's own set only.
- **The vision and the PRD**, also the first ones: a proposal of a third kind in `quorum.ts`.
- **An owner who has left**, or who does not answer: the deciders name another one by a proposal.
- **Announcing a revision**: a small signed file with the concept, the member and the base version. It ends with the approval, with `drop`, or after 14 days.
- **If the team space cannot be reached**, the last versions stay. An approval signed meanwhile waits, and says so.

**Not solved**: with both sets in one vault, a link such as `[[vision]]` fits two files in an ordinary editor. KILN itself reads the right one.

### R21. A defect in the team's knowledge

**Confirmed on 2026-12-24**: `team-pin.ts` calls `ensureVault` on the team space's `knowledge/` folder, which makes a git repository inside the team's. After that, `publish` answers *pushed*, and the team's repository holds a pointer to a commit nobody else has: no page arrives.

**Decision**: a failing test through the real commands first, then the repair. Existing inner repositories are reported with what to do, never deleted by KILN.

### R22. The second opinion

**Decision**: a private session of a new kind, `opinion`, under the concept-maker's own rules for what may leave. No new role, so no new permission to set.

- **Which model**: any configured one that took no part in this draft, and to which the concept-maker's drafts may go already. If they may only stay on this machine, only local models are offered. KILN names the others and why they are not.
- **Took part**: a concept session does not record its model today, so it has to (T100). For older turns the concept-maker's present model counts as having taken part. The same model from two providers counts as one, by its name without the provider. Only names are compared, so KILN can miss one.
- **What it reads**: the draft and the approved text of the concepts it is linked with, as much as fits. What was left out is named.
- **What it gives**: at most ten remarks, each a contradiction, a weak premise or a missing part, with the ids of the ideas. A remark on an idea that does not exist is dropped and counted.
- One taken into the draft is *suggested*. An approval does not mention the opinion.

### R23. What of the team space may be believed

**Finding**: the team's repository can be written by every member. Tried on 2026-12-24 with the code in `main` (r38, r39):

| Tried | What happened |
|---|---|
| A member who is no decider writes a proposal that names only themselves as decider, with a quorum of one, and votes | accepted as agreed; that member is now the only decider; no mismatch reported |
| The content of a proposal is changed after the vote, its digest left | still counts as agreed, and the changed content would be applied |
| Another member's public key is replaced | accepted, not reported |
| `roadmap.md` is changed with no proposal | reported once, but used all the same, and not reported again |
| A request signed by a revoked member | accepted |
| A symbolic link in `knowledge/` that points outside | copied into the factory's vault, where reading it gives the outside file |

This breaks FR-021 and FR-031 of r38. The cause is one: a workshop checks the team space against what the team space itself says.

**Decision**: each workshop keeps what it has accepted in a file of its own beside the team space (`<host-dir>/team-trust.json`): the members' keys and the roadmap and rules in force.

1. A proposal counts only by the deciders and the quorum **of the accepted state**, not by its own lists. Several changes in one fetch are followed one after another.
2. A vote signs the proposal's id, its target, the state it builds on and the digest, and KILN computes the digest from the content. An old proposal can therefore not be used again.
3. A known member's key does not change. Who needs a new key joins under a new name.
4. All reading goes through the accepted state. What failed a check is not used, and is reported at every fetch until it is gone.
5. Claims, requests and answers of a revoked member that are new are refused.
6. Only ordinary files are read or copied, and never through a link.

**At the first fetch** there is nothing to compare with. KILN shows the deciders, the quorum and a short form of each key, and a person confirms them. Workshops that have joined already do this once. Proposals still open in the old form have to be made again.

**What it does not do**: it cannot tell that newer changes are being held back by whoever runs the repository.

### R24. Two members who publish at once

**Finding**: the second gets *conflict*, as intended. Their commit then stays on their machine only: with a git that has no setting for it, the next fetch fails ("divergent branches"), and `publish` answers *nothing pending*. The act never arrives, and nothing says so.

**Decision**: after a conflict KILN fetches, puts its own commit on top, checks again and pushes, up to three times. If both changed one file, both versions are kept and named, and a person decides. A commit that was not pushed counts as pending.
