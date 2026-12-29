# Notes: A live view into each step

What came out while it was built.

## Parts A and B: listening, writing down, stopping

- KILN listens to the reply that it asks for anyway. The requests are the same with and without the view, and the same whether somebody watches (SC-003).
- **A worker now hears that its end is near.** From the last fifth of its replies on, each request says: "You have N replies left in this step, this one included. Finish what you began, and leave the rest."
- **Words to a step stay.** Before, a word stood in one request only. Now it stands in all later requests of that step.
- Killed at any moment, a step loses at most the piece that was being gathered, half a second of it. The test found nothing lost of what had been written (SC-009).

## Parts C and D: the terminal and the pages

- The pieces of a reply are gone once the reply is there as a whole. So a course is about as long as what the step said, and not twice that.
- A step that builds is named by its task, "Task 5 of 11: ...", as on the page Now. "Builds a task of the plan" did not say which.
- On a narrow screen the words to a step and stopping it stood below the whole course. A button beside "Following" leads there.

## Part E: how long it is kept

- With 0 days the text goes as soon as the step is over. A step that never ended, because its factory was stopped for good, goes after a day.
- The words of the steps were looked for in all files of a whole feature, in what is sent as a trace, and in the diagnostic file. They stand in the folder `courses` alone. KILN makes no other copy of that folder.

## Measured

2026-12-29, `node cli/tests/tools/watch-times.ts`, played words, three steps at work, a browser and two more readers:

| | Asked for | Measured |
|---|---|---|
| From the model to the screen (SC-002) | 95 of 100 within 2 s | half within 1.0 s, 95 of 100 within 1.7 s, the slowest of 1,800 words 2.0 s |
| How much longer a step takes when it is watched (SC-004) | at most 2 in 100 | not longer: 5.32 s against 5.37 s |

## Part F: the look at what could be abused

- **Found and put right**: a private key is written over several lines, and only lines with a known beginning were left out. All lines of it are left out now, also when they come in pieces, and a line out of the middle of one in a change.
- **Found and put right**: `DB_PASSWORD=...` and `"client_secret": "..."` came through, because KILN's scan for keys looks for `name: value`. The course looks for more.
- **Found and put right**: a key in the name of a file, a folder or a tool, or in the message of a fault, came through.
- **Known and accepted**: KILN's scan for keys elsewhere, for example in its settings files, still knows only the forms it knew. It was not changed here.
- **Known and accepted**: what a command prints is looked through for keys, but KILN cannot know whether a test prints a restricted page.
- What a step writes is put on the page as text and never as a page. In the terminal, signs that move the cursor are taken out.

## The whole suite and the crash tests

2026-12-29: 3,849 tests, before the trial. Besides the 13 failures that `main` has too there were four. Two were faults of this row and are put right: the step page did not load the part that opens files, and a test had lost its imports. Two failed under load while a scratch folder was cleared away, and pass alone. All 186 crash tests pass.

After the trial and its fixes, again: 3,852 tests, and only failures that `main` has too. All 186 crash tests pass.

## The trial with real models

2026-12-29: one small invented feature, "Try a card payment again when the bank was only out of reach", in a scratch workshop, from the Roadmap gate to the Merge gate. It was not merged. A script approved the gates, there and nowhere else. A browser kept the step pages open and took 74 pictures.

**Cost: $1.14 of at most $3.** Of it $1.05 for the feature, as its page said, and $0.09 for the knowledge keeper, which works for the whole factory.

| Model | Roles | Cost |
|---|---|---|
| Gemini 4 Neon, at first | researcher, concept writer, architecture designer, knowledge keeper | $1.10 |
| DeepSeek V4.1 Flash | all judges, and all writers and the worker from the Specification gate on | $0.04 |

The credit at OpenRouter was nearly used up. It did not cover the most that a request to Claude Opus could cost, and later also Gemini. KILN stopped each time, said why, and went on with DeepSeek once told to. So no judge ran on Claude in this trial.

**Seen to work**

- What a model thinks, reads, changes and writes comes as it happens, with Gemini and with DeepSeek.
- A word to the worker, "Name each new test so that it begins with the word retry", was read before its next reply. Four of the five new tests begin so.
- The words of a judge were held back until it had decided.
- No course, picture text or store held anything in the form of a key.

**Found and put right**

- The account of the thinking showed its Markdown signs. It is set like text now.
- That account grew without end. While a model thinks, its newest part is shown, and the limits, the words and the stop stay in sight.
- When the host of a model was busy, the page did not say when KILN asks again.
- Money that is held back for the reply under way counted as spent, and nothing said so.
- The step that answers a judge was called "Works on: answer:2-architecture:1". It is "Answers the judge: Architecture" now.
- Changed sentences of a document were cut off at the edge. They wrap.
- **A fault that is on `main` since r66**: at its start a factory should put lost entries back into the list of its knowledge base. It never did, because an import was missing. It does now, with a test, and only for a base that the factory was given.

**Not seen**

- A worker near the end of its replies. A task used at most 8 of its 60, and the repair after Verification 19. Only tests with played models show it.
