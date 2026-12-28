# Trying it

Scratch projects and played models, except 6. Run it from `kiln/packages`, without `OPENROUTER_API_KEY` in the environment.

1. `node --test contracts/tests/documents/clarify.test.ts`: an entry, changed and new parts, taking back; all other parts the same letter for letter (SC-001).
2. `node --test durable/tests/gate/clarify.test.ts`: look, two answers, one suggestion, stop; two windows; the limit; a decision in between; taking back.
3. `node --test durable/tests/gate/clarify-kill.test.ts`: a kill at each point (SC-004).
4. `node --test durable/tests/walk/clarified.test.ts`: four comments, two changed sentences, one answer to the writer, then five questions, sent back (SC-002); a walk without a clarification (SC-003).
5. `node --test cli/tests/gate-clarify.test.ts cli/tests/clarify-browser.test.ts`: the terminal, and the page with the keyboard and at 390 pixels (SC-006). Set `KILN_SHOTS` to a folder to keep pictures.
6. The trial with a real model, after a yes to its estimated cost: ten specifications with a gap, two complete ones (SC-005).
