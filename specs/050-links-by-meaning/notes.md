# Notes: Knowledge that links itself by meaning

## Part A: which pages KILN picks (2026-12-28)

The invented base has 40 pages and 20 planted relations, five of them between pages that share hardly a word. It was written before the code that picks, and was not changed afterwards.

| Way of picking | Pairs picked, of 20 |
|---|---|
| By words, as questions find pages (BM25), eight for each page | 16 |
| The same, after "logs" counts as "log" | 17 |
| And a model names at most four more from a list of titles and first sentences | 20 |

The target was 18. The three that words miss: "Why we run in two places" and "The day everything stood still", "Signed in for thirty minutes" and "What the auditors told us", "Copies of the database" and "What we promise large customers".

The list was tried with `qwen4:latest` on this machine, without cost: six pages, about 7 seconds each, 13 pages named. All three pairs were among them. It was one run, on the three pairs that words miss, with pages that were written for this. The trial with the model of the settings (T026) says more.

1,000 pages of 600 words are compared in 0.6 seconds.
