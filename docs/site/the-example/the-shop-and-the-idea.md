---
type: Story
title: The shop and the idea
description: Guests call to book a table while Ben is serving. Mara wonders whether a page could help.
parent: "The example: a tea shop"
nav_order: 1
tags: [story]
minutes: 4
status: stable
---

# The shop and the idea

It begins with a telephone that rings at the wrong moment. Before Mara builds anything, she finds out whether the problem is real.

> **Invented.** Mara, Ben, their shop and all numbers are made up, and nobody built this service. The commands and the screens are those of KILN.

## The shop

Ben runs a tea shop with twelve tables. On Saturdays it is full from two o'clock on. Then the telephone rings, Ben puts down the tray, and somebody asks for a table at four.

Mara writes software and helps with the shop's page. On a Sunday evening she writes down a thought:

```sh
kiln note "Guests could book a table on the page"
```

It is a note and not a plan. Nobody else sees it.

## Is it true?

Two weeks later Ben complains again, and the note comes back to Mara's mind. She could begin to build that evening. Instead she asks Ben for a favour: for one week, he makes a mark on a piece of paper for each call.

| Calls in one week | |
|---|---|
| For a table | 26 |
| of these, while the shop was full | 11 |
| For something else | 9 |

Now it is more than a feeling. Mara turns the note into a **candidate**, an idea that others can see, and adds Ben's count as evidence.

```sh
kiln candidate propose --name "Book a table" --sentence "Guests book a table on the page, without a call."
```

## What could be wrong with it?

KILN also asks what the idea assumes. Mara finds three things, and the third makes her think:

1. Guests book on a page if they can.
2. Ben looks at a page while he is serving.
3. Ben *wants* fewer calls.

She asks him about the third. "I like to talk to people", says Ben. "I don't like to talk to people while I carry four cups." So the telephone stays. The page is for those who don't want to call. This one sentence will save a whole feature later: nobody will ever propose to switch the telephone off.

## Would something ready do?

There are booking services that one can rent. Mara looks at two of them. Both cost a fee each month, and both keep the names of the guests on their own computers. Ben doesn't want that. For another shop, renting would be the right answer, and this story would end here.

> **What this shows.** The cheapest part of the whole project was a piece of paper beside the till. An idea with a number behind it is easier to build, and also easier to give up.
