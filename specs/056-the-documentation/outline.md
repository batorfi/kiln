# The structure of the documentation

**Status**: approved by human@batorfi on 2027-01-02, with the [specification](./spec.md).

Thirteen parts, about 85 pages and the reference of the commands. They go from understanding, to doing, to looking up. Each page answers one question and stands on its own. Each part begins with a short page that says who it is for and what is in it.

Pictures: **D** diagram, **S** sequence, **U** screen of KILN, **C** lines in the terminal.

## 1. Understand: why KILN exists

For everybody, also for people who decide and do not program. No command is needed here.

| Page | The question it answers | |
|---|---|---|
| What is an AI software factory? | How does it differ from an assistant, and from an agent that is left alone? | D |
| Why the agentic lifecycle needs management | What does it cost to have none, what does it bring, and when is it not worth it? With sources, also those that disagree | D |
| Why spec-driven development is a foundation | Why does the specification become the main work, and how is it learned? With sources | D |
| The vision of KILN | What does it believe, who is it for, and what is it not? | |

## 2. Get started

For a first day. The five documents of r32 move here.

| Page | The question it answers | |
|---|---|---|
| Install KILN | How do I get it, update it and remove it? | C |
| Set up your workshop | What does setup ask, and what should I answer? | U |
| Your first feature | What happens at each gate the first time? | U C |
| What it costs, and where your words go | What do I pay, and what leaves my machine? | |
| When something goes wrong | What do I look at first? | C |

## 3. The key concepts

For everybody who uses KILN. Short pages that build on each other.

| Page | The question it answers | |
|---|---|---|
| KILN on one page | How do the parts belong together? | D |
| Workshop, factory, feature | What is mine, what is the project's, and what is one piece of work? | D |
| Gates and decisions | What is a gate, what can I do there, and why does nothing decide itself? | U |
| Agents and judges | Who writes, who checks, and why are they never the same? | D |
| The documents of a feature | Which documents come to be, and how does each lead to the next? | D |
| The record | How do I know later why it is as it is? | U |
| Knowledge | What does KILN learn about my project? In short, and part 10 in full | U |
| Models and policy | Which model does what, and who decides what may leave? | D |

## 4. How the pipeline works

For engineers who want to know what happens between two decisions.

| Page | The question it answers | |
|---|---|---|
| The twelve gates | Which are there, in which order, and which can be left out? | D |
| One feature from start to merge | Who does what, step by step? | S |
| Agree: Roadmap to Work plan | What is decided before code is written? | S U |
| Build and prove: Implementation to Verification | How is it built, tested and judged? | S U |
| Release: Documentation and Merge | What happens before it goes out? | S U |
| Objections, repairs and limits | What happens when a judge objects, a step fails or the money ends? | S |
| Make the pipeline yours | How do I add a gate, change an agent, or let KILN pass a gate by itself? | C |

## 5. Build a product with KILN

Guides for real work, each from a situation to its end.

| Page | The situation | |
|---|---|---|
| From an idea to a roadmap | I have an idea and no plan | U |
| Think before you build | I need research, a concept or a small trial first | U C |
| A new codebase | I begin with an empty repository | S |
| An existing codebase | The product is there and has users | S |
| Legacy code | Nobody knows any more how it works | U |
| Design the interface | The feature has screens | U |
| From the first feature to a whole product | I want to keep going for months | D |
| Write the constitution (asked for by human@batorfi on 2027-01-02) | Which rules always hold, how do I write one that works, and who reads it? | D U C |

## 6. Concept engineering

Asked for by human@batorfi on 2027-01-02. For whoever decides what a product is.

| Page | The question it answers | |
|---|---|---|
| What concept engineering is | Why does a product need a written idea, and what may it decide? | D |
| The concept set | Which pages are there, and how do they belong together? | U |
| A talk with the concept-maker | How does my first concept come to be? | S C U |
| Write a good concept | Which sentences help, and which say nothing? | |
| Research, pictures and a second opinion | What helps me with what I don't know or don't see? | C U |
| Approve a concept and keep its versions | What does KILN check, and who may approve? | C |
| From concepts to features | How does an idea become code, and what if the two differ? | D C |
| A concept of code that is there | What is my existing product today? | C |

## 7. Experience design

Asked for by human@batorfi on 2027-01-02. For whoever decides what a product is like to use, with or without training in design.

| Page | The question it answers | |
|---|---|---|
| What experience design is | What belongs to it besides the looks, and where is it decided? | D |
| Write the experience charter | What holds for every screen? | U |
| The design system | What is the product made of? | D |
| Draw it before it is built | How do I read and change the drawings? | U C |
| States, words, and everybody | What is forgotten most often? | |
| Look at what was built | What did nobody look at yet? | U |
| With a designer, or with a look that is there | Who leads, and who follows? | D C |

## 8. The example: a booking service for a tea shop

One invented story from the first thought to a product with users. Each page says that people, screens and numbers are invented. The commands and the screens are those that KILN has.

