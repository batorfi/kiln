# Implementation Plan: Clarify at the Specification gate

**Branch**: `049-clarify-at-the-gate` | **Date**: 2026-12-28 | **Spec**: [spec.md](./spec.md)

## Summary

The gate, the walk and the sending back stay as they are. A clarification stands beside the open gate, as the second look of a judge does since r63. Six design points:

1. **The model writes no file.** It names parts and gives their new words. KILN puts them in with the same code that puts in a person's own words, so every other part stays the same letter for letter (R1).
2. **One request looks, one request for each answer.** The request for an answer gives the changes and the next question together, so nobody waits twice (R2).
3. **An answer is safe before any model sees it.** KILN writes the entry under Clarifications at once, and the model only changes the parts (R3).
4. **While a question waits, nothing runs.** The state is one document in the store. A crash finds the same question there (R4).
5. **The file in the copy and the store change together**, in an order that a crash can repeat (R5).
6. **A decision names what was read.** Somebody with an older window cannot approve a document that was clarified since (R6).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser. **New dependencies**: none. **Storage**: two new documents in the factory's store, three new events, one more field in a move. **Testing**: `node:test`, played models, scratch projects, the installed Chrome without a window. A real model only for SC-005, after a yes to its cost. **Scale**: one person at one gate, at most 5 questions and 3 clarifications in a round, a document of at most 400,000 letters.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I. Author and judge | PASS | Another model than the writer asks. It judges nothing. |
| II. Strongest judges | PASS | No judge is involved. |
| III. One lane | PASS | Its requests take the same lane as all others. |
| IV. Local models | PASS | The role may be local. An answer that cannot be read is said, not guessed. |
| V, VI. People decide | PASS | Only a person starts it, answers and stops. Their own words change only with their yes. |
| VII. Everything is recorded | PASS | Who, how many, when. The text stays in the document. |
| VIII. Local by default | PASS | The page says before the start where the model runs. The rules of the factory for sending text hold. |
| IX. One committed state | PASS, to be read closely | Store and file both hold the document. R5 says which one counts when. |
| X. Knowledge is context | PASS | Untouched. |
| XI, XII. Portable, sovereign | PASS | Untouched. |

Looked at again after the design: no change.

## Structure

```text
kiln.config/agents/spec-clarifier.md, tiers.yaml       # NEW role, standard
kiln/packages/
├── contracts/src/documents/clarify.ts                 # NEW, pure: entry, changes, taking back, the model's answer read
├── contracts/src/events/catalog/gate.ts               # three events
├── durable/src/gate/clarify.ts                        # NEW: start, answer, stop, take back, take a proposed sentence
├── durable/src/gate/clarify-task.ts                   # NEW: `kiln.clarify`, one task for one request
├── durable/src/gate/answers.ts                        # a move waits for a running write; the decision names what was read
├── durable/src/walk/{told,walk}.ts                    # the clarified answers as decisions, missing ones named
├── durable/src/{factory,types}.ts, channel/*          # one operation, `gate.clarify`
├── workers/src/conversation.ts                        # a step that ends at the limit in place of waiting
├── server/src/setup/{roles.ts,delivered-roles.json}   # the role for new projects
├── cli/src/{spec-kit,feature-start}.ts                # `clarify` is optional; which model asks
├── cli/src/{document-view,gate-service,gate-paper-commands,gate-usage}.ts
└── web/public/{document,factory-pages}.js, styles
```

## Order of work

One branch, a commit after each part.

- **A. The document** (pure): entry, changes, new parts, taking back
- **B. Asking and answering** in the store, with a kill at each point
- **C. What stays**: comments, own words, the writer's next round, decisions
- **D. Browser and terminal**, from the approved designs
- **E. The role and the trial with a real model**, then the notes and the review

## Risks

- **A model may give a new sentence that says more than the person did.** KILN cannot see this. So each change stands beside its answer, before and after, and can be taken back.
- **Longer documents.** Each clarification adds lines. The limit of 1000 words is for the writer; it does not refuse what a person had written in.
- **Projects from before** have no role `spec-clarifier`. The offer then says how to add it, as with the missing command.
