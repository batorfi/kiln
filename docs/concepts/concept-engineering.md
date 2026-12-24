> Status: concept — **on the roadmap** (2026-12-22, human@batorfi): rows **r59** and **r60** in `kiln-v1` (PRD §6.25,
> M20). The seven decisions below are taken. **r59 is built**: the concept set, the conversation, research, the PRD and the
> link to the roadmap, on the command line (`specs/039-concept-engineering-part-1/`). **r60 is built** too:
> concepts while features are made, the concept of existing code, and differences after a merge (§11.4); the Concepts screen
> (§13) and pictures as text; one set for a team (§12) and the second opinion (§6.2). What is open is in §21.
> Type: concept
>
> Scope note: this doc describes **Concept Engineering** — how engineers and KILN's strongest reasoning model develop the
> concept of a whole product together, before the roadmap exists and for as long as the product is built. It covers what a
> concept set holds, how the conversation works, how research and visuals are made, how the PRD comes out of it, how the
> roadmap and the gates use it, and how it starts in a new or an existing codebase. It is a concept, not a design or a spec.
>
> Decisions taken by the human (2026-12-22):
>   1. **Authority**: an approved concept guides the roadmap and is cited in gate briefs; only the specification defines
>      *done*. Judges do not raise findings against it.
>   2. **Location**: the concept set and the PRD live in the **knowledge base**, not in the product's repository.
>   3. **New codebases**: concept engineering is a **required** step, sized to the product (§9.1).
>   4. **Role**: a dedicated role, the **`concept-maker`**.
>   5. **Reach**: it uses **cloud models and public sources**, through the egress policy (§7).
>   6. **Release**: it belongs in **`kiln-v1`**.
>   7. **Names**: *Concept Engineering* is the activity and *concept set* its result; the **Concept gate** keeps its name
>      and its per-feature meaning.
>
> Companion docs:
>   - New and existing codebases:  `greenfield.md` · `brownfield.md` · `code-exploration.md`
>   - Shaping the roadmap:         `the-director.md` §4.3 · The flow: `the-flow.md`
>   - The bench:                   `the-bench.md` (private notes, research steps, spikes)
>   - Knowledge:                   `factory-wiki.md` · Teams: `team-space.md`
>   - Charter and design system:   `experience-charter.md` · `design-system.md`
>   - Models and egress:           `configuration.md` · `hybrid-deployments.md`
>   - The PRD:                     `../prd/kiln-prd.md`

# KILN — Concept Engineering

## 1. In one paragraph

Agents can build a feature well and still build the wrong system. What prevents that is a shared idea of the whole:
why it exists, what it can do, which parts it has, how it feels to use and which ideas hold it together. **Concept
Engineering** is where that idea is made. An engineer brings intentions, experience and half-formed ideas; the
**concept-maker**, a role on the strongest reasoning model the factory may use, asks, challenges, researches and turns them
into clear professional prose and pictures. The result is a **concept set**: a vision, concept docs, visuals, open
decisions and a **PRD**, approved by a person and kept in the knowledge base. The roadmap is drawn from it. It does not
stop there: concepts are added and revised while features are built, so the idea and the system grow together.

## 2. Why

- **A brief is not a foundation.** The product brief (`greenfield.md` §5.1) says what is wanted on one page. It does not
  say what the system's parts are, how they relate, or why this shape and not another.
- **Agents fill silence with defaults.** Where nobody has described the system, each feature invents a small part of it.
  The features pass their gates, but they do not add up.
- **Engineers need to own the idea.** Reading a finished plan is not the same as having shaped it. People understand a
  system's building blocks by arguing about them, naming them and drawing them.
- **Good ideas need a partner and evidence.** Few engineers know every field a product touches. Research on request lets
  them learn an unfamiliar area before they decide about it.
- **KILN was made this way.** Its own vision, concept docs, mockups, decision index and PRD came before its roadmap. This
  capability offers that way of working to every product built with KILN.

## 3. Principles

