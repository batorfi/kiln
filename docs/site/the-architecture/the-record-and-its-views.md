---
type: Explanation
title: The record and its views
description: How every page, report and notification is read from one list of events, and how you can check it.
parent: The architecture
nav_order: 5
tags: [engineer, architecture, record]
minutes: 6
before: How models are run
status: stable
---

# The record and its views

Everything that happens in a factory becomes an entry in one list, and all views are made from it. If a view is lost or wrong, it is made again. If you only want to use the record, [read this page](../the-key-concepts/the-record.md) first.

![On the left stands the record, a list of numbered entries in the store. Arrows lead from it to four views: the pages in the browser, kept in memory; the log of a feature, a file; insights; and the story in the knowledge base. No arrow leads back.](../pictures/one-record-many-views.svg)

## An entry

| Field | What it says |
|---|---|
| Number and time | Its place. The numbers have no gap |
| Kind | One of about 280, such as `gate.settled`. Others are refused |
| Subject | What it is about: a gate, a step, a model |
| Actor | Who did it: a person, an agent, a script, or the factory |
| Cause | The entry or the step that led to it |
| Privacy | Public, internal or sensitive |
| Data | Facts, and references with a fingerprint. No contents |

"No contents" is checked when an entry is written. If a field would hold the text of a prompt, the entry is refused, **and the change with it**.

## Why not a log file?

A log is written beside the work. Between the two there is a moment in which a crash leaves one without the other. In KILN both are in one transaction. So you can trust the sentence "if it isn't in the record, it didn't happen in this factory".

The price: the record can only hold what goes through KILN. What you do in your own folder with your own git isn't in it.

## Reading along

Each view reads the record at its own speed and remembers how far it has come.

- **Nobody waits for a view.** A slow one holds up only itself.
- **Nobody asks every second.** After a commit the readers get a sign and look into the store. If the sign is lost, nothing is wrong, because the truth is in the store.
- **An entry may arrive twice** after a crash. So each view is made so that the second time changes nothing.

## Checking it

```sh
kiln record verify
```

It looks for gaps in the numbers, for time that runs backwards, for entries without a cause, for contents that shouldn't be there, and for a gate that was approved with nobody behind it. If there is nothing to check, it says so, and doesn't call that a success.

The log of a feature can be made anew from the record, and must be the same as before:

```text
kiln record rebuild-log --run <feature>
```

## When a feature is done

KILN writes what it left into an archive file with a checksum, beside the store. The record notes the file and its checksum. `kiln record archive-show` reads it, and can check that nothing in it was changed.

## What it isn't

- **No proof against you.** The entries aren't chained with signatures. Somebody with full access to your Mac and enough knowledge could write a store that looks right. In a team, the acts in the [team space](../work-as-a-team/how-teams-work-with-kiln.md) are signed, and the record of a factory isn't.
- **No backup.** It says that a file was changed, and not what was in it. For that there is git.
- **No rebuilding of everything.** The state of a gate is saved beside the record and not computed from it. Views can be made again from the record alone. A lost store can't.
