# Notes: The whole of KILN in the browser

## Part 1

**Baseline (T002, 2026-12-25, `main`'s code)**: the whole suite in six groups on a copy of the tree. 2,747 tests, 13 that fail, all of them the same as before r61. They come from one cause, a type in the catalog that nothing writes any more (`agent.try-run`), and from tests that look at the output of all checks together. `npm run check` fails for that reason only. No new name may join this list.

**Reading a whole record (T003)**: a scratch store with 100,400 events of 1,000 features was read and folded in 0.13 seconds, three times in a row, with about 50 MB of memory for a model that kept every step. With 20,000 events it took 0.03 seconds. So the model is built before the front door opens, and no page has to say that KILN is still reading. The model keeps the last step of each feature only; the others are read from the record when somebody opens the feature.

**Found while building**:

- A decision was news for ever once the whole record is in the model. *Worth knowing* shows the decisions of the last seven days.
- With two gates open, deciding one hid the other, and *needs attention* went off. Both are lists now.
- A step that was stopped before it began stayed among *what comes next*.
- A page that connected while the model was behind the record lost the events in between.

**Differences from the plan**: the port of the front door is `--web-port`, because `--port` of `kiln workshop start` is the model server's. The factory used last is kept beside the address, not in the table of visits. `workshop.owner-up` is a notice; the door keeps its own connection to each owner.

**The list of commands (T014)** found two things that Bench and Concepts could not do, and both are there now: lines of the repository's code can be kept as a note, and the offer of a concept set can be declined for good.

**The person's name (T016)**: what is decided in the browser is recorded under the name of the workshop's owner. Old records still say `human@web`, and that is still recognised. A name in a request is refused.

**Security review of the door (T017)**, by the one who built it. Found and repaired, each with a test:

1. One malformed address (`GET //`) ended the process of an owner, without any secret. A web page in the same browser could have sent it to any port. This was there before r61.
2. When the port was taken, the address moved but the secret stayed. A program at the old port could have read it from the browser's storage. A new port now has a new secret.
3. An answer of a factory could have been opened as a page at the door's address, where the browser keeps the secret. Every answer that is passed on now has a policy under which nothing runs.
4. A factory of another version, or a list of factories that could not be read at that moment, could have ended the door for all factories.
5. `/feed/capture` and `/feed/upload` passed over a name in the request. They refuse it now.

Looked at and in order: host, origin and header on every path; how paths are written; the fixed list of paths; what reaches a factory and what comes back; the file of the address; every text that the first page puts into its HTML.

**What stays**: the address is plain HTTP on this machine, and the browser keeps the secret for it. While KILN is not running, another program of this machine could listen at its port, and a browser that opens the kept address would give it the secret. On a machine that several people use, that is a risk; on a machine of one person, such a program could read the file of the address anyway. A review by a second person is still missing.

**The whole suite**: 2,775 tests on a copy of the tree. Besides the known 13 one failed: the check of the owner's network sockets. An owner that runs alone holds the front door too, and the door talks to the owner over 127.0.0.1. The test allows that now, but only where one end of the connection is a port of the same process. Afterwards the files that need a local model were run one after another: all pass but `kiln init --step models checks and binds a judge`, which runs into its own limit of 60 seconds here and did so before r61.

## Part 2

**One way to decide**: the pages ask `/gate/read`, `/now`, `/gate/decide` and `/gate/act`. They name a gate, a feature or a step and nothing else. The person, the model and the folder are worked out by KILN. The eight older paths (`/feature`, `/gate/move`, `/gate/evidence`, `/gate/opinion`, `/gate/delegate/arm`, `/gate/delegate/disarm`, `/unit/steer`, `/unit/decide-risky`) are gone. Two of them took a folder from the request.

**The old first page (T028)** is gone. Its parts moved: the list of gates to *Needs you*, the brief to the gate's page, the running step, steering, a waiting command, the delegation and focus to *Now*, the feature's record to *Records*. Only its Roadmap part has no page of its own yet. It stands at the factory's *Roadmap* as it was, and still asks for ids, a model and a folder. Part 3 replaces it.

**Differences from the designs**:

- *Notify me about* and focus stand on a factory's *Now*, not on the overview, because both are kept by a factory.
- A suggestion in *Needs you* has no *Not now*. It is declined on the page it leads to.
- Asking a colleague comes with part 5, *Code* and *Foundations* with their parts. No page shows an entry for them before.
- A feature can be handed over once. That is KILN's rule since r21, and the page says so before and after.

**The same record (T029)**: one feature with an interface was decided at all 14 gates in the terminal, another in Chrome, with one rejection and a restart in the middle. Both records hold the same events. Only the archive is left out of the comparison, because KILN writes it some time after the end. Ten waiting gates were still there after a restart, and all were found from *Needs you* and decided.

**Found by it**: a page that renews itself took away a question that it had just asked, and what was chosen. It waits now until the person has answered.

**Size (T030)**: 1,000 features with 100,000 events. The first list came in 0.13 seconds, a feature in 0.003, and the check of the whole record in 0.25. The limit is 2 seconds. `server/tests/door/many.test.ts` holds it.

**Security review of part 2 (T031)**, by the one who built it. Found and repaired, each with a test:

1. A waiting command could hold characters that do not print or that turn the direction of the text, so a person could allow something else than they saw. Each stands on the page as its code now, and the page says how many there are.
2. Settings of the Roadmap gate, the price of a model and the gates of a delegation could change between the question and the answer. The answer is bound to all of them now, and the question comes again if one is different.
3. The old paths for more evidence and an opinion took a folder and a model from the request. They are gone.

Looked at and in order: every act needs the header and refuses a name; a command is allowed only as it was shown; a gate is decided only with the brief that was read; notes, commands and names are always set as text; the lists read records and change nothing.

**What stays**: pressing a button that asks once more already counts as being here, so *Coming back* begins again also when the person then says *Not now*. A review by a second person is still missing, and so is a trial with a screen reader.
