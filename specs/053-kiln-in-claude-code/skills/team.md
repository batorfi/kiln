---
name: team
description: 'KILN''s team space: who is in the team and may do what, what colleagues work on and shared, claims and requests. Use it for "who works on this", "does anybody already do that", "what did the team share", to claim work, ask a colleague for a review, or hand something over.'
---

# The team

| The person asks | Run |
|---|---|
| Who may do what here | `kiln roster show` |
| Who has claimed which work | `kiln team claim list --by <person>` |
| What do colleagues look into | `kiln team research list` |
| What did they share | `kiln team shared`, one of them `kiln team shared <id>` |
| Who asked me for something | `kiln team request list --by <person>` |
| What would my vote sign | `kiln team roadmap show <proposal>` |

`<person>` is the name that `kiln roster show` gives for the one you work with. If you do not know which it is, ask.

## Before work begins

1. Look at claims and at what colleagues look into. If somebody is at the same thing, say who and since when, and suggest to talk to them.
2. `kiln team claim make <item> --by <person>` says that they take it on. A claim informs others and keeps nobody out.

KILN shows what was fetched last. `kiln team subscribe --by <person>` fetches what is new.

## Everything that others see is prepared

Claims, requests, votes, shared notes and pages go to the team signed by the person, and cannot be called back from those who have them. So before you prepare one:

- show the exact text that will be sent, and to whom it goes
- look for names, customer data, keys and anything private in it, and say what you found
- say that `kiln team publish` sends what was signed, if KILN says that it is not sent yet

Votes, roles (`kiln roster grant`, `kiln roster revoke`) and members (`kiln team members`) change what people may do. Explain what changes. Do not advise for or against a person.
