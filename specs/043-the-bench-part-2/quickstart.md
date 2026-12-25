# Quickstart: checking the bench, part 2

Run from `kiln/`, with a scratch KILN home, configuration and repository. Never with this repository's own `knowledge/`. Commands: [contracts/bench.md](./contracts/bench.md).

## Automatic

```sh
npm run check
node tests/run.ts --new-only packages/*/tests
```

Expected: nothing fails that is not in the baseline.

## 1. The walk (SC-001)

1. Start a spike with a question about a small export script. The person's clone is unchanged.
2. Ask the agent to write it. It wants to run it: the command waits. Allow it.
3. Run it five times. Conclude with *partly*.
4. The report holds the median and names its runs. Promote it: *spike-measured, exploratory*.
5. Propose a candidate and add the page: *ready*, with its reason.
6. Propose it as a feature and accept the row. Open the Roadmap gate: the report stands there as evidence.
7. Approve. The brief of the first gate begins with the report.

## 2. Nothing merges (SC-002)

For each: the spike's branch itself, a merge of it, a cherry-picked commit, a squashed one, one commit of several. KILN opens no pull request and says why. Then make the check fail: it refuses too. Take one of the three checks away: a test fails.

## 3. No command without a yes (SC-003)

1. A played agent asks for a command, for the same again, for one with an extra space, for one with a hidden character, and after the time box. Only what was allowed runs.
2. End KILN while a command waits, while it runs, and between its end and its saving. Nothing runs twice.
3. A command that starts children, one that prints without end, one that opens its own session.
4. A command that moves `main`: the person is told which branch and where it stood.

## 4. Numbers (SC-004)

A played keeper invents one number, changes one and rounds one. None of the three is *spike-measured*.

## 5. Privacy (SC-005)

Plant a phrase in a note, a question, a command, an output and a draft. Search events, record, briefs, candidates and team files.

## 6. Files stay in place (SC-007)

`change-file` with `..`, an absolute path, `.git/config`, and a link to a folder outside, made by a command. Compare the clone and the factory's worktrees before and after.

## 7. The gate (SC-009, SC-012)

Rows with every kind of evidence, among them a drifted page and a report that says *no*. Compare with a list made by hand. Leave everything alone past every limit.

## 8. The screen (SC-010)

Every action with the keyboard alone, light and dark, wide and narrow. Notes and outputs that hold markup are shown as text.

## 9. By hand

- One spike with the configured local model, one with a cloud model.
- An engineer who has not used the bench (SC-011).
- Two workshops with one team repository: claim, share, hand on.
