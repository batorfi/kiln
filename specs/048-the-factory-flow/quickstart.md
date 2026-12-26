# Trying it

Everything here uses scratch projects and played models, except 8. Run it from `kiln/packages`. Take `OPENROUTER_API_KEY` out of the environment first.

1. `node --test contracts/tests/documents/*.test.ts`: parts and checks, with 20 faulty documents (SC-003).
2. `node --test durable/tests/walk/feature-begins.test.ts`: approve a row; kill at each point; one copy, one branch, one first step.
3. `node --test bench/tests/contained.test.ts`: programs of our own try to get out: another folder, another machine (by TCP, UDP and IPv6; a played address is not enough, a time-out is no proof), many ports of this machine, a socket, the home folder, the Keychain, a key in the environment (SC-007). Skipped with a clear word where the system cannot do it.
4. `node --test durable/tests/walk/build.test.ts`: a task that passes, one that is repaired, one that never passes, a failing test held back, a file outside the task; killed at each point (SC-005).
5. `node --test cli/tests/merge-walk.test.ts workshop/tests/publish.test.ts`: a local "remote" and a played `gh`: refused push, opened twice, a failed check, somebody else's commit, merged elsewhere; killed at each point between approval and merge, and right after main was brought in (SC-005).
6. `node --test durable/tests/walk/answers.test.ts cli/tests/gate-paper.test.ts cli/tests/document-gate-browser.test.ts`: comments over three rounds, in the browser and in the terminal (SC-004).
7. `node --test cli/tests/browser-alone.test.ts cli/tests/track-browser.test.ts`: a scratch project from the Roadmap gate to the merge in the browser alone (SC-001); all states of the track, in grey and with *reduce motion* (SC-006).
8. The same once with real models, after a yes to its estimated cost (SC-002).

To look at the pages: set `KILN_SHOTS` to a folder that exists, and the browser tests put pictures there.
