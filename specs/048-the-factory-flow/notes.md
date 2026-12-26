# Notes: the factory flow (r63)

What was found while building, and what differs from the plan. Newest part last.

## Part A: a feature begins (T001 to T013, and T029)

### What works now

- Approving the factory's Roadmap gate begins the feature that is named there, once, also when KILN stops at any point in between. Before the approval the gate says what is missing, which models are used, which kinds of text leave the machine and what the feature may cost.
- Each feature works in a copy of the project on a branch of its own.
- A feature cannot spend more than its limit. The most that a request can cost is reserved before it is sent. When there is no room the step waits, and a person raises the limit on the page or with `kiln feature limit`.

### Different from the plan

- **Containment (R8).** The planned rules named what is forbidden, and let programs out on some ports. Now only what is allowed is named. A project whose tests start servers of their own needs a further yes at the Implementation gate.
- **Making the copy** is a phase of the feature's own task (`begin`), and not a task beside it.
- **Hooks of Spec Kit** are named to the person and not run.
- **In the terminal** the approval needs `--begin <feature>`, and takes `--limit <dollars>`.
- **Change, add and drop a row** are not offered as moves at this gate: the page leads to the Roadmap page, where they can be done.

### Faults that were found and corrected

- The task behind the Roadmap gate failed when KILN stopped while that gate was opening.
- A tool of a step could follow a link out of the copy, or write its `.git` file.
- The security review of 2026-12-26 found three ways out of the containment on macOS, before any command of a real model had run in it:
  1. a command could move the whole copy away and put another in its place, with a `.git` of its own, which decides what Git runs outside;
  2. it could replace its second folder with a link, and the rules of the next command would have opened the place it led to;
  3. it could read the variables of the person's other programs, and so the keys of KILN.

  All three are closed. KILN's own attempt to get out (`prove`) tries each of them, and finds them with the old rules.

### Known limits

- A cost that nobody can know (KILN stopped during a request) counts as the most it could have been.
- *Ask for a revision* at the Roadmap gate records the note and opens the gate again. No model drafts the roadmap again.
- A step that fails for good ends its feature until the ways on after a stop are built (T032, T033).
- A contained command reads files outside the home folder, such as `/Library` or another disk. It cannot send them anywhere, but its output goes to the model of the step.
- Git does not work inside a contained command: its data lies in the person's own project.
