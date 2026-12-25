# Contract: the place of every command

The list of FR-070 as it is planned. In the code it is `cli/src/places.ts`, and a test holds both to what exists. *There* means that the page has it today.

| Command | Place in the browser | Part |
|---|---|---|
| `owner`, `workshop start` | none: starts KILN | |
| `gate open`, `feature admit`, `feature next` | none: for scripts | |
| `record rebuild-log`, `record archive-show` | none: repairs the record | |
| `check` of KILN's own source | none: for scripts | |
| `status` | the frame and the overview | 1 |
| `needs` | Needs you | 2 |
| `gate brief`, `gate state`, `gate move`, `gate evidence`, `gate opinion` | Gate brief | 2 |
| `gate delegate arm`, `disarm` | Gate brief; Factory, Now | 2 |
| `unit steer`, `unit decide-risky` | Factory, Now; Needs you | 2 |
| `feature state`, `feature move` | Feature record; Factory, Now: *Send back* | 2 |
| `record show`, `status`, `verify` | Records | 2 |
| `notify set` | the overview: *Notify me about* | 2 |
| `roadmap` (all) | Factory, Roadmap | 3 |
| `director` (all) | Factory, Roadmap: *Ask the director*, proposals | 3 |
| `workshop register`, `retire`, `list` | Factories | 4 |
| `health`, `ack`, `snooze`, `bundle` | Health | 4 |
| `factory set-profile`, `check config`, `check config --apply` | Models & policy | 4 |
| `check model` | Models & policy: Models, Roles | 4 |
| `concept setup` | Models & policy | 4 |
| `team init`, `join`, `trust` with `confirm` and `restore`, `subscribe`, `publish` | Team space | 5 |
| `team members`, `rules`, `roadmap`, `adopt`, `claim`, `request`, `knowledge` | Team space | 5 |
| `team hand-over` | Gate brief: *Hand over to a colleague* | 5 |
| `team share`, `shared`, `research` | Bench, there | |
| `roster show`, `grant`, `revoke` | People | 5 |
| `init` | Setup | 6 |
| `doctor` | Setup, first step; Health | 6 |
| `brief`, `constitution`, `charter`, `design-system`, `decision`, `skeleton` | Factory, Foundations | 6 |
| `scan` (all) | Factory, Code | 6 |
| `explore` (all) | Explore | 6 |
| `wiki`, `note`, `research`, `candidate`, `spike`, `feed`, `concept` | Knowledge, Bench, Feed, Concepts: there, and what the test finds missing | 1 |
