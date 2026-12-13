"""Tech Weekly draft job (lane V6).

Sources sit behind the `NewsSource` port and the note writer behind the `ModelPort`; both default to offline,
deterministic implementations. The job canonicalises URLs, drops duplicates, scores usefulness for college students,
asks the model port for a short ORIGINAL 2-line note, and writes the result as `candidates` of a DRAFT
`weeklyIssues/{week}`. It never publishes: an admin picks items in TechWeeklyEditor and publishes through the CMS.
"""
from __future__ import annotations

import re
from datetime import datetime
from typing import Protocol
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from app.cms.store import CmsStore

MAX_CANDIDATES = 20
NOTE_MAX = 240
TRACKERS = re.compile(r"^(utm_.*|fbclid|gclid|ref|ref_src|source)$", re.IGNORECASE)


class NewsSource(Protocol):
    """Returns raw items {kind: 'news'|'repo', title, url, source, summary?, topics?, points?, stars?, language?, license?, publishedAt?}."""
    name: str

    def fetch(self, now: datetime) -> list[dict]: ...


class ModelPort(Protocol):
    def write_note(self, item: dict) -> dict:
        """Returns {'note': str (at most 240 chars, two short sentences), 'topics': [str]}."""
        ...


# ---- canonicalise / dedup ----
def canonical_url(url: str) -> str:
    """https, lower-case host without www, no fragment, no tracking parameters, no trailing slash."""
    p = urlsplit(url.strip())
    host = p.netloc.lower()
    host = host[4:] if host.startswith("www.") else host
    q = urlencode(sorted((k, v) for k, v in parse_qsl(p.query) if not TRACKERS.match(k)))
    path = re.sub(r"/+$", "", p.path)
    return urlunsplit(("https", host, path, q, ""))


