# Trying it

Scratch knowledge bases and played models, except 7. Run it from `kiln/packages`, without `OPENROUTER_API_KEY` in the environment.

1. `node --test knowledge/tests/related/section.test.ts knowledge/tests/related/likely.test.ts`: lines in and out, letter for letter; how many of the 20 planted pairs KILN picks.
2. `node --test knowledge/tests/related/decide.test.ts`: every check of an answer; accept, turn down, bring back, remove, undo; two people at once; restricted pages (SC-006).
3. `node --test knowledge/tests/related/after-adding.test.ts`: each way of adding, taking it back (SC-001, SC-002), and a keeper that forgets the section.
4. `node --test knowledge/tests/related/look.test.ts`: estimate, limit, stop, go on, a second look, ten turned down (SC-005, SC-007).
5. `node --test knowledge/tests/related/related-kill.proof.test.ts`: a kill at each point (SC-004).
6. `node --test cli/tests/wiki-links.test.ts cli/tests/related-browser.test.ts`: the terminal, and the pages with the keyboard and at 390 pixels (SC-008). Set `KILN_SHOTS` to a folder to keep pictures.
7. The trial with a real model, after a yes to its estimated cost: a base of 40 pages with 20 planted relations (SC-003).
