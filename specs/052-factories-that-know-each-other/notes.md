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
