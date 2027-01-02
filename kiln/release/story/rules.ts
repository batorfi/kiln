// r70: the constitution, the experience charter and the design system of the tea shop, as the project already has them when KILN comes. They are played for the screens of the part on experience design. The people and the shop are invented.
export const CHARTER = `# Experience charter

## Users

- U1 **The guest**, on a phone, often on the way, with one hand.
- U2 **Ben**, beside the till, between two cups of tea, on a tablet.

## Principles

- X1 **Free or taken comes first.** Whoever opens the page sees at once whether there is a table. It rules out a form before the answer.
- X2 **Every no has a next step.** If nothing is free, the page names the next time. It rules out a page that ends with "sorry".
- X3 **Nobody needs an account.** It rules out passwords for guests.

## Journeys

- J1 **Book a table**: J1.1 see what is free, J1.2 take a table, J1.3 know that it worked
- J2 **Know who comes**: J2.1 see the day, J2.2 see who is late

## Screen map

- S1 Book: the day, the free times, the name. Serves J1.1 and J1.2.
- S2 Your table: what was booked, and how to cancel. Serves J1.3.
- S3 Today: the guests in the order of their time. Serves J2.1 and J2.2.

## Voice

Short and friendly, as Ben speaks at the counter. We say "table" and never "resource". We say what happened and what to do now.

## Accessibility floor

WCAG 2.2, level AA. Everything works with a keyboard alone. Nothing is said by colour alone.
`;
export const DESIGN_SYSTEM = `# Design system

## Foundations

Warm and quiet, like the shop. One green for what can be pressed. Much room between things.

## Tokens

- Primitive: green-700 is #2F6B4F, paper is #FBF7EF, ink is #1F2A24.
- Semantic: action is green-700, surface is paper, text is ink.
- Component: the button takes action, and the list of times takes surface.

## Core components

Button, field, list of times, message.

## Specimen page

Not decided yet: whether the shop's sign gives us its typeface.
`;
/** The five rules that Mara keeps. The page about the constitution quotes them, and a test compares the two. */
export const CONSTITUTION = `# Project Constitution

## Core Principles

### Principle 1
No new package without a written reason. Each one is code that we run and have not read.
*Cited from:* Product brief, Constraints

### Principle 2
Every function that decides something has a test that fails when the decision is wrong.
*Cited from:* Product brief, Quality attributes

### Principle 3
Of a guest we keep the name and the telephone number, and nothing else. Both are deleted 30 days after the visit.
*Cited from:* Product brief, Constraints

### Principle 4
Whatever can be done on the page can also be done by a call. No guest is turned away because of the page.
*Cited from:* Vision

### Principle 5
No message goes to a guest before a person has read its text once.
*Cited from:* Ben, on the evening of the brief
`;
