---
type: Explanation
title: The design system
description: Colours, sizes and parts with names, so that the tenth screen still belongs to the first.
parent: Experience design
nav_order: 3
tags: [user, engineer, design]
minutes: 6
before: Write the experience charter
status: stable
---

# The design system

The charter says how the product behaves. The design system says what it is made of: which colours, which type, which distances, which parts. Its use isn't beauty. It is that nobody has to decide the same thing twice.

## Names instead of values

An agent that reads `#2F6B4F` knows a colour. One that reads `action` knows what it is for. So each value gets a name, in three steps:

![Three boxes in a row. Primitive: green-700 is a certain green. Semantic: action is green-700. Component: the button takes action. Below it says: change the shop's green in one place, and every button follows.](../pictures/three-kinds-of-tokens.svg)

- **Primitive**: what there is. `green-700`, `paper`, `ink`.
- **Semantic**: what it is for. `action`, `surface`, `text`.
- **Component**: where it is used. The button takes `action`.

These named values are called **tokens**. Screens use the second and the third kind and never the first. If the shop gets a new sign in blue, you change one line.

## What is in it

| Chapter | What it says |
|---|---|
| **Foundations** | The thoughts behind it: type, distances, shape, movement, and why |
| **Tokens** | All values with their names, in the three kinds |
| **Core components** | The parts: button, field, list, message. For each, when to take it, and all its states |
| **Specimen page** | One page on which everything can be seen together |

KILN asks for these four chapters. How deep you go is up to you. Begin with the parts that your first two features need. A library of forty parts for three screens is work that nobody uses.

## Where it comes from

Under **Foundations**, as the charter does, and after it. You can say something about your brand before you ask for a draft: colours, typefaces, how it should sound. Without that you get something decent that looks like many other things.

**If your product has a look already,** don't invent a second one. Describe the one that is there, and say where it is in the code. [With a designer, or with a look that is there](./with-a-designer-or-a-look-that-is-there.md) has more on this.

## Who keeps to it

- The **designer** writes the tokens into its drawings.
- The **design critic** objects to a new part that does the same as an old one.
- The **UI reviewer** looks in the code for colours and sizes that were written in by hand.

These are agents that read. KILN has no program that measures every colour. If your project has such a check, for example in its tests, let KILN run it along with the others. That is stronger than any reader.

## Add something

Sometimes a feature needs a part that isn't there. The designer then doesn't simply invent it. It names it under **New against the rules**, with its reason, and you decide at the Experience design gate.

If you agree, write it into the design system. An addition can be approved while this gate is open. Everything else waits for the next Roadmap gate, as with the charter.
