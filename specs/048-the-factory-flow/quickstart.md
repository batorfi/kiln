# Trying it

Everything here uses scratch projects and played models, except 8.

1. `cd kiln && node --test packages/contracts/tests/documents.test.ts`: parts and checks, with 20 faulty documents (SC-003).
2. `packages/durable/tests/walk/begin.test.ts`: approve a row; kill at each point; one copy, one branch, one first step.
3. `packages/bench/tests/contained.test.ts`: programs of our own try to get out: another folder, another machine (by TCP, UDP and IPv6; a played address is not enough, a time-out is no proof), many ports of this machine, a socket, the home folder, the Keychain, a key in the environment (SC-007). Skipped with a clear word where the system cannot do it.
4. `packages/durable/tests/walk/build.test.ts`: a task that passes, one that is repaired, one that never passes, a failing test held back, a file outside the task; killed at each point (SC-005).
5. `packages/cli/tests/publish.test.ts`: a local "remote" and a played `gh`: refused push, opened twice, a failed check, somebody else's commit, merged elsewhere.
6. `packages/cli/tests/answers.test.ts`: 12 comments over three rounds, in the browser and in the terminal (SC-004).
7. In the browser: a scratch project from the Roadmap gate to the merge into its local main (SC-001); all states of the track, in grey and with *reduce motion* (SC-006).
8. The same once with real models, after a yes to its estimated cost (SC-002).
