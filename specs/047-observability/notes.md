# Notes: observability in full

## Part A (T002 to T013), 2026-12-26

### Baseline (T002)

The default suite on `main`'s code: 2983 tests by the count of the runner, 13 failures, all of them among the names at the end of r61. `npm run check` was run after part A and has one failure, the one known since r44: `agent.try-run` in the record check.

Reading a real database with 100,000 entries: the list of features takes 132 ms the first time and 2 ms after that. One feature takes 4 ms. The limit is 3 s (SC-007), so nothing is stored for speed.

### What the journey counts

- Each moment from the admission to the end is one of three: somebody was asked, KILN worked, or neither. Being asked wins. Steps at the same time count once.
- A step works while it holds the lane. Before that it waits until the model is free, which is "neither" and is named.
- A command that waits for a person's yes counts as waiting for a person.
- The time after work was sent back counts for the gate that is **reached next**. The page says so. The sentence in design 1 was wrong.
- KILN was away from its last sign of life, an entry or the answer of a model, to its next start. A step that was killed long after its last entry therefore loses that stretch: it is called "did not run", because nobody can show that it worked.
- Records from before r36 have no `server.started`. There a restart is known by the lane that is taken from a step (`owner-restart`).

### A real walk (T012, SC-001)

One feature through all gates, with real owner processes, one revision, and KILN killed twice: once in the middle of a step and once while a gate waited. The script kept its own time.

| | Its own clock | Journey |
|---|---|---|
| Whole | 64.4 s | 64.4 s |
| Waited for a person | 34.4 s | 34.5 s |
| Worked | 12 steps of 2 s: 24 s | 24.0 s |
| KILN away while nobody was asked | 5.0 s | 5.7 s |

The last line differs by the part of the killed step that no entry shows, as described above. The time in which a gate waited while KILN was away is waiting for a person. The steps were stand-ins that take a set time. No model was used.

### Faults found on the way

- `tool-approval.decided` and `unit.steered` stood in a run of their own instead of the feature's. They stand with the feature now. In older records, the step going on is taken as the sign of the answer.
- To ask who the person here is made an empty bench in the folder of the workshop. It no longer does.
- **Not changed**: a factory can still write its `factory-log` projection shortly after `close()` has returned. Only a test that looks at once at the folder sees it.

### Limits

- The record never goes back in time, so a clock that was set back shows as a wait of exactly 0 ms. The page then says that the wait is not known. A clock that was set back by less than the wait cannot be recognised.
- Starting an owner adds one entry to the record.

### Security review (own)

Looked at: the page, `kiln feature journey`, `/record/feature`, the reading of the record.

- All words of a record are set as text on the page. A note with markup in it was shown as written in Chrome. No style stands in the markup, and the strict policy stays.
- In the terminal every name, note and reason goes through the same cleaning as team words. A note that would clear the screen was tried.
- The command reads without an owner and writes nothing. A test compares the folders before and after, also for empty ones.
- `/record/feature` takes no new input and shows nothing that the page did not show before, apart from the times.
- A second person has not reviewed it.

### Tests

- The whole suite after the change: 3004 tests, 13 failures, none with a new name. `npm run check`: only the known failure.
- After that run, small changes were made to the page's words, the command's words and `personHere`. The tests of the pages, of the command and of the front door were run again and pass.
- Slow tests: all pass, except that `init-cloud` is skipped. The real knowledge ingest failed once while another slow test had loaded a second model into the same Ollama: KILN refused to go on, as it should, and the test waited until its time was up. Alone it passes. Tests with a real model must not run beside each other.

## Part B (T014 to T022), 2026-12-26

### How a number is made

- `insight/form.ts` decides alone how a number may be shown: up to 4 cases it sends the cases and no number, from 5 a rate or a middle with "small sample", from 20 without it. A page or a command cannot show a rate that it was not sent.
- `insight/facts.ts` takes from a record what the measures need, and goes on from the last entry. `insight/measures.ts` makes cases of it. Each number is worked out from exactly the cases that stand behind it, and a test compares the two for every measure at 0, 4, 5, 19 and 20 features.
- "The middle" is the median. One feature that lay for a month does not move it far.

### Decisions on the way

- A record is left out when an entry is missing, was changed or cannot be read. KILN cannot tell these apart, so it says "missing or was changed". Faults that only say who decided, as an approval by a script, do not leave a record out.
- Decisions by a script are in neither waiting nor sending back, and are said as left out.
- Whether the check after the last allowed repair passed is not in the record. Such a case counts as "used all its repairs", and the page says so.
- "How long KILN works towards a gate" needs a feature that has ended. "Which gate takes the most time" needs a merged one.
- A bar of a share is drawn against 100%, a bar of a time against the longest. The first pictures drew 35% as a full bar.
- The line in a brief counts all of the time. On the page it counts the workshop. `kiln gate brief` counts the workshop when `--host-dir` names it, else the factory of the gate alone, and says which.
- In the design a measure behind a number is called "How often Code review sends work back". The page says "Code review: how often a gate sends work back", because one sentence then fits all measures.

