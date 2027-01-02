---
type: Guide
title: Look at what was built
description: What the UI reviewer can tell you, what it can not, and how you test a page yourself in ten minutes.
parent: Experience design
nav_order: 6
tags: [user, design, experience]
minutes: 7
before: Draw it before it is built
status: stable
---

# Look at what was built

At UI review the code is there. The question is whether it is what you approved, and whether everybody can use it. An agent has read it for you. **Nobody has looked at it yet.** That is your part.

![The UI review gate in the browser. The page asks "Does the page match what you approved?". The UI reviewer objects with one open finding, and the command passed. Below are the approved drawings, and on the right are the three moves: approve, send back with the findings, and start again.](../pictures/screen-ui-review.png)

> **Invented.** The page of the tea shop is from KILN's demo. The screen is KILN's own.

## What the reviewer does

It goes through the approved text, screen by screen and state by state, and looks for each one in the code. It finds:

- a screen or a state that was approved and not built,
- a field without a label, or something that only works with a mouse,
- other words than those in the drawing,
- a colour or a size that was written in by hand and is not from the design system,
- something that was built and that nobody has approved.

It says how many screens and states it found, and names those that are missing.

## What it can't do

It reads code and sees no picture. It doesn't know whether two things overlap, whether the page jumps while it loads, or whether the contrast is enough. KILN doesn't measure this either, and the page of the gate says so.

If your project has tests in a browser or a check for accessibility, allow KILN to run them along with the others. Their output then stands at this gate too.

## Ten minutes of your own

The page shows where the copy with the new code is. Start your product there, as you always do, and lay the approved drawings beside it.

1. **Do what a user would do.** From the beginning, and not only the new part.
2. **Compare each state with its drawing.** To see an empty list you need an empty list. This is tedious, and it is where the faults are.
3. **Put the mouse away.** Go through with Tab and Enter. Do you always see where you are?
4. **Make the window as narrow as a phone.** And then make the letters twice as large.
5. **Do something wrong.** Leave out the name. Press twice. Switch off the network.
6. **Listen to it once.** Every Mac has a screen reader: ⌘ and F5 switches VoiceOver on and off.
7. **Give it to somebody else** and say nothing. Watch where they stop.

If you only have time for one of them, take the last.

## Decide

- **Approve.** You accept the page with its differences. If a finding is open, KILN wants your reason.
- **Send back with the findings.** The worker repairs the code with your note, and it comes back here. Say what you saw and on which screen: "On a phone the button is below the edge".
- **Start again.** The code is thrown away and built anew. Take it if the way was wrong and not a detail.

**A difference can be better than the drawing.** Then accept it and say so. The drawing isn't sacred. It is there so that differences are decided and don't just happen.

## If the drawing itself was wrong

You see the finished page and notice that the idea doesn't work. From this gate you can't go back to the drawings. You have two ways:

- **At Verification**, the next gate, you can reject to Experience design. This is right if nobody should get to see the feature like this.
- **Let it go through, and plan a small feature** that does it better. This is right if it is useful already.

And ask yourself which question at the drawing would have shown it. If you find one, write it into the charter.
