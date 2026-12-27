---
charter: experience
product: KILN
version: 0.12.0
status: approved
approved_by: human@batorfi
approved: 2026-12-25T00:00:00Z
brief: docs/concepts/user-experience.md
---

# KILN Experience Charter

KILN's own charter, written to the structure in `docs/concepts/experience-charter.md` (§14). It grounds every surface of KILN itself — the web front door, the terminal and the editor surface. **Approved by human@batorfi on 2026-12-04**, as a recorded decision at the Roadmap gate (constitution's Experience Charter section; `specs/ROADMAP.md`'s own gate log); **amended 2026-12-16** (version 0.2.0, at human@batorfi's own request): S16 Insights and S17 Bench are no longer deferred — every one of this charter's 19 screens, Must and Should alike, now ships with `kiln-v1` (`specs/ROADMAP.md`'s own gate log entry for 2026-12-16), each with a named owning row; **amended again 2026-12-16** (version 0.3.0, at human@batorfi's own request, found during r57's own screen-by-screen review): added **S20 Records**, the list every other nav-rail destination already had and Record alone was missing — S5 Feature record stays the single-feature detail; S20 is where a person finds which feature to open. **Amended 2026-12-24** (version 0.4.0, approved by human@batorfi with the designs in `specs/041-concept-engineering-part-2/design/`): added **S21 Concepts** and journey J14, a recorded decision about a concept on that screen, and pictures edited as text. The charter now names 21 screens. **Amended again 2026-12-24** (version 0.5.0, approved by human@batorfi with designs 9 to 13 in the same folder): the decisions about a concept that a team shares, and that what goes to other people is shown before it is sent. The wireframes are greyscale structure, not visual design; the visual layer is KILN's design system (`docs/concepts/design-system.md`, §12). **Amended 2026-12-24** (version 0.6.0, approved by human@batorfi with the designs of r56): S8 Knowledge gets everything that `kiln wiki` does, and writing a page, in four tabs; regions R6 to R8 and steps J10.5 to J10.7 are new. **Amended 2026-12-24** (version 0.7.0, approved by human@batorfi with the designs of r35): S17 Bench is a person's place between gates and no longer the screen for experiments on models; journey J15 is new; S6 and S7 show the evidence behind proposed features; S2 may show a command that waits. **Amended 2026-12-25** (version 0.8.0, approved by human@batorfi with the designs of r54): S19 Feed gets the page of one item and the page for sorting and the watched folder; J13 names the note, the candidate and taking back, and gains J13.5 and J13.6; S6 shows what a person put at a gate from the Feed; S9's Changes lists the watched folder and who may sort; S10 shows shared items; *Feed KILN* opens on the page where the person is. **Amended 2026-12-25** (version 0.9.0, approved by human@batorfi with the designs of r61): one address for the whole workshop and a new menu; S1 is the overview of all factories, and each factory has one page with the tabs Now, Roadmap, Record, Code and Foundations; **S22 Explore** and journey J16 are new, so the charter names 22 screens; J4 loses *pause* and *abort* until KILN can do both; J7 is done in the browser from its first step; the rule on decisions outside of a gate names five more. The designs are in `specs/045-kiln-in-the-browser/design/`. **Amended 2026-12-26** (version 0.10.0, approved by human@batorfi with the designs of r44): S6 shows the place of a judge's finding on code; S9 gains the tabs Other agents and Zed; journey J17 is new; the rule on decisions outside of a gate names one more, allowing another agent to ask KILN. The designs are in `specs/046-kiln-in-zed/design/`. **Amended 2026-12-26** (version 0.11.0, approved by human@batorfi with the designs of r36): S5 opens at the journey of a feature and gains its trace; S9 gains Flows (S13) and, for each factory, its traces to another program; S16 Insights has its place in the menu, and every number leads to its cases; S20 shows the workshop as it was; J6 gains two steps; journey J18 is new. The designs are in `specs/047-observability/design/`. **Amended 2026-12-26** (version 0.12.0, approved by human@batorfi with the designs of r63): S1 and S4 show the way of a feature through its gates, which moves only while KILN works; S4 shows building task by task, and a task that did not pass; S6 has the document itself at each gate, with comments on its parts, the writer's questions, and each objection of a judge beside its answer; approving at Merge opens the pull request, and merging is a second step of a person; S7 says what approving begins and the most it may cost; S9 gains the tab Agents. The designs are in `specs/048-the-factory-flow/design/`.

