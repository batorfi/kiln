# Quickstart: checking Concept Engineering, part 1

Run from `kiln/`, with a scratch KILN home, configuration and empty repository. Commands: [contracts/concept.md](./contracts/concept.md).

## Automatic

```sh
npm run check
node tests/run.ts --new-only packages/bench/tests packages/knowledge/tests packages/durable/tests packages/director/tests packages/cli/tests
```

Expected: nothing fails that is not in r34's baseline list (`specs/038-the-bench-part-1/notes.md`).

## 1. From nothing to the first feature (SC-001, SC-002)

1. Set up a factory from an empty repository. Setup ends by naming the concept step.
2. Try to approve the Roadmap gate: refused, naming vision, brief and PRD.
3. `kiln concept setup --local --research off`, then make and approve a one-page vision with the brief, and a PRD of three requirements.
4. Draft and approve the constitution. Draft the first roadmap: each row names requirements.
5. Approve the Roadmap gate.

## 2. My words stay mine (SC-003, SC-004)

1. Write a sentence in the draft. Ask the concept-maker to improve it.
2. The sentence is unchanged and a suggestion is listed. Accept it: the page says *suggested, accepted by* you.
3. Rewrite the accepted text: it becomes *from you*, and its history shows the suggestion.

## 2a. A page worth reading (SC-013, SC-014)

1. Collect at least six loose statements in a draft. Run `kiln concept write-up`: nothing changes until you accept, and each section names its ideas.
2. Accept, approve, and open the page in Obsidian or any editor. Compare it with [the example](./contracts/example-concept.md).
3. `index.md` lists the page. Ask the knowledge base about its subject: the answer cites it. Run a keeper update: the line is still there.
4. Leave a `TODO` in a draft: approval is refused.
5. Give the page to someone who was not there. They can state the idea, its limits and the open questions.

## 2b. Moving through the concepts (SC-015)

1. Approve five pages that relate to each other. Start at `index.md` in Obsidian and reach every page by following links only; from each one, return to the map.
2. Approve a sixth that links to the first. The first page's text is unchanged, and the map shows the link from both sides.
3. Change a concept's title: its links still work. Mention a concept without linking it: the check shows it. Link to one that does not exist: approval is refused.
4. `kiln concept map` shows the same links in the terminal.

## 3. Private until shared (SC-005)

1. Say `ZEBRA-PRIVATE` in a session. Approve a concept that does not contain it.
2. Search the factory store, workshop log and vaults for it: no results.
3. `kiln concept forget`, then search the private store: no results.

## 4. Research (SC-006, SC-007)

1. With research on, ask for research on `https://example.com/`, confirm the plan and take in one finding.
2. The approved page cites it with its date and quotation, and the record names the site.
3. With search on and a recorded reply, check the request: only the words, the site limits and fixed settings, and only to `eu.parallel.ai`. No extract from the reply is stored (SC-011).
4. Remove the key, then set the monthly limit to 1: each time the research says why it cannot search and continues with named pages.
5. In a fresh workshop, start a session and answer nothing: no request leaves. Accept the default, then create a second factory: search is on there, for the two roles only, and setup says so. A third, created `local-only`, has none. A factory from before is unchanged.
6. Choose `--research named` while the workshop has a provider: no search is made.
7. Run part 1 in a `local-only` factory with the network check on: no request leaves.

## 5. Interruptions (SC-008)

1. `kill -9` the owner during a reply, and the command during an approval, at each named point.
2. After a restart nothing shown was lost and there is one version.

## 6. Nothing changes for others (SC-010)

1. A factory made before this row approves its Roadmap gate as before, and its brief offers the step once declined no more.
2. Put a change to a concept page through the keeper: refused, and the approved text is still in force.

## 7. A real model

Repeat part 1 with a real local model, including each repaired `draft` command (research R8). Scripted tests hid that fault once already.

## 8. The search trial (SC-012), with your own key

1. Open a Parallel account, set `PARALLEL_API_KEY`, and accept the default in `kiln concept setup`.
2. For 20 real questions, write down the pages you would want. Research each one.
3. At least 16 have a useful primary source in the first ten results. Compare the counted cost with Parallel's bill.
