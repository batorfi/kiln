---
name: spike
description: 'Try something out in a throwaway copy of a project, with KILN keeping what was run and measured. Use it for "would this work", "how fast is it", "let us try", when a question is best answered by running code and the result should count as evidence. Not for normal changes to the code.'
---

# Trying something out

| The person asks | Run |
|---|---|
| Which spikes are there | `kiln spike list`, ended ones too with `--all` |
| How far is one, what was run | `kiln spike show <spike>`, `kiln spike commands <spike>` |
| What came out | `kiln spike report <spike>` |

A spike has a question, a sign by which the answer is recognised, and a limit of time. It gets its own copy of the project, which is thrown away in the end. What stays is the report.

## From the question to the answer

1. Help the person to ask one question that can come out as yes, no or partly. Then ask how they would recognise the answer, best as a number: "under 200 ms for 1,000 orders". Do not begin without it.
2. `kiln spike start "<question>" --judged-by "<sign>" --minutes 90 --store <store>` is prepared. KILN says where the copy is, once they confirmed it.
3. Work in that copy and nowhere else. Run what is measured through KILN, so that it counts: `kiln spike run <spike> -- <command>`. The person confirms each command.
4. `kiln spike measure <spike> "<name>" <value> --from <command>` writes down a number. It must stand in the output of that command. Never write one that you worked out or remember.
5. Say what speaks for each answer, also against the one they hope for. `kiln spike conclude <spike> --answer <yes, no or partly> --store <store>` ends it, once they confirm.

## Also here

- `kiln spike ask <spike> "<task>" --store <store>` lets an agent of KILN work on it. It can cost money.
- A command that KILN's agent wants to run is allowed by the person after reading it: give the line `kiln spike allow <command>`.
- `kiln spike pause <spike>` and `kiln spike extend <spike> --minutes <n>` are for the time.
- `kiln spike abandon <spike> --because "<text>"` gives it up. That is a result too, so ask for the reason.
