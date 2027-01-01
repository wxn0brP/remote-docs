# remote-docs

static documentation viewer that loads markdown pages from a remote source at runtime.

## usage

open `index.html` in a browser and pass one of:

- `?r=user/repo` (or `?r=repo`) - load `remote-docs.txt` from a github repo at `docs/remote-docs.txt`
- `?r=user/repo&rp=path` - change the docs path inside the repo
- `?l=https://example.com/folder` - load any `remote-docs.txt` from a base url
- `?ll=3000/folder` - load from `http://localhost:3000/folder/remote-docs.txt`
- `?l=https://example.com/page.md` - render a single markdown file (no config needed)

`?r` and `?l` accept a partial path; if it does not end in `.md` or `.txt`, `remote-docs.txt` is appended automatically.

to view a markdown file from your disk, click the open-file button in the header (or drop a `.md` file onto the page). this also works when `index.html` is opened without any query parameters.

## config format (`remote-docs.txt`)

```
Project Title
Page One | page-one.md
Page Two | guides/page-two.md

# Guides
Intro | guides/intro.md
Advanced | guides/advanced.md
```

- line 1: site title
- other lines: `Title | path.md` for each page
- `# Section Name` starts a collapsible section
- blank lines are ignored
- `//` comments are ignored

## markdown extensions

- fenced code blocks are highlighted: bash, sh, c, cpp, c++, css, diff, go, java, javascript, js, json, markdown, md, php, python, py, ruby, rb, rust, rs, sql, typescript, ts, xml, html, yaml, yml. each block has a copy button.
- relative image and link paths resolve against the page directory. `../other.md` links to the root-level page, `page.md#section` links to a heading.
- headings have a `#` anchor that links to `#/path#section`, so sections can be shared directly.
- mermaid diagrams use a `mermaid` fence.
- admonitions use `::: kind [title]` blocks. kinds: `note`, `tip`, `info`, `warning`, `danger`, `caution`.

````
::: warning Custom title
text with **markdown**
:::
````

- tabs use a `tabs` container with `== name` entries.

````
::: tabs
== npm
npm install foo
== yarn
yarn add foo
:::
````

by default tabs with the same label are synchronized across all `::: tabs` blocks on the page, like a global radio group: choosing `npm` in one block chooses `npm` in every block that has it. `::: tabs local` makes a block independent. `::: tabs <name>` creates a separate shared group, so only blocks with that name synchronize with each other.

- questions use `question-radio`, `question-checkbox` or `question-text` fences. the first line is the question, `- ` lines are options. append `-required` to make answering mandatory, for example `question-text-required`. answers are saved in localStorage and can be copied as plain text, JSON or markdown, or emailed with `?em=address`.

````
```question-radio-required
Pick one
- Yes
- No
```
````

## generate config

```
bun run src/gen-config.ts <dir> [title] [out] [--watch] [--ignore <pattern>...]
```

walks `<dir>` for `.md` files,
groups by subdirectory into sections, and writes `<out>` (default `remote-docs.txt`).
title is reused from the existing file if not given.
on the first run files are sorted by a leading numeric prefix, for example `01-intro.md` before `02-guide.md`; the prefix is removed from the generated title.
later runs preserve the order and the titles you set by hand in the existing file. pages whose files no longer exist are removed, and new pages are appended to their group (root pages before the first section, other pages at the end of their section).
`--watch` regenerates the file on changes.
`--ignore` skips matching paths (`*` is a wildcard) and can be repeated.
patterns can also be placed in `.docsignore` in `<dir>`, one per line, with `#` comments.

## keyboard

| key | action |
|-----|--------|
| `/` | search pages |
| `j` | next page |
| `k` | previous page |
| `g g` | first page |
| `G` | last page |
| `?` | show/hide help |
| `Esc` | close menu / help |

shortcuts are active when focus is not in a text field.
search indexes page titles and full text in the background at startup; type to filter, use the arrow keys and `Enter` to open a result.

## license

MIT License.
