# Data: The release of KILN

## `release.json`, at the top of the package and beside it on GitHub

| Field | Meaning |
|---|---|
| `schema` | 1 |
| `version`, `commit`, `at` | `1.0.0`, the commit, its time |
| `form` | the form of a workshop that it writes |
| `needs` | `{ node, system: "darwin", chip: "arm64" }` |
| `files` | path → checksum, for each file of the package |
| `parts` | name, version and licence of each part of others |
| `checks` | what passed, with numbers |

Only in the one on GitHub: `package` and `demo` (`name`, `bytes`, `sha256`), `news` (lines), `wrong` (what is known), `withdrawn` (version → why).

## The person's folder

`~/kiln/kiln.json`: `{ form, wroteLast, look: "never" | "weekly", lookedAt, newest }`.

Copies before a change of form: `~/kiln/before/<version>-<time>/`. Put aside when going back: `~/kiln/aside/<version>-<time>/`. KILN deletes neither by itself, and says how large they are.

## Events in the workshop's log

| Event | When |
|---|---|
| `kiln.updated` | from, to, form before and after, by whom |
| `kiln.taken-back` | from, to, whether a copy was used, how many decisions are missing |

## An update, step by step

`asked → shown → fetched → checked → unpacked → tried → (copied → form changed) → link → starts again → runs`

Broken off before `link`: the old version counts, and the next one begins anew. After `link` and before `runs`: the launcher takes the old one again. Between `copied` and `link`: the copy is put back.

## What is left

`{ host, account: usd | null, key: usd | null, resets: "monthly" | … | null, at }`. Not kept.
