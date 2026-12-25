# Data model: The whole of KILN in the browser

No new event types are planned. Every act commits what the terminal commits today. Nothing in a factory's store changes its shape.

## Kept by the workshop

| What | Where | Fields |
|---|---|---|
| **Address** | `front-door.json` in the workshop's folder, readable by the person only | port, secret, version |
| **Visit** | workshop database, table `visit` | person, last seen (time), for each factory the number of the last event seen |
| **Last factory** | the same table | the factory whose page was opened last |

A visit is moved forward when *Coming back* is closed or something is decided, not when a page is merely opened. Clearing it loses nothing but the starting point.

## Held in memory

**Frame**, for each factory: identity, name, state (`working`, `waiting`, `idle`, `being set up`, `not running`, `cannot be read`), what it does in one line, open gates, last event number. For the workshop: how many things wait, how many fed items wait, how many problems, memory in use or *unknown*.

**Read model of a factory**, built from the record (R5):

| Field | Today | Then |
|---|---|---|
| open gates | the last one | all: gate, feature, name, since when |
| running step | yes | yes, with model and place |
| features | names, gates and steps since start | name, state, outcome, dates, counts. Details are read on demand |
| last event number | no | yes, so that nothing is counted twice |

## Passed between page and front door

**Confirmation**: what would happen, in words and fields, and a digest of exactly that. The second request carries the digest. The digest covers the state that the act depends on: the text of a proposal, the file of a factory's settings, the roles of a person, the commands of a test run.

**Refusal**: a code, a sentence for the person, and, where one field is meant, its name.

**Work that takes long**: an identifier, a state (`waiting`, `running`, `done`, `failed`, `stopped`), how far it is, and since when. It is read from the record, the space or the setup file, and not kept again.

**Place of a command**: command, page, act, part of this row; or command and reason (`starts KILN`, `for scripts`, `repairs the record`).

## States of a foundation

`not begun` → `drafting` → `to read` → `approved` → (`amended`, again `approved`). *Later* for the walking skeleton until the first roadmap is approved. Taken from the record and the files, not stored.
