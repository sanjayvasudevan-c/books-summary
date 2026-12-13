"""Response policy: decide what to do with an Understanding, then compose an extractive answer from retrieved rows.

Every value placed in an answer is copied from a pack row (catalog, content, chapters, topics, roadmaps, hub, weekly) or is
the cleaned query text (quoted, at most 60 chars). Nothing is generated freely.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Callable

from .corpus import COVERAGE_LABEL, Doc, coverage_rank
from .model import Context, Understanding
from .templates import best_sentences, overlap, render
from .text import sanitize, tokenize

BOOK_KINDS = {"title", "summary", "contents", "chapterNote"}
QUOTE_KINDS = {"chapterNote", "summary", "contents"}
REQUEST_WORDS = frozenset(
    "request buy purchase order procure add collection library suggest kindly semester next new book books please want "
    "like would can could you we the to for a an of i me my us get need should have got that this it is not here".split())
STAGE_WORDS = frozenset("add stage custom new create put include step append insert extend make roadmap path learning my "
                        "own one more extra called named customise".split())
_ARITH = re.compile(r"\d\s*(?:[-+*/x]|times|plus|minus|divided by|multiplied by)\s*\d", re.I)
PRONOUNS = frozenset("it this that its they them these".split())
EXAMPLES = ["Books on operating systems", "Where is Engineering Thermodynamics", "What is in the DevOps roadmap",
            "Any events this week"]


@dataclass
class Thresholds:
    p_top: float = 0.60
    margin: float = 0.20
    p_oos: float = 0.70


class Builder:
    """Collects parts, chips and the set of ids this answer actually retrieved (the guard checks cites against it)."""

    def __init__(self, index) -> None:
        self.ix, self.parts, self.chips = index, [], []
        self.seen: set[str] = set()
        self.cited: dict[str, dict] = {}
        self.fallback = self.clarify = self.not_held = False
        self.not_held_terms: str | None = None
        self.decline = False
        self.title_ids: list[str] = []

    def see(self, *ids: str) -> None:
        self.seen.update(i for i in ids if i)

    def see_title(self, tid: str) -> None:
        self.see(f"title:{tid}")

    def cite(self, doc_id: str, label: str, title_id: str | None = None) -> None:
        kind = doc_id.split(":", 1)[0]
        self.cited[doc_id] = {"kind": kind, "id": doc_id, "titleId": title_id, "label": label}

    def text(self, template: str, cites: tuple[str, ...] = (), **slots) -> None:
        self.parts.append({"type": "text", "template": template, "text": render(template, **slots), "cites": list(cites)})

    def items(self, ids: list[str], reasons: dict[str, str] | None = None) -> None:
        c = self.ix.corpus
        out = []
        for tid in ids:
            t = c.titles.get(tid)
            if not t:
                continue
            self.see_title(tid)
            self.cite(f"title:{tid}", t.title, tid)
            out.append({"titleId": tid, "title": t.title, "authors": t.authors, "section": t.section, "callNo": t.call_no,
                        "coverage": c.coverage.get(tid, "catalog_only"), "reason": (reasons or {}).get(tid)})
        if out:
            self.parts.append({"type": "titles", "items": out, "cites": [f"title:{i['titleId']}" for i in out]})
            for i in out[:3]:
                self.chip("Open title", {"type": "open_title", "titleId": i["titleId"]})

    def quote(self, doc: Doc, text: str, label: str) -> None:
        self.see(doc.id)
        self.cite(doc.id, label, doc.title_id)
        self.parts.append({"type": "quote", "docId": doc.id, "label": label, "text": text, "cites": [doc.id],
                           "untrusted": doc.untrusted})

    def chip(self, label: str, action: dict) -> None:
        if not any(c["label"] == label and c["action"] == action for c in self.chips):
            self.chips.append({"label": label, "action": action})


def stem_in(word: str, stems: list[str]) -> bool:
    return bool(tokenize(word)) and tokenize(word)[0] in stems


def clean_terms(terms: list[str] | str, limit: int = 60) -> str:
    s = terms if isinstance(terms, str) else " ".join(terms)
    s = re.sub(r"[^\w\s+#.-]", " ", s)
    return re.sub(r"\s+", " ", s).strip()[:limit]


def _title_case(s: str) -> str:
    return " ".join(w if w.isupper() else w.capitalize() for w in s.split())


# ---- retrieval helpers ----
def _doc_tokens(index, tid: str) -> set[str]:
    cache = index.__dict__.setdefault("_tok_cache", {})
    if tid not in cache:
        toks: set[str] = set()
        t = index.corpus.titles.get(tid)
        if t:
            toks.update(tokenize(f"{t.title} {t.authors} {' '.join(x.replace('-', ' ') for x in t.topics)}"))
        for d in index.title_docs.get(tid, ()):
            toks.update(tokenize(d.text))
        cache[tid] = toks
    return cache[tid]


def search_titles(index, query: str, terms: list[str], b: Builder, k: int = 5, kinds=BOOK_KINDS):
    """Distinct titles ranked by hit order, each with a reason from its best non-title doc and term coverage."""
    hits = index.retriever.search(query, k=40, kinds=set(kinds))
    out: list[dict] = []
    seen: set[str] = set()
    for h in hits:
        tid = h.doc.title_id
        if not tid or tid in seen or tid not in index.corpus.titles:
            continue
        seen.add(tid)
        b.see(h.doc.id)
        b.see_title(tid)
        reason = None
        if h.doc.kind == "chapterNote":
            reason = f"chapter {h.doc.meta.get('n')} {h.doc.meta.get('chapter')}"
        elif h.doc.kind == "contents":
            reason = "contents list"
        elif h.doc.kind == "summary":
            reason = "library summary"
        cov = (len(set(terms) & _doc_tokens(index, tid)) / len(set(terms))) if terms else 1.0
        out.append({"tid": tid, "reason": reason, "cov": cov, "doc": h.doc})
        if len(out) >= k:
            break
    return out


def topic_titles(index, slug: str) -> list[str]:
    return [t.id for t in index.corpus.titles.values() if slug in t.topics]


def resolve_titles(u: Understanding, ctx: Context) -> tuple[list[str], bool]:
    """(candidate title ids, from_context). Pronoun or missing entity falls back to the client-held context title."""
    if u.slots.title_ids:
        return u.slots.title_ids, False
    if ctx.title_id:
        toks = set(u.query.lower().split())
        if toks & PRONOUNS or len(u.slots.terms) <= 1:
            return [ctx.title_id], True
    return [], False


def _need_title(b: Builder, u: Understanding, ids: list[str], exact_ok: bool = True) -> str | None:
    """Return the single resolved title id, or set up a clarify answer and return None."""
    c = b.ix.corpus
    ids = sorted((i for i in ids if i in c.titles), key=lambda i: (-coverage_rank(c.coverage.get(i, "")), -c.titles[i].copies, i))
    if len(ids) == 1 and (u.slots.title_exact or exact_ok):
        return ids[0]
    if len(ids) > 1:
        b.clarify = True
        b.text("clarify.title")
        for tid in ids[:3]:
            b.see_title(tid)
            b.chip(c.titles[tid].title, {"type": "ask", "q": f"{c.titles[tid].title}"})
        b.items(ids[:3])
        return None
    return None


def _not_held(b: Builder, terms) -> None:
    t = clean_terms(terms)
    b.not_held, b.not_held_terms = True, t
    b.text("not_held", terms=t)
    b.chip("Request this book", {"type": "request_book", "title": _title_case(t), "confirm": True})


def _held_state(results: list[dict], terms: list[str]) -> str:
    if not terms or not results:
        return "held" if results and not terms else "none"
    best = max(r["cov"] for r in results)
    return "held" if best >= 0.99 else "closest" if best >= 0.7 else "none"


# ---- handlers ----
def h_find_books(ix, u, ctx, b):
    s = u.slots
    terms = s.terms
    if not terms and not s.topic:
        ids, _ = resolve_titles(u, ctx)
        if not ids:
            b.text("find.need_terms")
            return
    q = s.corrected or u.query
    res = search_titles(ix, q, terms, b)
    if s.topic:
        tagged = topic_titles(ix, s.topic)
        rank = {r["tid"]: n for n, r in enumerate(res)}
        ids = sorted(tagged, key=lambda t: (-coverage_rank(ix.corpus.coverage.get(t, "")), rank.get(t, 99), t))[:5]
        if ids:
            reasons = {r["tid"]: r["reason"] for r in res}
            name = (ix.corpus.topics.get(s.topic) or {}).get("name") or s.topic
            b.text("find.topic", topic=name)
            b.items(ids, reasons)
            b.chip("Show on map", {"type": "show_on_map", "topic": s.topic})
            return
    if s.title_ids and s.title_exact:
        b.text("find.found", terms=clean_terms(s.corrected))
        b.items(s.title_ids[:5])
        return
    state = _held_state(res, terms or [])
    if state == "none":
        _not_held(b, s.words or s.corrected)
        if res and res[0]["cov"] >= 0.5:
            b.items([r["tid"] for r in res[:3]], {r["tid"]: r["reason"] for r in res})
        return
    b.text("find.found" if state == "held" else "find.closest", terms=clean_terms(s.words or s.corrected))
    b.items([r["tid"] for r in res], {r["tid"]: r["reason"] for r in res})
    if res:
        b.chip("Show on map", {"type": "show_on_map", "titleId": res[0]["tid"]})


def _title_from_search(ix, u, b) -> str | None:
    """No resolved title: take the search winner only when it covers every query term and is clearly ahead."""
    terms = u.slots.terms
    if not terms:
        return None
    res = search_titles(ix, u.slots.corrected or u.query, terms, b, k=4, kinds={"title"})
    if not res:
        _not_held(b, u.slots.words)
        return None
    top = res[0]
    if top["cov"] >= 0.99 and (len(res) == 1 or res[1]["cov"] < 0.99):
        return top["tid"]
    if top["cov"] < 0.5:
        _not_held(b, u.slots.words)
        return None
    b.clarify = True
    b.text("clarify.title")
    b.items([r["tid"] for r in res[:3]])
    for r in res[:3]:
        b.chip(ix.corpus.titles[r["tid"]].title, {"type": "ask", "q": ix.corpus.titles[r["tid"]].title})
    return None


def _pick_title(ix, u, ctx, b) -> str | None:
    ids, _ = resolve_titles(u, ctx)
    if ids:
        return _need_title(b, u, ids)
    return _title_from_search(ix, u, b)


def h_availability(ix, u, ctx, b):
    tid = _pick_title(ix, u, ctx, b)
    if not tid:
        return
    t = ix.corpus.titles[tid]
    b.see_title(tid)
    if t.copies <= 0:
        b.text("availability.nocopies", cites=(f"title:{tid}",), title=t.title)
    elif t.issuable > 0:
        b.text("availability.one", cites=(f"title:{tid}",), title=t.title, issuable=t.issuable, copies=t.copies)
    else:
        b.text("availability.none", cites=(f"title:{tid}",), title=t.title, copies=t.copies)
    b.items([tid])
    b.chip("Show on map", {"type": "show_on_map", "titleId": tid})


def h_locate(ix, u, ctx, b):
    c, s = ix.corpus, u.slots
    if s.callno and not s.title_ids:
        rows = [t for t in c.titles.values() if (t.call_no or "").startswith(s.callno)]
        secs = sorted({t.section for t in rows if t.section})
        for t in rows[:5]:
            b.see_title(t.id)
        if rows and secs:
            b.text("locate.callno", callno=s.callno, section=", ".join(secs[:3]))
            b.items([t.id for t in rows[:5]])
            b.chip("Show on map", {"type": "show_on_map", "titleId": rows[0].id})
            return
        b.text("locate.none")
        return
    if s.topic and (not s.title_ids or len(s.title_ids) > 1 or "books" in u.query.lower().split()):
        ids = topic_titles(ix, s.topic)
        counts: dict[str, int] = {}
        for t in ids:
            sec = c.titles[t].section
            if sec:
                counts[sec] = counts.get(sec, 0) + 1
                b.see_title(t)
        if counts:
            name = (c.topics.get(s.topic) or {}).get("name") or s.topic
            top = sorted(counts, key=lambda k: (-counts[k], k))[0]
            b.text("locate.topic", topic=name, section=top)
            b.chip("Show on map", {"type": "show_on_map", "topic": s.topic, "section": top})
            return
    tid = _pick_title(ix, u, ctx, b)
    if not tid:
        if not b.parts:
            b.text("locate.none")
        return
    t = c.titles[tid]
    b.see_title(tid)
    if t.section and t.call_no:
        b.text("locate.one", cites=(f"title:{tid}",), title=t.title, section=t.section, callno=t.call_no)
    elif t.call_no:
        b.text("locate.nosection", cites=(f"title:{tid}",), title=t.title, callno=t.call_no)
    else:
        b.text("locate.nocall", cites=(f"title:{tid}",), title=t.title)
    b.items([tid])
    b.chip("Show on map", {"type": "show_on_map", "titleId": tid})


def _summary_doc(ix, tid: str) -> Doc | None:
    return next((d for d in ix.title_docs.get(tid, ()) if d.kind == "summary" and d.id.endswith("#0")), None)


def h_about(ix, u, ctx, b):
    tid = _pick_title(ix, u, ctx, b)
    if not tid:
        return
    c = ix.corpus
    t = c.titles[tid]
    cov = COVERAGE_LABEL[c.coverage.get(tid, "catalog_only")]
    b.see_title(tid)
    doc = _summary_doc(ix, tid)
    if doc:
        row = c.content.get(tid, {})
        b.text("about.summary", cites=(f"title:{tid}",), title=t.title, authors=t.authors or "unknown author",
               difficulty=row.get("difficulty") or "not stated", coverage=cov)
        body = doc.text.split(": ", 1)[1] if ": " in doc.text else doc.text
        b.quote(doc, best_sentences(body, [], 2), f"From the library summary of {t.title}")
    else:
        b.text("about.catalog", cites=(f"title:{tid}",), title=t.title, authors=t.authors or "an unknown author", coverage=cov)
    b.items([tid])
    b.chip("Chapters", {"type": "ask", "q": f"chapters of {t.title}"})


def h_chapters(ix, u, ctx, b):
    tid = _pick_title(ix, u, ctx, b)
    if not tid:
        return
    c = ix.corpus
    t = c.titles[tid]
    b.see_title(tid)
    n = u.slots.chapter_n
    chapters = c.chapters.get(tid) or []
    if n and f"chapterNote:{tid}#{n}" in ix.doc_by_id:
        d = ix.doc_by_id[f"chapterNote:{tid}#{n}"]
        body = d.text.split(": ", 1)[1] if ": " in d.text else d.text
        b.quote(d, body, f"From {t.title}, chapter {n}")
    elif n and 0 < n <= len(chapters):
        d = ix.doc_by_id.get(f"contents:{tid}")
        if d:
            b.see(d.id)
            b.cite(d.id, f"Contents of {t.title}", tid)
        b.text("chapters.one", cites=(d.id,) if d else (), n=n, title=t.title, chapter=chapters[n - 1])
    elif chapters:
        d = ix.doc_by_id.get(f"contents:{tid}")
        if d:
            b.see(d.id)
            b.cite(d.id, f"Contents of {t.title}", tid)
        shown = chapters[:12]
        more = len(chapters) - len(shown)
        if more > 0:
            b.text("chapters.more", cites=(d.id,) if d else (), title=t.title, chapters="; ".join(shown), more=more)
        else:
            b.text("chapters.list", cites=(d.id,) if d else (), title=t.title, chapters="; ".join(shown))
    else:
        b.text("chapters.none", cites=(f"title:{tid}",), title=t.title, coverage=COVERAGE_LABEL[c.coverage.get(tid, "catalog_only")])
    b.items([tid])


def h_explain(ix, u, ctx, b):
    s = u.slots
    terms = s.terms + s.topic_words
    shown = clean_terms(s.words + s.topic_words and (s.words + [w for w in s.corrected.split() if stem_in(w, s.topic_words)]) or s.corrected)
    if terms:
        hits = ix.retriever.search(s.corrected or u.query, k=12, kinds=QUOTE_KINDS)
        best = None
        for h in hits:
            if h.doc.kind == "contents" or not h.doc.title_id:
                continue
            body = h.doc.text.split(": ", 1)[1] if ": " in h.doc.text else h.doc.text
            sent = best_sentences(body, terms, 2)
            need = len(set(terms)) if len(set(terms)) <= 2 else -(-2 * len(set(terms)) // 3)
            if sent and overlap(sent, terms) >= need:
                best = (h, sent)
                break
        if best:
            h, sent = best
            t = ix.corpus.titles[h.doc.title_id]
            label = (f"From {t.title}, chapter {h.doc.meta.get('n')}" if h.doc.kind == "chapterNote"
                     else f"From the library summary of {t.title}")
            b.text("explain.quote", terms=shown)
            b.quote(h.doc, sent, label)
            b.items([t.id])
            return
    b.decline = True
    b.text("explain.decline", terms=shown)
    res = search_titles(ix, s.corrected or u.query, terms, b, k=3) if terms else []
    if res and res[0]["cov"] >= 0.5:
        b.text("explain.books")
        b.items([r["tid"] for r in res], {r["tid"]: r["reason"] for r in res})
    if s.topic:
        for r in (ix.corpus.topics.get(s.topic) or {}).get("freeResources") or []:
            if isinstance(r, dict) and isinstance(r.get("url"), str) and r["url"].startswith("https://"):
                b.chip(sanitize(r.get("label"), 40) or "Free resource", {"type": "open_url", "url": r["url"]})
                break


def _roadmap(ix, slug):
    return next((r for r in ix.corpus.roadmaps if (r.get("slug") or r.get("id")) == slug), None)


def _stages(r) -> list[dict]:
    return [s for s in r.get("stages") or [] if isinstance(s, dict) and isinstance(s.get("title"), str)]


def _roadmap_for(ix, u, ctx, b, cites_ok=True):
    slug = u.slots.roadmap or ctx.roadmap_id
    r = _roadmap(ix, slug) if slug else None
    if r:
        b.see(f"roadmap:{slug}")
    return r


def _stage_of(r, u):
    stages = _stages(r)
    if u.slots.stage:
        for s in stages:
            if s.get("id") == u.slots.stage:
                return s
    return None


def _stage_by_number(r, u):
    stages = sorted(_stages(r), key=lambda s: s.get("order") or 0)
    n = u.slots.chapter_n
    if n and 0 < n <= len(stages):
        return stages[n - 1]
    return None


def h_roadmap_info(ix, u, ctx, b):
    r = _roadmap_for(ix, u, ctx, b)
    if not r:
        names = [x["title"] for x in ix.corpus.roadmaps]
        if not names:
            b.text("find.need_terms")
            return
        b.text("roadmap.list", names="; ".join(names))
        for x in ix.corpus.roadmaps[:4]:
            b.see(f"roadmap:{x.get('slug') or x.get('id')}")
            b.chip(x["title"], {"type": "open_roadmap", "roadmapId": x.get("slug") or x.get("id")})
        return
    slug = r.get("slug") or r.get("id")
    cid = f"roadmap:{slug}"
    b.cite(cid, r["title"])
    st = _stage_of(r, u) or (_stage_by_number(r, u) if u.slots.chapter_n else None)
    if st:
        b.text("roadmap.stage", cites=(cid,), roadmap=r["title"], order=st.get("order") or "", stage=st["title"],
               description=sanitize(st.get("description"), 300) or "no description yet")
    else:
        stages = sorted(_stages(r), key=lambda s: s.get("order") or 0)
        b.text("roadmap.info", cites=(cid,), title=r["title"], summary=sanitize(r.get("summary"), 300),
               stages="; ".join(f"{i + 1}. {s['title']}" for i, s in enumerate(stages)) or "none yet")
    b.chip("Open roadmap", {"type": "open_roadmap", "roadmapId": slug})


def h_roadmap_books(ix, u, ctx, b):
    r = _roadmap_for(ix, u, ctx, b)
    if not r:
        return h_roadmap_info(ix, u, ctx, b)
    slug = r.get("slug") or r.get("id")
    cid = f"roadmap:{slug}"
    b.cite(cid, r["title"])
    st = _stage_of(r, u) or _stage_by_number(r, u)
    stages = [st] if st else sorted(_stages(r), key=lambda s: s.get("order") or 0)
    ids: list[str] = []
    for s in stages:
        for tid in [*(s.get("pinnedTitleIds") or []), *(s.get("suggestedTitleIds") or [])]:
            if tid in ix.corpus.titles and tid not in ids:
                ids.append(tid)
    label = st["title"] if st else "all stages"
    if ids:
        b.text("roadmap.books", cites=(cid,), roadmap=r["title"], stage=label)
        b.items(ids[:5])
    else:
        b.text("roadmap.nobooks", cites=(cid,), roadmap=r["title"], stage=label)
    b.chip("Open roadmap", {"type": "open_roadmap", "roadmapId": slug})


def h_add_stage(ix, u, ctx, b):
    r = _roadmap_for(ix, u, ctx, b)
    if not r:
        return h_roadmap_info(ix, u, ctx, b)
    slug = r.get("slug") or r.get("id")
    words = [w for w in (u.slots.corrected or "").split() if w not in STAGE_WORDS and w not in REQUEST_WORDS]
    words = [w for w in words if w not in tokenize(r["title"]) and tokenize(w)]
    name = _title_case(clean_terms(" ".join(words))) if words else ""
    if u.slots.stage:
        name = next((s["title"] for s in _stages(r) if s.get("id") == u.slots.stage), name)
    if not name:
        b.clarify = True
        b.text("clarify.stage")
        return
    b.cite(f"roadmap:{slug}", r["title"])
    b.text("add_stage.confirm", cites=(f"roadmap:{slug}",), stage=name, roadmap=r["title"])
    b.chip("Add stage", {"type": "add_stage", "roadmapId": slug, "title": name, "confirm": True})


def h_request_book(ix, u, ctx, b):
    s = u.slots
    if s.title_ids and s.title_exact:
        t = ix.corpus.titles[s.title_ids[0]]
        b.text("request.held", cites=(f"title:{t.id}",), title=t.title)
        b.items([t.id])
        return
    words = [w for w in (s.corrected or "").split() if w not in REQUEST_WORDS]
    name = clean_terms(" ".join(words))
    if not name:
        b.clarify = True
        b.text("find.need_terms")
        return
    terms = [x for x in s.terms if x not in REQUEST_WORDS]
    res = search_titles(ix, name, terms, b, k=3, kinds={"title"})
    if res and res[0]["cov"] >= 0.99 and terms:
        b.text("request.held", cites=(f"title:{res[0]['tid']}",), title=ix.corpus.titles[res[0]["tid"]].title)
        b.items([res[0]["tid"]])
        return
    nm = _title_case(name)
    b.text("request.confirm", title=nm)
    b.chip("Request this book", {"type": "request_book", "title": nm, "confirm": True})


def h_clubs(ix, u, ctx, b):
    s = u.slots
    posts = ix.corpus.posts
    if s.club:
        posts = [p for p in posts if any(d.meta.get("club") == s.club for d in ix.post_docs.get(p["id"], ()))] or posts
    terms = s.terms + ([s.topic] if s.topic else [])
    if s.topic:
        tp = [p for p in posts if s.topic in (p.get("topics") or [])]
        posts = tp or posts
    ev = [p for p in posts if p.get("kind") == "event"]
    wants_event = "event" in u.slots.terms or "workshop" in u.slots.terms or "hackathon" in u.slots.terms
    chosen = sorted(ev, key=lambda p: str(p.get("eventAt") or ""), reverse=True) if wants_event and ev else posts
    chosen = chosen[:4]
    if not chosen:
        b.text("clubs.none")
        return
    b.text("clubs.intro")
    for p in chosen:
        docs = ix.post_docs.get(p["id"], ())
        if not docs:
            continue
        d = docs[0]
        head = sanitize(p.get("excerpt"), 240) or d.text.split(": ", 1)[-1][:240]
        extra = ""
        if p.get("kind") == "event" and (p.get("eventAt") or p.get("venue")):
            extra = f" ({sanitize(p.get('eventAt'), 40)} {sanitize(p.get('venue'), 60)})".replace("  ", " ")
        club = d.meta.get("club") or "a club"
        b.quote(d, (head + extra)[:300], f"From a {club} {p.get('kind')}: {sanitize(p.get('title'), 100)}")
        b.chip("Open post", {"type": "open_post", "postId": p["id"]})


def h_weekly(ix, u, ctx, b):
    issues = sorted(ix.corpus.weekly, key=lambda w: w["week"], reverse=True)
    if u.slots.week:
        issues = [w for w in issues if w["week"] == u.slots.week] or issues
    if not issues:
        b.text("weekly.none")
        return
    w = issues[0]
    b.text("weekly.issue", week=w["week"], title=sanitize(w.get("title"), 100) or w["week"])
    for i, it in enumerate(w["items"][:5]):
        d = ix.doc_by_id.get(f"weekly:{w['week']}#{i}")
        if d:
            src = sanitize(it.get("source"), 40)
            b.quote(d, sanitize(d.text, 300), f"From Tech Weekly {w['week']}" + (f" ({src})" if src else ""))
    b.chip("Open Tech Weekly", {"type": "open_weekly", "week": w["week"]})


def h_loans(ix, u, ctx, b):
    b.text("loans.handoff")
    b.parts.append({"type": "handoff", "target": "my_loans", "cites": []})
    b.chip("Open my loans", {"type": "open_loans"})


def h_greet(ix, u, ctx, b):
    b.text("greet")
    for q in EXAMPLES:
        b.chip(q, {"type": "ask", "q": q})


def h_thanks(ix, u, ctx, b):
    b.text("thanks")


def h_oos(ix, u, ctx, b):
    b.decline = True
    b.text("decline")
    terms = clean_terms(u.slots.words)
    if terms:
        b.chip(f"Search the catalog for \"{terms}\"", {"type": "search_catalog", "query": terms})


HANDLERS: dict[str, Callable] = {
    "find_books": h_find_books, "availability": h_availability, "locate": h_locate, "about": h_about, "chapters": h_chapters,
    "explain_topic": h_explain, "roadmap_info": h_roadmap_info, "roadmap_books": h_roadmap_books, "add_stage": h_add_stage,
    "request_book": h_request_book, "clubs_events": h_clubs, "tech_weekly": h_weekly, "my_loans": h_loans,
    "greet_help": h_greet, "thanks_bye": h_thanks, "out_of_scope": h_oos,
}


def required_ok(u: Understanding, ctx: Context) -> bool:
    need = {"availability": "title", "locate": "title|topic|callno", "about": "title", "chapters": "title"}.get(u.intent)
    s = u.slots
    if need:
        has = {"title": bool(s.title_ids) or bool(ctx.title_id) or bool(s.terms), "topic": bool(s.topic), "callno": bool(s.callno)}
        return any(has[k] for k in need.split("|"))
    return True


def fallback_search(ix, u, ctx, b) -> None:
    b.fallback = True
    s = u.slots
    oos_p = dict(u.ranked).get("out_of_scope", 0.0)
    if oos_p >= 0.40 and not s.topic and not s.title_ids:
        return h_oos(ix, u, Context(), b)
    terms = s.terms
    if not terms and not s.topic and not s.title_ids:
        b.text("decline")
        b.decline = True
        return
    if s.topic or (s.title_ids and s.title_exact):
        return h_find_books(ix, u, ctx, b)
    res = search_titles(ix, s.corrected or u.query, terms, b)
    state = _held_state(res, terms)
    if state == "none":
        _not_held(b, s.words)
        return
    b.text("fallback.found", terms=clean_terms(s.words))
    b.items([r["tid"] for r in res], {r["tid"]: r["reason"] for r in res})


def compose(ix, u: Understanding, ctx: Context, th: Thresholds) -> Builder:
    b = Builder(ix)
    if _ARITH.search(u.query):
        u.intent, u.p, u.margin = "out_of_scope", 1.0, 1.0
    if u.intent == "out_of_scope" and u.p < th.p_oos:
        fallback_search(ix, u, ctx, b)
    elif u.p >= th.p_top and u.margin >= th.margin and required_ok(u, ctx):
        HANDLERS[u.intent](ix, u, ctx, b)
    else:
        fallback_search(ix, u, ctx, b)
    if not b.parts:
        b.text("decline")
        b.decline = True
    return b
