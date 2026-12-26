# Data model: KILN in Zed, part 1

**Place**, as pages get it: `{file, from, to, commit, copy: "work" | "own", seal}`. Answer to *open*: `opened` | `moved {line}` | `changed {then, now}` | `gone` | `cannot compare` | `no copy` | `no editor` | `failed`.

**Finding** (record, in the verdict): `{text, basis, places?: [{file, from, to, found: true} | {file, from, to, found: false, why: "no file" | "no line"}]}`. Older verdicts have none and are shown as "named no place".

**Client** (workshop database): `name` (unique), `where: "here" | "elsewhere"`, `about: [factory or space]`, `allowedBy`, `allowedAt`, `endedAt?`.

**Copy** (workshop database): `factory or space` → `folder`, `namedBy`.

**Events** (workshop's own record). None has a field that could hold words of a question or an answer:

| Event | Fields |
|---|---|
| `client.allowed`, `client.changed` | name, where, about |
| `client.ended` | name |
| `client.answered` | name, tool, about, served (names of pages; files with lines and commit; ids of claims), held (yes or no), model and seconds for a question |
| `client.refused` | name, tool, about (where it is known), more (tries not noted before), why: `not allowed` · `not this one` · `rules` · `busy` · `no model` · `not known` |

A client that nobody allowed can write `client.refused` once a minute at most; the rest is counted.
