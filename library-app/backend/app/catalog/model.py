"""Small pure helpers for catalog identity: department slugs, copy ids, call numbers."""
import re

COPY_ID_PREFIX = "LIB1:ACC-"
_CALL_VALID = re.compile(r"^\d{1,3}(\.\d+)?(\s.*)?$")


def dept_slug(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")


def copy_id(acc_no: int) -> str:
    return f"{COPY_ID_PREFIX}{int(acc_no)}"


def normalize_call_no(raw) -> tuple[str | None, bool]:
    """Clean upper-case single-spaced call number and whether it looks like a DDC number."""
    if raw is None:
        return None, False
    clean = re.sub(r"\s+", " ", str(raw)).strip().upper()
    if not clean or clean == "0":
        return None, False
    return clean, bool(_CALL_VALID.match(clean))
