# Trying it

Scratch repositories, scratch knowledge bases and played models. Run it from `kiln/packages`, without keys in the environment. No real model, no network, no cost.

1. `node --test durable/tests/turns.test.ts knowledge/tests/turns.test.ts`: four processes write 60 pages, ten times (SC-003).
2. `node --test knowledge/tests/turn-kill.proof.test.ts`: a kill at each point of a turn (SC-004).
3. `node --test contracts/tests/meetings.test.ts workshop/tests/board.test.ts`: the ten pairs (SC-001), one project in two clones, two projects from one template, and the time for four features (SC-006).
4. `node --test durable/tests/walk/wait.test.ts`: waiting, each way it ends, a circle, a restart.
5. `node --test workshop/tests/pair.test.ts durable/tests/walk/pair-task.test.ts`: the twelve prepared pairs (SC-002); nothing of either feature changes; the gate opens before a trial ends (SC-005).
6. `node --test scan/tests/touches.test.ts`: changed here and newly used there, in six languages.
7. `node --test cli/tests/meet-commands.test.ts cli/tests/meet-browser.test.ts`: the terminal, and the pages with the keyboard and at 390 pixels (SC-007). Set `KILN_PICTURES` to a folder to keep pictures.
