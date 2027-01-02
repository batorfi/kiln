# Research: The documentation of KILN

Read on 2027-01-02. What is marked *to be tried* is a plan and not yet a fact.

## R1. Who makes the website

**Decision**: GitHub makes it, with Jekyll, its own tool for Markdown, and the ready-made theme [Just the Docs](https://github.com/just-the-docs/just-the-docs) 0.12.0 (MIT licence), named by its exact version. Our pages lie in `docs/site/`. A short workflow file tells GitHub to build that folder and nothing else.

The theme brings the list of parts, the search inside the browser and a layout for phones. Its search and its scripts come from the website itself. It can load diagrams and a counter of readers from others. Both stay off.

**Instead of**: publishing the folder `docs/` without a workflow file. GitHub offers only the root or `docs/` for that, and the design documents would be on the website. Another theme with more in it (Starlight, Docusaurus) needs Node packages and a build of our own.

**When it is published**: with each release, and when a person starts it by hand for a correction. The specification first said "follows the main branch" (FR-021). But main can hold what no release has (US6). So the website follows the releases.

## R2. The look, light and dark

The theme knows light and dark and does not follow the machine. **Decision**: our own style file sets KILN's colours as variables, and the dark ones when the machine is dark. *To be tried*, with the designs beside it.

## R3. A page

**Decision**: one Markdown file for each page, with the fields that the Open Knowledge Format, the theme and our checks need ([data model](./data-model.md)). Sources stand in the field `sources`, and footnotes in the text lead to them. Both the format and Jekyll read footnotes in the same way.

The format keeps the name `index.md` for lists. So the first page of a part is called like the part, `understand.md`, and lies beside its folder.

## R4. The bundle

**Decision**: `kiln/release/bundle.ts` copies the pages, adds their address and version, and writes an `index.md` for the whole and for each folder from the titles and descriptions. It changes no sentence. `make` puts it beside the package with its checksum. Version 0.2 of the format (the specification was read again on 2027-01-02; an earlier note here said 0.3). The file is called `kiln-docs.tgz` in every release, so that one address always leads to the newest; its first file says the version. A page without the field `type` would be allowed, and our check does not allow it.

## R5. Diagrams

**Decision**: drawn by `kiln/release/draw.ts` as SVG files with one look. A file holds its own colours for light and dark, so it looks right on the website and on GitHub. The words below it say the same.

**Instead of**: Mermaid. The theme loads it from another address (FR-020), it looks different from page to page, and it is hard to read on a phone.

## R6. Screens of KILN

**Decision**: one script walks the story in a scratch workshop with played models, as for the demo, and takes the pictures with Chrome without a window. Pictures of Zed are drawn.

## R7. The reference

**Decision**: made from `COMMANDS` and the lines of usage, as the skills of the plugin are. A test makes it again and compares. Gates, agents and settings are written by hand, and a test compares their names with the flow, the agent files and the schemas.

## R8. Checks

**Decision**: one test file looks at all pages: fields, links, parts of pages, commands with their options, words, sources, lines that Jekyll would take for its own (`{{`, `{%`), names and keys. The lines for the terminal in "Get started" are run, as today.

## R9. Seeing it before it is public

GitHub makes the website only once it is switched on. To see it before, this Mac needs Ruby 3 and Jekyll. The Mac has Ruby 2.6, which is too old. The person said yes to the download on 2027-01-02: Ruby 3.3 from Homebrew, GitHub's package of Jekyll, and the theme. They lie outside the repository.

What the preview on this Mac showed: GitHub's Jekyll has an old Sass, which does not know `rgb(0 0 0 / 35%)`. Settings with a pattern in brackets stand on lines of their own. Pages keep addresses with `.html`, so that the path to a picture is the same on GitHub, in the bundle and on the website. Theme files under `assets/` get no layout of ours.

The pictures of KILN's screens on the pages of parts 2 and 3 come with the script of part D (R6).

## R10. Sources for the "why" pages

Only what was opened and read is cited. Each source is given with what it measured and what its authors say it does not show. Found so far: on judging one's own work, two studies that agree and one that qualifies them; on speed, one study with a slowdown and its follow-up, which its authors call unreliable.

## R11. Two changes to KILN that came out of the writing

Writing the pages showed two things that were not as one would expect. The person decided both on 2027-01-02, for 0.1.1.

**Knowledge at the start of a feature.** No agent at a gate was given anything from the knowledge base. Now KILN gives the feature researcher up to four fitting pages, at most 12,000 signs together, found by words and without a model. What is restricted stays here when the model runs elsewhere. The record names the pages and holds no text of them. The later agents get `known.md`, as before. **Instead of**: pages for every agent, which would cost more at each step and could contradict the approved documents.

**The list of flows.** It said that Concept and Architecture "can be skipped". For a feature that begins at the Roadmap gate nobody is asked, so it no longer says so, neither in the terminal nor on the page Flows. And it no longer names `kiln check flow`, which an installed KILN refuses.
