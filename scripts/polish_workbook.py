"""Give the library workbook a clean, consistent, easy-to-use layout.

usage: python3 -I polish_workbook.py <in.xlsx> <out.xlsx>

- "Start Here" guide sheet with links to every sheet
- each data sheet becomes an Excel Table (sort/filter buttons, banded rows)
- consistent font, roomy header, padded rows, light borders, no gridlines
- sensible widths; wrap only long-text columns; numbers/dates formatted
- frozen header + first columns, tab colours, print setup
"""
import sys

from openpyxl import load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

src, dst = sys.argv[1:3]
wb = load_workbook(src)

FONT = "Calibri"
NAVY = "1F3A5F"
TEXT = "222222"
MUTED = "6B7280"
LINE = Side(style="thin", color="D9DEE5")

SHEET_INFO = {
    "Titles": ("One row per unique book, with copy counts and accession numbers.", "2E75B6"),
    "Book Details": ("Summary, chapters, study info, reel hooks and hotspot concepts for each book.", "7030A0"),
    "Copies": ("Every physical copy (accession number), cleaned, linked to its Title_ID.", "548235"),
    "Departments": ("Totals per department.", "C55A11"),
    "Data Issues": ("Problems found in the original register and what was done about each.", "C00000"),
    "Notes": ("Cleaning rules and mappings that were applied.", "7F7F7F"),
}

LONG_HINTS = ("summary", "chapter", "topic", "concept", "fact", "note", "source", "similar",
              "accession numbers", "authors", "title", "hook", "best for", "prereq",
              "subjects", "issue", "what", "rule", "description", "original", "edition note",
              "flags", "publisher", "mood", "action", "value")
CENTER_HINTS = ("id", "acc.no", "acc no", "year", "edition", "copies", "count", "difficulty",
                "verification", "department", "resource", "type", "call", "isbn", "titles",
                "median", "issuable", "reference", "total", "date", "acquired", "price")
VERY_LONG = ("summary", "chapter", "concept", "fact", "accession numbers", "rule")
VERY_LONG_EXACT = ("note", "notes", "description")


def kind(header):
    h = (header or "").strip().lower()
    if h == "issue type":
        return "medium"
    if any(k in h for k in VERY_LONG) or h in VERY_LONG_EXACT:
        return "verylong"
    if any(k in h for k in LONG_HINTS) and not h.endswith("_id") and h != "title_id":
        return "long"
    if any(k in h for k in CENTER_HINTS):
        return "short"
    return "medium"


def width_for(ws, col_idx, k, header):
    if (header or "").strip().lower() == "accession numbers":
        return 36
    if k == "verylong":
        return 60
    if k == "long":
        sample = [len(str(c.value)) for c in ws.iter_cols(min_col=col_idx, max_col=col_idx,
                                                          min_row=2, max_row=min(ws.max_row, 400),
                                                          values_only=False).__next__() if c.value]
        avg = (sum(sample) / len(sample)) if sample else 20
        return max(22, min(45, int(avg * 0.9) + 4))
    sample = [len(str(c.value)) for c in next(ws.iter_cols(min_col=col_idx, max_col=col_idx,
                                                           min_row=1, max_row=min(ws.max_row, 400)))
              if c.value is not None]
    longest = max(sample) if sample else len(header or "")
    return max(10, min(28, longest + 4))