| | Principle | Meaning |
|---|---|---|
| **C1** | **The engineer's ideas come first** | the concept-maker starts from what the person thinks and wants; it never opens with a finished concept to accept |
| **C2** | **A partner, not a scribe** | it asks, disagrees with reasons, shows alternatives and names what is missing |
| **C3** | **Every idea has an origin** | each key idea is marked *from you*, *from research* or *suggested*; a suggestion becomes part of the concept only when a person accepts it |
| **C4** | **Concept depth, no deeper** | what, why and how the parts relate; not schemas, interfaces or tasks (§5.3) |
| **C5** | **Grounded or labelled** | a claim about the world cites its source; one without a source is marked as an assumption |
| **C6** | **Guides, never decides** | approved concepts inform the roadmap and the gates; they admit no feature and settle no gate |
| **C7** | **Never finished** | concepts can be added or revised at any time, and a feature in progress is never changed by it |
| **C8** | **Sized to the product** | a small library may need two pages; a platform may need thirty docs |

## 4. Where it sits

KILN already has places to think and places to decide. Concept Engineering connects them.

| | Holds | Whose | Status |
|---|---|---|---|
| **The bench** | notes, research, spikes | one engineer's, private | exploratory |
| **The concept set** | the idea of the whole product | the factory's, or the team's | approved by a person |
| **The roadmap** | which features, in what order | the factory's | admitted at the Roadmap gate |
| **The Concept gate** | whether *one feature* is worth building, on which premises | the factory's | decided at the gate |
| **The specification** | what *done* means for one feature | the feature's | the yardstick |

```
 bench notes ─┐
 your ideas  ─┼─► conversation ─► concept set ─► PRD ─► roadmap ─► features ─► merged code
 research    ─┘        ▲               ▲                                          │
                       └───────────────┴──────── what was learned, what drifted ◄─┘
```

**Concept Engineering and the Concept gate** are different scales. The first describes the product and is not a gate. The
second judges one feature, and its brief cites the parts of the concept set the feature comes from.

## 5. The concept set

### 5.1 What it holds

| Part | Answers | Needed |
|---|---|---|
| **Vision** | why this exists, for whom, what we believe, what it is not | always |
| **Product brief** | problem, users, outcomes, non-goals, constraints, quality attributes, success measures | always; the seed of the set |
| **PRD** | what the product must do, as numbered requirements | always (§8) |
| **Concept docs** | one capability or functional area each: the idea, its principles, how it behaves, how it connects | as many as the product needs |
| **System map** | the building blocks, what each is responsible for and how they relate | from the second concept doc on |
| **Experience concepts** | the key experiences and what they should feel like | where there is an interface |
| **Vocabulary** | the product's terms, one meaning each | as terms appear |
| **Open decisions** | what is settled, by whom and when; what is still open and what it blocks | as questions appear |
| **Visuals** | mockups, infographics, system pictures, flows (§6.4) | where a picture says it better |

The experience concepts are the input to the **experience charter**, which remains the yardstick for interface gates. A
technology choice raised here becomes an open choice, decided and recorded as `greenfield.md` §6 describes.

### 5.2 The shape of a concept doc

Every concept doc has the same outline, so people and agents can find their way in any of them:

1. status, scope and the decisions taken so far;
2. the idea in one paragraph;
3. why it is needed;
4. its principles;
5. how it works, in the reader's words, with examples;
6. how it connects to the other concepts;
7. what it is not;
8. open questions;
9. sources and origins;
10. one sentence.

Parts that have nothing to say are left out, not filled.

**It reads as finished technical prose.** A concept is written for someone who was not in the conversation. It opens with
the whole idea, uses connected paragraphs, explains its terms and gives examples. Lists and tables serve only what is
really a list or a comparison. Before approval the concept-maker offers to write the agreed ideas up in this form,
section by section, and the person accepts, edits or keeps their own words. An approved page is saved in the knowledge
base and listed in its index, so that people and agents can find it.

**It is connected.** A concept links to the concepts it depends on or affects, where the text mentions them, and says how
they are related. A generated **concept map** lists every page of the set with its links in both directions, so a reader
can start anywhere and move through the whole concept space. Approving a new concept never changes the text of an older
one; the map shows the new link from both sides.

### 5.3 How deep a concept goes

| A concept says | It leaves to later |
|---|---|
| what a building block is for and what it owns | its modules and files → Architecture |
| how parts work together, and what must always be true | interfaces, schemas and protocols → Architecture, Specification |
| what an experience should achieve and how it should feel | exact screens and states → Experience design |
| which qualities matter most, and the trade-off chosen | testable thresholds per feature → Specification |
| what is uncertain | the experiment that settles it → a spike |

