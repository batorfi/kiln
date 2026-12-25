# Notes: The whole of KILN in the browser

## Part 1

**Baseline (T002, 2026-12-25, `main`'s code)**: the whole suite in six groups on a copy of the tree. 2,747 tests, 13 that fail, all of them the same as before r61. They come from one cause, a type in the catalog that nothing writes any more (`agent.try-run`), and from tests that look at the output of all checks together. `npm run check` fails for that reason only. No new name may join this list.

**Reading a whole record (T003)**: a scratch store with 100,400 events of 1,000 features was read and folded in 0.13 seconds, three times in a row, with about 50 MB of memory for a model that kept every step. With 20,000 events it took 0.03 seconds. So the model is built before the front door opens, and no page has to say that KILN is still reading. The model keeps the last step of each feature only; the others are read from the record when somebody opens the feature.

**Found while building**:

- A decision was news for ever once the whole record is in the model. *Worth knowing* shows the decisions of the last seven days.
- With two gates open, deciding one hid the other, and *needs attention* went off. Both are lists now.
- A step that was stopped before it began stayed among *what comes next*.
- A page that connected while the model was behind the record lost the events in between.
