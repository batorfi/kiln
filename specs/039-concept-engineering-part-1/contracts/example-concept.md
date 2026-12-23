---
type: concept
concept: offline-capture
status: approved
owner: human@ana
version: 1
approved-by: human@ana
approved-at: 2026-12-23
last-idea: 13
origins: ["external", "factory-produced", "human research"]
maturity: decided
---
# Offline capture

*Part of the [[concept-map]].*

An inspector can record any defect without a connection, and nothing they record is ever lost. The phone holds the
record until the office has it. When two inspectors change the same defect while offline, the product keeps both versions
and a person decides between them. ^i1

*Scope: recording defects on a phone and sending them to the office. What the office does with them is described in
[[defect-reports]].*

## Why it is needed

Building inspectors work in basements, plant rooms and lift shafts, where there is often no signal. An app that waits for
a connection stops the inspection. An app that quietly drops a note does worse, because a missing note can become a legal
problem for the inspection company. ^i2

We assume that inspectors often finish a site before they are online again. This has no source yet, and it matters: it
decides how much a phone must be able to hold. ^i3

## Principles

**Recording never waits.** Taking a photo, writing a note and marking a place all work the same with or without a
connection. Only sending to the office needs one. ^i4

**The phone is responsible until the office confirms.** A record stays on the phone until the office has confirmed that
it arrived. At every moment, exactly one side is answerable for it. ^i5

**A person settles a conflict.** The product never decides which of two notes is right. It shows both, with their authors
and times. ^i6

## How it works

Ana inspects a boiler room with no signal. She photographs a cracked valve, adds a note and moves on. The app marks the
defect as *not sent yet*, so she can see what the office does not have. Back at her car, the phone connects and sends the
defect. The mark disappears once the office has confirmed it. ^i7

That same morning Ben, also offline, changed the note on the same valve. When both phones have connected, the office sees
one defect with two versions. The site's lead inspector reads both and chooses one, or writes a third. The versions that
were not chosen stay in the defect's history. ^i8

This approach has a precedent. Research on local-first software describes keeping edits from several devices side by side
and merging them later, without a central server deciding. ^i9

## How it connects

Offline capture serves the promise in the [[vision]] that an inspection never waits for technology. ^i12

It supplies the defects that [[defect-reports]] turns into a signed report. A report can include only defects that the
office has confirmed, so an inspector sees what is still missing before signing. ^i10

It depends on [[site-access]] to know which inspectors share a site, and so whose versions of a defect can meet. ^i13

## What it is not

It is not a way to work on office data without a connection. An inspector can record on site, but cannot search old
reports or plan visits offline. ^i11

## Open questions

- How long may a phone go without sending before someone is told?
- What happens to unsent records when a phone is lost?

## Sources and origins

| Idea | Origin | Wording | Source |
|---|---|---|---|
| i1 | from you (ana) | written up by concept-maker, accepted by ana | |
| i2 | from you (ana) | ana | |
| i3 | from you (ana); assumption | written up by concept-maker, accepted by ana | none yet |
| i4 | from you (ana) | ana | |
| i5 | suggested, accepted by ana | concept-maker, accepted by ana | |
| i6 | from you (ana) | written up by concept-maker, accepted by ana | |
| i7 | from you (ana) | written up by concept-maker, accepted by ana | |
| i8 | from you (ana); suggested, accepted by ana | written up by concept-maker, accepted by ana | |
| i9 | from research, taken in by ana | written up by concept-maker, accepted by ana | https://example.org/local-first, read 2026-12-20: "changes from each device are kept and merged later" |
| i10 | from you (ana) | written up by concept-maker, accepted by ana | |
| i11 | from you (ana) | ana | |
| i12 | from you (ana) | written up by concept-maker, accepted by ana | |
| i13 | suggested, accepted by ana | concept-maker, accepted by ana | |

**In one sentence:** inspectors record what they see wherever they are, and nothing they record can disappear.
