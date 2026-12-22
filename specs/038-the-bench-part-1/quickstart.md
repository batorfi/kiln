# Quickstart: checking the bench, part 1

Run from `kiln/`. Use a scratch KILN home and a scratch repository. See [contracts/bench.md](./contracts/bench.md) for the commands.

## Automatic

```sh
npm run check
node tests/run.ts --new-only packages/bench/tests packages/lane/tests packages/knowledge/tests packages/workers/tests
```

Expected: `check` shows no failure beyond the existing `catalog-dead-type: agent.try-run`.

## 1. Note to knowledge (SC-001, SC-003)

1. `kiln note "leases expire after a restart ZEBRA-PRIVATE"`, then promote it to `workshop`.
2. In the takeaways file, remove the phrase `ZEBRA-PRIVATE` and confirm.
3. The page shows `origins: ["human research"]` and `maturity: exploratory`, and the note links to it.
4. Search the factory store, workshop log, vaults and team space for `ZEBRA-PRIVATE`: no results.

## 2. Research with the web off (SC-002, SC-004)

1. Ask about a real module. The plan says nothing leaves the machine; before confirming, no session is running.
2. Confirm and open the draft. Every reference opens something listed under Sources.

## 3. Research with the web on

1. Allow the web for the scratch factory and give one public address.
2. The draft cites it with a date, and the saved copy opens offline.
3. Ask again with `http://127.0.0.1:8080/`: refused before any request.

## 4. Giving way (SC-005)

1. Start a long research session, then start a feature step.
2. The record shows the lane released after the current reply and taken by the feature step; the research continues later.

## 5. Crash (SC-007)

1. `kill -9` the owner mid-research and restart. Finished rounds are not repeated.
2. Do the same during a promotion. There is one page and one commit.

## 6. Labels

1. Raise a page to *validated* without `--checked-against`: refused. With it: accepted.
2. Open a gate brief citing one labelled and one old page: the second shows *not labelled*.