## Users and situations

- U1 **The engineer at the centre** — owns one or more factories on their own machine; decides at gates, mostly in short sittings between other work. Needs: know what waits on them, decide with enough evidence, never be surprised.
- U2 **The returning engineer** — has been away (a night, a weekend, a crash). Needs: an honest account of what happened and proof that nothing was decided for them.
- U3 **The team member** — one engineer in a team space; keeps their own workshop and gates, shares a roadmap, claims and foundations. Needs: see others without being governed by them.
- U4 **The first-time user** — has just installed KILN. Needs: a working factory and a first Roadmap gate without reading the manuals.
- U5 **The auditor / reviewer** — reads the record later (a teammate, the engineer months on). Needs: rebuild what happened from the record alone.

## Experience principles

- X1 **A person decides; the screen never does.** No default move, no auto-approve, no timeout, no pre-selected option. Delegation is visible wherever it applies.
- X2 **Needs you comes first.** What waits on a person is the first thing on every screen's frame; waiting never escalates or nags. Of concepts, only an approval, a signature or a review that somebody asked for waits on a person; a draft, an open question or a difference never does.
- X3 **Enough to decide, nowhere else to look.** A gate brief carries the question, the work, the yardstick and the evidence; the move is made only there.
- X4 **Always oriented.** Where am I, what state is it in, what happens next — answered by the frame and the page header on every screen.
- X5 **Honest about state.** Missing evidence is shown as missing; failure is named; what left the machine is listed. Never smooth over.
- X6 **Welcome back, don't catch up.** After absence the first thing is a plain account, not a log to dig through.
- X7 **Quiet by default.** Notify only what waits on the person; everything else is one calm place to look. No red alarms for ordinary waiting.
- X8 **Everything is traceable.** Every statement links to its record; what you see is what is recorded.
- X9 **You can always step in.** Steer, pause, abort, hand over — each recorded under your name and none of them a hidden decision.
- X10 **Same words everywhere.** Factory, Feature, Step, Knowledge — the same word on the web, in the terminal and in the editor. No kiln-metaphor words in the interface.

## Top journeys

