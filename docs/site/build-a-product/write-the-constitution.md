---
type: Guide
title: Write the constitution
description: Which rules belong in it, how to write one that works, who reads it, and how you change it.
parent: Build a product with KILN
nav_order: 6
tags: [everybody, architect, rules]
minutes: 9
before: The documents of a feature
status: draft
---

# Write the constitution

The constitution is the short list of rules that hold for every feature of your project. It is the strongest text that you can write in KILN, because judges object with it. Write it yourself. An agent can help, but it can't know what you would never accept.

![The Foundations page in the browser. On the left the constitution of the tea shop is approved in version 1.0.0. On the right stand its five rules, each with a line that says where it comes from, and a button to change it.](../pictures/screen-constitution.png)

> **Invented.** The tea shop and its rules are made up. The screen is KILN's own.

## What belongs in it

Ask three questions about each rule:

1. **Does it hold for every feature?** If it is about one, it is a requirement of that feature.
2. **Could somebody break it, and could you show it to them?** If not, it is a wish.
3. **Would a good developer who is new here get it wrong?** If not, they know it already, and so does the model.

Many sentences are good and belong somewhere else:

| The sentence | Its place |
|---|---|
| "The page names the next free time" | The **specification** of that feature |
| "Guests should feel welcome" | A **concept**, and from there the **experience charter** |
| "The button is green" | The **design system** |
| "We use a file and no database" | A **technology decision**. If it has to bind everybody, also a rule here |
| "The opening hours come from the cash register" | The **knowledge base**. It is a fact and no rule |
| "Two spaces and no tabs" | A **program that checks it**. It never forgets and costs nothing |

The last line matters most. What a program can check, a program should check. Keep the constitution for what needs judgement.

## Write a rule that works

A good rule has a **limit**, a **reason**, and it says **where it comes from**.

| Weak | Why | Better |
|---|---|---|
| The code is clean and easy to maintain. | Everybody agrees, and nobody can object with it | A function that two features use has a test of its own. |
| We take privacy seriously. | It forbids nothing | Of a guest we keep the name and the telephone number, and nothing else. |
| Avoid dependencies. | How many are too many? | No new package without a written reason. |
| Always write tests. | A test that tests nothing fulfils it | Every function that decides something has a test that fails when the decision is wrong. |

The reason isn't decoration. Without it an agent follows the letter. With it, it can recognise a case that nobody thought of.

Say what applies, and not only what is forbidden. And if there is an exception, name it in the rule. A rule that is broken every week teaches everybody that rules can be broken.

## How many

KILN asks the planner for three to seven. That is a good measure for you as well. Each rule is read with each feature, and each one takes attention away from the others.

Our view, not a finding: the eighth rule doesn't make a project safer. It makes the first seven weaker.

## Its form

It is a Markdown file in your project, `.specify/memory/constitution.md`. Each rule has a heading and a line with its source:

```markdown
### Principle 3
Of a guest we keep the name and the telephone number, and nothing else. Both are deleted 30 days after the visit.
*Cited from:* Product brief, Constraints
```

KILN checks two things before you can approve: each rule has a text, and each says where it comes from. The source may be a document, a person or an event. "Ben, on the evening of the brief" is a good one. In two years somebody will want to delete this rule, and then they know whom to ask.

Whether a rule is *good*, KILN doesn't check. Neither does a judge.

## How it begins

- **A new product.** When the product brief is approved, KILN can draft it. Each rule names the part of the brief on which it rests. What the brief doesn't say, it marks with *Not decided yet*.
- **A project that is there.** At setup KILN takes the first lines of your README and of your notes for contributors. No model thinks about them. **This is a sheet of paper with a heading, and not a constitution.** Write it new.
- **You have one already.** If the file exists, for example from Spec Kit, KILN takes it as it is, and you read and approve it.

Is the page empty? These questions help:

- What made us throw work away last year?
- Which comment do we write in every review?
- What would we have to explain to a customer, and not only to each other?
- What do we never want to have to do by hand again?
- What is unusual about us, so that somebody from outside would do it the usual way?

Everything happens in the browser under **Foundations**, and there you approve it. No feature begins before that.

## Who reads it

![Four steps from top to bottom. The constitution holds for every feature. The designer and the writer of the specification get it and make it concrete. The worker builds what these documents say and isn't given the constitution itself. The judges get it and object when a rule is broken.](../pictures/the-way-of-a-rule.svg)

Those who design the structure and the screens, and who write the specification and the plan, work with it. The judges measure with it, and a finding says so: *basis: constitution*.

**The worker doesn't get it.** It gets its task, the requirements and the approved documents. So a rule reaches the code through the specification and the plan, and the judges look at the end whether it arrived. Therefore ask at the Specification gate: which of our rules matter here, and where do I see them?

## When a rule stands in the way

It will happen, and it is a good sign. You have three ways:

- **The feature gives way.** Send it back with the finding.
- **This one time is different.** Approve, and write the reason. It stays in the record.
- **The rule is wrong.** Change it. If you have written the second exception, it is time for that.

What doesn't work is to let it pass silently. The next judge will find the same again.

## Change it

Open it under **Foundations**, press **Change it**, save the draft, read it, approve it. The first version is 1.0.0 and the next 1.1.0. If it is a new beginning and not only an addition, say so, and it becomes 2.0.0. Unlike the experience charter, you can do this at any time.

Then comes a step that is easily forgotten. **A feature begins from your main branch,** and the change isn't there yet:

```sh
kiln factory spec-kit
kiln factory spec-kit --to-main
```

The first command shows what is missing on the main branch. The second asks, and then makes one commit there. Nothing is sent to a code host. The page of the Roadmap gate offers the same.

A feature that is already being built keeps the rules with which it began.

> **Careful.** For the charter and the design system KILN checks that whoever approves has the role Decider. For the constitution it doesn't check this when you approve it. Agree in your team who may change it. Putting it on the main branch does need the role.

## Look after it

Once every few months, go through it rule by rule:

- **Has it ever led to an objection, or changed a design?** If not, try to live without it.
- **Did we write exceptions?** Then it says something other than what we do.
- **Which comment did I write three times?** That is the next rule.

In the story, Mara's constitution [grows to eleven rules and then gets shorter](../the-example/looking-back.md). This is how it should be.
