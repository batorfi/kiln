# Research: The Feed, part 2

From reading the code on 2026-12-25, and one try at the terminal with a scratch home. Nothing was tried with a model yet.

## R1 Sorting is a private session

**Decision**: a session kind `feed` of the bench, with one reply and no tools.

**Why**: `workshop/src/feed-sort.ts` makes an ordinary step and puts the item's text into its input. Steps are kept in the factory's record, which other people can read and which moves with the factory. A private session keeps its text in the private store, and the factory sees numbers. Stopping, caps, the lane, spending and restarts come with it.

**Consequence**: `feed.sort-pending` on the channel and the step go. Nothing calls them today.

## R2 The owner starts it

**Decision**: the owner looks once a minute, and at once when something is fed through it. It starts one session when an item waits and none runs. The lane is asked for as background work, as for tending.

**Why**: r53 left this open (its T019). An item fed in the terminal is only written to the store, so the owner has to look.

**Which model**: `benchModelFor` with the role `feed-sorter`. The role has no tier today and would get the strongest model, in the cloud. The tier becomes `local`. A model elsewhere works only when the setting says so. An item that may hold a secret then stays unsorted until the person says that it holds none.

## R3 Several factories, one Feed

**Decision**: an item is claimed in the workshop's database before it is sorted, with the owner's identity and a time. A claim whose owner is gone may be taken over.

**Consequence**: the draft may name gates of the sorting factory only. By hand the person can choose from every factory that runs.

## R4 One service

**Decision**: `cli/src/feed-service.ts` does each act. Terminal and browser both call it, as on the Bench screen.

**Why**: what a choice does stands in the terminal command today. A second version for the browser would differ sooner or later.

**What it repairs**:

- *Taking back evidence* marks the choice and leaves the evidence at the gate. It gets an act of its own, refused once the gate is decided.
- *Evidence without a running factory* is recorded as done with the word "pending", and nothing brings it later. It will be refused.
- *Evidence at the gate* reaches the brief as an identifier and the page does not show it. It will carry its text and be shown.
- *A line for the roadmap* is found again by its wording. When the item was sorted again, the wording differs and the line stays. It will be found by the item's identifier.
- *Not now* is stored like a destination. It becomes a state of the item.
- *A suggestion* cannot be taken back today. It will be.

## R5 Once, also when KILN ends in between

**Decision**: a choice is saved as *sending*, carried out, and then set to *active*. Its identifier is the key of the act: the command's key in the factory, the note's identifier, the candidate's identifier. After a restart, choices that are still *sending* are carried out again with the same key.

**Why**: factory commands with a known key are answered from the record. `Notebook.add` takes an identifier "for a note that must be made once".

## R6 Keep as a note

**Decision**: `Notebook.add` with the source `fed`, and fields for the item, file, lines and commit. A picture or another file lies beside the note. *Note this* on the Feed uses the same act.

**Taking back**: `Notebook.remove` needs the digest of the note as it was shown, so a changed note is recognised. A note that was linked, promoted or shared since also stays. KILN's own notebook has a history that keeps a deleted note, and the person is told.

## R7 Feature candidate

**Decision**: `prepare` and `propose` of r35, with `from: "feed"`, which the format knows already. No evidence is added, so readiness stays *unknown* without a rule of its own. The link from candidate to item stands in the private store.

**Taking back** closes it with the reason "taken back to the Feed". The candidate's own mark `others` and its state say when that is refused.

## R8 Sharing

**Decision**: a fourth kind of shared result, `item`, beside note, research and report. It goes through the same check, preview, signature and publication.

**Text only**: a shared result is text of limited length. A picture or another file cannot be shared in this row, and KILN says so. The team space is a git repository that keeps everything for good, so large files do not belong there.

**Older KILNs**: a member with an older version does not know the kind and does not show the item. Nothing breaks: `readBench` skips what it does not understand.

## R9 The watched folder

**Decision**: the owner lists the folder every five seconds. A file is fed when size and time of change are the same in two looks. What was there at the start, and what was dealt with, is kept by name, size, time and file number.

**Why not notices of the system**: they are lost while KILN is not running, differ between systems, and do not say when a file is complete.

**Rules**: only plain files directly in the folder, opened without following links. Left out with a reason: links, folders, files over 25 MB, empty files. Hidden files, and those that browsers and editors use while they write, are left out without a word. A file that was changed later is fed as a new item. A renamed one is not, since its file number is the same.

**Refused**: the home folder and everything above it, KILN's home, the notebook, a knowledge base, a repository, and any folder that holds one of these. Checked again at every start, after following links.

**One watcher**: the claim of R3 also decides which owner looks.

## R10 Events without words

**Decision**: `feed.sorted` loses `gist` and the wording of the destinations. `feed.captured` and the others are checked for the same. Old events stay as they are and can still be read.

**Changes**: `changesOf` reads the factory's record. The two settings are the workshop's, so it also reads the workshop's log and puts both in order of time. The events say *on* or *off* and who, not which folder.

## R11 A question for a step

**Decision**: the text waits in the factory's record, for one kind of step and, if the person named it, one feature. `walk.ts` takes it in the same commit that makes the step, so it is used once. The step gets it as quoted material from a person's Feed, not as an instruction.

**Consequence**: the text is then in the factory's record. The screen says so before the choice.

## R12 From the editor

**Decision**: `kiln feed capture --code <file>:<first>-<last>`, with the code that `kiln note add --code` uses. Zed runs it as a task with its variables for file and lines. The exact variables are looked up in Zed's documentation when the page is written, and tried in Zed by a person.

**Found when the page was written** (2026-12-25, zed.dev/docs/tasks): Zed gives a task the line of the cursor and the selected text, and no first and last line. So the command also takes `--code <file>:<line> --selected "…"`. KILN looks the text up in the file as it is saved, takes the place nearest to the cursor, and feeds whole lines. When the text is not there, nothing is fed and the person is told to save the file.

## R13 Files from the browser

**Decision**: the upload that the bench uses for *Attach a file*, with the Feed's limit of 25 MB. The route `/feed/capture` stays for text.

**Showing them**: pictures are served only with a fixed list of types, and everything else as a download. An SVG or an HTML file is never opened in the page, as it can run code there.
