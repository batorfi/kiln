# What it costs, and where your words go

KILN itself is free, and there is no account for it. What can cost money are models that run elsewhere. They also get to read your text. You decide on both.

## With models on your Mac

It costs nothing, and nothing leaves your Mac.

## With models at OpenRouter

The one feature that we measured cost **$7.49**. It was small: a list with a filter, in a young project, with its tests. All models ran at OpenRouter. This is where the money went:

| For | Cost |
|---|---|
| Plans, specification, concept and designs | $3.92 |
| Judges, critics and the roadmap | $1.63 |
| Knowledge and documents | $1.21 |
| The pull request | $0.37 |
| The code itself | $0.19 |
| Questions about the specification | $0.18 |

Writing and judging are expensive because strong models do them. A larger feature, a larger project and every document that you send back cost more. It is one measurement, not a promise.

### How you keep it in hand

- **A limit for each feature.** You set it at the Roadmap gate. Before a request could go over it, KILN stops and asks you.
- **A limit for the whole factory**, under Models & policy.
- **A limit at OpenRouter itself**, on your key. It holds even if KILN makes a mistake.

Before a feature begins, KILN asks OpenRouter what is left. If that does not cover the limit, it says so.

When the money runs out, the feature stands still and nothing is lost. Add credit, then let it go on: [When something goes wrong](./when-something-goes-wrong.md#a-feature-stands-still).

## Where your words go

| What | Where it goes |
|---|---|
| Code, specifications and designs | To the models that you chose. On your Mac: nowhere |
| Your bench notes | To a model elsewhere only after you allow it |
| What looks like a password or a key, and pages that you marked as restricted | Never to a model elsewhere |
| Questions for a web search | To [Parallel](https://parallel.ai), only if you have set a key for it. You can switch the search off |
| Your branch and the pull request | To your code host, after you approve the Merge gate |
| How you use KILN | Nowhere. KILN reports nothing to us |

KILN recognises passwords and keys by how they look. It can miss one. Do not keep them in your project.

### What a provider does with it

That depends on the provider. In setup you name the hosts that may get your text, and you can allow only those that keep nothing. KILN also tells OpenRouter to use no host that trains on it.

### Change it

Under **Models & policy** you choose for each factory where its models run, and which kinds of text may leave. With "Only on this machine" nothing goes to a model elsewhere.

## When KILN itself uses the network

KILN asks GitHub for a new version only when you type `kiln update`, or once a week if you switch that on:

```sh
kiln update --weekly on
```

It never installs anything by itself.
