# Notes: KILN in Zed, phase 1

## Part A (T002 to T016), 2026-12-26

### Baseline (T002)

The default suite on `main`'s code: 1795 tests, 8 failures by the count of the runner, all of them among the names at the end of r61. `npm run check` has one failure: `agent.try-run` in the record check.

### Trial with local models (T015)

Six small programs, judged by our own code reviewer (role version 4) through KILN's own worker. Five have a fault on a known line, between line 25 and 55. One is sound. One run each: this shows a direction, not a rate.

| Model | Findings | With a place | Place exists | On the faulty line | Within 3 lines |
|---|---|---|---|---|---|
| `gemma4:12b`, lines numbered | 4 | 4 | 4 | 3 | 4 |
| `gemma4:12b`, without numbers | 4 | 4 | 3 | 0 | 3 |
| `gemma4:31b-mlx`, lines numbered | 5 | 5 | 5 | 5 | 5 |

- **A judge needs the numbers.** `read-file` gave the bare text, so a model had to count, and was one to two lines off each time. A judge now sees `12: ` before each line. Workers do not, since they write files. The step's record keeps the file as it was read.
- `gemma4:12b` twice ended without a verdict, once with and once without numbers. It also approved a wrong limit while naming the right line for it. A right place says nothing about a right judgement.
- No cloud model was tried.

### Decisions while building

- **The seal is the same for the same place** as long as KILN runs. A page that is read again would otherwise look changed.
- **Who can say where a person's copy is**: the repository itself, where the factory's copy is a worktree of it. For a factory whose origin KILN made too, the person names the folder once, and KILN takes only a copy of the same repository.
- **A place in work that no commit holds** is compared by a digest of its lines. A line in which KILN recognises a secret gets no digest, and KILN says that it cannot compare.
- **The UI reviewer** had no way to hand in a verdict. It has `submit-verdict` now.
- **`editor.ts` is on the list of files that may start a program** (`checks/network-allowlist.json`, now 33 entries).

### Tests

The suite after the change: 1797 tests, one new failure against the baseline. It was the list of scripts that a page may load, which did not know `place.js`; it does now, and `place.js` is held to the same rules as the others. Every state of a place was tried in Chrome, wide, narrow and dark, with the check for accessibility.

### Not as in design 1

- A finding has no word such as "blocks": judges do not give one, and KILN does not make one up.
- There is no page "Read all changes". The brief says how many files and lines changed, and opens the folder.

### Security review (own)

- A page can send only the sealed text. Its key is made at each start of KILN and never stored.
- Every link is followed before a file opens. What leads out of the repository, or into `.git`, does not open.
- Zed is started without a shell and with a short list of the environment. No provider key is in it.
- Lines in which KILN recognises a secret are not shown.
- A file over 4 MB that a judge names is not read.
- **Found and closed**: an owner started by a test did not know that it was in a test, and would have found the real Zed. The test support now rules that out. Nothing had been opened.
- **Stays open**: a factory's copy holds code that a model wrote. Opening it hands that folder to Zed, with Zed's own rules for the settings and tasks in a folder. KILN runs nothing in it.

### Left for people

- A second person's security review.
- Pressing *Open in Zed* with the real Zed from a page: tests use a stand-in.
- A screen reader.

## Part B (T017 to T027), 2026-12-26

### Decisions while building

- **A permission is for the very thing that was meant.** It holds the name and the place. A new explore space with an old name gets nothing by itself.
- **Permission and rules are read anew for every request.** After a question to a model, which can take minutes, both are looked at once more before the answer goes out.
- **"Not there", "left out" and "held back" are one answer** for a file. Which of them it is would already say something.
- **What goes to a model elsewhere.** Names, paths, claims, territory and state go, unless a rule about paths or names holds them. What pages and code say goes only if the factory's rules let source text leave. A factory that works only on this machine tells such an agent nothing. In an explore space the rules count that hold for its own model.
- **A rule about names holds back wherever it stands** among the rules. For KILN's own models the first rule that fits decides.
- **A secret is taken out for every agent**, also for one whose model runs here.
- **An agent that nobody allowed** is noted once a minute at most, for all such names together, and 50 names at most are kept. A person can take one off the list (*Leave it*), which the plan did not have.
- **Wrong fields and "which one do you mean" are not recorded**: nothing was looked up.
- **Questions to a model** are answered one at a time for the whole machine. The question stands in the private store only while it is answered, on none of the person's lists. If the program is killed, the next start or question clears up.
- **Background work now also waits for the feature work of other factories** on the same machine, and not only of its own.
- **A factory that `kiln init` did not make** is known only while it runs. Until then KILN does not guess where its pages are.
- **The protocol is written by hand**, without a new dependency: the version of 2026-07-28 and four older ones. Wrong fields are an answer with `isError`, because then the model of the agent can read what was wrong. The contract said otherwise and is corrected.

### Time (T026)

Lookups in a repository of 5,000 files, with 1,000 pages and 40 features. The slowest was a search, with 256 ms. The first question about calls took 148 ms, all others less. The limit is one second. It is a test now. While the whole suite ran beside it, a search took up to 1.2 seconds, so the test counts the best of up to three tries.

### Security review (own)

- Planted phrases stood in a restricted page, a page made from it, a notebook, the Feed, research, and questions of the person; a planted key stood in code, in a page and in the name of a feature. None reached an agent that must not have it.
- `kiln mcp` was asked every tool as a real process: before it was allowed, allowed, under a rule that forbids it, and after it was ended. The repository, the work folder, the knowledge base, the settings and the whole record of the factory were the same afterwards.
- **Found and closed**: the warning "contradicted" repeated the text of the finding, which can quote a restricted page. An agent whose model runs elsewhere is now told only that there is such a warning.
- **Found and closed**: a message about where a trace stopped, or which functions begin on a line, could name something that a rule holds back.
- **Found and closed**: a rule that changed while a model worked did not count for that answer.
- **Stays open, as designed**: a permission is consent and no wall. A program that a person starts can read the files itself, and can call itself by another name. The page says so.
- **Stays open**: a page that becomes restricted while a model is answering from it is not noticed for that one answer.
- **Stays open**: the record grows with each answer of an allowed agent. Nothing limits how often it may ask.

### Not as in the designs

- The question *Look at it once more* comes after a press, not beside the form from the beginning, as everywhere in KILN. Another choice takes the question away.
- The tab *Zed* comes with part C.

### Tests

The default suite was run before the last changes: two new failures against the baseline, both lists that did not know something of this part (the page without `place.js`, the new events without a line in the log map). Both are put right, and these tests and all of this part pass. Known failures stay as on `main`. One of them, the test for the closed part of `durable`, had hidden an import of this part; that import is gone.

The suite was run once more on the finished part: only that time test was new among the failures.

The slow tests of `kiln init` named no home of KILN, so KILN took the `kiln.host` of this repository and added this part's three empty tables to it. The test support gives them a home of their own now, and a second run left `kiln.host` as it was. The two tests of setup with a cloud model were skipped, because they need a key.

### Left for people

- A real agent (Zed, or another one) has not been connected yet. The tests speak the protocol themselves.
- No question has been answered by a real local model through this way: the tests play the model.
- A second person's security review, and a screen reader.
