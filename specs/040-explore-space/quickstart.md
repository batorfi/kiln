# Quickstart: checking the explore space

Run from `kiln/`, with a scratch KILN home. Commands: [contracts/explore.md](./contracts/explore.md).

## Automatic

```sh
npm run check
node tests/run.ts --new-only packages/scan/tests packages/explore/tests packages/bench/tests packages/durable/tests packages/cli/tests
```

Expected: nothing fails that is not in r59's baseline list (`specs/039-concept-engineering-part-1/notes.md`).

## 1. Open and see (SC-001, SC-002, SC-003)

1. Take a fingerprint of a repository: every file with its times, `.git` included, and the output of `git for-each-ref` and `git worktree list`. Leave one change uncommitted.
2. `kiln explore open <repository>`: one command, no question about a factory, and it says that the uncommitted change is left out.
3. `kiln explore scan`. Open `Start here` and the architecture map in Obsidian. The map is drawn, and its links lead to modules and files.
4. Compare the map with the prepared repository's own list of dependencies, once for each language and once for the mixed one.
5. Take the fingerprint again: it is the same.

## 2. Ask (SC-004 to SC-009)

1. Ask ten questions with known answers and two the code cannot answer. Open every citation.
2. Ask while a scan is running: the answer names what is not scanned yet.
3. `keep` one, ask a related question: the kept page is cited.
4. `correct` a statement, scan again: the correction is still there and wins.
5. Search all stores, logs and pages for the text of an unkept question and for a planted secret: only the private store holds the question, and nothing holds the secret.
6. Record network traffic during all of this: nothing leaves the machine.

## 3. Trace

Trace a request, a job and an event with known paths. The call that cannot be resolved is a gap or *inferred*, never *measured*.

## 4. Tests

`kiln explore tests` shows commands and runs nothing. With `--yes`, a test that prints its environment shows no provider key, and a test that writes a file leaves the repository unchanged.

## 5. Become a factory (SC-010)

Set up a factory with `--from-space`. No scan runs, kept answers and corrections are there with their names, and every decision is still asked. Commit a change to a cited line first: that page is marked as drifted.

## 6. Interrupt it (SC-011)

Kill KILN during opening, each scan part, a reply, `keep` and `--from-space`. Run the same command again: the work completes once.

## 7. With people and a live model (SC-005, SC-006, SC-012)

On a real repository, a new joiner asks 20 questions, and someone who knows the code judges the answers. A reader gets fifteen minutes with `Start here` and the map. Results go into `notes.md`, whatever they are.