def style_sheet(ws, tab_color):
    ws.sheet_view.showGridLines = False
    ws.sheet_view.zoomScale = 100
    ws.sheet_properties.tabColor = tab_color
    # remove plain autofilter; the Table provides its own filter buttons
    ws.auto_filter.ref = None
    for t in list(ws.tables):
        del ws.tables[t]

    max_col, max_row = ws.max_column, ws.max_row
    # drop fully empty trailing columns
    while max_col > 1 and all(ws.cell(r, max_col).value in (None, "") for r in range(1, min(max_row, 50) + 1)):
        max_col -= 1

    headers = [str(ws.cell(1, c).value or f"Column{c}") for c in range(1, max_col + 1)]
    # tables need unique, non-empty headers
    seen = {}
    for i, h in enumerate(headers):
        if h in seen:
            seen[h] += 1
            headers[i] = f"{h} {seen[h]}"
            ws.cell(1, i + 1).value = headers[i]
        else:
            seen[h] = 1
    kinds = [kind(h) for h in headers]

    head_font = Font(name=FONT, size=11, bold=True, color="FFFFFF")
    head_fill = PatternFill("solid", fgColor=NAVY)
    for c in range(1, max_col + 1):
        cell = ws.cell(1, c)
        cell.font = head_font
        cell.fill = head_fill
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True, indent=0)
        cell.border = Border(bottom=LINE)
    ws.row_dimensions[1].height = 34

    body_font = Font(name=FONT, size=11, color=TEXT)
    aligns = {
        "verylong": Alignment(horizontal="left", vertical="top", wrap_text=True, indent=1),
        "long": Alignment(horizontal="left", vertical="top", wrap_text=True, indent=1),
        "medium": Alignment(horizontal="left", vertical="top", wrap_text=False, indent=1),
        "short": Alignment(horizontal="center", vertical="top", wrap_text=False),
    }
    border = Border(bottom=LINE)
    has_verylong = "verylong" in kinds
    for r in range(2, max_row + 1):
        for c in range(1, max_col + 1):
            cell = ws.cell(r, c)
            cell.font = body_font
            cell.alignment = aligns[kinds[c - 1]]
            cell.border = border
            h = headers[c - 1].lower()
            if "price" in h and isinstance(cell.value, (int, float)):
                cell.number_format = '"₹"#,##0'
            elif ("date" in h or "acquired" in h) and hasattr(cell.value, "year"):
                cell.number_format = "dd-mmm-yyyy"
            elif isinstance(cell.value, (int, float)) and any(k in h for k in ("copies", "count", "titles", "issuable", "reference", "total")):
                cell.number_format = "#,##0"
        # roomy rows; long-text sheets get taller rows so wrapped text breathes
        if not has_verylong:
            ws.row_dimensions[r].height = 22

    for c in range(1, max_col + 1):
        ws.column_dimensions[get_column_letter(c)].width = width_for(ws, c, kinds[c - 1], headers[c - 1])

    ref = f"A1:{get_column_letter(max_col)}{max(max_row, 2)}"
    name = "".join(ch for ch in ws.title.title() if ch.isalnum()) or "Data"
    table = Table(displayName=f"tbl{name}", ref=ref)
    table.tableStyleInfo = TableStyleInfo(name="TableStyleLight9", showRowStripes=True,
                                          showColumnStripes=False, showFirstColumn=False,
                                          showLastColumn=False)
    ws.add_table(table)

    # freeze header and the ID/title columns where present
    freeze_col = 1
    for i, h in enumerate(headers[:3]):
        if h.lower() in ("title_id", "acc.no.", "acc.no", "title", "department"):
            freeze_col = i + 2
    ws.freeze_panes = ws.cell(2, freeze_col)

    ws.page_setup.orientation = "landscape"
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_title_rows = "1:1"


ordered = [s for s in SHEET_INFO if s in wb.sheetnames] + [s for s in wb.sheetnames if s not in SHEET_INFO and s != "Start Here"]
for name in ordered:
    style_sheet(wb[name], SHEET_INFO.get(name, ("", "7F7F7F"))[1])

# Start Here guide
if "Start Here" in wb.sheetnames:
    del wb["Start Here"]
gs = wb.create_sheet("Start Here", 0)
gs.sheet_view.showGridLines = False
gs.sheet_properties.tabColor = NAVY
gs.column_dimensions["A"].width = 3
gs.column_dimensions["B"].width = 24
gs.column_dimensions["C"].width = 80
gs.column_dimensions["D"].width = 14
gs["B2"] = "CIT Library — Accession Register"
gs["B2"].font = Font(name=FONT, size=20, bold=True, color=NAVY)
gs.row_dimensions[2].height = 34
gs["B3"] = "Cleaned and organized. Click a sheet name to jump to it. Every sheet has filter buttons in the header row."
gs["B3"].font = Font(name=FONT, size=11, color=MUTED)
gs.row_dimensions[3].height = 22

row = 5
for col, text in zip("BCD", ("Sheet", "What's inside", "Rows")):
    c = gs[f"{col}{row}"]
    c.value = text
    c.font = Font(name=FONT, size=11, bold=True, color="FFFFFF")
    c.fill = PatternFill("solid", fgColor=NAVY)
    c.alignment = Alignment(vertical="center", indent=1)
gs.row_dimensions[row].height = 28
for name in ordered:
    row += 1
    ws = wb[name]
    b = gs[f"B{row}"]
    b.value = name
    b.hyperlink = f"#'{name}'!A1"
    b.font = Font(name=FONT, size=12, bold=True, color=SHEET_INFO.get(name, ("", "2E75B6"))[1], underline="single")
    c = gs[f"C{row}"]
    c.value = SHEET_INFO.get(name, ("",))[0]
    c.font = Font(name=FONT, size=11, color=TEXT)
    d = gs[f"D{row}"]
    d.value = max(ws.max_row - 1, 0)
    d.number_format = "#,##0"
    d.font = Font(name=FONT, size=11, color=MUTED)
    for col in "BCD":
        gs[f"{col}{row}"].alignment = Alignment(vertical="center", indent=1, wrap_text=(col == "C"))
        gs[f"{col}{row}"].border = Border(bottom=LINE)
    gs.row_dimensions[row].height = 30

row += 2
tips = [
    "Tip: use the ▼ button on any header to filter (e.g. Department = CSE) or sort.",
    "Tip: Title_ID links the sheets — find a book in Titles, then look up the same Title_ID in Copies or Book Details.",
    "Original upload is untouched; this is a cleaned copy.",
]
for t in tips:
    gs[f"B{row}"] = t
    gs[f"B{row}"].font = Font(name=FONT, size=10, italic=True, color=MUTED)
    gs.row_dimensions[row].height = 20
    row += 1

gs.page_setup.orientation = "landscape"
gs.page_setup.fitToWidth = 1
gs.page_setup.fitToHeight = 0
gs.sheet_properties.pageSetUpPr.fitToPage = True

wb.active = 0
wb.save(dst)
print("saved", dst, "sheets:", wb.sheetnames)