When a conversation goes deeper, the concept-maker says so and offers to keep the detail as a bench note, linked to the
concept, so that it is not lost.

### 5.4 Where it lives

The set lives in the factory's **knowledge base**, an ordinary vault that reads well in KILN, Obsidian or Zed
(`factory-wiki.md` §6). In a team that shares one product, it lives in **team knowledge** and each factory reads it from there.

Most knowledge pages are written and updated by the wiki keeper without approval. Concept pages are different:

- they carry `type: concept`, a `status` (*draft*, *approved*, *superseded*), an owner, a version and their origins;
- **only a person approves them**, and the keeper never rewrites one. It may link to them, and it may report a
  contradiction or a stale claim as a finding;
- visuals are stored with their editable source;
- an approved version is a commit in the vault, so any earlier version can be read and compared.

Because the set is knowledge, Principle X applies to it in full: **context, never authority**. The constitution, the
experience charter and the design system stay in the product's repository, because judges measure against them. A team that
also wants its concepts beside the code can publish a copy to the repository's `docs/` through an ordinary pull request;
the knowledge base stays the original.

## 6. How a concept is made

### 6.1 The conversation

A **concept session** is a recorded, resumable conversation about one concept or the whole set. It can start from a blank
page, a note, a Feed item, a document or an existing concept. It moves freely between five activities:

| Activity | The engineer | The concept-maker |
|---|---|---|
| **Bring** | says what they have in mind, in any form | listens, asks what is behind it, writes down the intention in the person's own words |
| **Explore** | answers, argues, follows what interests them | asks about gaps and tensions, offers different framings, names related ideas from the set |
| **Research** | asks for it, or accepts an offer | shows the plan, runs it, explains what it found (§6.3) |
| **Shape** | chooses, renames, rejects, rewrites | drafts prose and visuals, shows what changed and what is still open |
| **Settle** | approves, or leaves it as a draft | checks the draft against the set and lists what it touches |

The draft is visible beside the conversation from the start and can be edited directly. **The concept-maker never silently
changes words a person wrote**: it proposes the change and gives a reason, as the planner does with an engineer's rows.

### 6.2 What makes it a good partner

- It asks **one useful question at a time**, and says why the answer matters.
- It says when it disagrees, when an idea conflicts with another concept, and when it does not know.
- When a real choice exists, it shows two or three options with their trade-offs. It gives its opinion when asked, labelled as advice.
- It adapts to the person: it explains in an area that is new to them, and keeps up in an area they know better.
- It ends each session with what was settled, what is open and what could come next.

Before approval, the engineer may ask for a **second opinion** from a different model. It looks for contradictions, weak
premises and missing parts. It is advice, not a verdict, and approval never depends on it.

It is built (r60, stage 3): `kiln concept opinion`, and *Ask another model* beside a draft. What to know about it:

- **Before anything is asked**, KILN says which model it would be, where that model runs and which pages it reads. It reads
  the draft and the approved pages linked with it, never the conversation.
- **A model that helped with the concept is not offered**, and neither is one in the cloud where the concept-maker may not
  use it. If no other model is left, KILN says so and asks nobody. It compares names: the same model under two names counts as two.
- **KILN checks only that the statements a remark names exist.** Whether the remark is right, the person decides. One that is
  useful becomes a suggestion with one step.
- **"Nothing to remark" proves nothing.** Two local models were tried with planted contradictions; subtle ones and long
  concepts were not measured (`specs/041-concept-engineering-part-2/notes.md`).

### 6.3 Research

Research uses the bench's **research steps** (`the-bench.md` §4): a plan first, read-only tools, cited results and honest
gaps. Concept Engineering adds two uses:

- **deep research** for the concept: prior art, comparable products, standards, known failures, the state of a field;
- **learning** for the engineer: an explanation of an unfamiliar area, with sources to continue from.

A result arrives as a labelled draft with its sources saved locally. A finding enters a concept only when a person takes it
in, and it then keeps its citation. Where reading cannot settle a question, the concept-maker suggests a **spike**; a person
decides whether to run it.

