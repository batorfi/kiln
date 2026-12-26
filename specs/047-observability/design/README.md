# r36 designs: Observability in full

**Status**: approved on 2026-12-26 by human@batorfi, with the nine decisions, the charter 0.11.0 and the design system 0.3.0. `./render.sh` draws the pictures again.

| File | Shows | Story |
|---|---|---|
| `1-journey` | a merged feature: where the time went, gate by gate, where work went back | 1 |
| `1b-journey-states` | under way, archive gone, clock set back, given up, the line in a gate's brief | 1, 2 |
| `2-insights` | Insights, first tab, with enough cases | 2 |
| `2b-insights-new` | two features, none yet, a record that is not whole | 2 |
| `2c-measure` | what is behind one number, and what it does not say | 2 |
| `2d-models` | cost, one role on two models, and (drawn beside it, its own tab) what is not measured | 2 |
| `3-past` | a factory at an earlier entry, and what led there | 3 |
| `3b-past-workshop` | all factories at one time | 3 |
| `4-trace` | the trace of a feature, one request opened | 4 |
| `4b-trace-states` | older, aged out, stopped, running | 4 |
| `5-flows` | flows, one gate opened, a broken file | 5 |
| `6-export` | off, the second look, another machine, no answer | 6 |
| `7-terminal` | the same in the terminal | all |
| `8-narrow` | four of them at 390 px | all |

Dark: `1-journey-dark`, `2-insights-dark`. Small headings above a box name a state for the reader of the drawing. People, factories and numbers are invented; those of `1-journey` add up. The tabs *Time* and *Judges and fixes* use the same parts and are not drawn.

## Decisions

1. **Insights gets its own place in the menu**, after Records. **Flows is a tab under Models & policy.**
2. **A feature's record gets four tabs**: Journey, Trace, Steps and models, Entries. It opens at Journey.
3. **Time has three parts**: KILN worked, waited for a person, neither. They always add up, with the same two colours everywhere.
4. **Numbers stand as "11 of 34 (32%)"**, never as a percentage alone. Under five cases there is no number, only the cases.
5. **Each merged feature is a dot**, not a point on a trend line. A dot can be opened.
6. **No other person is named in Insights**: "a colleague". The record itself still names who decided.
7. **The past has a blue bar that stays in view**, with *Back to now*, and no button that decides.
8. **Two models are set side by side without a winner**, with a word on how their cases differ.
9. **What KILN cannot measure has its own tab**, with the reasons.

## The charter, 0.11.0, and the design system, 0.3.0

- S5 **Feature record** gains the tabs Journey and Trace. S20 **Records** gains the workshop as it was.
- S9 **Models & policy** gains *Flows* (S13) and, per factory, *Traces to another program*.
- S16 **Insights**: in the menu; every number leads to its cases.
- J6 **Audit a finished feature** gains: go to a moment → see why something happened.
- New journey J18 **Learn from what happened**: open Insights → read a number and what it counts → open its cases → open a journey. Screens: S16, S5.
- Two colours for charts, light and dark, and a neutral for what is left over.

Both documents were changed with the approval.

**A sentence that was drawn wrong**: under the table of gates stood that work after a gate was sent back counts for the gate that sent it. It counts for the gate that is reached next (research R4). The page says so.