- J1 **Decide at a gate** — build: J1.1 land on what needs me → J1.2 open the brief (orientation) → J1.3 read what approving commits to → J1.4 read the work against the yardstick and evidence → J1.5 weigh the options → J1.6 make a move with a note → J1.7 see what runs next. Screens: S1, S2, S6, S4.
- J2 **Come back after time away** — build: J2.1 see the account → J2.2 see what was blocked or recovered → J2.3 confirm nothing was approved for me → J2.4 pick what to take first. Screens: S3, S1.
- J3 **Shape and decide the roadmap** — build: J3.1 give the planner my inputs → J3.2 answer its questions → J3.3 compare and shape versions → J3.4 check journey coverage and flow per feature → J3.5 decide at the Roadmap gate. Screen: S7.
- J4 **Watch and steer a factory** — build: J4.1 watch the running step → J4.2 steer → J4.3 answer a question from a step → J4.4 end a delegation, or send the feature back → J4.5 see cost and what left. Screens: S4, S2.
- J5 **Delegate and keep control** — build: J5.1 arm a delegation with limits → J5.2 see exactly what it covers → J5.3 see delegated passes in the gate rail → J5.4 see a delegation end on objection. Screens: S6, S4, S3.
- J6 **Audit a finished feature** — build: J6.1 open the feature record → J6.2 read each gate and its decider → J6.3 see what left the machine → J6.4 see steps and models → J6.5 go to a moment → J6.6 see why something happened. Screens: S20, S5.
- J7 **First run** — build: J7.1 check the machine → J7.2 choose models → J7.3 choose workshop and storage → J7.4 set up the first factory and read, change and approve its foundations (constitution, charter, design system, technology decisions) → J7.5 first roadmap → J7.6 see a whole demo feature first. Every step is done in the browser, which `kiln init` opens. Screen: S11.
- J8 **Work with a team** — build: J8.1 see who builds what and claims → J8.2 decide or sign a team roadmap change → J8.3 answer a request → J8.4 see overlap in my brief. Screens: S10, S6.
- J9 **Control where models run and spend** — build: J9.1 see what may leave → J9.2 map roles to models → J9.3 see budgets and stops → J9.4 review configuration changes. Screen: S9.
- J10 **Ask the knowledge** — build: J10.1 find a page → J10.2 read with citations → J10.3 ask and file an answer → J10.4 resolve stale findings → J10.5 give KILN a document, see which pages came of it, and take it back → J10.6 write or correct a page → J10.7 look after the knowledge: check it, say what a page was compared with, propose a learning. Screens: S8, S19.
- J13 **Feed an idea** — build: J13.1 drop anything into the Feed → J13.2 see KILN's drafted destinations → J13.3 choose where it goes, a note or a candidate among them, and take it back → J13.4 see it used, with its trail → J13.5 feed from the editor or a watched folder → J13.6 share one item with the team. Screens: S19, S10. Concept: `docs/concepts/the-feed.md`.
- J14 **Work out a concept** — build: J14.1 see the whole set, what is approved and what is open → J14.2 talk with the concept-maker beside my draft → J14.3 accept, change or drop what it suggests, words and pictures → J14.4 read what the checks found and approve → J14.5 follow an idea to its requirement, row, feature and code, and back → J14.6 settle a difference between a concept and the product → J14.7 share the set with my team, sign what others propose, and see who is still asked. Screen: S21.
- J15 **Work at the bench** — build: J15.1 keep a note and make it knowledge → J15.2 let KILN research, after seeing its plan → J15.3 try an idea in a spike and allow its commands → J15.4 conclude with a measured report → J15.5 propose a candidate and add evidence → J15.6 share with the team, or hand a spike on. Screens: S17, S2.
- J16 **Understand a codebase** — build: J16.1 open a repository → J16.2 see its map, hot spots and tests → J16.3 ask → J16.4 follow a request through the code → J16.5 keep an answer. Screens: S22, S8.
- J17 **Work in the editor** — build: J17.1 open a place from a brief → J17.2 read it in the right copy → J17.3 ask KILN from the editor → J17.4 let another agent ask → J17.5 see what it was given. Screens: S6, S9, S8.
- J18 **Learn from what happened** — build: J18.1 open Insights → J18.2 read a number and what it counts → J18.3 open its cases → J18.4 open a journey. Screens: S16, S5.
- J11 **Work from the terminal** — status: deferred to the CLI charter section below; same words and the same ten-part brief in text.
- J12 **Work from the editor** — status: deferred (Zed surface via ACP/MCP follows the web surface).

## Screen map

Home: S1. Frame shared by every screen: S0. Each wireframe is greyscale boxes labelled with region ids; the text outline here and the drawing agree (`kiln check charter` compares them).

- S0 The frame — the frame every screen shares: where am I, what needs me, where can I go · serves: all · one address for the workshop; it lists every factory, and its menu is Needs you, Feed, Factories, Concepts, Knowledge, Bench, Records, Explore, Team space, Models & policy, Health (version 0.9.0, designs in `specs/045-kiln-in-the-browser/design/`)
  regions: Content area
  wireframe: wireframes/s0-frame.svg
- S1 Workshop overview — the home screen: every factory of the workshop with its state, what changed, and what needs me now; each feature with its way through the gates, moving only while KILN works · serves: J1.1 · J2.1 · J5.3
  regions: R1 Page header · R2 Needs you now · R3 While you were away · R4 Factories · R5 Legend
  wireframe: wireframes/s1-workshop-overview.svg
- S2 Needs you — everything waiting on one person, across factories, the workshop and the team space · serves: J1.1 · J4.3 · J8.3 · J15.3
  regions: R1 Page header · R2 Waiting on you · R3 Suggestions · R4 Worth knowing · R5 What Needs you never does
  wireframe: wireframes/s2-needs-you.svg
- S3 Coming back — the account after time away or a crash: what happened, that nothing was decided for you, and what needs you · serves: J2.1 · J2.2 · J2.3 · J2.4 · J5.4
  regions: R1 Page header · R2 Recovery · R3 Nothing was approved · R4 By factory · R5 What needs you now · R6 Timeline
  wireframe: wireframes/s3-coming-back.svg