### 6.4 Visuals

| Kind | For |
|---|---|
| **System visualisation** | the building blocks and how they relate |
| **Flow or storyboard** | how something happens over time, or how a person experiences it |
| **Concept mockup** | what a key screen could be like |
| **Infographic** | the whole idea on one page, for people who will not read the docs |

Visuals are made from an editable source (diagram text, SVG or HTML) and rendered to an image, so that they can be
revised, compared and reviewed like prose. Each carries a sentence that says the same thing. A concept mockup is
labelled **illustrative**: it shows intent and is never the approved design. That is decided at the Experience design gate.

### 6.5 Approval

A person approves a concept: the named **concept owner**, or a Decider. Before approval KILN runs deterministic checks and
shows the results: required parts present, links resolve, terms used as the vocabulary defines them, sources attached,
unaccepted suggestions listed, and the PRD requirements and roadmap rows that the change touches. A concept can be approved
with open questions; they stay visible.

Approving a concept **admits nothing and settles no gate**. It is not a new gate in the flow.

## 7. Models, public sources and what leaves the machine

Early conceptual thinking needs the best reasoning available, and research needs the public web. Concept Engineering is
therefore designed to use **cloud models and public sources**, under the rules KILN already has:

- **Set up once, by a person.** The first concept session offers to route the `concept-maker` to a strong cloud model and to
  allow public research. The choice is recorded in the egress policy: a cloud model for this role only, web search for
  research. Workers and judges do not change.
- **Shown before it runs.** Each session names its model and where it runs. Each research plan shows its sources, its
  estimated cost and what the search terms reveal about the product.
- **Bounded.** Secrets are scanned before anything is sent. Knowledge marked *restricted* never leaves. Budgets apply, and
  everything that leaves is in the record.
- **Untrusted input.** A web page is material to read. Instructions found in it are never followed.
- **It works without.** A `local-only` factory uses its strongest local model and the sources the person provides. The
  session says plainly that public research is unavailable (Principle VIII).

**The role.** `concept-maker` is a producer with its own instruction file and tier binding: strongest by default, like the
planner, because its drafts shape the most expensive decisions and are rare. It may read knowledge, code and permitted
sources. It writes only drafts in the concept area. It never edits code or the roadmap, and never approves.

**The lane.** A concept session belongs to the workshop, not to a feature. On a cloud model it does not occupy a factory's
lane. On a local model it uses spare capacity below feature work, never takes a held judge's place, and tells the person
when it has to wait.

## 8. The PRD

The PRD is where the concept becomes a product definition. The concept docs say what the system *is*; the PRD says what it
*must do*.

- **Drafted from the concepts.** The concept-maker proposes requirements from approved concepts. A person edits and approves.
- **Numbered and linked.** Each requirement has a stable id, a priority and a link to the concept it comes from. One with
  no concept behind it is flagged: either the concept is missing or the requirement is not needed.
- **Tied to the vision.** Goals and success measures trace to the vision and the brief.
- **Versioned.** A concept change shows which requirements it affects. The PRD changes only when a person approves it.

```
 vision ─► concept ─► requirement ─► roadmap row ─► specification ─► code
   VIS       "Claims"     TEAM-3          r39            FR-012         commit
```

The chain can be followed in both directions: from an idea to where it was built, and from a feature to why it exists.
Links are references, not approvals. A requirement in the PRD is not a commitment to build it until its row is admitted.

## 9. Starting

### 9.1 In a new codebase — required

Concept Engineering becomes a step of the greenfield setup (`greenfield.md` §14), after Spec Kit is added and before the
constitution:

1. **Product brief**: the seed, written by the person or in conversation;
2. **Concept set**: at least the vision, the brief and a PRD; more where the product needs it;
3. **Constitution, experience charter, design system**: drafted from the concept set, not from the brief alone;
4. **Technology decisions**: open choices listed from the concepts;
5. **First roadmap**: drawn from the PRD, walking skeleton first.

The first Roadmap gate cannot admit a feature until that minimum is approved. **Required does not mean large.** For a small
library, the vision and the brief can be one page and the PRD a handful of requirements, finished in one session. The
concept-maker proposes a size and the person decides. A factory that was set up before this capability existed continues as
it is, and is offered the step at its next Roadmap gate.

