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
