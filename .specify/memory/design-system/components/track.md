---
id: C:track
status: beta
since: 0.4.0
---
# track

## Purpose
The way of one feature through its gates: which one is active, and whether it is KILN's turn or the person's.

## Anatomy
one mark per gate in the order of the flow · a line between them · names under them · one sentence below: whose turn it is, the step in words, since when, what comes next

## Variants
full, with names (S4, S6) · small, marks only, with the sentence (S1)

## States
decided · KILN works · a judge reads · your turn · sent back · stopped · not needed · ahead · KILN does not run · connection lost

## Accessibility
an ordered list; every mark has the gate's name and its state as text; the sentence is a polite live region that speaks when the state changes, not every second; each state has its own shape, so that grey is enough; with reduced motion nothing moves and nothing is missing.

## Content
Gate names exactly as the flow names them. "KILN works: writes the requirements, for 2 min 10". Tasks are counted, "4 of 11". Never a percentage or an end time.

## Behaviour
Moves only while a step runs (F:motion). A decided gate opens its record, the active one its brief.

## Do and don't
Do: stand still as soon as it is the person's turn. Don't: show motion for something that KILN only assumes.

## Used in
S1 · S4 · S6
