# Research: Factories that know of each other

## R1. How factories hear of each other

**Decision**: a table in the workshop's store (`workshop.sqlite`). Each owner writes one row for each of its features: when it begins, at each gate, after each commit of a task, when it stops, is merged or dropped, and for all of them at each start. A reader needs nothing but this table.

**Why**: every factory opens this store already, and it can be written by several processes. An owner that does not run is still on the board, with its last state and the note that it does not run.

**Instead of**: asking the other owners over their channels. It says nothing about an owner that does not run, and the workshop itself need not run either.

A row is written in full each time, so a lost write is put right by the next one. Rows of a retired factory, and of a feature that was merged or dropped more than 30 days ago, do not count.

## R2. Which features are of one project

A factory works in a worktree of the person's folder, or in a clone of its own (`server/src/setup/registry.ts`). So two factories of one project can have separate repositories.

**Decision**: the first commit of the main branch together with where the project comes from. `origin` is followed as long as it is a folder on this machine; the last address, or the last folder, counts. An address is compared without user, scheme and `.git`.

**Instead of** the first commit alone: projects that were made from one template would count as one.

## R3. What a feature changes

- **From the design**: the paths that `plan.md` names, read as those of a task are (`pathIn`). Only at Architecture and until there is a work plan.
- **From the plan**: the files of each task (`buildTasks`), with the number and title of the task.
- **From the branch**: `since(copy, base)`, which leaves out what main brought.

A pattern (`src/pay/**`) meets a file that it fits. Two patterns meet if one holds the other. Left out: the features' document folders, `.specify/`, and what a person named as not worth a warning. A meeting is the same file; two files in one folder that is not the top of the project are a remark.

Only what is on the board is compared, so no Git runs when a page is read (SC-006).

**A restricted feature**, one with a document that is marked so, is on the board without title, tasks and folder names. Others read "another feature".

## R4. Waiting

**Decision**: a document `kiln.wait` for the gate. The gate and its decision task are not touched. "Needs you" leaves out a gate with a standing wait. A move at the gate ends the wait in the same commit.

While something waits, the owner looks at the board every two seconds. It asks SQLite for its change counter, which costs next to nothing. It ends the wait when the other feature is merged, dropped, failed, sent back to its plan or stands still, and writes what happened. After a start it looks at once.

A second wait that closes a circle is refused, also over three features. Both waits can be asked for at the same moment, so the check and the note on the board are one transaction there.

## R5. A place for two

**Decision**: a repository in the factory's own folder. Its `objects/info/alternates` names the object folders of both projects, so it reads the commits of both and writes only into itself. `git merge-tree` says which lines conflict without any file; `git commit-tree` makes the commit; then it is checked out there.

Tried on 2026-12-28 with two clones: conflict check, commit and checkout work, and neither clone has a new object, branch or worktree.

**Instead of**: a worktree of the feature's repository. It would stand in the list of worktrees there, and cannot see the commits of another clone.

Commands run there contained as at a gate, and may not write to the place's Git data. Today only a file `.git` is protected; here it is a folder, so its data lies beside the place and `.git` stays a file.

**Packages**: the command that fetches them runs only if the list of packages is the allowed one. Otherwise: "not tried, because both together need another list of packages".

## R6. When two do not fit

For each other feature past Implementation, one after the other:

1. Lines conflict: said, and nothing is run.
2. The commands run on main, this feature and the other one. All pass: they fit.
3. One fails: it runs once more. If it passes, it is unsteady.
4. It fails twice: the same command runs on main and the other feature alone. If it fails there too, nothing can be said about both. This feature alone passed at this gate already, but at its own commit: if main has moved on since, the command also runs on main and this feature alone. Commands that fail for this feature alone already are left out.
5. Otherwise it fails only with both.

With three or more features, all that fit are tried once together.

**How it runs**: the owner of the factory does it while a gate Merge is open (`Pairs` in `durable/src/walk/pairs.ts`). It is no task of the record, as first planned: what is still to be tried is seen from the commits each time anew, so after a crash there is nothing to take up again. One trial at a time on this machine, by a turn as in R8, and with low priority for the system. The gate does not wait for it. A decision at the gate ends it.

A result is kept with the three commits it was made from. If one of them is another now, it is shown as old, and KILN tries again, at most once in ten minutes for one pair; a person can ask for it at once.

## R7. Changed here, newly used there

**Decision**: for the files that each feature changed, the readers of `scan` give definitions, imports and calls, before and after. A definition counts as changed when the text between its first and last line is another one, or it is gone. A use counts as new when the file did not have a call of this name before. The import has to lead to the file with the definition; where a reader cannot follow it, the place is not named.

At most ten, those that a failing test's output names first. This is a place to look at, not a fault.

## R8. A turn

**Decision**: a small SQLite file in the Git folder of the base, with a write transaction that is open as long as the turn lasts. Whoever finds it taken tries again after 25 ms. The system frees it when the process ends, in whatever way.

Tried on 2026-12-28: refused while it is held, and free about 20 ms after the holder was killed, five times out of five.

**Instead of**: a lock file with a process number. A number can be given to another program, and then nobody knows whether the holder still lives.

Inside of one process turns stay in order as today. A turn inside a turn of the same work goes on in it; today it would wait for itself for ever. A small file beside it says who has the turn, for the person who waits. (Planned as a second row; nobody else can write to a SQLite file while the turn holds it.)

**What is in a turn**: write the page, the list, commit. No model and no network. `nameInIndex` and `commitUnitWork` are two turns today, and between them another one can come. They become one.

## R9. After a kill, and two on one page

**Half written**: before a file is changed in a turn, its path, its text before and a digest of its new text go into a list beside the lock. The end of the turn empties it. Whoever finds a list when their turn begins puts back each file that has exactly the new text and is in no commit. A file with any other text was changed by a person and stays. The unit that was killed is done again after its owner's start, as today.

`index.lock` of Git: with a list of a killed turn it is removed. Without one, a person uses Git there: KILN waits up to ten seconds, and then says so.

**Two keepers on one page**: a keeper writes its pages before its turn. If another one committed a page since the keeper began, KILN brings the two together line by line in the turn (`git merge-file`), and keeps both where they touch. So neither overwrites the other.

**Missing in the list**: at each start, the factory compares the pages that KILN committed with the list, by the rule of the knowledge check (`lintLinks`), and adds what is missing in a commit of its own.

## R10. Telling the other feature

The result stands on the board, for both. The other feature reads it at its next gate. After the first one is merged, the other brings in main as today, and its commands fail as today. The worker's repair then also gets the finding: the test, the end of the output, and the places. It is given only if the same command fails.
