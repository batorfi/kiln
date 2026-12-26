# Research: KILN builds a real feature

Looked up in the code or tried on 2026-12-26, on macOS with Apple silicon.

**R1. The Roadmap gate begins the feature.** Today there are two gates of this kind: the factory's own (`kiln.roadmap`), whose approval does nothing further, and one for each feature (`walk.admit`), which only a command can open. The approval of the factory's gate now creates the feature's task in the same commit, with the first ready row and the settings of the page, and the feature starts behind its admission. The key is the number of the decision, so a crash creates no second one. The command `feature admit` stays for scripts. When a feature ends, the factory's gate opens again. *Instead*: opening the feature's own gate afterwards. The person would approve the same thing twice.

**R2. One copy and one branch for each feature.** Today each factory has one copy, on the branch `kiln/<factory>`. A feature gets its own: `git worktree add -b <name> <folder> <main>`, in the workshop's folder, with the name of the row in small letters. If the name is taken, a number is added. *Main* is what the code host has when it can be asked, else the local one. The ports for checks, rebase and pull requests get the feature's folder; older features keep the factory's. After merging, the copy is removed if nothing in it is unsaved. The copy and the branch of a dropped feature stay until the person removes them on its record page, because they may hold work.

**R3. What a step is told** is put together in one place, in a fixed order: its task; the feature with its reason and its row; its folder and the files it may write; the approved documents by name and version, to be read, not copied; comments, answers and findings to deal with; for a command of Spec Kit, its text. Text of others stands between marks and is named as material, not as instruction. The record keeps the list with names, versions and digests, not the text.

**R4. Spec Kit.** `.specify/integration.json` says which form is installed; the text is in `.claude/skills/speckit-*/SKILL.md` or `.pi/prompts/speckit.*.md`. KILN takes the installed one and runs the scripts itself, contained. It tells the step what has been done: folder, template, date, branch. `.specify/feature.json` is written in the copy only. Hooks in `.specify/extensions.yml` are not run and are named at the gate. If no Spec Kit is there, the page says so before the approval, and setup offers it. KILN does not download it.

**R5. Parts of a document.** Requirements, criteria, tasks and questions have numbers already (`FR-012`, `T007`). Other sections are named by their headings. A part is found again in the next round by its number or heading, else by its text if at least 80 of 100 words are the same; otherwise it counts as gone, and its comment stays readable. Reading is by line, without a Markdown library. *Instead*: marks written into the files. They would stand in the project's documents for ever.

**R6. The check of a document** uses no model: the right file; no leftovers such as `[FEATURE NAME]`; the sections that the installed template marks as needed; numbers that occur once; no open mark `NEEDS CLARIFICATION` without a question; for the plan, a task for each requirement, and no task without a file. The faults go to the writer, twice at most. The questions of a writer stand in the document in a fixed form, `Q: … → suggested: …`, and KILN turns them into buttons. Answers are written back by KILN, not by a model.

**R7. Building.** KILN reads `tasks.md`, which has been approved, and creates one step for each task. The step may write the files that the task names, tests included. A task marked as a failing test is held back and committed with the next task that makes it pass; at most three tasks may wait this way. After each task: commands, then commit. If they fail, the worker gets the end of the output, twice at most. A stop offers what the design shows: try again with a hint, another model, repair it oneself, send back.

**R8. Containment on macOS** works with `sandbox-exec`, and costs about 0.02 s for each start. What was tried:

| Rules for the network | Another machine | Programs on this machine |
|---|---|---|
| `(allow network* (local ip "localhost:*"))` | **reached** | reached |
| `localhost` open, KILN's port shut again | shut | **KILN's port reached for some numbers and not for others** |
| all shut | shut | shut |
| all shut, one port named as allowed | shut | only that port |
| all shut, `localhost` allowed | shut | all |

The first two look right and are not. The plan of the morning had the second, after a single port had happened to be shut in the trial. The last three held in 2,880 tries with 720 addresses each. So KILN only ever names what is **allowed**, and never shuts something again.

KILN does not trust the rules by reading them. Before the first run on a machine, and again when the system was updated, it tries to get out itself: another folder, the home folder, twelve ports and a socket of KILN's own, an address that belongs to nobody, another program, starting something outside, and a key in the environment. If one gets through, this machine counts as not contained.

