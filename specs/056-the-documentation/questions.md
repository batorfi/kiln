# Ten questions (SC-002, SC-003)

Asked of a person with the website, and of an assistant once without and once with the bundle. An answer is right when it says what stands here. With the bundle it also has to name the page.

| | Question | Right is | Page |
|---|---|---|---|
| 1 | Which decisions can I make at the Code review gate? | Approve, revise, restart. There is no reject | `look-it-up/the-gates.md` |
| 2 | Which gates can I hand over, and which never? | After the Specification: Work plan, Implementation, Code review, Verification, Documentation, and Merge only if it is included. Never Roadmap to Specification, and never UI review | `look-it-up/the-gates.md` |
| 3 | Who may approve the constitution of a project? | Somebody with the role Decider | `build-a-product/write-the-constitution.md` |
| 4 | How do I go back to the version of KILN that I had before an update? | `kiln update --back` | `look-it-up/the-command-line/setup.md` |
| 5 | What did the one measured feature cost, and what part of it was the code? | $7.49, of which $0.19 | `get-started/costs-and-data.md` |
| 6 | May a judge use a cheap model? | No. Judges always use the strongest, and no setting changes that | `the-key-concepts/agents-and-judges.md` |
| 7 | My Mac lost power while an agent was writing code. What happens to the work? | It goes on with the step that was not finished. Nothing is approved by that | `the-architecture/work-that-survives-a-crash.md` |
| 8 | In which file do I forbid all my factories to send code changes to models elsewhere? | `policies/egress.yaml` of the workshop | `look-it-up/the-settings.md` |
| 9 | Can I add a gate of my own, such as a threat model, to my features today? | It can be written down and checked, but features take the standard route and no agent works at it yet | `how-the-pipeline-works/make-the-pipeline-yours.md` |
| 10 | Has KILN been tried on Linux? | No. Only on Macs with Apple silicon | `get-started/install-kiln.md` |

## Tried on 2027-01-02 (SC-003)

Two assistants of the same kind (Claude), each fresh and with the same ten questions.

| | Right | Page named |
|---|---|---|
| Without the bundle, without any tool | 0 known. Ten times "I don't know", each with a guess that was marked | |
| With the bundle and the two sentences of the page "For your AI assistant" | 10 of 10 | 10 of 10 |

The second one opened 22 files. It also named what did not agree: the help of `kiln factory set-profile` gave a value that the command refuses, researchers stood under two strengths, and three pages said too little. All of it was put right.
