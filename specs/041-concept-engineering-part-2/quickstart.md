# Quickstart: checking Concept Engineering, part 2

Run from `kiln/`, with a scratch KILN home, configuration and repository. Commands: [contracts/concept-2.md](./contracts/concept-2.md).

## Automatic

```sh
npm run check
node tests/run.ts --new-only packages/*/tests
```

Expected: nothing fails that is not in the baseline list in `notes.md`.

## Stage 1

### 1. A concept revised during a feature (SC-001, SC-002)

1. Approve a concept and a PRD. Give three rows requirements; two rest on the concept. Admit a fourth that rests on it too.
2. Revise and approve the concept. `kiln concept check` lists the feature and the two rows before approval.
3. Open the feature's next brief: version 1 as background, and a notice about version 2. The text its role received is version 1.
4. Open the next Roadmap gate: exactly two rows are marked, and approving works.
5. Adopt version 2 with a reason. The next step gets version 2, and no settled gate opens.

### 2. A judge that names only a concept (SC-007)

With a scripted judge that objects on the basis *concept*: the finding is marked, the verdict is still an objection.

### 3. The concept of existing code (SC-003, SC-004)

1. Scan a prepared repository. Run `kiln concept as-is`: it shows what it reads and which model gets it.
2. Every claim has a label and a place that opens. A claim the scripted model calls measured is *inferred*.
3. Correct one claim and approve. Change the code, scan, draft again: the correction stays, and the differing claim is a suggestion.
4. Take a fingerprint of the repository before and after: the same.
5. Do step 1 from an explore space, then make a factory from it: the draft is there.

### 4. A difference after a merge (SC-005)

1. Merge a feature that contradicts one sentence. The merge does not wait.
2. `kiln concept differences` shows the sentence and the code lines.
3. Resolve one in each of the three ways. Concept, roadmap and code are unchanged each time.
4. Merge something unrelated: the accepted one is not reported again.
5. Stop the model and merge: the comparison is listed as not done, and runs later.

### 5. Privacy and interruptions (SC-011, SC-015)

Search the factory store, events and vault for a planted private phrase: no results. `kill -9` at each named point of an approval, a comparison and a resolution: one version, one difference.

### 6. Nothing changes for others (SC-013)

A factory without a set, and one with a set from r59, give the same briefs as before but for the new notes.

### 7. A real model (SC-006)

Ten merges with a planted contradiction and ten without, on a local model. Write down found, missed and wrong. Also shape a roadmap again: the proposals name requirements.

## Stage 2

1. The charter's version 0.4.0 is approved before any screen code (FR-056).
2. In the browser alone: open a set, talk, accept, edit, approve, follow the concept to a feature. `kiln concept list` shows the same (SC-008).
3. Change one draft in both places: the second is not saved, and both texts are shown.
4. Make one picture of each kind. Try a source with a script, a link and an address: refused, with its line; no request leaves (SC-010).
5. Open the approved page in Obsidian or another editor: it can be read.
6. Do step 2 with the keyboard only, and run the accessibility test (SC-009).

## Stage 3

**The repairs (phase 11)**

1. Repeat the trials of research R23, each through the real commands: every one is refused and named, also at the second fetch, and the earlier state is still used.
2. Publish team knowledge after an admission: the page arrives (R21).
3. Publish from two workshops at once: both acts arrive (R24).

**Stories 6 and 7**

4. With two workshops: share a set, revise one concept from both, agree a PRD. No gate or running feature changes (SC-012).
5. Try to share a page with restricted content: refused.
6. Remove a member who owns a concept; name another owner.
7. Plant a contradiction, ask for a second opinion, approve without acting on it.
8. With one model configured: KILN says so and asks nobody. With cloud models that the concept-maker may not use: they are named, not offered.

## With a person (SC-014)

An engineer who knows an existing product marks each claim of its as-is set as right or wrong. The share is written down.
