# Your first feature

A feature passes twelve gates. At each one KILN stops and waits until you decide. Between the gates it works by itself.

You can do everything here in the browser. The commands beside it do the same in a terminal.

## What happens at each gate

| Gate | The question | What you look at |
|---|---|---|
| **Roadmap** | Which feature next? | The feature, its limit in dollars, and what it needs first |
| **Concept** | Is it worth building, on these premises? | Two or three pages: for whom, why, and what it leaves out |
| **Architecture** | Is this the right structure? | The parts and how they work together, with a critic's objections |
| **Experience design** | Is this right for the people who use it? | Drawings of each screen |
| **Specification** | What exactly counts as done? | Numbered requirements, such as FR-003. **Take your time here** |
| **Work plan** | In what pieces is it built? | The tasks, in their order |
| **Implementation** | Do we start from a safe point? | The commands that KILN may run, for example your tests |
| **Code review** | Is the code right? | What a judge found in the code, and the changes |
| **UI review** | Does it look and work as designed? | The built screens beside the drawings |
| **Verification** | Does it do what was specified? | Each requirement, and the test that shows it |
| **Documentation** | Do the documents tell the truth? | What was changed in them |
| **Merge** | Do we ship it? | The pull request |

Experience design and UI review are left out when the feature changes no screen. Small features may also skip Concept and Architecture.

The Specification is where your time is worth most. Everything after it is measured against what stands there.

## Read, comment, decide

See what waits, then read it:

```sh
kiln needs
kiln gate read
```

Each part has a number. Read one alone, or leave a comment on it:

```sh
kiln gate read FR-002
kiln gate comment FR-002 "Name the holiday. Guests ask us every time."
```

Some documents ask you something. Take one of the answers, or write your own:

```sh
kiln gate answer Q1 a
```

Comments and answers are kept until you decide. Then there are two ways:

```sh
kiln gate revise
kiln gate approve
```

**Revise** sends the document back with everything you wrote. The writer changes it, and you read it again. **Approve** lets the factory go on. KILN asks once more before it does either.

If a judge still has an objection that you accept, KILN wants your reason. It stays in the record.

## While KILN works

```sh
kiln now
kiln watch
```

The first says where each feature is and whose turn it is. The second shows what the running step reads, writes and runs. In the browser, press the step that is at work.

You do not have to stay. Close the browser, and come back when something waits for you. If your Mac sleeps or KILN ends, the work goes on from where it was. No gate is ever approved because nobody answered.

## Merge

At the last gate KILN pushes the branch to your code host and opens a pull request. It merges only when you say so. Without a code host it merges on your Mac.

## How long it takes

The first real feature was a list with a filter, built in an invented shop on 2026-12-29 with models at OpenRouter. It took 2 hours and 25 minutes from the first decision to the merge. A person was needed for 41 minutes of that. Yours can take longer, above all with models on your own Mac.

## Look at it again later

```sh
kiln record show
```

Every step, every decision and who made it is in the record. In the browser it is under **Records**.
