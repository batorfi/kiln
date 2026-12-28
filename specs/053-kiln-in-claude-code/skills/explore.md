---
name: explore
description: 'Understand code with KILN: what a repository consists of, what enters it, where it is risky, and what KILN measured in a project. Use it for a codebase that is new to the person or has no factory yet, and for questions about a space in KILN''s Explore.'
---

# Understanding code

| The person asks | Run |
|---|---|
| Which code is explored already | `kiln explore list` |
| How far was it read | `kiln explore status <space>` |
| What does it consist of | `kiln explore map <space>`, one module `kiln explore map <space> <module>` |
| What enters the program | `kiln explore entries <space>` |
| Where is it risky to change something | `kiln explore hotspots <space>` |
| What did I ask before | `kiln explore questions <space>` |
| What did KILN find in a factory's project | `kiln scan report --store <store>` |

## Which one is meant

If the code lies in the folder where you work, read it yourself. KILN adds what reading does not show at once: the measured hot spots, the entries, and answers whose places were checked. For code that has a factory, look also into its knowledge with /kiln:knowledge.

## New code

1. `kiln explore open <repository>` makes a private copy and is prepared. Nothing is written into the original.
2. `kiln explore scan <space> --no-model` reads the code and measures it, and costs nothing. Without `--no-model` a model describes the modules too, which can cost money and is prepared.
3. Begin with the map, then the entries, then the hot spots. Say in a few sentences what the program does, how it is built, and where you would look first.
4. `kiln explore ask <space> "<question>"` and `kiln explore trace <space> <entry>` ask a model and are prepared. Use them when the map and the pages do not answer it.

An answer names places as file and line. Keep them, and say which ones KILN could not check.

## Keeping it

`kiln explore keep <question>` makes an answer a page. `kiln explore correct <space> <page> --replaces "<text>" --with "<text>"` puts a wrong sentence right, when the person says what is right. `kiln explore remove <space>` deletes the copy and what was written: say so before you prepare it.
