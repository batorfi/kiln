# Research: Explore space (r43)

Findings are from reading and running the code on `main` at 1abf3d1. Paths are under `kiln/packages/`.

## R1. What exists, and what is wrong with it

| Finding | How it was found | Effect |
|---|---|---|
| `scan/src/git.ts` sets no output limit and turns every error into an empty string | ran it: git printed 26,557,574 bytes, the scan saw 0 | above 1 MiB of `git log`, history and hot spots are **silently empty** |
| `durable/src/tasks/baseline.ts` has the same limit, and no time limit | ran it: a command that prints 3 MB and exits 0 is *failing* | noisy test suites are reported as broken |
| The scan reads files from disk but cites the commit | read `inventory.ts`, `structure.ts`, `profile.ts` | unsaved work is cited as committed |
| The understanding model labels its own page `measured` | `task.ts`, `codebase-understanding.md` | breaks FR-021 |
| Modules are top-level folders, and only JavaScript and TypeScript imports are followed | `structure.ts` | a repository with everything under `src/` is one module |
| Hot spots count changes only | `synthesis.ts` | FR-015 |
| Every page counts as drifted as soon as any commit is made | `pages.ts` | FR-028 would be noise |
| Files are staged for the understanding model with any secrets in them | `workspace.ts` | FR-041 |
| File pairs are counted for every commit, whatever its size | `repository.ts` | one commit with 10,000 files makes about 50 million pairs |

All are fixed in the scan, so factories gain too.

## R2. Reading without touching

**Decision**: a space keeps its own clone of the repository, made with `git clone --no-hardlinks` and with its remote removed (built differently, with the same promises: a fetch into an empty bare repository; see notes.md). Everything reads the clone at one commit. The original is touched only to clone or fetch from it, with git's optional locks, on-demand downloads and prompts turned off and the user's git settings ignored.

**Why**: checked on a scratch repository. Content, inode, times and link counts of every file, `.git` included, were the same before and after a clone and a fetch. Uncommitted and untracked files do not come along. With no remote, nothing can be pushed.

