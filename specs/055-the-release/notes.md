# Notes: The release of KILN

What came out while it was built.

## The package, installing, updating

- The same commit gives the same package, made twice and compared each time. What goes in is a list of places. A new file that nobody has placed stops the making.
- **Found and put right**: `package.json` asks for Node `^22.19.0 || >=24.1.0`, and the installer and the update read only `>=22.19.0`. No package could have been made from this repository. The release now names the oldest one, and the installer itself refuses Node 23 and 24.0.
- **Found and put right**: an update that was killed left its half-unpacked folder for good. The next update clears it.
- Killed at 19 moments each, with the same form and with a new one, an update and the way back always left one whole version in use, and nothing of the person was touched (SC-004, SC-005).

- **Asked for by the person on 2027-01-02**: `kiln` works from every folder. The installer adds one line to the settings of the terminal (zsh, bash or fish) when it does not know `~/.local/bin`, and names the file before. Drawing p1 showed a line to copy. That is now only said when the file cannot be written. `kiln uninstall` removes the line, unless another program lies in the same folder.

## The demo

- It was made with the real walk, by played models, for an invented tea shop. It is 0.3 MB and not 2.1 MB as drawn, and its models cost nothing.

## The documents

- A test runs every line of the five documents as it stands there, in an empty account (SC-006).
- The first page does not say "under an hour". That is SC-001, and somebody who did not build KILN has to show it.

## Different from the drawings

- p2: the card for the demo asks GitHub only when it is pressed. Before that it says "How large is it?".
- p4: there is no link "See the difference". The page also says whether the new version can read this workshop.
- p6: `kiln needs` with `--store` still answers as data, because programs read it.
- p7: the limit of the feature is typed at the Roadmap gate, and the button says that it goes on all the same.

## The look at what could be abused

- **Found and put right**: the installer took any address from the variable `KILN_RELEASES`. Like the update, it now takes GitHub, or this machine for the tests.
- The update asks GitHub for a file and says nothing else: no version, no name. It follows only to where GitHub keeps its files. A list or a package that is too large is broken off.
- What was fetched is compared with its checksum before it is unpacked, and every file with the list afterwards. A link, a file too many or one that is missing is refused.
- Publishing is refused for Claude Code, for a package that was not tried as it lies there, and for a commit that is not in `main` on GitHub.
- **Known and accepted**: the checksum comes from the same place as the package. It shows that a file arrived whole. It does not protect against somebody who takes over the project on GitHub. A signature would, and needs a key that somebody keeps.

## Found by the whole suite

- **Found and put right**: the drawings at the Experience gate answered "internal error". Their policy had moved to another file for the demo, and one place did not take it along. A test in the browser found it. All files were then looked through for the same fault, and there is no other.

## What is known to be wrong

It stands in the [release notes](../../RELEASE-NOTES.md), which everybody reads who updates.
