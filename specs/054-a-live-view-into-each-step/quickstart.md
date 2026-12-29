# Trying it

Scratch workshops and played models that give their words piece by piece. Run it from `kiln/packages`, without keys in the environment. No real model and no cost, except 9.

1. `node --test workers/tests/listening.test.ts`: the words as they come, the sieve, a key in two halves, a restricted page (SC-005).
2. `node --test server/tests/course.test.ts`: writing, reading from a line on, a judge's words before and after its verdict, a full disk (SC-006).
3. `node --test durable/tests/tasks/unit-stop.test.ts`: stopping at each moment, the lane, the ways on, a word and when it was read.
4. `node --test cli/tests/watch-walk.test.ts`: a feature from the Roadmap gate to Merge. Every read, change and command stands in the view, in order, and nothing else (SC-001). The requests are the same with and without a viewer (SC-003).
5. `node --test server/tests/step-view.test.ts workers/tests/conversation.test.ts`: the four limits, and what the step is told (SC-007).
6. `node --test cli/tests/watch-commands.test.ts`: the terminal.
7. `node --test cli/tests/watch-browser.test.ts`: the pages, with the keyboard, at 390 pixels, in dark (SC-010).
8. `node --test server/tests/course-kill.proof.test.ts`: killed at any moment (SC-009). `node cli/tests/tools/watch-times.ts`: the times (SC-002, SC-004).
9. With the person's yes: one small feature with real models, to see whether the accounts of thinking help.
