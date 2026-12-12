import json
from pathlib import Path

from app.topics.tagger import summary_topics
from app.topics.vocab import load_vocab, normalise_phrase, validate_vocab
from scripts.gen_topics_seed import OUT, parse, render

ROOT = Path(__file__).resolve().parents[2]
BOOKS = ROOT.parent / "data" / "books.json"


def test_seed_is_valid_and_in_range():
    v = load_vocab(OUT)
    assert validate_vocab(v) == []
    assert 300 <= len(v.topics) <= 400
    assert all(t.parent in v.topics for t in v.topics.values() if t.parent)


def test_committed_csv_matches_the_generator():
    assert OUT.read_text(encoding="utf-8") == render(parse())


def test_validate_vocab_catches_problems(tmp_path):
    p = tmp_path / "t.csv"
    p.write_text("slug,name,aliases,parent,ddc_prefixes,free_resources\n"
                 "Bad_Slug,X,,,,\na,A,shared|ab,missing,12,\nb,B,shared,,005.1,\na,A2,,,,\n", encoding="utf-8")
    errs = "\n".join(validate_vocab(load_vocab(p)))
    for needle in ("bad slug: Bad_Slug", "parent missing", "bad ddc prefix 12", "claimed by a, b", "duplicate slug: a", "topic count 3"):
        assert needle in errs, needle


def test_normalise_phrase_folds_plurals_and_punctuation():
    assert normalise_phrase("Operating  Systems!") == normalise_phrase("operating system")
    assert normalise_phrase("C++ Programming") != normalise_phrase("C Programming")
    assert normalise_phrase("Properties of Matter") == "property of matter"
    assert normalise_phrase("Heat & Mass") == "heat and mass"


def test_alias_coverage_of_books_json_phrases():
    """Measured on the real file (read-only): most key topics of the 116 summarised books hit at least one topic."""
    if not BOOKS.exists():
        return
    v = load_vocab(OUT)
    books = json.loads(BOOKS.read_text(encoding="utf-8"))
    hit = total = 0
    books_hit = 0
    for b in books:
        books_hit += bool(summary_topics({"title": b["title"]}, {"keyTopics": b.get("key_topics", []), "subjectsServed": b.get("subjects_served", [])}, v))
        for k in b.get("key_topics", []):
            total += 1
            toks = normalise_phrase(k).split()
            if any(" ".join(toks[i:i + n]) in v.alias_index for i in range(len(toks)) for n in range(1, min(8, len(toks) - i) + 1)):
                hit += 1
    assert hit / total > 0.4, (hit, total)  # per key-topic phrase: many phrases are too specific for a 364-topic list
    assert books_hit / len(books) >= 0.95, (books_hit, len(books))  # per book: what the tagger needs
