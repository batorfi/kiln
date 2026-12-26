# Research: KILN in Zed, part 1

From reading the code, Zed's documentation and the MCP specification on 2026-12-26, and one try in Zed 1.33.0.

## R1 How a place is opened

**Tried**: `<Zed.app>/Contents/MacOS/cli <folder> <file>:42:5` put the cursor at line 42, column 5. So did a `zed://file/…:31:3` link for a file whose name has a space, an accent, `$(x)` and `#`. Read from Zed's own state: both offsets were exact.

**Decision**: KILN starts Zed's command with a list of arguments, never through a shell. It looks for `zed` or `zeditor` on the path, then for the command inside `Zed.app`.

**Why not the link**: a browser asks before it follows `zed://`, the page does not learn whether it worked, and the form is not documented.

**Watch out**: `--user-data-dir` did **not** keep the try apart. The command handed the files to the Zed that was running. **No test may start the real Zed.** Tests use a stand-in program.

## R2 A page cannot name a file

**Decision**: with each place the server sends a sealed text over factory or space, copy, file, lines and commit. *Open* sends that text back and nothing else. The seal is made anew at each start of KILN. Before opening, the real path has to lie inside the repository.

## R3 Is it still the same line

**Decision**: the cited lines at their commit are compared with the file on disk. Same place: open. Exactly one other place with the same lines: *moved*. Otherwise *changed*. No file: *gone*. If the commit is not there, KILN says that it cannot compare.

## R4 Which copy

**Decision**: work of a factory opens in `factoryHome(store).repo`. The person's copy is the repository named in Explore (`space.json`), or the one that Setup made the factory's copy from. Where neither is known the person names it, and KILN keeps it with the workshop's settings.

**To check first**: whether a factory made by Setup still knows its origin (T005).

## R5 Places in findings

**Today**: `submit-verdict` takes `{text, basis}` for each finding (`contracts/src/tools.ts`).

**Decision**: an optional `places`, each with file, line and last line. One that cannot be read makes the finding a finding without a place; it never costs the verdict. When the verdict is written into the record, each place is looked up at the judged commit and marked *found* or *not found, and why*. The code reviewer, the UI reviewer and the verifier are asked for it.

## R6 The protocol for agents

**Decision**: written by hand, over standard input and output, with tools only. No new dependency, no address to listen on. Zed takes tools and prompts, not resources, so tools are enough.

**Two versions**: until 2025-11-25 a client begins with `initialize`. Since 2026-07-28 there is no beginning, each request carries its version, and `server/discover` has to be answered. KILN answers both.

## R7 Who is asking

**Decision**: the agent's settings start `kiln mcp --client <name>`. That name is what a person allows. What the program says of itself (`clientInfo`) is shown, and decides nothing. There is no key: it would lie beside the name in the same file and prove no more.

## R8 What may leave

**Decision**: for a client whose model runs elsewhere, the rules of the factory count as for KILN's own models. A factory that works only on this machine gives such a client **nothing**, not even who is building a path, and the answer says why. Otherwise: lines of code only where `source` may leave, restricted pages and paths never, and what looks like a secret is taken out for every client.

## R9 Where answers come from

**Decision**: lookups read the stores and files directly, as the terminal does, and work while KILN is closed. If a factory's own state cannot be read, the answer is *not known*.

A question about an explore space goes to its `ask`, one about a factory to the question to its knowledge base, which needs the factory to run. Both with a model of this machine only. The private session of such a question is deleted after the answer, so no words stay.

**To check first**: that both wait for feature work (T022).

## R10 Commands that find their factory

**Decision**: `kiln here needs | status | gate | ask <file:line> | known <file>`. The folder's repository is compared with those of all factories and spaces by the folder that git itself uses, so a second working copy is recognised.

## R11 Links between pages in Zed

**Found**: Zed's documentation names nothing for `[[…]]`. The extension *Markdown Oxide* (0.0.5, by Felix Zeller) completes such links and marks unresolved ones; that it opens them in Zed is not stated. It downloads a program. *Marksman* is another one.

**Decision**: KILN names one after it was tried. The try needs an extension in the person's Zed, so a person says yes to it first (T038). If neither works, KILN prepares nothing and says so, and this *Should* stays open.
