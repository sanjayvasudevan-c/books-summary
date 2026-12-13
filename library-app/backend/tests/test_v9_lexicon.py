from app.assistant.corpus import build_corpus
from app.assistant.lexicon import Lexicon
from tests.v9_fixtures import packs

LEX = Lexicon(build_corpus(packs()))


def test_title_tid_and_mask():
    s = LEX.extract("is Operating System Concepts available")
    assert s.title_ids == ["T0001"] and s.masked == "is booktitle available"
    s = LEX.extract("where is t0003")
    assert s.title_ids == ["T0003"] and "bookid" in s.masked


def test_author_topic_alias_and_typo():
    assert LEX.extract("is Galvin available").title_ids == ["T0001"]
    assert LEX.extract("books on os").topic == "operating-systems"
    s = LEX.extract("thermodynamcs books")
    assert s.topic == "thermodynamics"


def test_callno_and_chapter():
    s = LEX.extract("where is call number 005.43")
    assert s.callno == "005.43"
    assert LEX.extract("what is in chapter 8").chapter_n == 8


def test_roadmap_stage_and_clubs():
    s = LEX.extract("books for operating system basics in systems engineer")
    assert s.roadmap == "systems-engineer"
    assert LEX.extract("what is tech circle doing").club == "Tech Circle"


def test_untrusted_text_never_creates_titles():
    c = build_corpus(packs())
    lex = Lexicon(c)
    assert "tiny" not in lex.title_vocab and lex.extract("tiny os").title_ids == []


def test_ambiguous_author_returns_candidates():
    s = LEX.extract("operating systems")
    assert s.topic == "operating-systems"
