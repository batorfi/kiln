# Research: A live view into each step

What is said here about KILN was read in its code on 2026-12-29.

## R1. The words as they come

`models.complete()` of the library is its own `stream()`, read to the end. The stream gives pieces of text, of thinking, and of the call of a tool, with the arguments as far as they can be read. A file that a worker writes comes as such an argument.

**Decision**: the workers call `stream()`, listen, and take its result as before. Tests that give a whole reply keep working: then the reply comes as one piece.

**Instead of**: a second request that sums up what happens. It would cost money and could be wrong.

The account of the thinking is what the library gives as thinking. Some models give a short version, some all of it, some nothing. KILN asks for no more than before.

## R2. Where the course lies

**Decision**: `<workshop's folder>/courses/<factory>/<feature>/<step>.jsonl`, mode 0600, one line for each thing. It lies beside the traces of r36 and apart from them, because that file promises never to hold what was asked or answered.

Words are added twice a second at most. When a reply is complete, its whole text follows as one line, and the pieces before it no longer count. A reply that was begun and never completed is a broken one: so a crash needs no mark of its own.

A course has at most 8 MB. After that only names, times and numbers are written, and the view says so.

**Instead of**: the factory's store. It keeps everything for good, and each piece would be a commit.

## R3. Reading it

**Decision**: one function reads the file from a given line on. The front door answers with it, for a running step and for a finished one, also when the factory does not run. The page asks each second while the step runs, and not while it is hidden. The terminal calls the same function.

With half a second for writing and one for asking, two seconds are kept. A broken connection or a sleeping computer needs nothing special: the next question names the last line that is there.

**Instead of**: sending each word over the connection for events. That one tells what was recorded, and these words are no record.

## R4. The sieve

It stands in the workers, before the file:

- **Restricted**: the same question that is asked before a request goes elsewhere (`gatekeeper`). If a page that was read is not wholly open, the step counts as having read something restricted, from then on and also after a restart, because its calls are in its checkpoint. The same holds when the background it was given has restricted parts. Its words, thinking, searches and changed lines are then not written. That it read "a restricted page" is.
- **Keys**: the scan that KILN uses for requests, line by line. The last word is held back until a space or a line end follows. A line in which something is found is replaced as a whole. The whole reply is looked at again at its end.
- **What KILN runs**: its output goes through the same scan.

**Instead of**: leaving it out when it is shown. Then it would lie on the disk.

## R5. Judges

Lines with a judge's words, thinking or verdict carry the mark `held`. The reading function gives out only that something is held, until the line "decided" is there. A judge that was stopped or failed never decided: its words stay hidden and are deleted with the course.

**What it cannot do**: a person who opens the file by hand can read it. It is their machine.

## R6. Stopping

The step cannot be ended through the library without touching what an owner's own closing does: both look the same from inside, and then the lane is not given back.

**Decision**: a document `kiln.unit-stop` with who and when, written with its event. The step looks at it before each reply and each tool, and is woken by it in the middle of a reply. It ends as "aborted" in one commit, gives the lane back, and the task above it stands still with the ways of r63. What a worker wrote stays in the copy.

A command that KILN runs for a task can be stopped the same way: the runner knows "stopped" already. The commands at the safe point and before a judge cannot, because no model waits behind them and they end by themselves.

The price of the request under way stays reserved (r63), so it counts as spent. The confirmation says how much that is at most.

## R7. Limits

| Limit | Where it is known | Warned at |
|---|---|---|
| Replies | the role's file, 20 without a number | 4/5 |
| Time of a reply | the tier, longer for writers elsewhere | 4/5 |
| Length of a reply | 32,000 tokens elsewhere, none here | 4/5, counted as four letters for a token, "about" |
| Money of the feature | the feature's purse | 4/5 |

The warning is worked out when the page or the terminal asks. No event and no notice is needed for it.

From four fifths of its replies on, each request to a writer or worker ends with: "You have N replies left in this step. Finish what you began, and leave the rest." It is KILN's own text, the same for all.

## R8. When a word was read

The document of the words notes when each was taken for a request, and before which reply. If the step ends with words that were not taken, the view offers to take them along. As a comment they can be written only where a gate waits. So the button comes with the gate, and puts the text into the person's draft there. It sends nothing.

## R9. Lines that changed

`edit-file` names the old and the new text. For `write-file` the text that stood there is read before. Both are compared line by line with three lines around, at most 400 lines. The rest is counted.
