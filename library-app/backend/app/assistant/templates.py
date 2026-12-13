"""Fixed answer templates (the only free text the bot emits) and the extractive sentence picker.

A template may only receive values copied from pack rows or the cleaned query terms (quoted, at most 60 chars).
"""
from __future__ import annotations

import re
from string import Formatter

from .text import tokenize

TEMPLATES: dict[str, str] = {
    "find.found": "Here are library books that match \"{terms}\".",
    "find.topic": "Here are library books on {topic}.",
    "find.closest": "I could not find an exact match for \"{terms}\". These are the closest titles in the catalog.",
    "find.need_terms": "Tell me a topic, a title or an author and I will search the catalog.",
    "not_held": "The library does not seem to hold a book on \"{terms}\". You can ask the librarians to buy it.",
    "availability.one": "{title}: {copies} copies in the catalog, {issuable} of them issuable. This is the catalog count, not live; check live availability on the book page.",
    "availability.none": "{title}: {copies} copies in the catalog, none of them issuable (reference copies). This is the catalog count, not live; check live availability on the book page.",
    "availability.nocopies": "{title} is in the catalog but has no copies recorded.",
    "clarify.title": "Which book do you mean?",
    "clarify.stage": "What should the new stage be called? For example: add a Kubernetes stage to DevOps.",
    "locate.one": "{title} is in section {section}, call number {callno}.",
    "locate.nosection": "{title} is in the catalog, but I have no shelf section for it. Call number: {callno}.",
    "locate.nocall": "{title} is in the catalog, but I have no shelf section or call number for it yet.",
    "locate.topic": "Books on {topic} are mostly in section {section}.",
    "locate.callno": "Call number {callno} is shelved in section {section}.",
    "locate.none": "I could not tell which book you mean. Give me a title, a Title_ID like T0001 or a topic.",
    "about.summary": "{title} by {authors}. Difficulty: {difficulty}. Coverage: {coverage}.",
    "about.catalog": "{title} by {authors} is in the catalog. Coverage: {coverage}, so there is no library summary yet.",
    "chapters.list": "Contents of {title}: {chapters}.",
    "chapters.more": "Contents of {title}: {chapters} (and {more} more).",
    "chapters.one": "Chapter {n} of {title} is \"{chapter}\".",
    "chapters.none": "{title} has no contents list in the library yet. Coverage: {coverage}.",
    "explain.quote": "I do not write explanations of my own. This is what the library's books say about \"{terms}\".",
    "explain.decline": "I cannot explain \"{terms}\" in my own words, and the library text I can quote does not cover it.",
    "explain.books": "These library books may help.",
    "roadmap.list": "Roadmaps in the library: {names}.",
    "roadmap.info": "{title}: {summary} Stages: {stages}.",
    "roadmap.stage": "{roadmap}, stage {order} \"{stage}\": {description}",
    "roadmap.books": "Books for {roadmap}, {stage}.",
    "roadmap.nobooks": "No library books are linked to {roadmap}, {stage} yet.",
    "add_stage.confirm": "I can add a stage called \"{stage}\" to the {roadmap} roadmap. Nothing is saved until you confirm.",
    "request.held": "The library already holds \"{title}\".",
    "request.confirm": "I can send a request for \"{title}\" to the librarians. Nothing is sent until you confirm.",
    "clubs.none": "No club posts are published yet.",
    "clubs.intro": "Latest from the clubs.",
    "weekly.none": "No Tech Weekly issue is published yet.",
    "weekly.issue": "Tech Weekly {week}: {title}.",
    "loans.handoff": "Your loans are on your device, so I cannot read them from here. Open My loans to see due dates.",
    "greet": "Hi, I am the library assistant. I answer from the library's own books, roadmaps, clubs and Tech Weekly.",
    "thanks": "You are welcome.",
    "decline": "I can only answer from the library's books, roadmaps, clubs and Tech Weekly.",
    "fallback.found": "Here is what the catalog search found for \"{terms}\".",
}
_SENT = re.compile(r"(?<=[.!?])\s+")


def render(tid: str, **slots) -> str:
    tpl = TEMPLATES[tid]
    for _, name, _, _ in Formatter().parse(tpl):
        if name is not None and name not in slots:
            raise KeyError(f"template {tid}: missing slot {name}")
    return tpl.format(**{k: str(v) for k, v in slots.items()})


def best_sentences(text: str, terms: list[str], n: int = 2, max_chars: int = 300) -> str:
    """The n sentences of one document with the most query-term overlap, in document order (never stitched across docs)."""
    sents = [s.strip() for s in _SENT.split(text or "") if s.strip()]
    if not sents:
        return ""
    want = set(terms)
    best = max(range(len(sents)), key=lambda i: (len(want & set(tokenize(sents[i]))), -i))
    out = " ".join(sents[best:best + n])  # contiguous, so the quote is a verbatim slice of one document
    return out if len(out) <= max_chars else out[: max_chars - 3].rstrip() + "..."


def overlap(text: str, terms: list[str]) -> int:
    return len(set(terms) & set(tokenize(text)))