- *Programs on this machine* are shut, also a server that a test starts itself. A project whose tests need that gets it when the person allows it with the commands: one named port, or all of them. "All" includes Ollama and other programs of the person; KILN's own page still asks for its secret. The page says this.
- *Starting something outside*: a contained command cannot ask the system to start a program for it, nor reach the clipboard, nor end other programs.
- *Writing*: only the copy and a temporary folder in it. The copy's Git data lies outside, so a test cannot commit.
- *Reading*: the person's home folder is shut, except the copy and the folders of the tools. The Keychain is shut. This goes further than FR-034 asks, because the output goes to a model, perhaps elsewhere.
- *Environment*: a short list of variables, as `bench/src/spike/command.ts` does today.
- *Linux*: `bwrap` gives a network of its own. It is not on this machine, so it is written but promised only where KILN's own trial passes.

**R9. Packages.** A fresh copy has no `node_modules`, and installing them needs the network, which R8 shuts. *Decided* by human@batorfi on 2026-12-26: one separate command, for example `npm ci`, which the person allows by itself at the Implementation gate. It may use the network, but gets no keys and writes only in the copy. It runs at the safe point, before a model has written any code, and KILN asks again when a task changes the list of packages. *Instead*: copying `node_modules` from the person's own folder. It needs no network but fits only some languages, and may not match the list. *Or*: no network at all. Then projects with packages cannot be built.

**R10. Commits.** Each has the lines `KILN-Feature` and `KILN-Step` at its end. Before committing, KILN looks for the step's number on the branch; if it is there, the commit was made before the crash. Only files that the task may write are added; anything else that was changed is put back and named. Commits are made in the person's name, as Git is set up. **Hooks of Git are not run**, at commits as at pushes: they can lie in the project, where a worker may just have changed them, and they would run without containment. The page says so once.

**R11. The limit of cost.** Before each request to a model elsewhere KILN works out the most it can cost: the text that is sent, and the longest reply allowed, at the list price. This is reserved in the record, and replaced by the real cost afterwards. If KILN dies in between, the reserved amount counts as spent. If the sum would go over the limit, the request is not sent and the feature waits. Models without a known price are named before the approval. Judges count too.

**R12. Push, pull request, merge.** Everything goes through `git` and `gh`, with the person's own sign-in. *Before pushing*: all commits and the text are searched for keys and private paths. *Pushing*: only this branch, never by force. *Opening*: KILN first asks for an open pull request of the branch, so that a second try finds the first. *Asking*: every minute while the page is open, else every five. *Merging*: `gh pr merge --match-head-commit <approved commit>`; if somebody has pushed since, GitHub refuses. How it is merged follows what the project allows; if several ways are allowed, the person chooses. After the first push KILN no longer rebases: main is brought in with a merge commit, and the commands run again.

**R13. When main moves before Merge**, KILN rebases as today when that gate opens. The commits are then others than those that were verified. So the commands run again, and the gate says at which commit they ran. *As built (part E):* main is brought in with a merge commit and not by rebase, also before the first push. The commits that were reviewed stay as they are, and nothing ever has to be pushed by force.

**R14. The talk with a judge.** The order of steps at Architecture and Experience becomes: author, judge, author answers, judge looks again, gate. Without objections it stops after the first look. Each objection has a number; the author says *changed* or *I disagree, because*; the judge says *settled* or *stays*. An objection without an answer is open.

**R15. Verification** uses the verdict that already comes back from the judge (`lastVerdict`), and the prepared list only where a test sets it. No verdict counts as an objection that says so, and opens the gate without using up a repair.

**R16. Two faults in the steps, found while planning.** `buildInterruptionNotice` fires as soon as one tool was used. It will fire only when a step goes on after a real stop, which its checkpoint can say. And a step that has used its 20 rounds of tools counts as **finished** with the text "tool-round budget exhausted". It becomes a failure with a reason, and the number of rounds is set for each role: 60 for a worker.

**R17. Tools of a worker.** It can only read and write whole files by name, so it can neither find a file nor change a large one safely. New: `list-files`, `find-in-files` (both also for judges), and `edit-file`, which replaces a text that occurs exactly once. All stay inside the copy. There is still no command line.

**R18. Comments while they are written** are kept in the factory's store for each gate, round and person, and are saved half a second after the last key. They go out in the same commit as the move. Their text stays in a document, and the event holds a reference and a digest, as for notes today. The browser keeps nothing.

**R19. Drawings at the Experience gate** come from a model. They are shown in a frame that runs no script and loads nothing from elsewhere.

**R20. Motion** follows the events that the page gets already. There is no new timer except the one that counts the minutes. When the connection is lost, the browser stops the motion by itself after ten seconds without a sign of life.

**R21. New projects.** The agent files are kept once, in `kiln.config/agents`, and setup copies them. A test compares both, so that they cannot drift apart again. A file that differs from every version KILN has delivered counts as the person's own.

**R22. Features under way.** A walk that was begun without the new field runs as before. None of the prepared scripts of tests changes.