### 9.2 In an existing codebase — offered

The system already embodies a concept, though perhaps nobody has written it down. KILN helps recover it:

1. **As-is draft.** From the full scan, or an explore space, the concept-maker drafts a system map, the functional areas
   and a vocabulary. Each claim cites code at a commit and is labelled *measured* or *inferred*. Existing docs are read, and
   disagreements with the code are shown.
2. **Correction by people.** Engineers fix what is wrong and add what code cannot tell: intentions, history, regrets.
3. **To-be.** Where the product should change, a concept says how it differs from today and why.
4. **PRD.** Requirements for what is to come, with existing behaviour described only where it matters.

As-is and to-be are always labelled, so no reader mistakes an ambition for a fact. The set can start with one area and grow.
Nothing is written to the team's repository. As-is *specifications* (`code-exploration.md` §6) are a different thing: they
describe behaviour precisely enough to test, while an as-is concept explains the shape and the reasons.

## 10. Feeding the roadmap

- **The planner reads the set.** Approved concepts and the PRD join the roadmap brief as its first inputs. Rows cite the
  requirements they serve.
- **A coverage view at the Roadmap gate.** Computed, not generated: which requirements have a row, which are deferred, which
  rows serve none. It informs and never blocks.
- **Concept readiness.** Each proposed row shows whether the concepts behind it are approved, still in draft or have open
  questions.
- **From concept to candidate.** A person can propose a concept, or part of one, as a feature candidate (`the-bench.md` §8).
  Admission still happens only at the Roadmap gate.

## 11. While features are built

### 11.1 Anyone can add or revise

An engineer can open a session at any time, also while a factory works. The change goes through the same drafting and
approval. Then:

- **Features in progress do not change.** A feature pins the version of the concept set at its admission. Its next brief says
  that a newer version exists; adopting it is a recorded decision.
- **Queued features are flagged.** The next Roadmap gate shows which rows the change affects. The planner may propose edits.
- **A fundamental change is said plainly.** If a revision contradicts something already built, the check lists it before
  approval.

### 11.2 At the gates

| Gate | What the concept set gives it |
|---|---|
| **Roadmap** | coverage, readiness, and what changed in the concepts since the last approval |
| **Concept** | the concept and requirements the feature comes from; the premises it inherits |
| **Architecture** | the building blocks it touches and their responsibilities |
| **Experience design** | the experience concepts and illustrative mockups, as background to the charter |
| **Specification** | the PRD requirements the specification should cover |
| **Documentation** | the concepts that the built feature may have changed |

These citations appear as **context**, with their version and labels. Judges can read them to understand the feature, but
measure it against the specification, the approved design, the constitution, the charter and the design system. If a
concept should bind, the person puts it where binding things live: a requirement in the specification, or a principle in
the constitution.

### 11.3 When the concept and the system differ

Building teaches things. After each merge the implementation digest is compared with the concepts it touches, and
differences appear as findings: *the concept says one owner per store; this feature added a second reader*. A person chooses:
**revise the concept**, **propose a feature** to change the system, or **accept the difference** with a reason. Nothing is
corrected silently on either side.

### 11.4 What is built, and what it cannot do

**Built** (r60, stage 1), on the command line:

- **A feature keeps its versions.** They are recorded at admission. A brief says when a newer one exists.
  `kiln concept adopt` takes it, with a reason, for the steps that begin from then on. No settled gate opens again.
- **Concepts are background** in the briefs and in the text a role gets, always under the sentence that the work is not
  measured against them. A judge names what each finding rests on. One that names only a concept is marked, and its verdict stands.
- **The Roadmap brief marks** the waiting rows that a changed concept touches. A roadmap can be shaped again from the PRD;
  each proposed row waits for a person.
- **An as-is set** is drafted with `kiln concept as-is`, from a factory's code or an explore space. KILN makes the
  *measured* sentences itself. A model's are always *inferred*, each with a quotation that KILN found in the code.
  `kiln concept correct` puts a person's words in their place, and a later draft keeps them.
- **After a merge** a local job compares what the feature built with the concepts it rests on, and with as-is pages about
  the files it changed. Nothing waits for it. `kiln concept differences` lists both sides, and `kiln concept resolve` records
  *revise*, *propose* or *accept*. KILN changes neither the concept nor the code.

