"""Export book summaries into this repo.

usage (from the repo root):
  python3 -I scripts/export_books.py <summaries_dir_with_jsonl> <titles_for_summary.csv>

Writes:
  books/<department>/<Title_ID>-<slug>.json   one machine-readable file per book
  books/<department>/<Title_ID>-<slug>.md     the same book as a readable page
  books/<department>/README.md                index of that department
  data/books.json                              all books in one file (for the app backend)
  CATALOG.md                                   progress + links to every department
"""
import csv
import glob
import json
import os
import re
import sys

summ_dir, titles_csv = sys.argv[1:3]
ROOT = os.getcwd()

with open(titles_csv, newline="", encoding="utf-8") as f:
    titles = {r["Title_ID"]: r for r in csv.DictReader(f)}

entries = {}
for path in sorted(glob.glob(os.path.join(summ_dir, "*.jsonl"))):
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                e = json.loads(line)
            except json.JSONDecodeError:
                continue
            if e.get("title_id") in titles:
                entries[e["title_id"]] = e


def slug(text, n=60):
    s = re.sub(r"[^a-z0-9]+", "-", (text or "").lower()).strip("-")
    return s[:n].rstrip("-") or "book"


def dept_dir(d):
    first = (d or "General").split(";")[0].strip() or "General"
    return re.sub(r"[^A-Za-z0-9]+", "-", first).strip("-") or "General"


def bullets(items):
    return "\n".join(f"- {x}" for x in items) if items else "_Not available._"


def page(e, t):
    lines = [f"# {e.get('title') or t['Title']}", ""]
    meta = [
        ("Authors", e.get("authors") or t.get("Authors")),
        ("Publisher", t.get("Publisher")),
        ("Year", t.get("Year")),
        ("Department", t.get("Department")),
        ("ISBN-13", t.get("ISBN13")),
        ("Copies in library", t.get("Total Copies")),
        ("Difficulty", e.get("difficulty")),
        ("Verification", e.get("verification")),
    ]
    lines += ["| | |", "|---|---|"] + [f"| **{k}** | {v} |" for k, v in meta if v]
    lines += ["", f"> {e['hook']}" if e.get("hook") else "", ""]
    lines += ["## Summary", "", e.get("summary") or "_Not available._", ""]
    if e.get("best_for"):
        lines += [f"**Best for:** {e['best_for']}", ""]
    lines += ["## Chapters", ""]
    ch = e.get("chapters") or []
    lines += ["\n".join(f"{c}" if re.match(r"^\d", str(c)) else f"- {c}" for c in ch) if ch else "_Table of contents not found._", ""]
    if e.get("edition_note"):
        lines += [f"_{e['edition_note']}_", ""]
    lines += ["## Key topics", "", bullets(e.get("key_topics")), ""]
    lines += ["## Prerequisites", "", bullets(e.get("prerequisites")), ""]
    lines += ["## Subjects it serves", "", bullets(e.get("subjects_served")), ""]
    lines += ["## Hotspot concepts (reel ideas)", ""]
    hs = e.get("hotspot_concepts") or []
    lines += ["\n".join(f"- **{h.get('concept','')}** — {h.get('reel_angle','')}" for h in hs if isinstance(h, dict)) or "_None yet._", ""]
    lines += ["## Interesting facts", "", bullets(e.get("interesting_facts")), ""]
    if e.get("mood_tags"):
        lines += ["**Tags:** " + ", ".join(f"`{m}`" for m in e["mood_tags"]), ""]
    sim = [s for s in (e.get("similar_in_library") or []) if isinstance(s, dict) and s.get("title_id") in titles]
    if sim:
        lines += ["## Similar books in the library", ""]
        for s in sim:
            st = titles[s["title_id"]]
            lines.append(f"- [{st['Title']}](../{dept_dir(st.get('Department'))}/{s['title_id']}-{slug(st['Title'])}.md)")
        lines.append("")
    if e.get("sources"):
        lines += ["## Sources", "", bullets(e["sources"]), ""]
    if e.get("notes"):
        lines += ["## Notes", "", e["notes"], ""]
    return "\n".join(lines).replace("\n\n\n", "\n\n")


written = {}
all_books = []
for tid, t in titles.items():
    if tid not in entries:
        continue
    e = dict(entries[tid])
    e["similar_in_library"] = [s for s in (e.get("similar_in_library") or []) if isinstance(s, dict) and s.get("title_id") in titles]
    d = dept_dir(t.get("Department"))
    base = f"{tid}-{slug(t['Title'])}"
    os.makedirs(os.path.join(ROOT, "books", d), exist_ok=True)
    record = {
        **e,
        "catalog": {
            "title": t["Title"], "authors": t.get("Authors"), "publisher": t.get("Publisher"),
            "year": t.get("Year"), "edition": t.get("Edition"), "department": t.get("Department"),
            "isbn13": t.get("ISBN13"), "total_copies": t.get("Total Copies"),
        },
    }
    with open(os.path.join(ROOT, "books", d, base + ".json"), "w", encoding="utf-8") as f:
        json.dump(record, f, ensure_ascii=False, indent=2)
    with open(os.path.join(ROOT, "books", d, base + ".md"), "w", encoding="utf-8") as f:
        f.write(page(e, t))
    written.setdefault(d, []).append((tid, t, base, e))
    all_books.append(record)

for d, items in written.items():
    items.sort(key=lambda x: x[1]["Title"])
    rows = ["| ID | Title | Authors | Copies | Verified |", "|---|---|---|---|---|"]
    for tid, t, base, e in items:
        rows.append(f"| {tid} | [{t['Title']}]({base}.md) | {t.get('Authors','')} | {t.get('Total Copies','')} | {e.get('verification','')} |")
    with open(os.path.join(ROOT, "books", d, "README.md"), "w", encoding="utf-8") as f:
        f.write(f"# {d} — {len(items)} books\n\n" + "\n".join(rows) + "\n")

os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
with open(os.path.join(ROOT, "data", "books.json"), "w", encoding="utf-8") as f:
    json.dump(all_books, f, ensure_ascii=False)

ver = {}
for b in all_books:
    ver[b.get("verification", "?")] = ver.get(b.get("verification", "?"), 0) + 1
lines = ["# Catalog", "", f"**{len(all_books):,} of {len(titles):,} books summarized.**", "",
         "Verification: " + ", ".join(f"{k}: {v:,}" for k, v in sorted(ver.items())), "",
         "| Department | Books summarized |", "|---|---|"]
for d in sorted(written):
    lines.append(f"| [{d}](books/{d}/README.md) | {len(written[d]):,} |")
with open(os.path.join(ROOT, "CATALOG.md"), "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
print(json.dumps({"exported": len(all_books), "departments": len(written), "verification": ver}))
