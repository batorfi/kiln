---
name: concepts
description: 'KILN''s concept documents: vision, product brief, requirements, vocabulary, constitution, charters, design system and open choices. Use it to read, draft or compare one, to find what a requirement is planned for, or to understand a choice and its reasons.'
---

# Concepts, rules and choices

| The person asks | Run |
|---|---|
| Which concepts are there, and how settled is each | `kiln concept list --store <store>` |
| How do they hang together | `kiln concept map --store <store>` |
| What does one say | `kiln concept show <name> --store <store>`, as approved with `--approved` |
| What changed since it was approved | `kiln concept diff <name> --store <store>` |
| Which requirements have no planned feature | `kiln concept coverage --store <store>` |
| Where do code and concept say different things | `kiln concept differences --store <store>` |
| Which choices are open, which are made | `kiln decision list --store <store>`, one of them `kiln decision show <decision> --store <store>` |
| What does the product brief say | `kiln brief show --store <store>` |

## Working on a draft

1. `kiln concept start <name> --store <store>` begins one: vision, brief, prd, map, vocabulary, decisions, or a name of its own. `kiln concept import <file> --as <name> --store <store>` takes in a document that exists.
2. `kiln concept edit <name> --store <store>` says where the draft lies. You may change this file with the person. It is their text: show what you changed, and keep what they wrote themselves unless they ask.
3. `kiln concept check <name> --store <store>` says what is missing or unclear. Go through it with them.
4. Take over suggestions of KILN only when they chose them: `kiln concept accept <name> <suggestion> --store <store>`.

Write such a document as clear prose for people who were not there. Mark what is a guess. Do not fill a gap with something that sounds likely.

## What the person confirms

`kiln concept share` shows the draft to the factory, and `kiln concept approve` puts it in force. `kiln decision decide` settles a choice. `kiln concept resolve` settles a difference between code and concept. Before you prepare one of these, say what it changes for features that are under way: `kiln concept pinned <feature> --store <store>`.

`kiln concept say`, `write-up`, `research` and `opinion` ask a model and can cost money. For a long talk about a concept, give the line `kiln concept talk <name> --store <store>`.