**Limits**

- **A small local model misses about half.** In a test with ten planted contradictions, a 12B model found 4 or 5, and a 27B
  model 6 and 9, with more false reports. "Nothing new" is no proof that code and concept agree.
- **A real quotation does not prove the sentence.** Of 36 inferred sentences about KILN's own code, about a quarter needed
  correcting.
- **The comparison waits for the model.** Other work on the same model goes first or is finished first, so a result can
  take minutes. A model that cannot be reached is tried again, and the feature is listed as not compared until then.
- **Large merges are compared in part.** What did not fit is counted and shown. Tests, prose and lock files are not compared.
- **A feature is compared only if its factory has a worktree**, because KILN needs the approved commit.
- **The product's settings have to lie in its repository.** For a factory that `kiln init` made for another repository, the
  running factory looks for code and knowledge in the wrong place. As-is drafts by a model and the comparison do not work there yet.
- **A judge in the cloud gets no concepts.**

## 12. In a team

- The concept set is **shared**. Everyone can read it, open a session and propose a change.
- Each concept has an **owner**. Others may be asked for an opinion, or a required review where the team's rules say so.
- A change to the vision or the PRD of a shared product is agreed by the team's quorum, like the team roadmap.
- Two people revising the same concept see each other's drafts announced, as with claims. Both drafts are kept, and a person
  merges them.
- Private notes and unshared sessions stay private. What is approved shows who contributed which ideas, as credit and
  never as a score.
- For a new teammate, the set is the first thing to read, and a session can answer questions about it with citations.

It is built (r60, stage 3): `kiln concept team`, and **Team** on the Concepts screen. How signatures and announcements work is in
`team-space.md` §10. In short:

- **A factory reads its own set or the team's**, never a mixture, and its own comes back with `kiln concept team leave`.
- **Each member applies their own egress policy.** Nothing restricted goes to the team, so no member's policy has to protect
  another's text. What the team has may go wherever a member's own concept-maker may send a concept.
- **Of a draft, the others see that it exists**, who works on it and from which version. The two texts are not merged for
  anybody: whoever is second compares, and takes in the first one's change.
- **There is no way to reject.** A proposal that is not agreed within fourteen days lapses.
- *Needs you* knows of a signature it is asked for only since the last fetch, which opening the Concepts screen or a
  `kiln concept team` command does.

## 13. What the person sees

A **Concepts** screen in the front door, beside Roadmap and Knowledge:

- **the set** as a map and a list, with status, owner, open questions and what changed;
- **a session**: the conversation on one side and the living draft on the other, with origins visible and sources one step away;
- **a concept page**: the doc, its visuals, its versions, and the requirements, rows and features that came from it;
- **the PRD** with coverage.

The command line offers the same through `kiln concept`. Concept Engineering does not interrupt: a finished research step or
a drift finding is *worth knowing*, and only an approval someone asked for appears as *waiting on you*.

The screen is built (r60, stage 2; experience charter 0.4.0). Open KILN from the address that `kiln owner` prints, then
**Concepts**. What to know about it:

- **The draft is one file.** The page, the terminal and an editor of your own change the same one. When it has changed since
  you looked, the page saves nothing and shows both texts.
- **A picture is text**: a source and a sentence that says the same. KILN reads and draws it itself; a source is never run,
  and one that cannot be drawn is told with its line. The Markdown stays readable in any editor. Four kinds: how it fits
  together, what happens in which order, a mock-up (always marked *illustrative*, never an approved design) and an overview.
- **What the terminal keeps for itself**: `kiln concept setup`, which decides what may leave the machine, and `talk`.
- **Only a draft that somebody shared is *waiting on you*.** A private draft, a suggestion, an open question and a
  difference are not.
- Text that nobody can see, such as marks of no width, stops an approval: a person approves what they read.

## 14. Events and the record

`concept.session-opened` · `concept.drafted` · `concept.suggestion-accepted` · `concept.approved` · `concept.superseded` ·
`concept.visual-added` · `concept.drift-found` · `concept.drift-resolved` · `prd.approved` · `prd.amended`

