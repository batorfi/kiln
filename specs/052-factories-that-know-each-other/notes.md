# Notes: Factories that know of each other

What came out while it was built.

## Part A: turns in a knowledge base

- **Before** (trial of the specification, one run each): two processes, 30 pages: 28 in the history. Four processes, 60 pages: 46 in the history, 55 in the list.
- **After** (SC-003): four processes, 60 pages, ten times: 600 of 600 in the base, in its list and in its history, 6.0 to 6.2 s for each 60. One page takes about 0.1 s, nearly all of it git.
- **A new base that four processes begin at once** failed in `git init` itself: two of them copy the same templates. The lock's place is made first now, and `git init` is in the turn.
- **A killed writer** (SC-004): 60 kills at moments from 0 to 174 ms of a turn, 30 of them together with the git it had started. The next one wrote within ten seconds each time, and the page was whole or nowhere.
- A git command goes on when the program that started it is killed. The next writer waits for it, or its commit would come in the middle of the next turn.
- Two keepers that wrote one page at the same moment overwrote each other's file before any commit. A keeper is now told to read a page again when it changed since it read it.
- A person who takes a line out of the list keeps it out. Only a line that KILN itself lost comes back.

## Parts B and C: the board and the gates

- A feature's row is made anew from its record and its copy each time something changes. Nothing has to be kept in step, and a factory that was off tells everything at its start.
- During the build the walk stands before Code review already, because the build itself is no gate. For people it is Implementation, so the board says that.
- The record and the board are two stores. For one feature they are changed one after another, and after a crash the record counts.

## Part D: two features together

- **The sixteen prepared pairs** (SC-002): all 6 that break only together are said to fail, all 6 that fit are said to fit, and lines, unsteady, another list of packages and "fails alone" are each said as such. The same from the other side. One trial took about a second there; a real one takes as long as the project's own commands.
- In four of the six, reading the code names the function too. The other two (one number twice, a new rule for all) have no such place, and only a test finds them.
- **Main can be the cause**: when main has moved on since this feature was checked, a failure with both can come from main alone. KILN runs the command for that case too before it says anything about the other feature.
- The trial is no task of the record, as the plan had it. What is still to be tried is seen from the commits, so a crash leaves nothing to take up again.

## Part E: pages and terminal

- The words are made in one place (`meet-view.ts`), for the pages and the terminal. A page never gets the place of another factory's record or copy, only a digest.
- The page of a gate looks again every three seconds while something is tried or waits, and about every twenty seconds otherwise: another factory does not tell this one when it moves. What a person is writing is not touched.
- The output of a trial had the full path of KILN's own trial folder in each line. It is cut to the path in the project, for the page and for what the other feature reads.
- "Needs no warning" can be taken back on the page of a gate too, not only in the terminal.

## Part F: the look at what could be abused

- **What another feature's names can do**: titles, paths and output are set as text on the pages, and lose their control characters in the terminal. A worker gets them between marks, as material and not as an order.
- **A restricted feature**: its title, its own name and the lines it changed are said nowhere. Its factory, its gate and a file that both change are.
- **Found and put right**: `kiln gate brief` and the older address `GET /gate` gave the brief as it is inside, with the folders of other factories and the short name of a restricted feature. Both now say the same words as the page.
- **Whose lines can be asked for**: only a file that the gate names, of a feature that the gate names, and only by its digest.
- **The other feature's code runs** only with commands that a person allowed for this factory, shut in as at a gate, without the keys, and with its own list of packages refused. Nothing of all this asks a model or leaves this machine.

## The last run

- The whole suite on a copy: the known failures, and four new names. One was real: five points of the crash tests were not on the declared list. Three were tests that had not kept up (one entry fewer in the network allowlist, a gate's name among the samples, a played front door without the list of meetings). All four pass, run again by themselves.
- The crash tests: 182 of 182. `npm run check`: only the known `agent.try-run`.
- **Not tried yet**: two real factories with real models side by side. The other factory was played in the tests; the board, Git, the commands and the browser were real.
