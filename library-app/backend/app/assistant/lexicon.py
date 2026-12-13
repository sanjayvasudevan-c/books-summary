"""Gazetteers built from the corpus: slot extraction and entity masking for the intent models.

Everything is derived from the published packs, so a new title, topic, roadmap or club is understood after the next
index rebuild with no retraining of phrasing. Untrusted kinds (posts, weekly, reels) never feed the gazetteers.
"""
from __future__ import annotations

import math
import re
import unicodedata
from dataclasses import dataclass, field

from .corpus import Corpus
from .intents import MASK
from .text import STOPWORDS, stem

_TOK = re.compile(r"\d{3}\.\d+|t\d{4}\b|[a-z0-9]+(?:\+\+|#)?")
_CALL_CUES = {"call", "number", "no", "dewey", "ddc", "class", "callno"}
_WEEK = re.compile(r"\b(\d{4})[- ]?w(\d{2})\b")
_CHAPTER = re.compile(r"\b(?:chapter|chap|ch|unit)\.?\s*(\d{1,2})\b|\b(\d{1,2})(?:st|nd|rd|th)\s+chapter\b")
MAX_SPAN = 10
# words that carry no topical meaning for "is this held" checks
FILLER = frozenset((
    "good best recommend recommended suggest read learn study beginner beginners start starting guide intro textbook "
    "textbooks reference notes available hold held stock stocked buy purchase request titles title copy copies issue "
    "borrow shelf shelves located location see list more some few top new latest also please kindly sir madam anna "
    "university exam exams semester sem subject subjects syllabus anything something else related similar like "
    "available availability lendable lend lent issuable out in on the explain define describe meaning mean means "
    "difference between works work simply briefly").split())


def fold(text: str) -> str:
    return unicodedata.normalize("NFKC", text or "").lower()


def toks(text: str) -> list[str]:
    return _TOK.findall(fold(text))


def _lev(a: str, b: str, lim: int) -> int:
    """Damerau-Levenshtein distance (adjacent swaps count 1), early exit above lim."""
    prev2, prev = None, list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] != b[j - 1]))
            if prev2 is not None and i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                cur[j] = min(cur[j], prev2[j - 2] + 1)
        if min(cur) > lim:
            return lim + 1
        prev2, prev = prev, cur
    return prev[-1]


def trigrams(w: str) -> set[str]:
    p = f"^{w}$"
    return {p[i:i + 3] for i in range(len(p) - 2)}


@dataclass
class Span:
    start: int
    end: int  # exclusive
    kind: str  # title topic roadmap stage club tid callno
    value: object = None
    titles: list[str] = field(default_factory=list)
    ents: list[tuple[str, object]] = field(default_factory=list)


@dataclass
class Slots:
    title_ids: list[str] = field(default_factory=list)
    title_exact: bool = False
    topic: str | None = None
    roadmap: str | None = None
    stage: str | None = None  # stage id inside the roadmap
    club: str | None = None
    week: str | None = None
    chapter_n: int | None = None
    callno: str | None = None
    words: list[str] = field(default_factory=list)  # same tokens, unstemmed (for display)
    topic_words: list[str] = field(default_factory=list)  # query words the topic span covered (stemmed)
    terms: list[str] = field(default_factory=list)  # content tokens left after removing entity spans and filler
    masked: str = ""
    corrected: str = ""
    spans: list[Span] = field(default_factory=list)


def _norm_key(text: str) -> tuple[str, ...]:
    return tuple(t for t in toks(text) if t not in ("books", "book"))


