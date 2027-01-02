<p align="center"><img src="./docs/brand/kiln-logo.svg" alt="KILN" width="280"></p>

<p align="center"><b>A software factory you own.</b><br>
Agents research, design, write, review and verify. Independent judges check the work. <b>People decide at every gate.</b><br>
Durable, recorded, local by default — one feature at a time, in your own workshop.</p>

## Get it

You need a Mac with Apple silicon, git, and Node 22.19 or newer.

```sh
curl -fsSL https://github.com/batorfi/kiln/releases/latest/download/install.sh | sh
```

[What does this line do?](#what-the-line-does) · [Do it step by step instead](#step-by-step)

## Begin

```sh
kiln init
```

Setup opens in your browser. At its end you decide which feature is built first. Or type `kiln demo`, and look at a finished one.

## Stay up to date

```sh
kiln update
```

It takes the newest version from this page, after a yes. Your settings, factories and knowledge stay as they are. What each version brings is in the [release notes](./RELEASE-NOTES.md).

## Read on

The **[documentation](https://batorfi.github.io/kiln/)** has everything, from the first idea to the architecture:

- [Get started](https://batorfi.github.io/kiln/get-started.html): from the line above to the first decision, and [what to do when something goes wrong](https://batorfi.github.io/kiln/get-started/when-something-goes-wrong.html)
- [The key concepts](https://batorfi.github.io/kiln/the-key-concepts.html), in eight short pages
- [The example](https://batorfi.github.io/kiln/the-example.html): a tea shop gets a booking page, told from the idea to the merge
- [What it costs, and where your words go](https://batorfi.github.io/kiln/get-started/costs-and-data.html)
- [Look it up](https://batorfi.github.io/kiln/look-it-up.html): every command, gate, agent, setting and word

It is also [one file for your AI assistant](https://batorfi.github.io/kiln/look-it-up/for-your-ai-assistant.html), which then answers questions about KILN from it.

## What you should know

**What was never tried**

- Linux and Windows. KILN 0.1.1 is for Macs with Apple silicon.
- Two factories with real models side by side on one Mac.
- A team. Its parts are built and tested, and no real team has used them.

**What is known to be wrong**

- A factory that you ended is started again in the terminal, with `kiln owner`. The pages cannot do it.
- After a merge on GitHub, `main` in your own folder stays behind until you run `git pull`.
- While KILN builds, some pages show it under Code review and not under Implementation.
- The Merge gate counts one commit too few.

Before version 1.0 the files that KILN keeps can change. `kiln update` takes them along.

## What it looks like

<p align="center"><img src="./docs/pictures/demo.png" alt="A finished feature in KILN: on the left the twelve gates with what was decided at each, on the right the Specification gate with its two rounds, the questions, the comments and the approval, and below it the time, the cost and the changes" width="820"><br>
<sub>The demo: a finished feature of an invented tea shop. <code>kiln demo</code> opens it on your Mac, without setup and without a model.</sub></p>

## Why KILN

AI can write most of a feature. It cannot be accountable for it. Who works with coding agents meets the same problems:

- **Trust.** A model that writes code and then judges it grades its own homework.
- **Control.** Agents make thousands of small decisions in an hour. People get to see a finished pile of changes that they never shaped.
- **Ownership.** Your code and your intent go to the servers of somebody else.
- **Memory.** Weeks later nobody can say why something was built this way.

KILN answers with a factory that stops for a person at every gate, with judges that never check their own work, with models that run where you allow it, and with a record of everything that happened.

## How it works

A factory builds one product, from one repository, one feature at a time. Each feature passes up to twelve gates. At each one the work stops until you decide.

| | Gate | The question |
|---|---|---|
| **Choose** | Roadmap | Which feature is next? |
| **Agree** | Concept | Is it worth building? |
| | Architecture ⚖ | Is this the right structure? |
| | Experience design ⚖ | Is this right for the people who use it? *Only for features with an interface* |
| | Specification | What exactly counts as done? |
| | Work plan | In which pieces, and in what order? |
| **Build** | Implementation | Do we start, from a safe point and with this limit? |
| | Code review ⚖ | Is the code right, measured against the specification? |
| | UI review ⚖ | Is the interface what was approved? *Only for features with an interface* |
| | Verification ⚖ | Does it do what the specification says? |
| **Release** | Documentation | Do the documents describe what was built? |
| | Merge | Does it go out? |

⚖ A separate agent judges the work first, on the strongest model that you have. It can object. It never decides.

At a gate you read the document itself, part by part. You comment on a sentence, answer what is open, change the words yourself, and then approve it, send it back or reject it. After the Specification you may let KILN pass later gates by itself, for as long as no judge objects. All of it: [how the pipeline works](https://batorfi.github.io/kiln/how-the-pipeline-works.html).

Nothing is ever approved by a clock, a restart or a missing answer. If your Mac goes to sleep or the power fails, the work goes on later where it was.

## What you can do with it

**Build**

- **[Shape the roadmap](./docs/concepts/the-director.md)** with a planner that drafts. You order, change and decide.
- **[Watch a step at work](./specs/054-a-live-view-into-each-step/spec.md)**: what it reads, writes and runs. Say something to it, or stop it.
- **[Begin a new product](./docs/concepts/greenfield.md)** from a brief, rules and technology choices, or **[bring an existing one](./docs/concepts/brownfield.md)**: KILN reads its code and history first, and changes only where you let it.
- **Run several factories** side by side. They tell each other when their features touch the same things.

**Think**

- **[The bench](./docs/concepts/the-bench.md)**: a private notebook, research with sources, and small trials that are thrown away.
- **[The Feed](./docs/concepts/the-feed.md)**: drop in a thought, a link or a file. KILN suggests where it belongs.
- **[Knowledge](./docs/concepts/factory-wiki.md)**: what KILN learned about your project, as pages with their sources, which you correct. They are plain Markdown, and open in Obsidian too.
- **[Explore](./docs/concepts/code-exploration.md)** code that you do not know, with a map of its modules, the places that change most, and answers that name their place in the code.

**Keep an eye on it**

- **Needs you**: everything that waits for you, in one list.
- **[The record](./docs/concepts/the-record.md)**: every decision, with its time and its person.
- **[Insights](./docs/concepts/insights.md)** and **[Health](./docs/concepts/health.md)**: what it took, what it cost, and what looks wrong.

All of this is in the browser, and in the terminal with `kiln`. Also:

- **[In Claude Code](./kiln/plugin/README.md)** you ask KILN in your own words. Claude reads what you allow and prepares steps, and you confirm each decision in KILN. `/plugin marketplace add batorfi/kiln`, then `/plugin install kiln@kiln`
- **[In the Zed editor](https://batorfi.github.io/kiln/work-in-your-editor.html)** findings open at their line, and your agent there can ask KILN.
- **[With a team](./docs/concepts/team-space.md)** each person keeps a KILN of their own. A git repository that you share holds the common roadmap, who works where, and reviews.

## Where your models run

You choose for each factory:

| | |
|---|---|
| **On your Mac** | with [Ollama](https://ollama.com). Nothing leaves it, and it costs nothing. 32 GB of memory at least, 64 GB is better |
| **Elsewhere** | through [OpenRouter](https://openrouter.ai), with a key and a limit of your own. Stronger, faster, and it costs money for each feature |
| **Both** | for example workers on your Mac, and judges elsewhere |

What may leave your Mac is a rule that you set, and what left it stands in the record. Keys stay in your terminal, and KILN never writes them down. More: [what it costs, and where your words go](https://batorfi.github.io/kiln/get-started/costs-and-data.html).

## What KILN is not

- **Not an autopilot.** Nothing goes out without a person who approved it, or who allowed KILN to pass that gate.
- **Not a service.** There is no account and no server of ours. You run it.
- **Not a swarm.** One agent, one step at a time, on the model that suits it.
- **Not a replacement for your judgment.** It brings it to where it matters most.

## More about installing

### What the line does

It fetches one small program, [`install.sh`](./kiln/release/install.sh), from the newest release on this page, and runs it. That program:

1. looks whether your Mac has what KILN needs, and stops if not,
2. fetches KILN from the same release,
3. compares it with the checksum of what was published, and stops if it differs,
4. puts the program into `~/.local/share/kiln` and the command into `~/.local/bin/kiln`,
5. adds one line to the settings of your terminal, such as `~/.zshrc`, if it does not look into that folder yet. In a new window `kiln` then works from every folder.

It asks for no password and changes nothing else. `kiln uninstall` takes all of it away again.

### Step by step

Take both files from the [newest release](https://github.com/batorfi/kiln/releases/latest): `install.sh` and the package, such as `kiln-0.1.1.tgz`. Read `install.sh`. Then, in the folder where they are:

```sh
sh install.sh --file kiln-0.1.1.tgz
```

### From source

On another system, or to work on KILN. It has not been tried there as a whole.

```bash
git clone https://github.com/batorfi/kiln.git
cd kiln/kiln
npm ci                       # once
npm run kiln -- doctor       # what this machine has, and what is missing
npm run kiln -- init         # opens setup in the browser
```

Every command in the documents works here too, with `npm run kiln --` in place of `kiln`. KILN then keeps your things inside its own folder.

## What comes later

Factories on other machines, guided tours through code, specifications recovered from old code, and a more careful way to bring KILN into a large existing codebase. All of it, in its order: [the roadmap](./specs/ROADMAP.md), and [one page for each item](./specs/explainers/README.md).

## Work on KILN itself

KILN is TypeScript and runs directly on Node `^22.19.0 || >=24.1.0`, with no build step. Node 23 does not work. It has four dependencies of its own, each with [its reason](./kiln/DEPENDENCIES.md).

```bash
cd kiln && npm ci        # once
npm test                 # all tests
npm run check            # the rules of the code: who may use the network, what may import what, a valid flow and record
npm run proof            # the crash tests: KILN is killed at every step, and must go on where it was
```

Some tests use [Ollama](https://ollama.com) with `qwen4:latest`. Set `KILN_LIVE_MODEL` to take another model.

| Folder | What is in it |
|---|---|
| [`kiln/`](./kiln) | the program: its packages, checks, tests, the plugin for Claude Code, and how a release is made |
| [`kiln.config/`](./kiln.config) | what the agents are told, and which models they use |
| [`docs/site/`](./docs/site) | the pages of the documentation |
| [`docs/concepts/`](./docs/concepts) | the design, one document for each part. Begin with [the vision](./docs/concepts/vision.md) |
| [`docs/architecture/`](./docs/architecture) | how it is built: [the architecture, explained](./docs/architecture/explainers/kiln-architecture.md) |
| [`docs/prd/`](./docs/prd/kiln-prd.md) | the requirements of the product |
| [`specs/`](./specs) | the roadmap, and for each feature its specification, plan, tasks and notes |
| [`legacy/`](./legacy) | the first program, kept as it was |

KILN is built by the process that it describes: each feature has a specification that a person approved, under [a constitution](./.specify/memory/constitution.md) ([explained](./docs/architecture/explainers/kiln-constitution.md)). Some design documents are older than the program. Where they differ, the specification of the feature counts.

<p align="center"><a href="./docs/concepts/infographic/kiln-at-a-glance.png"><img src="./docs/concepts/infographic/kiln-at-a-glance.png" alt="The idea of KILN on one page: the process, the architecture, the role of the person, workshop and team, knowledge, the record, and the main journeys" width="820"></a><br>
<sub>The idea on one page, drawn in October 2026. Click for full size.</sub></p>

## Contributing

Questions and faults are welcome as [issues](https://github.com/batorfi/kiln/issues). A weakness in security is better [reported privately](https://github.com/batorfi/kiln/security/advisories/new). Design decisions go through a person here, so please open an issue before you write code.

## License

KILN is licensed under the [Apache License 2.0](./LICENSE). Copyright 2026 Zsolt Bátorfi — see [`NOTICE`](./NOTICE).

The Spec Kit scaffolding under `.specify/` and `.pi/` is © GitHub, Inc. under the MIT License; see
[`THIRD-PARTY-NOTICES.md`](./THIRD-PARTY-NOTICES.md).