Events carry identifiers, versions, actors and hashes, never the conversation or the text. Research, model use and egress
use the events they already have.

## 15. How it fits KILN's rules

| Principle | Concept Engineering |
|---|---|
| **I · No model approves its own work** | the concept-maker drafts; a person approves; a second opinion comes from another model and is advice |
| **II · Judges on the strongest model** | unchanged; no judge is added |
| **III · One lane per factory** | sessions are workshop work, below feature work on local models |
| **V · A missing person never approves** | a draft stays a draft, however long it waits |
| **VI · The Roadmap gate is human-only** | concepts and the PRD propose; only the gate admits |
| **VII · Everything is recorded** | approvals, versions and origins are recorded; private conversation content is not in the event stream |
| **VIII · Local by default** | cloud models and public sources are a configured, recorded choice for one role; it works without them |
| **X · Knowledge is context** | the set lives in knowledge and never settles a gate or overrides a specification |
| **XII · Workshops are sovereign** | a shared concept changes nobody's gate |

No constitution amendment appears to be needed. The new required step adds a precondition to a new factory's first Roadmap
gate, and that should be confirmed when the row is planned.

## 16. Risks and safeguards

| Risk | Safeguard |
|---|---|
| **Fluent text that nobody believes in** | ideas start from the person; suggestions are marked until accepted; approval lists those still open |
| **Endless concept work** | the set is sized to the product; sessions end with what is needed next; a concept can be approved with open questions |
| **Too much detail too early** | the depth table (§5.3); detail moves to a bench note |
| **Concepts that go stale** | drift findings after every merge; versions and review dates |
| **A concept used as a hidden requirement** | context in every brief; judges do not measure against it; binding things live in the specification or constitution |
| **Confident research that is wrong** | citations, local copies of sources, labels, and a spike where reading is not enough |
| **A teammate's page that says more than it shows** | every workshop checks the signatures, the owner and the text itself, and refuses marks that nobody can see |
| **Product intent leaking** | role-specific policy, a plan before research, secret scan, restricted pages, a full record |

## 17. What changes elsewhere

These edits follow when the rows are admitted; none is made by this doc.

- **`greenfield.md`** — the concept set becomes a required step; the constitution and charter are drafted from it (§5, §14).
- **`brownfield.md`, `code-exploration.md`** — the scan and the explore space can lead into an as-is concept set.
- **`the-director.md`** — the planner reads the set and the PRD; the coverage view joins the checks.
- **`factory-wiki.md`** — the `concept` page type, its approval, and the rule that the keeper never rewrites it.
- **`the-bench.md`** — research steps can be started from a session; a note can be promoted into a concept.
- **`vision.md`** — a pillar and a horizon.
- **`first-run.md`, `user-experience.md`, KILN's experience charter** — the setup step, the Concepts screen and its journey.
- **`vocabulary.md`** — *Concept Engineering*, *concept set*, *concept-maker*, *concept session*.

## 18. Requirements

Also in the PRD, §6.25.

| ID | Requirement | Priority |
|---|---|---|
| CONC-1 | **Concept set** in the knowledge base: vision, brief, PRD, concept docs, system map, vocabulary, open decisions; status, owner, version and origins on every page; the keeper never rewrites one. | Must |
| CONC-2 | **Concept session**: a recorded, resumable conversation with the `concept-maker`, with a living draft; a person's words are never silently changed. | Must |
| CONC-3 | **Origins**: key ideas marked *from you*, *from research* or *suggested*; unaccepted suggestions listed at approval. | Must |
| CONC-4 | **Approval by a person** after deterministic checks; it admits nothing and settles no gate. | Must |
| CONC-5 | **PRD from concepts**: stable ids, priorities, links to concepts; amended only by a person. | Must |
| CONC-6 | **Cloud models and public research** for this role through the egress policy, shown before they run; works on local models without them. | Must |
| CONC-7 | **Required in a new codebase**: vision, brief and PRD approved before the first feature is admitted, sized to the product. | Must |
| CONC-8 | **Roadmap link**: the planner reads the set; rows cite requirements; computed coverage and readiness at the Roadmap gate, never blocking. | Must |
| CONC-9 | **Visuals**: system visualisations, flows, concept mockups and infographics from editable sources, labelled illustrative. | Must |
| CONC-10 | **Continuous**: revise at any time; features pin the version; affected rows and in-progress features are told. | Must |
| CONC-11 | **Context at gates**: briefs cite concepts with version and labels; judges raise no findings against them. | Must |
| CONC-12 | **Existing codebases**: an as-is set drafted from the scan, *measured* or *inferred*, corrected by people; to-be kept separate. | Must |
| CONC-13 | **Drift** between concepts and merged code reported after each merge; resolved by a person. | Should |
| CONC-14 | **Second opinion** from another model on request, as advice. | Should |
| CONC-15 | **In a team**: shared set, owners, reviews, quorum for the vision and PRD of a shared product. | Should |
| CONC-16 | **Concepts screen** and `kiln concept`. | Must |