class Lexicon:
    def __init__(self, corpus: Corpus, extra_known: set[str] | None = None) -> None:
        self.corpus = corpus
        self.phrases: dict[tuple[str, ...], list[tuple[str, object]]] = {}
        self.surnames: dict[str, list[str]] = {}
        self.title_tokens: dict[str, list[str]] = {}
        self.title_vocab: dict[str, set[str]] = {}
        self.tid_idf: dict[str, float] = {}
        self.vocab: set[str] = set()
        self._tri: dict[str, set[str]] = {}
        self.clubs: dict[str, str] = {}
        self._build(corpus)
        self.known = set(self.vocab) | {stem(w) for w in self.vocab} | {stem(w) for w in STOPWORDS} | set(STOPWORDS) | set(FILLER) | (extra_known or set())

    # ---- build ----
    def _add(self, key: tuple[str, ...], kind: str, value: object) -> None:
        if key:
            self.phrases.setdefault(key, [])
            if (kind, value) not in self.phrases[key]:
                self.phrases[key].append((kind, value))

    def _build(self, c: Corpus) -> None:
        df: dict[str, int] = {}
        for t in c.titles.values():
            self._add(_norm_key(t.title), "title", t.id)
            short = re.split(r"\s*[:–—-]\s+|\s*\(", t.title, maxsplit=1)[0]
            sk = _norm_key(short)
            if len(sk) >= 2 and short != t.title:
                self._add(sk, "title", t.id)
            ws = [w for w in toks(t.title) if w not in STOPWORDS and w not in FILLER and len(w) > 1]
            ws = list(dict.fromkeys(ws))
            self.title_tokens[t.id] = ws
            for w in ws:
                df[w] = df.get(w, 0) + 1
                self.title_vocab.setdefault(w, set()).add(t.id)
            for a in t.authors.split(";"):
                parts = toks(a)
                if parts and len(parts[0]) >= 4:
                    self.surnames.setdefault(parts[0], []).append(t.id)
        n = max(1, len(c.titles))
        self.tid_idf = {w: math.log(1 + n / d) for w, d in df.items()}
        for slug, tp in c.topics.items():
            name = tp.get("name") if isinstance(tp.get("name"), str) else slug
            for label in {name, slug.replace("-", " "), *[a for a in tp.get("aliases") or [] if isinstance(a, str)]}:
                self._add(_norm_key(label), "topic", slug)
                self.vocab.update(w for w in toks(label) if len(w) > 2)
        for r in c.roadmaps:
            slug = r.get("slug") or r.get("id")
            key = _norm_key(r["title"])
            self._add(key, "roadmap", slug)
            if key and key[-1] == "roadmap":
                self._add(key[:-1], "roadmap", slug)
            for s in r.get("stages") or []:
                if isinstance(s, dict) and isinstance(s.get("title"), str):
                    self._add(_norm_key(s["title"]), "stage", (slug, s.get("id")))
        for d in c.docs:
            if d.kind == "post" and d.meta.get("club"):
                self.clubs[d.meta["club"]] = d.meta["club"]
        for name in self.clubs:
            self._add(_norm_key(name), "club", name)
        for t in c.titles.values():
            self.vocab.update(w for w in toks(t.title) if len(w) > 2)
        self.vocab.update(self.surnames)
        for w in self.vocab:
            if len(w) >= 5:
                for g in trigrams(w):
                    self._tri.setdefault(g, set()).add(w)

    # ---- typo repair ----
    def correct(self, tokens: list[str]) -> list[str]:
        out = []
        for t in tokens:
            if len(t) < 5 or t in self.known or stem(t) in self.known or t.isdigit():
                out.append(t)
                continue
            tg = trigrams(t)
            cand: dict[str, int] = {}
            for g in tg:
                for w in self._tri.get(g, ()):
                    cand[w] = cand.get(w, 0) + 1
            best, bs = None, (9, 0.0)
            lim = 1 if len(t) < 8 else 2
            for w, inter in cand.items():
                if abs(len(w) - len(t)) > lim:
                    continue
                d = _lev(t, w, lim)
                j = inter / (len(tg) + len(trigrams(w)) - inter)
                key = (d, -j)
                if d <= lim and (best is None or key < bs or (key == bs and w < best)):
                    best, bs = w, key
            out.append(best if best else t)
        return out

    # ---- extraction ----
    def extract(self, q: str) -> Slots:
        q = fold(q)
        s = Slots()
        m = _WEEK.search(q)
        if m:
            s.week = f"{m.group(1)}-W{m.group(2)}"
        m = _CHAPTER.search(q)
        if m:
            s.chapter_n = int(m.group(1) or m.group(2))
        raw = toks(q)
        tokens = self.correct(raw)
        s.corrected = " ".join(tokens)
        spans: list[Span] = []
        taken = [False] * len(tokens)

        def free(a: int, b: int) -> bool:
            return not any(taken[a:b])

        def mark(sp: Span) -> None:
            spans.append(sp)
            for i in range(sp.start, sp.end):
                taken[i] = True

        for i, t in enumerate(tokens):
            if re.fullmatch(r"t\d{4}", t) and t.upper() in self.corpus.titles:
                mark(Span(i, i + 1, "tid", t.upper(), [t.upper()]))
            elif re.fullmatch(r"\d{3}\.\d+", t) or (re.fullmatch(r"\d{3}", t) and i > 0 and tokens[i - 1] in _CALL_CUES):
                mark(Span(i, i + 1, "callno", t))
        i = 0
        while i < len(tokens):
            hit = None
            for n in range(min(MAX_SPAN, len(tokens) - i), 0, -1):
                key = tuple(x for x in tokens[i:i + n])
                key2 = tuple(x for x in key if x not in ("books", "book"))
                ents = self.phrases.get(key) or self.phrases.get(key2)
                if ents and free(i, i + n) and (n > 1 or len(key[0]) >= 3 or any(k == "topic" for k, _ in ents)):
                    hit = (n, ents)
                    break
            if hit:
                n, ents = hit
                while n > 1 and tokens[i + n - 1] in ("book", "books"):
                    n -= 1
                kinds = {k for k, _ in ents}
                titles = [v for k, v in ents if k == "title"]
                if "topic" in kinds or "roadmap" in kinds:
                    primary = "roadmap" if "roadmap" in kinds and ("roadmap" in tokens or "roadmaps" in tokens or "topic" not in kinds) else "topic"
                    v = next(v for k, v in ents if k == primary)
                    mark(Span(i, i + n, primary, v, titles, ents))
                elif "title" in kinds:
                    mark(Span(i, i + n, "title", titles[0], titles, ents))
                else:
                    k, v = ents[0]
                    mark(Span(i, i + n, k, v, [], ents))
                i += n
            else:
                i += 1
        # author surname -> candidate titles
        for i, t in enumerate(tokens):
            if not taken[i] and t in self.surnames and t not in self.title_vocab:
                mark(Span(i, i + 1, "title", None, list(dict.fromkeys(self.surnames[t]))[:6]))
        # partial title match: at least 2 distinctive tokens, idf-weighted coverage >= 0.6
        free_idx = [i for i, t in enumerate(tokens) if not taken[i] and t not in STOPWORDS and t not in FILLER]
        cand: dict[str, list[int]] = {}
        for i in free_idx:
            for tid in self.title_vocab.get(tokens[i], ()):
                cand.setdefault(tid, []).append(i)
        scored = []
        for tid, idxs in cand.items():
            matched = {tokens[i] for i in idxs}
            if len(matched) < 2:
                continue
            wt = self.title_tokens[tid]
            cov = sum(self.tid_idf.get(w, 1) for w in matched) / max(1e-9, sum(self.tid_idf.get(w, 1) for w in wt))
            if cov >= 0.6:
                scored.append((cov, tid, idxs))
        if scored:
            scored.sort(key=lambda x: (-x[0], x[1]))
            top = scored[0][0]
            best = [x for x in scored if x[0] >= top - 0.05][:5]
            lo, hi = min(best[0][2]), max(best[0][2])
            if free(lo, hi + 1):
                mark(Span(lo, hi + 1, "title", best[0][1], [x[1] for x in best]))
        spans.sort(key=lambda sp: sp.start)
        s.spans = spans
        cands: list[list[str]] = []
        for sp in spans:
            if sp.kind == "tid":
                cands.append([sp.value])
                s.title_exact = True
            elif sp.kind == "title":
                cands.append(list(sp.titles or ([sp.value] if sp.value else [])))
            elif sp.titles:
                cands.append(list(sp.titles))  # a topic or roadmap name that is also a title
            for k, v in sp.ents or [(sp.kind, sp.value)]:
                if k == "topic":
                    if not s.topic:
                        s.topic = v
                        s.topic_words = [stem(w) for w in tokens[sp.start:sp.end] if w not in STOPWORDS and w not in ("book", "books")]
                elif k == "roadmap":
                    s.roadmap = s.roadmap or v
                elif k == "stage":
                    s.roadmap = s.roadmap or v[0]
                    s.stage = s.stage or v[1]
                elif k == "club":
                    s.club = s.club or v
                elif k == "callno":
                    s.callno = s.callno or v
            if sp.kind == "callno":
                s.callno = s.callno or sp.value
        cands = [c for c in cands if c]
        if cands:
            inter = set(cands[0])
            for c in cands[1:]:
                inter &= set(c)
            ids = [t for t in cands[0] if t in inter] if inter else [t for c in cands for t in c]
            s.title_ids = list(dict.fromkeys(ids))
            pure_title = any(sp.kind in ("title", "tid") for sp in spans)
            if len(cands) > 1 and inter and len(inter) == 1:
                s.topic = None if not pure_title else s.topic
            s.title_exact = s.title_exact or (len(s.title_ids) == 1 and (pure_title or len(cands) > 1))
        out, i = [], 0
        by_start = {sp.start: sp for sp in spans}
        while i < len(tokens):
            sp = by_start.get(i)
            if sp:
                out.append(MASK[sp.kind])
                i = sp.end
            else:
                out.append(tokens[i])
                i += 1
        if s.chapter_n is not None:
            out = [MASK["chapter_n"] if re.fullmatch(r"\d{1,2}", w) and int(w) == s.chapter_n else w for w in out]
        s.masked = " ".join(out)
        covered = {i for sp in spans for i in range(sp.start, sp.end)}
        keep = [(i, t) for i, t in enumerate(tokens) if i not in covered and t not in STOPWORDS and t not in FILLER
                and not t.isdigit() and len(t) > 1]
        s.terms = [stem(t) for _, t in keep]
        s.words = [t for _, t in keep]
        return s
