# Implementation Plan: The release of KILN

**Branch**: `r32-release` | **Date**: 2026-12-29 | **Spec**: [spec.md](./spec.md)

## Summary

Eight design points:

1. **One module says where things lie.** Today 25 files each work out KILN's folders from where they stand. One takes their place, and everything else follows from it (R1).
2. **A package knows that it is one** by the list of the release at its top. Without this list KILN runs from source, with its places as they are (R1).
3. **The package is KILN's own source files and what they need**, in one archive. Nothing is translated. Made twice it is the same (R2, R3).
4. **Versions lie beside each other, and one link says which one counts.** Changing it is one step that cannot be done by half (R4).
5. **KILN starts again in its own place**: the same process, terminal and command. The new version proves itself first, and the old one is kept (R5).
6. **One number for the form of a workshop.** A newer KILN changes the form step by step and keeps a copy before. An older one refuses it (R6).
7. **One place fills in the factory** before a command begins, so 60 commands need no change (R7).
8. **The demo is a real workshop that is only read**, made by a real walk with played models, and shown by the pages that show any other (R8).

## Technical Context

**Language**: TypeScript on Node.js, ESM; plain JavaScript in the browser; `sh` for the installer. **New dependencies**: none. **Storage**: `~/.local/share/kiln` for the program, `~/kiln` for the person. **Testing**: `node:test`, scratch home folders, a played GitHub on this machine, packages with invented numbers, the installed Chrome without a window. No test reaches GitHub or OpenRouter. **Scale**: 19 MB packed, 2 versions kept.

## Constitution Check

| Principle | Status | Why |
|---|---|---|
| I, II. Judges | PASS | Untouched. The credit is looked at before a feature, so that no judge is replaced by a weaker one for want of money. |
| III. One lane | PASS | No version changes while a step runs. |
| V, VI. People decide | PASS | Updating, going back, removing and publishing each ask a person. Claude Code can only prepare them (r68). |
| VII. Everything is recorded | PASS | The change of a version stands in the workshop's log. A change of form keeps the old record. |
| VIII. Local by default | PASS, to be read closely | Three new ways out, each to one named host: GitHub when a person asks for a version or the demo, or switched on the weekly look; OpenRouter for what is left, only when the factory uses it anyway. Nothing of the workshop is sent. |
| IX. One committed state | PASS | Untouched. |
| X. Knowledge is context | PASS | The demo is apart from every knowledge base. |
| XI, XII. Portable, sovereign | PASS | The person's things are in one folder of theirs, and stay when KILN goes. |

Looked at again after the design: no change.

## Structure

```text
kiln/
├── packages/record/src/{places,release}.ts        # NEW: where things lie; which version this is
├── packages/cli/src/release/                      # NEW
│   ├── github.ts                                  #   the one file that calls GitHub
│   ├── install.ts, versions.ts, restart.ts        #   fetch, check, unpack, change the link; start again
│   ├── form.ts                                    #   the form of a workshop, its copy and the way back
│   └── source.ts                                  #   an update of a source folder
├── packages/cli/src/{update-commands,update-service,help,pick-factory,demo}.ts   # NEW
├── packages/workers/src/credit.ts                 # NEW: what the host says is left
├── packages/web/public/{version,demo}-page.js     # NEW; setup, Health and the start of a feature lead to them
└── release/                                       # NEW, not in the package
    ├── install.sh, launcher.sh                    #   what a person runs
    └── {make,look,try,publish,demo}.ts            #   for us
docs/start/                                        # NEW: five documents for newcomers
```

## Order of work

One branch, a commit after each part.

- **A. Where things lie**: one module, an installed KILN that writes nothing into its program
- **B. The package**: making it, looking through it, its list
- **C. Getting it**: the installer, the launcher, removing
- **D. A new version**: GitHub, updating, going back, the form, from source, the page
- **E. Finding one's way**: help, version, the factory that is meant, the credit
- **F. The demo**
- **G. The documents and the first page.** Their text is shown to the person
- **H. The whole suite, crash tests, a review for security, the trial of the package, the notes**
- **I. After a yes for each**: push, merge, publish 0.1.1, the newcomer, and the next version with what they stumbled over

## Risks

- **The checksum comes from where the package comes from.** It finds a broken download and not a stolen account at GitHub. The page that explains the line says so. Signing can follow.
- **A place that was forgotten.** A test runs the whole walk with a program folder that cannot be written to, and compares it file by file.
- **The new version does not start.** It is asked to open the workshop, reading only, before the link changes. If it ends at once, the old one takes over.
- **The person's own workshop runs from source.** Its places do not change, and a test holds that.
- **A file too many in the package.** It holds what a list of allowed places names and nothing else.
- **Setup takes longer than an hour** for somebody who does not know KILN. Only a person can show it: the newcomer tries 0.1.1 for that.
