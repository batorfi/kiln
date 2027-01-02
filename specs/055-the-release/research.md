# Research: The release of KILN

What is said here about KILN was read in its code or tried on 2026-12-29.

## R1. Where things lie

`kiln.config/`, `kiln.host/` and `knowledge/` are found from the place of the source file, in 25 files. Setup makes a home in the folder of the settings: `factories/`, `workshop/`, `notebook/`, `archive/` stand beside `models.yaml`.

**Decision**: `record/src/places.ts` gives `settings`, `host`, `factoryPages`, `workshopPages`, `code` and `delivered` (what KILN brings along, always in the program). With a `release.json` at the top of the program, KILN is installed:

| | From source, as today | Installed |
|---|---|---|
| settings | `kiln.config/` | `~/kiln/` |
| host | `kiln.host/` | `~/kiln/host/` |
| pages of the workshop | `knowledge/…` | `~/kiln/workshop/wiki/`, where setup puts them |
| delivered | `kiln.config/` | `<program>/kiln.config/` |

Another folder than `~/kiln`: the variable `KILN_HOME`, or the one that was chosen in setup, which stands in one line beside the versions.

**Instead of**: a setting in each command. One would be forgotten.

## R2. What is in the package

Tried: 1,168 files of KILN and `node_modules`, 124 MB, 19 MB packed. It runs write-protected and from any place. Two of the parts of others would run a script when they are installed. They work without it.

**Decision**: the source of the packages, the pages, the schemas, of `kiln.config` what is delivered (the texts of the roles, the levels, the rules), licences, and the parts of others as the lock file names them. Left out: the plugin, which Claude Code fetches from GitHub, and the settings of this repository itself (`models.yaml`, `providers`, `factories`); tests, fixtures, specifications, and 15 MB of maps and type descriptions. A list of allowed places decides, so a new folder is not in it until somebody puts it there.

Node does not run TypeScript files below a folder named `node_modules`. KILN's own files are not below one, because the package is not installed with npm. This is why it needs no translation.

## R3. The same package twice

**Decision**: a fresh copy of the commit, the parts of others fetched by the lock file without running their scripts, names in order, one time for all files, no owner, no extras of macOS, packed with Node's own `zlib`. Then made a second time and compared.

## R4. Versions beside each other

```text
~/.local/share/kiln/
  0.1.1/        the program, write-protected
  0.1.2/
  current  →    0.1.2
  home          the folder of the person, if it is not ~/kiln
~/.local/bin/kiln      a few lines that start current
```

**Decision**: unpack beside, check, write-protect, then put a new link in place of the old one with a rename. That happens or does not. The version before stays, older ones go. `~/.local/bin` is used by Spec Kit's installer too, so it is mostly known to the terminal.

**Instead of**: `/usr/local`, which needs a password.

## R5. Starting again

Node can put a new program in the place of a running one: `process.execve`, in 22.19 and in 24.1. Tried: the same process, the same terminal, the same words.

**Decision**: `kiln init`, `kiln owner` and `kiln workshop start` stop as they do at Ctrl+C, then start the new version in their place. Before that the new one is asked to open the workshop, only reading. It then has to say that it runs. If it ends before, its own launcher starts the version before and says why.

The page asks every second and goes on when the new number answers.

**Instead of**: a program that watches over KILN. It would be one more thing that runs.

## R6. The form of a workshop

No record of KILN says which KILN wrote it. The parts of the record that belong to the library have their own number.

**Decision**: `~/kiln/kiln.json` with one number for the whole, now 1, and the version that wrote last. A home without this file has form 1. A newer KILN has a list of steps from form to form. Before the first step it copies the databases, the settings and the log, with everything stopped. Working copies of code are not copied: they are git's.

Going back: with the same form only the link changes. With another one the copy takes the place of the new, the new is put aside and not deleted, and what was decided since is read from both logs and named first.

Version 0.1.1 has no step. The way is tested with an invented form 2.

## R7. The factory that is meant

`recordOf()` finds the only factory for commands that read. Others want `--store`.

**Decision**: before a command begins, one function looks whether it takes a store and none is named. With one factory it fills it in. With `--in` it finds it. With several it names them and ends. Which commands take a store is read from the list of commands, which a test holds to be whole.

A word that is not known: the nearest one by the number of changed letters, at most two.

## R8. The demo

A file from r28 exists, from a walk before the gates had documents. The pages can read the record of a factory that does not run, since r61.

**Decision**: a tool walks a feature with a screen through all gates in a scratch workshop, with played models and written answers: a tea shop, Mara and Ben. What comes out is a whole home: record, documents, courses of steps, costs. It is packed like the program and unpacked to `~/.local/share/kiln/demo`. `kiln demo` opens the same front door on it, with one rule before all others: only reading is answered. No owner runs, no model is asked.

**Instead of**: the rehearsal. It holds the decisions of a real person.

## R9. What the account has left

Read on 2026-12-29 in OpenRouter's documents ([credits](https://openrouter.ai/docs/api/api-reference/credits/get-credits), [key](https://openrouter.ai/docs/api/api-reference/api-keys/get-current-key)): `/api/v1/credits` gives what was bought and what was used. In an organisation only some keys may ask. `/api/v1/key` gives the limit of the key and what is left of it.

**Decision**: ask both with the key that the requests use, when setup binds a model there, when a feature is about to begin, and when a person presses "Ask again". The smaller one counts. No answer, or a refusal: "KILN does not know". It never stops a feature from beginning. The answer is shown and not kept.

## R10. GitHub

Without an account: `releases/latest/download/<file>` gives the newest published file, and a version by its tag. A version for trying is not "latest".

**Decision**: `release.json` is asked for first. It names version, checksum, size, form, oldest Node, news, and versions that were withdrawn. Only this host and the one it passes on to are called, 200 MB at most, no word of the workshop in the request.

From source: `git fetch`, then only forward, only on `main`, only without changes. The parts of others are fetched again when the lock file changed.

## R11. Publishing

`gh` is there and signed in on the person's machine. **Decision**: the command wants the number typed in a terminal, refuses Claude Code (r68), refuses a package that was not tried, makes a draft, uploads, looks at what arrived, and only then makes it public.