**Rejected**: a worktree (adds an entry to the repository); `git archive` (leaves out `export-ignore` files, checked, and has no history); hard links (change the originals' link count).

**Costs**: disk space for a second copy, shown before opening. Submodules and large-file contents are not fetched, and are listed as not read. A shallow history stays shallow.

A factory's scan keeps its own checkout, but reads content from the commit too.

## R3. Parsing six languages

**Decision**: a small lexer per language family in `scan/src/lang/`, behind one interface. It blanks out comments and strings, then reads declarations, imports and calls. No new dependency.

| Language | Modules from | Dependencies from | Third-party packages from |
|---|---|---|---|
| TypeScript, JavaScript | each `package.json`, workspaces | `import`, `export … from`, `import()`, `require`; relative paths, workspace names, `#` imports, `tsconfig` paths | `package.json` |
| Python | `pyproject.toml`, `setup.cfg`, `setup.py`; import packages, including `src/` layouts | `import`, `from … import`, relative imports | the same files, `requirements*.txt` |
| Rust | each `Cargo.toml`, workspace members | `use` with groups, `mod`, `crate::`/`super::` paths, path dependencies | `Cargo.toml` |
| C# | each `.csproj`, `.sln` | `ProjectReference`; `using` matched to the projects that declare the namespace | `PackageReference` |
| Go | each `go.mod`, `go.work` | `import` paths: the module's own path plus the folder, local `replace` lines | `go.mod` |

- **One declared package of a language, or none**: its parts are the folders directly under its source root. The same holds for a package that contains other packages, and for one with more than half of the code and more than 50 code files (added while building: KILN has three `package.json` files, and was shown as one box of 1,014 files). The map says which rule was used (FR-013). In Go every folder is a package of its own, so `cmd/`, `internal/` and `pkg/` are opened one level further.
- **Not resolved**: an import that names something inside the repository but leads nowhere, or a namespace that several projects declare. Counted and listed, never guessed.
- **Known limits, stated on the map**: names built at run time, Rust macros, C# names written in full without `using`, conditions in build files. Go files for every platform and build tag are read together.

**Why no parser library**: `DEPENDENCIES.md` asks each one to earn its place. `tree-sitter` would add a runtime and six grammars, for a job that needs imports and declarations rather than whole syntax trees. The interface allows a change later.

**Proof**: beside hand-made repositories, the lexers are compared with the languages' own tools where these are installed: Python's `ast` module, `cargo metadata` and `go list`. All are on this machine (Go and .NET since 2026-12-23). C# has no such ready list, so its project references are compared with `dotnet list reference`, and its namespaces rest on hand-made cases. C# and Go are also tried on one public repository each. Go is the easiest of the six: an import path names its folder exactly.

## R4. Complexity

**Decision**: the sum of nesting depth over the lines of code of a file, without comments and blank lines. Depth comes from indentation, with the file's own indent step. A hot spot ranks high on changes **and** on complexity: files are ordered by the product of the two ranks. The page shows both raw values and explains the method in two sentences.

**Why**: it works for any text language and a person can recount it. **Limit**: unusual formatting misleads it, and a renamed file starts a new count. Both are stated.

## R5. The map

**Decision**: Mermaid blocks in the pages, as `factory-wiki.md` §6 already asks, each with a sentence and a list of links that say the same. Obsidian draws them without a plugin. More than 40 modules are grouped by folder, with one map per group. Every group, omission and file not parsed is counted under the drawing.

Data stores and external systems come from configuration, schema files and known client packages. They are marked *measured* only where a package or file proves them.

## R6. Where the code lives

**Decision**: a new package `explore`, a layer that `checks/boundaries.json` already reserves. It needs two more imports there: `scan` and `bench`. Its files are `<host dir>/explore/<name>/`; `--home` puts them elsewhere. A place inside the explored repository is refused, after resolving links.

A space has its own small `config/`, because the model and policy code reads one. It copies the workshop's local providers and models if there is a workshop, and is `local-only`. Without one, the first command that needs a model checks the installed local models as `kiln init` does. Opening and mapping never need a model.

## R7. Running, and giving way

**Decision**: the command that needs the space opens its store and serves it for as long as it runs. A second command finds it through the existing channel. So a question can be asked while a scan runs, and there is never a second writer. Nothing stays in the background unless the person starts `kiln explore scan --background`.

**Giving way (FR-006)**: today priority holds within one process only. Each factory owner now keeps a small file in `<host dir>/lane/` while feature or gate work waits for or uses a model. A space looks there before every reply and waits. A file whose process is gone is ignored. Feature work therefore waits for one reply at most.

## R8. Asking

**Decision**: a question is a private session of r34's `kiln.bench` task, of a new kind `explore`. Private storage, waiting, stopping, resuming and numbered sources come with it. The session reads the clone at its commit and the space's pages, through r34's source reader. A new role, `explorer`, has the tools `list-sources`, `read-source` and `search-sources`, and nothing else.

KILN first searches by the question's words, in names, definitions and pages, and gives the model the best places. This matters for local models with 8,192 tokens.

**Not reused**: `kiln wiki query`. It cites pages only and writes the question into the record.

**Checking (FR-022)**: every claim must quote its source. KILN finds the quotation in that file at that commit and **works out the line numbers itself**; the model's own line numbers are not used. A claim whose quotation is not found is shown under *not confirmed*, without a citation. As in r34, this proves that the place says this, not that the conclusion is right. The answer says so.

## R9. *Measured* and *inferred*

**Decision**: a model's sentence is always *inferred*. Beside it, the model may name a fact for KILN to check, in one of four forms: *A imports B*, *A calls B*, *X is defined at*, *X has the value*. If KILN's own index confirms it, **KILN writes that sentence** and labels it *measured*. If not, it is dropped.

**Why**: a label on the model's own words would vouch for wording that nobody checked.

The understanding pass changes in the same way: its pages are *inferred*, and the parts KILN lists itself are *measured*.

## R10. Tracing

**Decision**: a session like a question, whose answer is a list of steps. KILN keeps an index of definitions and of entry points: HTTP routes, scheduled jobs, event handlers and commands of common frameworks, listed in the contract. Any `file:line` also works as a start.

A step is *measured* only if the call stands at the quoted place and leads to exactly one definition through resolved imports. Otherwise it is *inferred*, with the model's reason. If the next step does not follow from the last, KILN shows a gap. KILN draws the diagram from the checked steps.

## R11. Keeping, correcting, drifting

- **Keep** writes `pages/answers/<name>.md` and its index line in one commit of the knowledge base, then the event. Both are keyed by the answer's digest, so a retry makes no second page.
- **A correction** is kept as its own record with the page and the statement it replaces. Every write of a page puts its corrections back on top as *from a person*. They are also given to every later question about that page or file.
- **Drift**: each citation keeps the digest of the cited lines. A page has drifted when a cited passage is no longer in the file, and a module page when the module's files changed.

## R12. Secrets

**Decision**: one filter on everything that leaves the clone for a model or a page. It replaces values with `[secret withheld]` and keeps the location. It uses the existing detector (`findSecretLike`), also for the understanding pass. **Limit**: it finds known shapes and `password = …` forms, not every secret.

## R13. The baseline in a space

**Decision**: `kiln explore tests` shows the commands and exits. `--yes` runs them, in a second copy that is deleted afterwards. The process gets only a short list of variables (`PATH`, `HOME`, language and temporary folder), plus those the person names with `--env`.

A fresh copy has no installed packages, so the person can give a `--setup` command such as `npm ci`. KILN says that it may use the network. Test commands are found for all six languages.

**Limit**: the code runs as the person and can read their files. KILN says so. This is not a sandbox.

## R14. A factory from a space

**Decision**: `kiln init --from-space <name>`, and an offer when a space for the same repository exists. It copies pages, corrections, raw scan facts and baseline, checks each copy's digest, commits them to the factory's knowledge, and then records `explore.adopted` with the commit. A name already in use there is listed and not overwritten. Private questions live in another store, so they cannot come along.

The step counts as the scan at that commit, so nothing is repeated. Drift is computed at once. The constitution, territory and Roadmap gate run as always.

## R15. Constitution

No amendment is needed. A space has no gates, so nothing in it can settle one. `local-only` is the default and stays so until a person changes it for that space. One unit runs at a time in a space. The change to the reserved layer is a widening that the boundary check makes visible.
