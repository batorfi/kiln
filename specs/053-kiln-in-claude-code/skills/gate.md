---
name: gate
description: Read, understand and answer a KILN gate, and follow a feature. Use it when the person wants to read a specification, a work plan or another document that waits, comment on it, answer its questions, approve it, send it back, or know why a feature stands still.
---

# A gate and its feature

| The person asks | Run |
|---|---|
| What does the document say | `kiln gate read`, one part `kiln gate read <part>` |
| What changed since the last round | `kiln gate read --changes` |
| What was built, and did KILN's checks pass | `kiln gate built` |
| Which commands does KILN run here | `kiln gate commands` |
| What do other features have to do with it | `kiln gate read together` |
| Where did the time go | `kiln feature journey <feature>` |
| What did the agents do, step by step | `kiln feature trace <feature>` |

## Reading a gate together

1. Run `kiln gate read`. Say in a few sentences what the document is about.
2. Then name what needs the person: open questions with the writer's suggestion, the judge's objections, and what only a person can check. Use KILN's own numbers, such as Q1, O2 or FR-006.
3. Say what is weak or missing if you see it, as your view and with the place. Do not recommend approving or rejecting unless they ask what you think.
4. Write down what they say, piece by piece:
   - an answer: `kiln gate answer <question> <a, b or "text">`
   - a comment: `kiln gate comment <part> "<text>"`
   - their own words for a part: write these into a file, then `kiln gate change <part> --with <file>`

   KILN keeps this at the gate. Nobody gets it until the person decides.
5. Before a decision, list what you wrote down.

## Deciding

Only when the person says so, run one of these. KILN prepares it, and they confirm it at the gate.

- `kiln gate approve`. Each objection that is still open needs their own reason: `kiln gate approve --accept "O2: <why>"`. A criterion that only a person can judge needs what they saw: `kiln gate approve --looked "SC-004: met"`. Ask for both. Never make up a reason or an observation.
- `kiln gate revise --note "<text>"` sends the document back to its writer with all comments.
- `kiln gate reject --target <gate> --note "<text>"` goes back to an earlier gate. Say that everything after it is decided again.

If the gate changes after that, the prepared step does not count any more. Read the gate again before you prepare a new one.

## Also here

- `kiln gate clarify`: a model looks for what is unclear in a specification. It can cost money.
- `kiln gate look-again`: the judge reads the document again, with the person's own words in it.
- `kiln feature go-on`: a feature that stands still. First say why it stands still, from `kiln now`.
- At Merge, approving pushes the branch and opens the pull request. Say this before you prepare it.