def _title_key(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()


def dedup(items: list[dict]) -> list[dict]:
    """Keeps the first item per canonical URL and per normalised title (items arrive best-first)."""
    seen_url: set[str] = set()
    seen_title: set[str] = set()
    out = []
    for it in items:
        u = canonical_url(it["url"])
        t = _title_key(it["title"])
        if u in seen_url or t in seen_title:
            continue
        seen_url.add(u)
        seen_title.add(t)
        out.append({**it, "url": u})
    return out


# ---- score: usefulness for college students ----
STUDENT_TERMS = {
    "tutorial": 3, "beginner": 3, "learn": 3, "course": 3, "guide": 2, "open source": 2, "internship": 3, "career": 2,
    "student": 3, "free": 2, "roadmap": 2, "cheatsheet": 2, "interview": 2, "python": 2, "linux": 2, "docker": 2,
    "git": 2, "security": 2, "database": 2, "algorithm": 2, "machine learning": 2, "javascript": 1, "web": 1,
}
NOISE_TERMS = ("funding", "raises", "acquisition", "acquires", "valuation", "ipo", "lawsuit", "layoffs", "rumor")


def score_item(item: dict, now: datetime) -> float:
    text = f"{item['title']} {item.get('summary', '')} {' '.join(item.get('topics', []))}".lower()
    s = sum(w for term, w in STUDENT_TERMS.items() if term in text)
    s -= 3 * sum(1 for n in NOISE_TERMS if n in text)
    if item["kind"] == "repo":
        s += min(5.0, (item.get("stars") or 0) / 1000)
        if item.get("license"):
            s += 1
    else:
        s += min(5.0, (item.get("points") or 0) / 100)
    when = item.get("publishedAt")
    if when:
        try:
            age = (now - datetime.fromisoformat(when.replace("Z", "+00:00"))).days
            s += 2 if age <= 3 else 1 if age <= 7 else 0
        except ValueError:
            pass
    return round(s, 2)


# ---- note writer: deterministic mock default ----
def _words(s: str) -> list[str]:
    return re.findall(r"[a-z0-9']+", s.lower())


def overlaps_source(note: str, source_text: str, n: int = 6) -> bool:
    """True when the note repeats a run of n or more consecutive words of the source (copying guard)."""
    w = _words(note)
    src = " ".join(_words(source_text))
    return any(" ".join(w[i:i + n]) in src for i in range(max(0, len(w) - n + 1)))


class MockModel:
    """Writes a short original two-sentence note from the item's kind and topics only; never quotes the source."""

    def write_note(self, item: dict) -> dict:
        topics = [t for t in item.get("topics", []) if t][:2]
        area = " and ".join(topics) if topics else "your coursework"
        if item["kind"] == "repo":
            lang = item.get("language")
            first = f"A hands-on project you can read and run{f' in {lang}' if lang else ''}."
            second = f"Good practice for {area}; star it and try one change."
        else:
            first = "A short read worth a few minutes this week."
            second = f"It connects to {area}, so skim it before your next lab or interview."
        return {"note": f"{first} {second}"[:NOTE_MAX], "topics": topics}


def safe_note(model: ModelPort, item: dict) -> dict:
    """Model note, replaced by the mock note when it is empty, too long or copies the source text."""
    try:
        out = model.write_note(item)
    except Exception:  # noqa: BLE001 - a model failure must not stop the draft
        out = {}
    note = out.get("note") if isinstance(out.get("note"), str) else ""
    source_text = f"{item['title']} {item.get('summary', '')}"
    if not note.strip() or len(note) > NOTE_MAX or overlaps_source(note, source_text):
        out = MockModel().write_note(item)
    return {"note": out["note"].strip(), "topics": [t for t in out.get("topics", []) if isinstance(t, str)][:4]}


# ---- the job ----
def iso_week(now: datetime) -> str:
    y, w, _ = now.isocalendar()
    return f"{y}-W{w:02d}"


def build_candidates(sources: list[NewsSource], model: ModelPort, now: datetime, limit: int = MAX_CANDIDATES) -> list[dict]:
    raw: list[dict] = []
    for src in sources:
        try:
            raw.extend({**r, "source": r.get("source") or src.name} for r in src.fetch(now))
        except Exception:  # noqa: BLE001 - one broken source must not stop the draft
            continue
    raw = [r for r in raw if isinstance(r.get("url"), str) and r["url"].startswith(("http://", "https://")) and r.get("title")]
    scored = sorted(((score_item(r, now), r) for r in raw), key=lambda x: (-x[0], x[1]["title"]))
    ordered = dedup([{**r, "score": s} for s, r in scored])
    out = []
    for r in ordered[:limit]:
        n = safe_note(model, r)
        c = {"kind": r["kind"], "title": r["title"][:140], "url": r["url"], "source": r["source"][:60],
             "note": n["note"], "topics": n["topics"], "score": r["score"], "linkedTitleIds": []}
        if r["kind"] == "repo":
            c.update({k: r[k] for k in ("stars", "language", "license") if r.get(k) is not None})
        out.append(c)
    return out


def run_draft(store: CmsStore, sources: list[NewsSource], model: ModelPort, now: datetime, week: str | None = None) -> dict:
    """Writes candidates into the draft issue of `week`. A published issue is never touched; an existing draft keeps its items."""
    week = week or iso_week(now)
    existing = store.get("weeklyIssues", week)
    if existing and existing.get("status") == "published":
        return {"week": week, "status": "skipped", "reason": "already_published", "candidates": 0}
    candidates = build_candidates(sources, model, now)
    stamp = now.isoformat(timespec="seconds")
    if existing:
        store.set("weeklyIssues", week, {"candidates": candidates, "candidatesAt": stamp}, merge=True)
        return {"week": week, "status": "updated", "candidates": len(candidates)}
    store.set("weeklyIssues", week, {
        "week": week, "title": f"Tech Weekly {week}", "intro": "", "items": [], "candidates": candidates,
        "candidatesAt": stamp, "status": "draft", "version": 0, "isMock": False,
        "createdAt": stamp, "createdBy": "tech-weekly-job", "updatedAt": stamp, "updatedBy": "tech-weekly-job",
    })
    return {"week": week, "status": "created", "candidates": len(candidates)}
