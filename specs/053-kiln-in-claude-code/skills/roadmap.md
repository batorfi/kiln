---
name: roadmap
description: 'The planned features of a KILN factory, their order and the ideas behind them. Use it for "what comes next", "why is this feature planned", "what speaks against it", to write down an idea for a feature, or to change, order or drop a planned one.'
---

# What comes next

| The person asks | Run |
|---|---|
| What is planned, in which order | `kiln roadmap rows --store <store>` |
| What speaks for or against a planned feature | `kiln roadmap evidence --store <store>` |
| Which changes to the roadmap wait for me | `kiln roadmap proposals --store <store>` |
| What is the roadmap planned for | `kiln roadmap brief show` |
| What changed between two versions | `kiln roadmap version list --store <store>`, then `kiln roadmap version diff <a> <b> --store <store>` |
| Which ideas are there | `kiln candidate list --store <store>`, one of them `kiln candidate show <candidate> --store <store>` |
| What did the director do, and why | `kiln director ask <template> --store <store>` |

## An idea for a feature

1. Look with `kiln candidate list --store <store>` whether it is there already. If one is close, say so before you write a second one.
2. Help the person to say it in one sentence: who gets what, and why. Add what they take for granted, each as an assumption of its own.
3. `kiln candidate propose --name "<name>" --sentence "<sentence>" --assumes "<assumption>" --store <store>` writes it down. It is an idea and not yet planned.
4. `kiln candidate evidence <candidate> --page <page> --store <store>` adds a page that speaks for it.

## Changing the roadmap

- `kiln candidate to-roadmap <candidate> --store <store>` proposes the idea as a planned feature.
- `kiln roadmap row add`, `edit`, `move`, `pin` and `drop` change what is planned.
- `kiln roadmap proposal accept <id>` and `decline <id>` answer a proposal.

All of these are prepared, and the person confirms. Before you prepare a new order, say which features depend on the one that moves. Before you prepare to drop one, say what speaks for it.

If a page shows that a planned feature rests on something wrong, offer `kiln roadmap correction flag <row> --page <page> --because "<text>" --store <store>`. It changes nothing in the plan, and people see it.