- S4 Factory live — one factory's current work, seen as it happens, with every way to step in: the way through the gates, whose turn it is and the step in words; while building, each task with its commit; and a task that did not pass, with the ways on; the first tab of a factory's page, beside Roadmap, Record, Code and Foundations · serves: J4.1 · J4.2 · J4.4 · J4.5 · J5.3 · J1.7
  regions: R1 Page header · R2 Gate rail · R3 Delegation · R4 The running step · R5 Step in · R6 Up next · R7 This feature so far
  wireframe: wireframes/s4-factory-live.svg
- S5 Feature record — one feature, rebuilt from the record alone: every gate, every decider, every step; four tabs: Journey, Trace, Steps and models, Entries · serves: J6.2 · J6.3 · J6.4 · J6.5 · J6.6 · J18.4 · J4.5 · links: S20
  regions: R1 Page header · R2 Totals · R3 Gates · R4 What left the machine · R5 Steps · R6 Where the time went · R7 Trace
  wireframe: wireframes/s5-feature-record.svg
- S6 Gate brief — the ten-part brief at any gate: enough to decide without digging, and the only place a move is made; the document itself stands in the third part, each piece can be commented on or changed, questions of the writer stand above it, and an objection stands with its answer; after Merge is approved, the open pull request and merging it · serves: J1.2 · J1.3 · J1.4 · J1.5 · J1.6 · J5.1 · J5.2 · J8.4 · J17.1 · J17.2
  regions: R1 Orientation · R2 The decision · R3 The work · R4 The yardstick · R5 The evidence · R6 Risks and open issues · R7 Provenance · R8 History · R9 The options · R10 Other actions
  wireframe: wireframes/s6-gate-brief.svg
- S7 Roadmap — shape the roadmap with the planner and decide at the Roadmap gate, which says what approving begins and the most it may cost · serves: J3.1 · J3.2 · J3.3 · J3.4 · J3.5 · J8.2
  regions: R1 Page header · R2 Your inputs · R3 The planner asks · R4 The roadmap, shaped together · R5 Journey coverage · R6 Flow per feature · R7 How the factory runs · R8 Moves · R9 Evidence: what speaks for each feature, what was learned, what speaks against a planned one
  wireframe: wireframes/s7-roadmap.svg
- S8 Knowledge — find, read, ask, add to and look after the factory's knowledge, with citations and honest flags; four tabs: Pages, Questions, Added, Upkeep; what is written here is recorded under the person's name, decides nothing and moves no gate · serves: J10.1 · J10.2 · J10.3 · J10.4 · J10.5 · J10.6 · J10.7 · J17.3 · designs in `specs/042-knowledge-on-the-web/design/` (version 0.6.0)
  regions: R1 Page header and ask · R2 Pages · R3 Page · R4 Answer · R5 Findings · R6 Added · R7 Write · R8 Upkeep
  wireframe: wireframes/s8-knowledge.svg
- S9 Models & policy — where models run, what may leave the machine, and what may be spent — and that it is enforced; the tab Agents shows who works at which gate, and each agent's file · serves: J9.1 · J9.2 · J9.3 · J9.4 · J17.4 · J17.5
  regions: R1 Page header · R2 Where things run · R3 Roles and models · R4 Budgets and spend · R5 Model catalog and checks · R6 Changes · R7 Flows · R8 Traces to another program, for each factory
  wireframe: wireframes/s9-models-and-policy.svg
- S10 Team space — who is building what, the team roadmap, requests between workshops and the team's rules · serves: J8.1 · J8.2 · J8.3 · J13.6
  regions: R1 Page header · R2 Workshops · R3 Team roadmap · R4 Claims · R5 Requests · R6 Published · R7 Team rules
  wireframe: wireframes/s10-team-space.svg
- S11 First run — setup in the browser, step by step, from the machine to the first Roadmap gate · serves: J7.1 · J7.2 · J7.3 · J7.4 · J7.5 · J7.6
  regions: R1 Page header · R2 This step · R3 What KILN found · R4 What stays local · R5 Step bar · R6 See a whole feature first
  wireframe: wireframes/s11-first-run.svg
