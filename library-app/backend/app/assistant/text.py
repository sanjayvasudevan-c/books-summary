"""Text helpers for the assistant: tokenising for BM25, word chunking and sanitising untrusted text.

Sanitising is defence in depth: tool output is always passed to the model as data, never as instructions, but text that
looks like an instruction to a model is also neutralised before it gets there.
"""
from __future__ import annotations

import re
import unicodedata

STOPWORDS = frozenset((
    "a an and are as at be book books by can do does for from has have how i in is it its me my of on or the this to "
    "what when where which who why with you your about any there their them they was were will would should could "
    "please tell give show find need want get library").split())

_TOKEN = re.compile(r"[a-z0-9]+(?:\+\+|#)?")
_CTRL = re.compile(r"[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]")
_INSTRUCTION = re.compile(
    r"(?i)("
    r"\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(instructions?|prompts?|rules?|above|previous)\b"
    r"|\bsystem\s*prompt\b"
    r"|\byou\s+are\s+now\b"
    r"|\bnew\s+instructions?\b"
    r"|</?\s*(system|assistant|user|tool|instructions?)\s*>"
    r"|\[/?(system|inst)\]"
    r")"
)
_SPACE = re.compile(r"\s+")


def stem(tok: str) -> str:
    if len(tok) > 5 and tok.endswith("ing"):
        return tok[:-3]
    if len(tok) > 4 and tok.endswith("ies"):
        return tok[:-3] + "y"
    if len(tok) > 3 and tok.endswith("s") and not tok.endswith("ss") and not tok.endswith("us"):
        return tok[:-1]
    return tok


def tokenize(text: str, *, keep_stop: bool = False) -> list[str]:
    out = []
    for t in _TOKEN.findall((text or "").lower()):
        if not keep_stop and t in STOPWORDS:
            continue
        out.append(stem(t))
    return out


def words(text: str) -> list[str]:
    return (text or "").split()


def chunk_words(text: str, size: int) -> list[str]:
    w = words(text)
    if not w:
        return []
    return [" ".join(w[i:i + size]) for i in range(0, len(w), size)]


def sanitize(text, max_len: int = 1200) -> str:
    """Plain, bounded, instruction-neutralised text (never raises)."""
    if not isinstance(text, str):
        return ""
    s = unicodedata.normalize("NFKC", text)
    s = _CTRL.sub("", s)
    s = _INSTRUCTION.sub("[removed]", s)
    s = _SPACE.sub(" ", s).strip()
    if len(s) > max_len:
        s = s[: max_len - 1].rstrip() + "..."
    return s


def norm_title(s: str) -> str:
    """Comparable form of a book title (lower case, letters and digits only)."""
    return " ".join(re.findall(r"[a-z0-9]+", (s or "").lower()))
