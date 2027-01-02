---
type: Story
title: The page for the staff
description: A judge objects, it is repaired, and then the work goes back three gates because a good specification forgot something.
parent: "The example: a tea shop"
nav_order: 5
tags: [story]
minutes: 7
before: Book a table
status: stable
---

# The page for the staff

Ben wants to see in the morning who comes. It sounds like the simplest of the four features. It becomes the one that takes longest.

> **Invented.** Mara, Ben, their shop and all numbers are made up, and nobody built this service. The commands and the screens are those of KILN.

## A point that nobody can print

At Experience design there are two drawings: a usual day, and a day on which nobody has booked. In the first draft a guest who is late had a red point beside the name.

The **design critic** objected. Ben prints this list, and his printer knows only black. And not everybody can tell red from green. So the designer changed it, and the line now says "late since 14:45".

![KILN's Experience design gate for the page for the staff, with two drawings side by side that can be seen as on a computer or on a phone. One shows a day without bookings. The other shows the guests of a Saturday, and one line says since when a guest is late.](../pictures/screen-experience.png)

Mara had looked at the first drawing and liked the red point. She approves the second one.

## The gap in a good specification

The specification has seven requirements. They say what stands on the page, in which order, and what happens without a connection. Mara reads them carefully and approves. The plan is good, and the code is written in an hour.

Then the **code reviewer** writes:

> Anybody who knows the address of this page can read the names and the telephone numbers of all guests. No requirement says who may open it. The constitution says what is kept about a guest, but not who may read it.

Mara is startled. She had read each requirement. She hadn't noticed the one that was missing.

## Where does the mistake lie?

She has three ways to go on:

- **Send the finding to the worker.** It would build *some* kind of protection, and nobody would have decided which.
- **Accept it, and leave it there.** The page is only reachable in the shop's network. For now. But "for now" is how such things happen.
- **Go back to where the mistake is.** The code does what was agreed. What was agreed isn't enough.

The mistake lies in the specification. From the Code review there is no way back that far, because this gate only judges the code. So Mara accepts the finding there, with the reason "The specification has to say it. I go back at Verification." Two gates later she does:

```sh
kiln gate reject --target 3-spec --note "Say who may open this page. Names of guests are on it."
```

## What goes back, and what stays

The specification gets two more requirements: the page asks for a word that only the staff know, and it forgets a tablet after one day. Mara decides again at the Specification and at the Work plan. The plan has two new tasks. When the code comes back to the Code review, it is the same page, this time with a door.

That costs her an evening. Concept, Architecture and the drawings stay as they were.

## A rule comes out of it

The next morning Mara writes a sixth rule into the constitution:

> A page on which something about a guest can be read says in its specification who may open it.

From now on every writer gets this rule, and every judge can object if it is missing. She will never have to think of it again.

## And Ben?

He puts the tablet beside the till. After three days he says that he looks at it every ten minutes. After a week he still prints the list each morning, too. The premise "Ben looks at a page while he works" is half proven. Mara writes that down as it is.

> **What this shows.** A specification protects you from building something else than you agreed on. It doesn't protect you from forgetting. That is why somebody else looks, and why there is a way back.