- S19 Feed — everything the person fed KILN, with KILN's drafted destinations — the person decides · serves: J13.1 · J13.2 · J13.3 · J13.4 · J13.5 · J13.6 · J10.5 · designs in `specs/044-the-feed-part-2/design/` (version 0.8.0)
  regions: R1 Page header and Feed KILN · R2 Filters · R3 Fed items · R4 Rule of the Feed · R5 One item: what was fed, the draft, where it could go, its trail · R6 Sorting and watched folder
  wireframe: wireframes/s19-feed.svg
- S12 Agents — roles, prompts and models per role · serves: J9.2 · links: S9 · no wireframe: configuration list; follows pattern P1 (table + detail)
- S13 Flows — gate sequences and conditions, read-only for built-ins; a tab of S9 · serves: J3.4 · links: S7 · S9 · no wireframe: list + diagram; follows P1
- S14 Hosts — machines, memory, fit · serves: J9.1 · links: S9 · no wireframe: table; follows P1
- S15 Health — checks and recovery state · serves: J2.2 · links: S3 · no wireframe: checklist; follows P1
- S16 Insights — measurements over time; every number says what it counts and leads to its cases, and nobody else is named · serves: J18.1 · J18.2 · J18.3 · links: S5 · no wireframe: list + chart; follows P1
- S17 Bench — a person's place between gates: notes, research and spikes that only they see, and the factory's candidates; nothing here decides or moves a gate; four tabs: Notes, Research, Spikes, Candidates · serves: J15.1 · J15.2 · J15.3 · J15.4 · J15.5 · J15.6 · links: S2 · S7 · S8 · S10 · no wireframe: list and detail; follows P1; designs in `specs/043-the-bench-part-2/design/` (version 0.7.0)
- S18 People — members and roles · serves: J8.1 · links: S10 · no wireframe: list; follows P1
- S20 Records — every finished or in-review feature across every factory, found here before opening one's own full account; also the workshop as it was at an earlier time · serves: J6.1 · J6.5 · links: S5 · no wireframe: list; follows P1 (added 2026-12-16, version 0.3.0)
- S21 Concepts — the shared idea of a product: its pages and how they are linked, a session with the concept-maker beside the draft, and what was built from each idea · serves: J14.1 · J14.2 · J14.3 · J14.4 · J14.5 · J14.6 · J14.7 · links: S5 · S7 · S8 · no wireframe: list and detail; follows P1 and P8; designs in `specs/041-concept-engineering-part-2/design/` (added in version 0.4.0)
- S22 Explore — understand a codebase before or without a factory: its map, questions and answers, what enters it, hot spots, tests and open questions; nothing is written into the repository · serves: J16.1 · J16.2 · J16.3 · J16.4 · J16.5 · links: S8 · S1 · no wireframe: list and detail; follows P1; designs in `specs/045-kiln-in-the-browser/design/` (added in version 0.9.0)

## Wireframes

The drawings are in `.specify/memory/experience-charter/wireframes/` (`s0-frame.svg` … `s11-first-run.svg`). Region ids `S#.R#` are stable; annotations cite principles and journeys. Greyscale only; no copy is final.

## Samples

High-fidelity samples of the wireframes, drawn in KILN's design system (teal and sand; `samples/`): each keeps the wireframe's regions and content, and shows the look and feel. The wireframes govern structure; the samples are illustrations and are not final copy.

| Screen | Sample |
|---|---|
| S1 Workshop overview | `samples/s1-workshop-overview.png` |
| S2 Needs you | `samples/s2-needs-you.png` |
| S3 Coming back | `samples/s3-coming-back.png` |
| S4 Factory live | `samples/s4-factory-live.png` |
| S5 Feature record | `samples/s5-feature-record.png` |
| S6 Gate brief | `samples/s6-gate-brief.png` |
| S7 Roadmap | `samples/s7-roadmap.png` |
| S8 Knowledge | `samples/s8-knowledge.png` |
| S9 Models & policy | `samples/s9-models-and-policy.png` |
| S10 Team space | `samples/s10-team-space.png` |
| S11 First run | `samples/s11-first-run.png` |
| S19 Feed | `samples/s19-feed.png` |

