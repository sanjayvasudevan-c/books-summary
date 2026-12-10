"""Merge batch JSONL summaries into the organized workbook and an app-ready JSON.

usage: python3 -I merge_summaries.py <summaries_dir> <organized.xlsx> <titles.csv> <out_dir>
"""
import csv
import glob
import json
import os
import sys

from openpyxl import load_workbook
from openpyxl.styles import Alignment, Font, PatternFill

summ_dir, xlsx_path, titles_csv, out_dir = sys.argv[1:5]

with open(titles_csv, newline="", encoding="utf-8") as f:
    titles = {r["Title_ID"]: r for r in csv.DictReader(f)}

entries, bad_lines = {}, 0
for path in sorted(glob.glob(os.path.join(summ_dir, "*.jsonl"))):
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                e = json.loads(line)
            except json.JSONDecodeError:
                bad_lines += 1
                continue
            tid = e.get("title_id")
            if tid in titles:
                # keep the later entry if a title was redone
                entries[tid] = e

# drop similar_in_library links that point to non-existent titles
for e in entries.values():
    e["similar_in_library"] = [
        s for s in e.get("similar_in_library", []) if isinstance(s, dict) and s.get("title_id") in titles
    ]

missing = [t for t in titles if t not in entries]

def j(v):
    if isinstance(v, list):
        out = []
        for x in v:
            if isinstance(x, dict):
                if "concept" in x:
                    out.append(f"{x.get('concept','')} — {x.get('reel_angle','')}")
                else:
                    out.append(f"{x.get('title','')} ({x.get('title_id','')})")
            else:
                out.append(str(x))
        return "\n".join(out)
    return "" if v is None else str(v)

cols = [
    ("Title_ID", "title_id"), ("Title", "title"), ("Authors", "authors"),
    ("Verification", "verification"), ("Edition Note", "edition_note"),
    ("Summary", "summary"), ("Chapters", "chapters"), ("Key Topics", "key_topics"),
    ("Prerequisites", "prerequisites"), ("Difficulty", "difficulty"),
    ("Subjects Served", "subjects_served"), ("Best For", "best_for"), ("Hook", "hook"),
    ("Mood Tags", "mood_tags"), ("Hotspot Concepts (reels)", "hotspot_concepts"),
    ("Interesting Facts", "interesting_facts"), ("Similar In Library", "similar_in_library"),
    ("Sources", "sources"), ("Notes", "notes"),
]
widths = [9, 40, 30, 12, 25, 60, 50, 40, 30, 12, 30, 40, 40, 25, 60, 50, 40, 40, 30]

wb = load_workbook(xlsx_path)
if "Book Details" in wb.sheetnames:
    del wb["Book Details"]
ws = wb.create_sheet("Book Details", 1)
ws.append([c[0] for c in cols])
order = list(titles.keys())  # CSV is sorted by copies desc
for tid in order:
    if tid in entries:
        e = entries[tid]
        ws.append([j(e.get(k)) for _, k in cols])
hdr_fill = PatternFill("solid", fgColor="1F4E78")
for c in ws[1]:
    c.font = Font(bold=True, color="FFFFFF")
    c.fill = hdr_fill
    c.alignment = Alignment(vertical="center", wrap_text=True)
for i, w in enumerate(widths, 1):
    ws.column_dimensions[ws.cell(1, i).column_letter].width = w
for row in ws.iter_rows(min_row=2):
    for c in row:
        c.alignment = Alignment(vertical="top", wrap_text=True)
ws.freeze_panes = "C2"
ws.auto_filter.ref = ws.dimensions

os.makedirs(out_dir, exist_ok=True)
out_xlsx = os.path.join(out_dir, "CIT_Library_Organized.xlsx")
wb.save(out_xlsx)

app = []
for tid in order:
    if tid in entries:
        e = dict(entries[tid])
        t = titles[tid]
        e["department"] = t.get("Department", "")
        e["isbn13"] = t.get("ISBN13", "")
        e["total_copies"] = int(float(t.get("Total Copies") or 0))
        app.append(e)
with open(os.path.join(out_dir, "books.json"), "w", encoding="utf-8") as f:
    json.dump(app, f, ensure_ascii=False, indent=1)

ver = {}
for e in entries.values():
    ver[e.get("verification", "?")] = ver.get(e.get("verification", "?"), 0) + 1
print(json.dumps({"titles": len(titles), "summarized": len(entries), "missing": len(missing),
                  "bad_lines": bad_lines, "verification": ver}, indent=1))
with open(os.path.join(out_dir, "missing_ids.txt"), "w") as f:
    f.write("\n".join(missing))
