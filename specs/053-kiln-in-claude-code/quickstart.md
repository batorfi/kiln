# Trying it

Scratch workshops and a played Claude Code. Run it from `kiln/packages`, without keys in the environment. No real model and no cost, except 7.

1. `node --test cli/tests/command-list.test.ts`: every command has a skill, a kind and its words, and three prepared mistakes are found (SC-001).
2. `node --test cli/tests/acting.test.ts`: every command "for the person" is run with every option that skips a question, and none is carried out (SC-003).
3. `node --test cli/tests/prepared.test.ts`: confirming, throwing away, an older state, twice at once, a kill in between.
4. `node --test cli/tests/shown.test.ts`: marked sentences in every kind of restricted content, and every reading command (SC-004).
5. `node --test cli/tests/prepared-browser.test.ts`: the pages, with the keyboard and at 390 pixels (SC-008).
6. `claude plugin validate kiln/plugin` from the top folder, and `node --test cli/tests/plugin.test.ts`: the plugin, the guard, finding KILN, and how much it adds to a conversation (SC-007).
7. With the person's yes: 40 questions to a real Claude Code with the plugin, on an invented workshop (SC-002).
