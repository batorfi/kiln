---
type: Guide
title: Begin a team, or join one
description: One person founds the team space, the others join, and you compare a code by telephone.
parent: Work as a team
nav_order: 2
tags: [team]
minutes: 7
before: How teams work with KILN
status: stable
---

# Begin a team, or join one

One of you founds the team space, and the others join with its address. Then you compare a short code, so that nobody has put something else in its place. With two people it takes about ten minutes.

![The page Team space of Mara. Ben asks for an opinion on the opening hours. On the roadmap of the team stand three features: Mara has taken the gift vouchers, Ben the opening hours, and the waiting list is free. Below it says that both work on the same page of the code.](../pictures/screen-team.png)

> **Invented.** Mara, Ben, their shop and the features are made up. The screen is KILN's own.

## Before you begin

Each of you needs a [workshop that is set up](../get-started/set-up-your-workshop.md) and a git repository that all can reach. It should be **empty, private, and not the one with your code**.

## 1. Found it

Make the empty repository where your code lies, for example on GitHub, and give the others access. Then, with your name as KILN knows it:

```sh
kiln team init --member Mara --remote https://git.example.org/tea-shop/team-space.git --by human@Mara
```

If all of you reach a common folder, such as on a server in the office, you can do it in the browser as well: **Team space › Found one**. KILN then makes the repository in that folder.

You are now the only one who decides in this team.

## 2. Join it

Each of the others: **Team space › Join a team**, with the address. In the terminal:

```sh
kiln team join https://git.example.org/tea-shop/team-space.git --member Ben --by human@Ben
```

KILN uses the access to git that you have already. What leaves now is your name and the public half of your key. Everybody in the team can see it at once.

If the address belongs to somebody else, KILN shows first who is in that team.

## 3. Compare the code

This is the step that people like to skip. Don't.

KILN shows Ben a code of eight groups, such as `5ea6-3a7f-…`. Ben calls Mara. She opens **Team space › Rules** and reads hers aloud. If both are the same, Ben confirms it. In the terminal this shows the code, and below it the line with which to confirm:

```sh
kiln team trust
```

Don't send the code in the same chat as the address. Whoever could exchange one could exchange the other too. Until you have confirmed, nothing of this team counts for you.

## 4. Let Ben decide too

Joining gives no rights. Mara presses **Fetch**, sees the new member, and proposes that Ben decides too. As long as she is alone, her signature is enough. Then she publishes.

```sh
kiln team subscribe --by human@Mara
kiln team members admit Ben --by human@Mara
kiln team publish --by human@Mara
```

From now on changes to the team need **more than half** of those who decide. With two people that means both.

## Every day: fetch and publish

Two buttons, and it is like git. **Fetch** brings what is new. **Publish** shows what would leave, and sends it. Nothing of this happens by itself. If you have changed the same thing as somebody else, KILN shows both texts and asks which one goes on.

## When somebody leaves

Propose to remove them under **People and roles**. Once enough have signed, nothing new from them counts. What they signed before stays. Then take away their access to the repository, where it is hosted. KILN can't do that.

Also take them out of your own workshop if you gave them a role there. Roles and membership are two different things.

## A new Mac

Your key lies in `~/.config/kiln/team-keys`, outside of `~/kiln`. Take it with you when you move. If it is lost, you join again **under another name**. A name never gets a second key, because nobody could tell you from somebody who pretends to be you.