| Page | What happens | |
|---|---|---|
| The shop and the idea | Mara's guests call to book a table. She wants a page for it | |
| The brief, the rules and the technology | A new codebase gets its foundations | U |
| The roadmap | Four features, and why in this order | U |
| Book a table | The first feature, through all twelve gates, with every document and decision | S U C |
| The page for the staff | A judge objects, and it is repaired | U |
| Reminders | Research before the build, and a service from outside | U |
| A change a year later | Two shops instead of one, in a codebase that is now an existing one | S |
| A second person joins | Ben takes a feature, and both work at the same time | D |
| Looking back | What it took, what went wrong, and what Mara would do in another way | D |

## 9. Use KILN every day

| Page | The question it answers | |
|---|---|---|
| The pages in the browser | What is where? A walk through all of them | U |
| The terminal | How do I do the same with `kiln`? | C |
| Needs you, and watching a step | What waits for me, and what happens just now? | U C |
| The bench and the Feed | Where do thoughts, links and trials go? | U |
| Insights and health | What did it take, and is KILN all right? | U |

## 10. Knowledge bases

Asked for by human@batorfi on 2027-01-02. For everybody who wants KILN to know their project, and wants to know it themselves.

| Page | The question it answers | |
|---|---|---|
| What a knowledge base is | Why does a factory need one, and how does it differ from a folder of documents, and from the record? | D |
| How knowledge comes to be | How does a source become pages, who writes them, and how do I see where a sentence comes from? | S |
| Find and ask | How do I search, read, ask a question, and keep the answer? | U C |
| Add what you know | How do I bring in a document, a decision or a thought, and take it back? | U C |
| Keep it true | What are findings, how far can a page be trusted, and who decides on links? | U |
| Knowledge about your code | What does KILN write about the code that is there, and about each feature that it builds? | D U |
| Yours, the factory's, the team's | Which knowledge lies where, who sees it, and how does it move up? | D |
| Use it outside KILN | How do I open it in Obsidian, in Zed or with Git? | C |

## 11. Work in your editor

Asked for by human@batorfi on 2027-01-02. For engineers who spend their day in an editor. Zed in detail, and what works in others.

| Page | The question it answers | |
|---|---|---|
| KILN beside your editor | What do I do where, and which copy of the code is mine? | D |
| Set up Zed | How do I get KILN's tasks, keys and my copies into Zed? | C U |
| A day in Zed with KILN | How does it go from the first look in the morning to the merge? | S |
| From a finding to its line, and back | How do I open a place from KILN, ask about a line, and feed lines to KILN? | U |
| Let Zed's agent ask KILN | How does the agent in Zed get to know what KILN knows, and what may it see? | S C |
| Read and write knowledge in Zed | How do I follow links between pages, and correct a page? | C |
| Other editors | What works in VS Code, JetBrains and Neovim, and what was not tried? | C |

## 12. Connect other services

Each page: what it is for, what it gets to see, how to set it up, what it costs, how to end it.

GitHub · Spec Kit · Ollama · OpenRouter · Parallel · Claude Code · Traces and monitoring (**S** for GitHub and OpenRouter, **U** and **C** where there is something to set up). Zed has part 11, Obsidian stands in part 10.

## 13. Work as a team

| Page | The question it answers | |
|---|---|---|
| How teams work with KILN | Why does each person keep their own, and what is shared? | D |
| Begin a team, or join one | How is it set up? | S C |
| Share out the work | Who takes which feature, and how do we not get in each other's way? | D U |
| Review across people | How does a colleague decide at my gate? | S |
| Several factories | How do several products or features go on side by side? | D |

## 14. The architecture

For experienced engineers. Why it is built like this, with the choices that were not taken.

| Page | The question it answers | |
|---|---|---|
| The system at a glance | Which parts are there, and who may talk to whom? | D |
| Work that survives a crash | How does nothing get lost, and nothing get approved by accident? | S |
| From a decision to its effect | What happens inside after I press "approve"? | S |
| How models are run | How are they chosen, loaded, limited and watched? | D |
| The record and its views | How is one source of truth read in many ways? | D |
| Security and privacy | What is protected from whom, and what is not? | D |

## 15. Look it up

| Page | |
|---|---|
| The command line | All commands, in eleven groups as in `kiln help`, one page each. Made from KILN itself, so that it is never behind |
| The gates | Each gate: its question, document, judge and possible decisions |
| The agents | Each agent: its job, what it may do, which model it takes |
| The settings | Each file and each option |
| Terms and definitions | Every word that KILN uses in its own way. Other pages link here |
| Release notes | `RELEASE-NOTES.md` |
| For your AI assistant | The same documentation as a bundle to download, and how to give it to Claude Code, Cursor, Codex and others |

## Three ways in

The first page offers three ways, and each page names the next one.

- **"What is this?"** Part 1, then the example.
- **"I want to use it."** Parts 2 and 3, then parts 5, 8 and 9.
- **"How is it built?"** Parts 3, 4 and 12.
