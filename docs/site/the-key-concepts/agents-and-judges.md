---
type: Explanation
title: Agents and judges
description: Who writes, who checks, what each may do, and why they are never the same.
parent: The key concepts
nav_order: 4
tags: [user, agents]
minutes: 6
before: Gates and decisions
status: stable
---

# Agents and judges

An agent is a model with one job. Some agents write, others check what was written. No agent ever does both for the same piece of work.

![An agent writes a document or code. A judge reads it with the requirements beside it and has no access to the writer's conversation. The judge can only object. Both the work and the objections go to you, and you decide.](../pictures/agents-and-judges.svg)

## One job each

You could give one clever model the whole feature. KILN gives each agent one job, such as writing the specification, and only what it needs for that job. This has three advantages:

- **It stays on the subject.** An agent that only writes specifications doesn't begin to write code.
- **You can choose the model for the job.** Judging needs the strongest one, and writing code from a good plan doesn't.
- **You can read what it is told.** The instructions of each agent are in a file that you can open and change.

## The four kinds

| Kind | What they do | Examples |
|---|---|---|
| **Writers** | Make the documents and the code | Concept writer, architecture designer, spec writer, worker |
| **Judges** | Check the work of writers | Architecture critic, design critic, code reviewer, UI reviewer, verifier |
| **Researchers** | Find out what is known | Researcher, explorer, spike engineer |
| **Keepers** | Look after the knowledge | Keeper, page linker |

## What a judge does

There are five judges, one for each of these gates: Architecture, Experience design, Code review, UI review and Verification. The other gates have no judge, because there the question is what you want, and a model can't know that better than you.

A judge works under strict rules:

- **It starts fresh.** It doesn't see what the writer thought along the way. It sees the work, and what the work is measured against.
- **It only reads.** A judge can't change a file. If it could repair things, it would be judging its own repair next.
- **It only objects.** Each objection says what is wrong, where, and how serious it is. A judge can't approve a gate, and it can't stop you from approving one.
- **It uses the strongest model you have.** No setting can change that.

You can also ask for judges from **another model family** than the writer's. Models that are related tend to make the same mistakes and to like the same things. The [first page of this documentation](../understand/what-is-an-ai-software-factory.md) has the studies on this.

## What happens with an objection

You see each objection beside the part that it is about. You can send the work back with it, or accept it and say why.

At the Verification gate KILN does more by itself. A requirement that failed is repaired and checked again, usually up to two times. What is left after that comes to you.

## What agents may do

An agent can only use the tools its job needs. Most can read files and write into the copy that the factory works in. The worker doesn't run commands itself. KILN runs those that you allowed at the Implementation gate, such as your tests, and shows the result.

## What judges can't do

A judge is a model too. It can miss a mistake or object to something that is fine. Use it as a careful reader who never gets tired, and not as proof. Proof comes from tests that KILN runs itself, and the last look is yours.
