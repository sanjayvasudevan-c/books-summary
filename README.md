# CIT Library — Book Summaries

Book information for the Chennai Institute of Technology library app: a summary, the chapter list, study info, and hooks and hotspot concepts for the app's reels and quote feeds. It covers every distinct title in the library's accession register.

## What's here

```
CATALOG.md                 progress, plus links to every department
books/<Department>/
  README.md                index of that department's books
  <Title_ID>-<slug>.md     one readable page per book
  <Title_ID>-<slug>.json   the same book as JSON (for the app)
data/
  books.json               every book in one file (load this in the backend)
  titles.csv               the cleaned catalog: one row per distinct title
  CIT_Library_Organized.xlsx   the cleaned accession register (Titles, Copies, Book Details, ...)
graph/                     knowledge graph of books and concepts (added later)
SCHEMA.md                  what each field in a book entry means
scripts/                   scripts that build the files above
```

## Each book entry

| Field | What it is |
|---|---|
| `summary` | 3–5 sentences: what the book is, who it's for, how it's organised |
| `chapters` | Table of contents, checked against the web where possible |
| `key_topics`, `prerequisites`, `difficulty`, `subjects_served` | Study info |
| `best_for`, `hook`, `mood_tags` | Short lines and tags for app cards and feeds |
| `hotspot_concepts` | 3–5 ideas from the book that would make good 30-second reels |
| `interesting_facts` | True, interesting things about the book, its author or its subject |
| `similar_in_library` | Related titles that this library actually has |
| `verification` | `verified` (chapters from a real table of contents), `partial` or `unverified` |
| `catalog` | Title, authors, publisher, year, department, ISBN-13 and number of copies, from the register |

`Title_ID` (for example `T0001`) is the same everywhere: in the Excel register, `titles.csv`, the JSON files and the Markdown pages.

## Using it in the app

```python
import json
books = json.load(open("data/books.json", encoding="utf-8"))
by_id = {b["title_id"]: b for b in books}
```

## Notes

- Summaries, hooks and facts were written by AI (Claude) and checked against web sources where possible. Rows marked `unverified` or `partial` should be reviewed by the librarian before students see them.
- All text is in our own words. Quotes are kept short and credited.
- The original accession register is not changed; `data/CIT_Library_Organized.xlsx` is a cleaned copy.