### Time (SC-007)

101,080 entries in one real database and 50,000 requests to models: 0.55 s the first time, with the check that the record is whole, and 0.12 s after that. The limit is 3 s. The process then held about 760 MB, most of it from writing and reading in the same process.

### Limits

- What was read is kept in memory until KILN ends. A record that was repaired is counted again after the next start.
- Roles, verdicts and findings of steps are recorded since part A. Older steps are left out there, and the page says since when it counts.
- How the cases of two models differ is told by factory and gate only. How hard the features were is not in the record.
- Records of a team's other machines are not here, so the numbers are of this machine.

### Security review (own)

Looked at: `/insights`, `/insights/cases`, `/insights/gate`, the page, the line in the brief, `kiln insights`.

- All three answers need the secret like every other. They take a factory of this workshop, one of four spans of time, and names that are looked up in lists. Anything else is refused.
- No answer holds the name of a person. A test searches all of them for names. "You" is only the person whose browser or terminal asks.
- Names of features, gates and models are set as text on the page and cleaned in the terminal.
- Nothing is written. Only the page and the command read the measures, and a test over all imports holds that.
- A second person has not reviewed it.

### Tests

- The whole suite after the change: 3014 tests, 13 failures, none with a new name. `npm run check`: only the known failure.
- Slow tests, one after the other: all pass, except that `init-cloud` is skipped and that the real knowledge ingest failed in the first run and passed when it was run again.
- **Found, not changed**: that failure is not from this part. Setup had tried `muse-glimmer:30b-mlx` and found that it can call tools. Before the ingest, KILN tries it again with a single request. The model answered in words, so KILN refused it, and the first knowledge of a new factory was not made. A second try before a refusal would help.

## Part C (T023 to T029), 2026-12-26

### How the past is made

- Nothing is stored for it. The record is read again from its beginning up to the chosen entry, with the code that shows now. So the last entry as the past is now, by the way it is made and not by care.
- A moment is an entry. A day and a time mean the last entry until then, with all seconds of that minute.
- A step that ran at the moment of a stop is shown as running, and the page says that KILN wrote nothing more until it was started again. KILN does not know the second in which it stopped.

### Decisions on the way

- **What led to an entry**: KILN goes to the entry that is named as the cause. If there is none, a step leads to where it was planned, and everything else to the decision before it in the same feature. Each line says which of these it was. Today only the entry of an archive names another entry as its cause, so most lines are the decision before.
- **Feed KILN is not on the pages of the past**, though designs 3 and 3b show the button. FR-031 says that such a page offers nothing that changes something.
- "Why is it there?" beside an entry now leads to the page of that moment. Before, it asked the running factory and gave one step back. Now it works without a running factory. `kiln director ask` is as it was.
- The name of the role that ran a step is not on the page of the moment, though the design has it. It is on the page of the feature, where it is marked as read from today's documents.
- `kiln record at` with a time and no factory shows the whole workshop, if it has more than one factory.
- The rule for which record a command means moved from `insight-commands.ts` to `which-record.ts`, because only numbers belong to the first.

### Faults found on the way

- A start of KILN was counted twice where a step had held the lane: once for the start and once for taking the lane from that step. For journeys it made no difference. "Next stop of KILN" would have stopped twice.
- The button that was pressed lost the focus when the answer took a moment, so a person who goes on by keyboard had to find it again. It showed only on a busy machine.

### Time (SC-007)

101,080 entries: a factory at a moment 0.24 s the first time and at most 0.18 s after that, what led to an entry 2 ms, a feature then 8 ms.

### Limits

- Names of features and factories, and roles and models of steps, are from today. The pages say so. If an archive cannot be read any more, the notes and models of its feature are not known, and the page says that too.
- The roadmap, the knowledge base and the settings of then are not shown. The spec asks for the overview and the features.
- What came next leaves out entries of KILN's inside, such as the lane. "One entry on" goes through all of them.

### Security review (own)

Looked at: `/past`, `/record/at`, `/record/why`, `/record/feature` with an entry, the three pages, both commands.

- All answers need the secret like every other, and they only read. A test compares the files of the workshop before and after, also byte by byte the database of the record.
- An entry and a time are numbers with an upper limit. A number that the record does not have is refused with the numbers that it has. A factory must be one of this workshop.
- A test looks at every button of these pages and fails if there is one that is not on a short list. None of them decides.
- What a person or a model wrote is set as text on the page and cleaned in the terminal.
- One request reads the record once. The bar of time asks when it is let go, not while it moves.
- A second person has not reviewed it.

### Tests

- The whole suite after the change: 3022 tests, 13 failures, none with a new name. `npm run check`: only the known failure.
- SC-004 holds at every entry of a made record with a merged, a given up, a refused and a failed feature, a hand-over and a stop. It also holds at every gate of a real factory, before and after its feature went to the archive.
- Slow tests, one after the other: all pass, except that `init-cloud` is skipped.
- The three pages were looked at wide, dark and narrow. No screen reader was tried.
