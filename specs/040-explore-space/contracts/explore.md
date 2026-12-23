# Contract: `kiln explore`, the explorer's reply, and the language readers

## Commands

All take `--by <person>`, `--home <dir>` and `--json`. `<space>` may be left out when there is only one. Exit codes: 0 done, 1 refused or failed, 2 wrong usage. Commands marked ● need a model.

```text
kiln explore open <repository> [--name <name>] [--exclude <folder>]...   # clone, profile, estimate; starts no scan
kiln explore list
kiln explore scan [<space>] [--background] [--no-model]                  # fetches the current commit first
kiln explore status [<space>]
kiln explore map [<space>] [<module>]
kiln explore hotspots [<space>]  |  tests [<space>] [--setup <command>] [--env <NAME>]... [--yes]
kiln explore ask [<space>] "question"                                    ●
kiln explore entries [<space>] [<word>]                                  # what can be traced
kiln explore trace [<space>] <entry | file:line>                         ●
kiln explore questions [<space>]                                         # your own
kiln explore keep <question> [--as <page>]
kiln explore correct [<space>] <page> --replaces "text" --with "text"
kiln explore forget <question> | --all
kiln explore model [<space>] [<id>] [--allow-remote]
kiln explore remove <space> [--keep-knowledge <dir>] [--yes]
kiln init --from-space <space>                                           # in the terminal
```

- **`open`** refuses a folder without git or without commits, and a home inside the repository. For a repository that already has a space, it names that space.
- **`scan --no-model`** leaves out the understanding pass. Without a model this happens by itself, and the pages say so.
- **`remove`** lists what goes and exits 1 without `--yes`.
- **`model --allow-remote`** shows what would leave, and to whom, before it records the choice.
- **Commands for gates, features or roadmaps** given a space answer: `this is an explore space: it has no roadmap and no gates. To adopt the factory: kiln init --from-space <name>`.
- **`init --from-space`** also works for a factory that exists already. It lists the names it did not copy and the pages that have drifted.
- **Citations** print as `path:line`. With `--json`: `{file, from, to, commit}`. r44 builds on this form.

## An answer in the terminal

```text
The discount is decided in the order service, before tax is added.

  inferred   Orders over 100 get ten percent off.
             src/orders/price.py:41-44
  measured   src/orders/checkout.py calls apply_discount, defined in src/orders/price.py:38.
             src/orders/checkout.py:87
  not confirmed   The rate can be changed per customer.   (the quoted text was not found)

Not looked at: 212 files in Java (not parsed). Commit 1abf3d1. Private to you: kiln explore keep q-7f3a
```

## The explorer's reply

```json
{
  "answer": "two or three sentences",
  "claims": [
    { "text": "…", "source": 3, "quote": "exact text from that source" },
    { "fact": { "kind": "calls", "from": "checkout", "to": "apply_discount" }, "source": 5, "quote": "…" }
  ],
  "unknown": ["what the sources do not say"]
}
```

A trace has `steps` in place of `claims`, each also with `does`, `target` and `why`. The description of a step is always the model's, so *inferred*. What can be *measured* is the call that leads to it, and KILN writes that line itself.

| KILN does | Because |
|---|---|
| finds the quotation and works out the lines | FR-022 |
| ignores any label or line number in the reply | FR-021 |
| writes the sentence of a confirmed fact itself | R9 |
| with no confirmed claim, answers "I do not know" and lists what was read | FR-023 |
| asks once more for a reply in the wrong form, then says that it failed | |

## What a language reader returns

```ts
interface LanguageReader {
  languages: string[];
  extensions: string[];
  read(path, text): { imports: Import[]; definitions: Definition[]; calls: Call[]; declares: string[] };
  resolver(index): Promise<(imp, from) => Resolution[]>;   // made once for a repository
  isEntry(path, facts): boolean;
}
type Resolution = { file } | { folder } | { external } | { local: true } | { unresolved: why };
readManifests(paths, read): Promise<{ packages, thirdParty, problems }>;   // all languages, with file and line
```

Every item carries its line. A reader never throws on a file: one it cannot read is counted as *not parsed*, with the reason.

## Entry points recognised

| Kind | Python | Rust | C# | Go | TypeScript, JavaScript |
|---|---|---|---|---|---|
| HTTP | FastAPI, Flask, Django | axum, actix-web | ASP.NET attributes, `MapGet` and others | `net/http`, chi, Gin, Echo | Express, Fastify, NestJS |
| Job | Celery, APScheduler | — | hosted services, Hangfire | `robfig/cron` | `node-cron`, NestJS schedules |
| Event | Celery and Django signals | — | MediatR, MassTransit | — | `on(…)` listeners, NestJS events |
| Command | `__main__`, declared scripts | `main`, declared binaries | `Main`, top-level programs | `main` packages | `bin`, files that begin with `#!` |

Anything else can be traced from `file:line`.