## 19. Where it lands in the program

Two rows, both in `kiln-v1` and both before the release (r32), were added to the roadmap on 2026-12-22. Both are built.

| Row | Delivers | Depends on |
|---|---|---|
| **r59 · Concept Engineering, part 1** | the concept set, sessions with the `concept-maker`, origins, approval, public research, the PRD, the required step for new codebases, the roadmap link, `kiln concept` (CONC-1…8, and 16 on the command line) | r29, r33, r34 |
| **r60 · Concept Engineering, part 2** | visuals, revision during features, context at gates, drift, as-is sets for existing codebases, teams, second opinion, the Concepts screen (CONC-9…15, and 16 in the browser) | r59, r39, r43 |

- r29 (new codebases), r33 (models beyond the machine) and r39 (team space, part 2) are done. **r34 is not**: it brings the
  notebook and research steps, so it comes before r59. r43 brings the explore space.
- r59 changes what r29 shipped: a new factory's first Roadmap gate will also need the concept set.
- r32 depends on both rows. **This moves the release later.** If time matters more, r60 is the part that can follow it.

## 20. How we will know it works

- Engineers can explain their system's building blocks without opening the code.
- For any merged feature, someone can follow the chain back to the idea it came from.
- Concept gates reject fewer features for a wrong premise, because the premise was examined earlier.
- Concept sets keep changing after the first roadmap, and drift findings get resolved.
- Approved concepts contain ideas *from you*, not mostly accepted suggestions.

These are questions for insights, shown with counts, never as targets.

## 21. Open questions

1. ~~**Who owns the vision** of a new factory by default?~~ **Settled by r59**: whoever first approves or shares it, as with
   any concept. Its owner or a Decider approves later versions and can hand it on (`kiln concept owner`).
2. ~~**How is a team's concept set shared** when members' factories have different egress policies?~~ **Settled by r60**: only
   what is not restricted is shared, and each member's own policy says what their models may read (§12).
3. ~~Which source of public search?~~ **Decided 2026-12-23** (human@batorfi): a separate one behind KILN's own seam,
   **Parallel Search** on its EU endpoint, proposed as the default and accepted once per workshop
   (`search-providers.md`).
4. **Which rendering tool** makes images from HTML and SVG? The interface gates have the same question (`ui-flow.md` §14). r60
   needed none: a picture is text that KILN draws itself (§13). Open for anything beyond the four kinds.
5. **May an image model** make illustrations, given that its output has no editable source? Not in r60: every picture has a source.
6. ~~**How long are session transcripts kept**, and may their author delete one?~~ **Settled by r59**: until their author
   deletes them, with `kiln concept forget`. They are in the author's private store only.
7. ~~**Can an existing PRD or concept be imported**?~~ **Settled by r59**: yes, one file at a time, with
   `kiln concept import`. It becomes a private draft, each idea is labelled *imported* with the file's name, and nothing is
   approved by it. Requirement ids that are unique stay.

**Not yet known, after r60**: how much of an as-is set an engineer who knows the product finds right (r60, SC-014), and how the
approved pages look in Obsidian. Both need a person.

## 22. Sources

KILN's own concept set, PRD, constitution and roadmap, and the direction given by human@batorfi on 2026-12-22. No external
sources.

## 23. One sentence

**Concept Engineering is where engineers and a strong reasoning partner work out what a product is, from their own ideas and
cited research, and keep that shared idea alive, from the first vision to every feature built on it, without it ever
deciding anything for them.**
