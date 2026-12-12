"""The fixed topic vocabulary: loading, phrase normalisation and validation."""
from __future__ import annotations

import csv
import re
from dataclasses import dataclass, field
from pathlib import Path

SLUG_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
DDC_RE = re.compile(r"^\d{3}(\.\d+)?$")
MIN_TOPICS, MAX_TOPICS = 300, 400
MAX_ALIAS_TOKENS = 8


def _fold(tok: str) -> str:
    if len(tok) > 4 and tok.endswith("ies"):
        return tok[:-3] + "y"
    if len(tok) > 3 and tok.endswith("s") and not tok.endswith(("ss", "us", "is")):
        return tok[:-1]
    return tok


def normalise_phrase(s: str) -> str:
    """Lowercase, punctuation to spaces, collapsed, light plural fold per word."""
    t = (s or "").lower().replace("&", " and ").replace("c++", "cpp").replace("c#", "csharp")
    toks = re.sub(r"[^a-z0-9]+", " ", t).split()
    return " ".join(_fold(t) for t in toks)


@dataclass(frozen=True)
class Topic:
    slug: str
    name: str
    aliases: tuple[str, ...]
    parent: str
    ddc_prefixes: tuple[str, ...]
    free_resources: str = ""


@dataclass
class Vocab:
    topics: dict[str, Topic]
    alias_index: dict[str, str]  # normalised phrase -> slug (first owner wins; validate_vocab reports clashes)
    ddc_index: list[tuple[str, str]]  # (prefix, slug), longest prefix first
    owners: dict[str, list[str]] = field(default_factory=dict)  # phrase -> slugs owning it
    duplicate_slugs: list[str] = field(default_factory=list)


def _split(cell: str) -> tuple[str, ...]:
    return tuple(x.strip() for x in (cell or "").split("|") if x.strip())


def load_vocab(path: str | Path) -> Vocab:
    topics: dict[str, Topic] = {}
    dups: list[str] = []
    with open(path, encoding="utf-8", newline="") as fh:
        for r in csv.DictReader(fh):
            t = Topic(r["slug"].strip(), r["name"].strip(), _split(r.get("aliases", "")), (r.get("parent") or "").strip(),
                      _split(r.get("ddc_prefixes", "")), (r.get("free_resources") or "").strip())
            if t.slug in topics:
                dups.append(t.slug)
                continue
            topics[t.slug] = t
    owners: dict[str, list[str]] = {}
    for t in topics.values():
        for phrase in {normalise_phrase(t.name), normalise_phrase(t.slug.replace("-", " ")), *(normalise_phrase(a) for a in t.aliases)}:
            if phrase:
                owners.setdefault(phrase, [])
                if t.slug not in owners[phrase]:
                    owners[phrase].append(t.slug)
    alias_index = {p: o[0] for p, o in owners.items()}
    ddc = sorted(((p, t.slug) for t in topics.values() for p in t.ddc_prefixes), key=lambda x: (-len(x[0]), x[0], x[1]))
    return Vocab(topics, alias_index, ddc, owners, dups)


def validate_vocab(v: Vocab) -> list[str]:
    errs: list[str] = [f"duplicate slug: {s}" for s in v.duplicate_slugs]
    if not MIN_TOPICS <= len(v.topics) <= MAX_TOPICS:
        errs.append(f"topic count {len(v.topics)} outside {MIN_TOPICS}-{MAX_TOPICS}")
    for t in v.topics.values():
        if not SLUG_RE.match(t.slug):
            errs.append(f"bad slug: {t.slug}")
        if not t.name:
            errs.append(f"{t.slug}: empty name")
        if t.parent and t.parent not in v.topics:
            errs.append(f"{t.slug}: parent {t.parent} missing")
        for p in t.ddc_prefixes:
            if not DDC_RE.match(p):
                errs.append(f"{t.slug}: bad ddc prefix {p}")
        for a in t.aliases:
            n = normalise_phrase(a)
            if not n:
                errs.append(f"{t.slug}: empty alias {a!r}")
            elif " " not in n and len(n) < 3 and not any(c.isdigit() for c in n):
                errs.append(f"{t.slug}: alias {a!r} too short")
            elif len(n.split()) > MAX_ALIAS_TOKENS:
                errs.append(f"{t.slug}: alias {a!r} too long")
    for phrase, slugs in sorted(v.owners.items()):
        if len(slugs) > 1:
            errs.append(f"phrase {phrase!r} claimed by {', '.join(slugs)}")
    return errs
