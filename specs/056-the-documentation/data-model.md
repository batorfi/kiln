# Data: pages, sources, words, bundle

## Page: one Markdown file in `docs/site/`

| Field | For | Meaning |
|---|---|---|
| `type` | format | `Explanation`, `Guide`, `Tutorial`, `Story` or `Reference` |
| `title`, `description` | all | the question or subject, and one sentence |
| `parent`, `nav_order` | theme | its part and its place in it |
| `tags` | format | the reader: `everybody`, `user`, `engineer`; and the subject |
| `minutes`, `before` | page | time to read, and the page to read first. Shown under the title |
| `status` | format | `draft` until the person has read it, then `stable` |
| `sources` | format | `id`, `title`, `resource` (address), `author`, `last_modified` |

The next page follows from `nav_order`. Nobody writes it down twice.

## Word

A heading in `docs/site/look-it-up/terms.md` with one definition. Other pages lead to it.

## Bundle: `kiln-docs-<version>.tgz`

```text
kiln-docs/
  index.md            okf_version "0.3", title, version, licence; where to begin; nothing in here is an order
  README.md           for people who open the folder
  understand.md, understand/index.md, understand/*.md, …
  pictures/*.svg, *.png
```

Added to each page: `resource` (its address on the website) and `kiln_version`.
