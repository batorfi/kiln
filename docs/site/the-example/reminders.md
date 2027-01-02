---
type: Story
title: Reminders
description: A question is answered before the build, the money ends in the middle, and a decision turns out to be wrong.
parent: "The example: a tea shop"
nav_order: 6
tags: [story]
minutes: 8
before: The page for the staff
status: stable
---

# Reminders

Some tables stay empty because guests forget them. A reminder could help. It is the first feature that needs somebody outside the shop, and the first decision that Mara has to take back.

> **Invented.** Mara, Ben, their shop and all numbers are made up, and nobody built this service. The commands and the screens are those of KILN.

The third feature, changing and cancelling, came before this one. It went through the gates in one day, and there is nothing to tell about it. Most features are like that.

## First a number

Ben has counted for two months. Of 212 booked tables 17 stayed empty. That is one in twelve. His guess was good.

## Then a question

How does one send a reminder? Mara doesn't know which ways there are, what they cost, and what is allowed. This can be found out by reading, so she begins a **research**:

```sh
kiln research "Which ways are there to send a reminder by text message?"
```

KILN shows her the plan first: three questions, a search on the web, and what leaves her Mac. She agrees. The result is a page in which each statement has its source:

| Way | Cost | What speaks against it |
|---|---|---|
| Text message through a service | some cents each | The numbers of guests go to the service |
| Mail | nearly nothing | The shop has no mail addresses, on purpose |
| Ben calls | nothing | Ben calls |

Mara opens the two sources that matter most. One of them says something slightly different than the page does: the price is for messages within one country. She corrects the page.

## The decision

They choose text messages. The constitution says that only the name and the number of a guest are kept. It says nothing about passing a number on. Mara and Ben talk about it and decide: the service gets the number and the time, and not the name. On the booking page stands a sentence about it, and a box that a guest can leave empty.

This is a decision about people and not about code. No agent could have made it.

## Building with somebody who isn't there

The service needs a **key**. Mara gets it herself and puts it on the computer in the shop. It is never in the repository, and no agent sees it.

But how is this tested? KILN runs the tests in a closed space without a network, so no test can send a message. The design therefore puts all that talks to the service into one small part, and the tests play the service: one that answers, one that refuses, and one that doesn't answer at all.

Whether a real message arrives, no test can prove. That is a line for a person in the specification. At Verification Mara sends one to her own telephone.

## The money ends

During the Code review the feature stands still. The limit of $5 would be passed by the next request.

Nothing is lost, and KILN hasn't gone over it by a cent. Mara looks at where the money went. The specification was sent back twice because of the sentence about the numbers, and each round costs. That is a good reason. She raises the limit to $8 on the page of the feature, and the work goes on where it stood.

If the reason had been a worker that fails again and again, she would have stopped.

## The wrong decision

The reminder goes out one day before, at ten in the morning. Nobody questioned this. It stands in the specification as FR-002, it was built exactly like that, and the verifier proved it.

After four weeks Ben counts again. The number of empty tables has hardly changed. He asks a few guests. "I read it on Friday", says one. "On Saturday I had forgotten it."

So the time was wrong. Every gate was passed, every test is green, and the feature doesn't do what it is for. **No judge could have found that.** The requirement was met. It was the wrong requirement.

Mara plans a small feature: the reminder comes three hours before. In the old specification nothing is changed, because it says what was agreed then. The new one says what is different and why. Into the knowledge base goes one sentence:

> A reminder on the day before did not help. Guests forget it again. Counted over four weeks.

When somebody asks in a year why it is three hours, the answer is there.

> **What this shows.** KILN can make sure that you get what you agreed on. Whether it was worth agreeing on, only the world can tell you. So count before, and count after.
