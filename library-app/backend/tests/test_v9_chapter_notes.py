"""V9a: chapterNotes travel in the chapters pack (not the content pack) and books.json maps them."""
from app.cms.books_json import books_json_to_title_content
from app.packs.content import chapters_rows, content_rows

NOTES = [{"n": 1, "title": "Processes", "summary": "What a process is."}]


def _doc(tid, **kw):
    return {"titleId": tid, "status": "published", "summary": "s", "verification": "verified", **kw}


def test_chapters_rows_carry_notes_and_rows_with_notes_only():
    rows = chapters_rows([_doc("T1", chapters=["1. A"], chapterNotes=NOTES), _doc("T2", chapterNotes=NOTES), _doc("T3")])
    assert rows == [
        {"titleId": "T1", "chapters": ["1. A"], "chapterNotes": NOTES},
        {"titleId": "T2", "chapters": [], "chapterNotes": NOTES},
    ]


def test_chapters_rows_unchanged_without_notes():
    assert chapters_rows([_doc("T1", chapters=["1. A"])]) == [{"titleId": "T1", "chapters": ["1. A"]}]


def test_content_pack_does_not_carry_notes():
    row = content_rows([_doc("T1", chapters=["1. A"], chapterNotes=NOTES)])[0]
    assert "chapterNotes" not in row and "chapters" not in row


def test_books_json_maps_chapter_notes():
    value, _ = books_json_to_title_content({
        "title_id": "T1", "summary": "s", "verification": "verified",
        "chapter_notes": [{"number": 2, "title": "B", "summary": "note"}, {"n": 3, "title": "C", "summary": "x"}, "bad"],
    })
    assert value["chapterNotes"] == [{"n": 2, "title": "B", "summary": "note"}, {"n": 3, "title": "C", "summary": "x"}]


def test_books_json_without_notes_has_no_key():
    value, _ = books_json_to_title_content({"title_id": "T1", "summary": "s", "verification": "verified"})
    assert "chapterNotes" not in value
