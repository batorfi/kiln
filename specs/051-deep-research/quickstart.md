# Trying it

Played models, a played search service, sites on this machine and scratch knowledge bases, except 9. Run it from `kiln/packages`, without `OPENROUTER_API_KEY` and `PARALLEL_API_KEY` in the environment.

1. `node --test bench/tests/deep/records.test.ts bench/tests/deep/brief.test.ts bench/tests/deep/plan.test.ts`: the brief, the plan, the purse.
2. `node --test bench/tests/deep/ask.test.ts`: questions and sections; nothing is searched before an approval (SC-006).
3. `node --test bench/tests/deep/section.test.ts bench/tests/deep/deep-kill.proof.test.ts`: findings, limits, a kill at each point (SC-002, SC-004, SC-008).
4. `node --test bench/tests/deep/write.test.ts bench/tests/deep/meaning.test.ts`: the prose, the second reading, the factory's part (SC-003b).
5. `node --test bench/tests/deep/review.test.ts cli/tests/deep-complete.test.ts`: a revision letter for letter (SC-005), the page in the knowledge base, taking it back.
6. `node --test knowledge/tests/concepts/link-version.test.ts cli/tests/deep-concepts.test.ts`: the version with one line more (SC-007).
7. `node --test cli/tests/deep-commands.test.ts cli/tests/deep-browser.test.ts`: the terminal, and the screens with the keyboard and at 390 pixels (SC-009). Set `KILN_PICTURES` to a folder to keep pictures.
8. `node --test cli/tests/deep-alone.test.ts`: a real `kiln owner`, its page in a browser that is closed in between, and a kill while it reads (SC-004).
9. The trial with a real model and the real search, after a yes to its cost: five researches of standard length (SC-001, SC-003, SC-003a).
