# Implementation Plan: A live view into each step

**Branch**: `r69-live-view` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

## Summary

Seven design points:

1. **KILN listens to the reply that it asks for anyway.** The library gives the words as they come. Nothing else is asked, and nothing else is sent (R1).
2. **One course for each step**: a file beside the store, a line for each thing that happened. The browser and the terminal read the same file through the same function (R2, R3).
3. **One sieve before the file.** Restricted content and what looks like a key are taken out before a line is written, so no reader has to remember it (R4).
4. **A judge's words are written with a mark**, and the one reading function gives them out only after the verdict (R5).
5. **A stop is a note in the store that the step itself obeys.** So it holds over a crash, the lane is given back, and the ways on are those that exist (R6).
6. **Limits are read and not guessed**: the step writes what it has and what it used. The step itself is told, whether or not anybody watches (R7).
7. **The page asks again every second for what is new**, from the last line it has. There is no new kind of connection (R3).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser. **New dependencies**: none. **Storage**: files in the workshop's folder, readable for this account only; one document and three events in the factory's store. **Testing**: `node:test`, scratch workshops, played models that give their words piece by piece, the installed Chrome without a window. A trial with a real model is asked for first. **Scale**: a step of 60 replies, 8 MB of text, three steps at once, five viewers.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author and judge | PASS, to be read closely | Nothing can be said to a judge, and its words are hidden until it has decided. It can be stopped, begins anew, and the record says by whom. |
| II. Strongest model for judges | PASS | Untouched. |
| III. One lane | PASS | Watching takes no lane. A stopped step gives its lane back. |
| V, VI. People decide | PASS | A stop decides no gate. The feature stands still until a person says how it goes on. |
| VII. Everything is recorded | PASS | Stopping, reading a word and changing the time to keep are recorded. The course is no record, and nothing depends on it. |
| VIII. Local by default | PASS | The course stays on this machine. Restricted content does not get into it. |
| IX. One committed state | PASS | No decision, gate or measure reads the course. |
| X. Knowledge is context | PASS | Text of a step is shown as text and never carried out. |
| XI, XII. Portable, sovereign | PASS | The course does not travel with a factory. |

Looked at again after the design: no change.

## Structure

```text
kiln/packages/
├── contracts/src/course.ts                       # NEW: the lines of a course
├── contracts/src/events/catalog/unit.ts          # three events
├── workers/src/{listening,conversation}.ts       # NEW: words as they come, the sieve; where the lines are written; what is left
├── durable/src/tasks/{unit,steer,stop-unit,build-task}.ts  # NEW stop-unit: stopping; when a word was read
├── durable/src/{types,factory,channel/*}.ts      # the port for the course, the command to stop
├── bench/src/spike/command.ts                    # what a command says while it runs
├── server/src/insight/{course,course-settings}.ts # NEW: writing, reading, how long it is kept
├── server/src/door/{door,at-hand,pages}.ts       # the address of a step, the page
├── cli/src/{watch-commands,watch-service}.ts     # NEW: kiln watch, the same words for both
├── cli/src/{gate-service,policy-service,places,command-list}.ts
└── web/public/{step.html,step-page.js,step.css}  # NEW; the page Now, the gate, the record and the settings lead to it
```

## Order of work

One branch, a commit after each part.

- **A. The course**: lines, sieve, file, reading. Every kind of step writes one.
- **B. Limits, words and stopping**: the warning, what the step is told, when a word was read, the stop
- **C. The terminal**: `kiln watch`
- **D. The pages**, from the approved designs
- **E. Keeping**: the setting, deleting, what stays
- **F. The whole suite, crash tests, a review for security, measuring, the notes.** The trial with a real model after a yes

## Risks

- **A key in two halves.** Words are held back until the next space, and the line is looked at again with each piece. A key of an unknown form is not found, as everywhere in KILN.
- **Too much is left out.** The sieve takes a line such as "token: …" also from harmless prose. It says that it did.
- **A step is told how many replies are left.** It may hurry. The text is short, and comes only at the end.
- **Stopping in the last moment.** A step that has finished is finished. The stop is refused then, and says so.
- **A model that sends its words in one piece** shows nothing in between. The view says so.
- **Slow disks.** Lines are written at most twice a second for each step, and a fault costs the line and not the step.
