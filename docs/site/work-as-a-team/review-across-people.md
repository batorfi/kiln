---
type: Guide
title: Review across people
description: Ask for an opinion, ask for a review, or let a colleague decide in your place. Three different things.
parent: Work as a team
nav_order: 4
tags: [team, lead]
minutes: 5
before: Share out the work
status: stable
---

# Review across people

You can ask a colleague for an opinion, ask them for a review, or let them decide for you. Only the last one gives away your decision, and you do it for one feature and for a time that you name.

## Which one do you need?

| You want | Choose | What happens |
|---|---|---|
| Somebody who knows more than you | **An opinion** | They write what they think. You decide. It ends after seven days without an answer |
| A second person who has looked | **A review** | They approve or decline. It stands at your Merge gate |
| To go on holiday | **To decide in your place** | They decide at the gates of this feature until the day you name |
| To give a feature away | **To take over** | They decide from then on, until you take it back |

In all four the other person has to accept or answer. Nobody gets work put on their table without noticing it.

## Ask

In the browser: **Team space › Ask a colleague**. In the terminal, here for an opinion:

```sh
kiln team request send --kind opinion --to Mara --feature opening-hours --by human@Ben
kiln team publish --by human@Ben
```

Mara sees it after her next **Fetch**, under **Needs you** and in the team space.

**Ask a question, and not "please have a look".** "Can two guests get the last table if they press at the same moment?" gets an answer. "Is the architecture all right?" gets "looks good".

The team space carries the request, and not your code. Show her the place, or push the branch so that she can read it.

## When to ask

Our advice, not a finding:

- **Always** when you can't judge it yourself. Who doesn't read code shouldn't be the only one to approve it.
- **Early.** At Architecture a word changes a page. At Code review it changes a week.
- **Rarely all at once.** One person who feels responsible finds more than four who rely on each other.

KILN has judges too, and a colleague doesn't replace them. A judge compares with what is written. A colleague knows what you forgot to write.

## Make a review a rule

The team can agree, under **Rules**, that a change in certain paths needs a review. Everybody then sees it at the Merge gate: given, or not yet.

> **Careful.** KILN shows the rule and doesn't enforce it. You could merge without the review, and the record would show that you did. What nobody may get around belongs into the rules of your code host. On GitHub you can [require a review](../connect-other-services/github.md#protect-the-main-branch) before anything is merged.

We recommend both. The rule in KILN says it early, and the one on GitHub holds.

## When somebody decides for you

Their name stands in the record, and that it was in your place. It counts in your workshop like a decision of yours. So give it to somebody who reads, and only for what has to go on while you are away. You can take it back at any time.

## Roles within one workshop

If two of you share one Mac or one workshop, you don't need a team space. You give roles instead:

```sh
kiln roster show
```

Only somebody with the role **Decider** can approve a constitution, a charter or a design system. Under **Team space › People and roles** you give and take roles. The last Decider always stays.