## Interaction patterns

- P1 **List and detail** — rows with one-line headlines; Open leads to a detail page, never an inline decision.
- P2 **Gate brief** — ten parts in a fixed order; options panel always visible; the move is the only action that decides.
- P3 **Gate rail** — one dot per gate, always a word and a shape; same component everywhere.
- P4 **Waiting** — a waiting item is quiet, shows how long it waited, never changes tone.
- P5 **Step in** — steer, end a delegation and send back are always grouped and always say they are recorded under the person's name.
- P6 **Empty and error states** — say what is true and what the person can do; never a blank screen or a bare error code.
- P8 **Proposal, not decision** — KILN drafts, the person chooses: proposals are text marked →, labelled drafts, nothing selected (the Feed, the planner's questions).
- P7 **Confirm irreversible** — a reject names what will be lost and how far back it goes. What cannot be taken back, leaves the machine, costs money, or changes rights or policy says on the same page what will be different, and a button that names the change confirms it.

## Content voice

Direct, plain, second person ("You decide at this gate"). Sentence headings that say what is true. No metaphors from the kiln analogy in the interface; no marketing tone; no exclamation marks. Numbers carry units. Errors say what happened, what it means, what to do. English first; strings are localisable and nothing is baked into images.

## Accessibility floor

WCAG 2.2 AA. Every state readable without colour (word and shape). Full keyboard operation with visible focus and a logical order. Screen-reader labels for every region id's role. Terminal surface is screen-reader friendly (linear text, no animation-only meaning). Respect reduced motion and OS contrast/size settings. Wireframes carry a title and a description.

## Design system

KILN's own design system (`.specify/memory/design-system/`, seed defined in `docs/concepts/design-system.md` §12: the teal-and-sand theme, Charter display + Inter interface + monospace, status colours for wait/ok/info/delegated/danger) is pinned by this charter (version 0.2.0, teal and sand, now written as files: tokens, contrast registry, 12 components, 5 patterns). Its manifest is a draft awaiting formal approval (DSN-12); the wireframes stay greyscale structure.

## Quality bars

- A returning person understands what happened in under 30 seconds (S3).
- Any gate brief can be decided without leaving it (S6).
- Needs you count is correct on every screen within a second of a change.
- Every non-colour state test passes in greyscale.
- No screen offers a decision other than a gate move, an explicit step-in action, or, on S21 only, a recorded decision about a concept: to approve a version of it, alone or by signing what another member proposed; to settle a difference between it and the product; to place it in the team's set; to choose which set a factory reads; or to name its owner in the team. So may, each on its own screen: changing models, policy and budgets (S9); giving or taking back a role (S18); signing for the team, trusting it or accepting its rules (S10); accepting a proposal for the roadmap (S7); approving a foundation of a new product (S11 and the factory's Foundations); and, for a feature under way, allowing the commands that test it, raising its limit of cost, trying a stopped task again (S4, S6), and merging its approved pull request (S6). Such a decision shows what it changes and what it touches before it is made, is recorded under the person's name, and never moves a gate. What goes to other people is shown before it is sent, with the words that it cannot be taken back.

## Non-goals

- No dashboards of vanity metrics; no gamification.
- No auto-approval, scoring that substitutes for a person, or "recommended" moves.
- No design or visual editor inside KILN: nothing is drawn, dragged or styled by hand. A picture in a concept is edited as text, and KILN draws it in the design system's own look. A mock-up in a concept is always marked as illustrative and is never an approved design.
- No cloud accounts required to use KILN.

## Open questions

- Q1 CLI charter: text brief layout and commands (J11).
- Q2 Editor surface: which of S4 and S6 come first (J12).
- ~~Q3 Whether Insights (S16) and Bench (S17) warrant wireframes before they are built.~~ Decided 2026-12-16: no
  dedicated wireframe — both follow pattern P1 (table/list + detail) like S12–S15 and S18; both now ship with
  `kiln-v1` (`specs/ROADMAP.md`'s own gate log, r36 and r35 respectively), not left deferred.
- Q4 Mobile web: read-only Needs you and Coming back only, or none.
