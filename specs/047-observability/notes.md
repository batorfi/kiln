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
