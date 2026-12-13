"""Packs built in memory, read-only, from data/titles.csv + data/books.json + seed/topics/topics.csv.

Used by the golden evaluation and the training scripts. Never writes anywhere. The packs have the shape the
publisher produces (catalog, content, chapters, topics), so the real index code path is what gets measured.
"""
from __future__ import annotations

import csv
import json
from pathlib import Path

from app.cms.books_json import books_json_to_title_content
from app.packs.catalog import build_catalog_pack
from app.packs.content import build_pack, chapters_rows, content_rows
from app.topics.tagger import tag_title
from app.topics.vocab import load_vocab

ROOT = Path(__file__).resolve().parents[3]  # library-app/
REPO = ROOT.parent
TITLES_CSV = REPO / "data" / "titles.csv"
BOOKS_JSON = REPO / "data" / "books.json"
TOPICS_CSV = ROOT / "seed" / "topics" / "topics.csv"


def _split(s: str) -> list[str]:
    return [x.strip() for x in (s or "").split(";") if x.strip()]


def read_titles(path: Path = TITLES_CSV) -> list[dict]:
    out = []
    with open(path, encoding="utf-8", newline="") as fh:
        for r in csv.DictReader(fh):
            depts = _split(r["Department"])
            copies = int(r["Total Copies"] or 0)
            out.append({"id": r["Title_ID"].strip(), "title": r["Title"].strip(), "authors": _split(r["Authors"]),
                        "year": int(r["Year"]) if (r["Year"] or "").isdigit() else None, "departments": depts,
                        "callNoClean": None, "copyCount": copies, "issuableCount": copies, "hasContent": False,
                        "acc0": 0, "section": None})
    return out


def read_books(path: Path = BOOKS_JSON) -> list[dict]:
    return json.loads(Path(path).read_text(encoding="utf-8"))


def topics_pack(vocab) -> dict:
    rows = [{"slug": t.slug, "name": t.name, "aliases": list(t.aliases)} for t in vocab.topics.values()]
    return build_pack("topics", rows)


def build_packs(titles: list[dict], books: list[dict]) -> dict:
    vocab = load_vocab(TOPICS_CSV)
    ids = {t["id"] for t in titles}
    docs = []
    for b in books:
        if b.get("title_id") not in ids:
            continue
        value, _ = books_json_to_title_content(b, ids)
        docs.append({**value, "status": "published"})
    by_id = {d["titleId"]: d for d in docs}
    for t in titles:
        t["hasContent"] = t["id"] in by_id
        t["topics"] = tag_title(t, by_id.get(t["id"]), vocab, existing=[], removed=set())
    return {"catalog": build_catalog_pack(titles), "content": build_pack("content", content_rows(docs)),
            "chapters": build_pack("chapters", chapters_rows(docs)), "topics": topics_pack(vocab)}


def real_packs() -> dict:
    return build_packs(read_titles(), read_books())
