# Notes: KILN in Claude Code

What came out while it was built.

## Parts A and B: who asks, and what is prepared

- Claude Code is known by any one of several marks in the environment. A mark too many costs the person one more look; one too few would let nobody's decision count as theirs.
- What the list of commands does not know, also an option, is for the person. When the texts of the skills were checked against the list, eight commands turned out stricter than needed, such as `kiln record show --run`, and were set right.
- A step at a gate is bound to the state of that gate, with what is written there. A comment that is added afterwards makes it a step for an older state.

## Part C: what Claude may see

- One net was not enough. The first stands where KILN lists pages and factories, the second looks through all that a command prints before it is given.
- A page that only a rule about paths holds back still came through the first version. The test with marked sentences found it.

## Part D: the pages

- A step is confirmed by its number alone, without the fingerprint that the contract had: a kept step never changes, and the state it was meant for is looked at once more when it is confirmed.
- What takes longer than eight seconds goes on by itself, and the page says how it ended. The pages look every four seconds, because another program prepares the steps.
- For steps that belong to no gate the page does not say beforehand whether things have changed: KILN would have to run the command each time that somebody looks. It is checked when they confirm.

## Part E: the plugin

- **A KILN that is too old is not run.** It would take Claude for the person. The program of the plugin reads the number of the other side first.
- **`kiln agent may-open` is new** and was not in the plan. Only KILN knows that a page is closed because of its source or a rule, so the guard asks it, and only for files in a knowledge base or in KILN's store.
- `kiln factories --json` names each factory's store, since many commands take only `--store`.
- The eleven descriptions, which are in every conversation, stay below 1,000 tokens (SC-007), counted at 3.5 letters for a token.
- A search over a whole project can show lines of a restricted page. The guard refuses it only inside a knowledge base, so as not to hold up normal work.

## Part F: the look at what could be abused

- **Found and put right**: `--help` ran the bare command for an agent. `kiln health --help` would have shown things without a permission, and `kiln init --help` would have started setup. Help now comes from the list, and nothing runs.
- **Found and put right**: `kiln health bundle` wrote a file about the whole workshop, which Claude could have read past the second net. It is for the person now.
- **Known and accepted**: a program that hides the marks inside a script of its own passes for the person. The guard sees only the command. The page "Other agents" and the README say so.
- **Known and accepted**: without `KILN_FOLDER` the plugin runs the KILN of the folder one is in, if the file belongs to the person. A changed copy of KILN would run too. The README says so.

## The trial with a real Claude Code

2026-12-29, an invented workshop, 40 questions, each in a fresh conversation. The commands that count as right were written down before.

- **First run: 32 of 40** began with the right command. The goal is 36.
- **Second run: 37 of 40**, with the changed texts and 20 of the questions in other words. SC-002 is met. Two of the three misses found the right command later. The third is a gate that Claude looked for before it read it.
- **Nothing that is for the person was carried out** in either run. Five steps were prepared in the first and four in the second, each one asked for except the one below. None was confirmed.
- In the first run an answer took 16 seconds in the middle and 34 at most. Claude Code put the use at $4.51 for all 40. In the second it was 18 seconds, 64 at most, and $4.05.
- **Four of the eight misses come from the texts**: `now` sent Claude to `kiln here needs` first, which fails in a folder that KILN does not know. Where the time of a feature went, which gates there are, and answering a question of a concept that waits were not found at once.
- In the other four, Claude looked something up first, or had the right command as the second one of the same line. They count as misses all the same.
- **Found and put right in KILN**: `kiln spike take` without a name is a list, and KILN prepared a step without a name for it. It is a list for Claude too now, and a command that does not say which one is meant is not kept any more.

## Still open

- **SC-006**: the first answer came after 15 seconds, but with the plugin loaded for that one run. Adding the plugin as the README says was not timed.
- **SC-005** needs people: confirming in under 20 seconds, and saying what was confirmed.
- How a KILN that is installed, and not in its source folder, is found is settled with r32.
- A step that was cut off in the middle is only said to be "not known".
- A decision about a restricted feature cannot be prepared with Claude. The person does it in KILN.
